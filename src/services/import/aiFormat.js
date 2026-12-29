import { newDraftStep } from './normalize';
import { matchResults } from './steps';

/**
 * Optional AI formatting. The API key stays on the server, so this talks to /api/ai only. Whatever
 * comes back is compared with the uploaded text: wording that is not in the file is never accepted
 * as a step or a result.
 */
const BASE = import.meta.env.VITE_API_URL || '/api';
const BATCH = 8;
const PARALLEL = 2;

export async function aiAvailable() {
  try {
    const res = await fetch(`${BASE}/ai/status`);
    return res.ok && (await res.json()).available === true;
  } catch { return false; } // no server, or a page instead of JSON
}

/* ---------- Checking the answer against the file ---------- */

const tokens = (text) => String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
const joined = (text) => ` ${tokens(text).join(' ')} `;
const FILLER = new Set(['the', 'a', 'an', 'to', 'of', 'in', 'on', 'and', 'is', 'are', 'for', 'with', 'that', 'step', 'test', 'verify', 'check', 'user', 'should', 'be', 'as', 'by', 'or', 'at', 'then', 'next', 'after', 'now']);
/** Share of the meaningful words in `text` that `source` contains. */
function coverage(text, source) {
  const own = tokens(text).filter((w) => !FILLER.has(w));
  if (!own.length) return 1;
  const known = new Set(tokens(source));
  return own.filter((w) => known.has(w)).length / own.length;
}
const contains = (source, text) => joined(source).includes(joined(text));

/** answer: { name, description, steps: [{ action, expected }], uncertain: [text], suggestions: [text] } */
export function applyAnswer(draft, answer) {
  const { source } = draft;
  const everything = Object.values(source).filter(Boolean).join('\n');
  const review = [...draft.review];
  const notes = [...draft.notes];
  const values = { ...draft.values };
  let { steps } = draft;

  const name = String(answer.name || '').replace(/\s+/g, ' ').trim();
  if (name && name.length <= 200 && name !== values.name) {
    if (coverage(name, everything) >= 0.6) {
      if (source.name) notes.push(`AI changed the name. In the file: “${source.name}”.`);
      else review.push('AI wrote this name from the content of the row.');
      values.name = name;
    } else review.push(`AI suggested the name “${name}”, but it is not based on this row, so it was not used.`);
  }
  const description = String(answer.description || '').trim();
  if (description && !values.description) {
    if (contains(everything, description)) { values.description = description; notes.push('AI recognized the description.'); }
  }

  // One row per step is already clear, and the AI must not rearrange it.
  if (!draft.stepRows && source.action && answer.steps?.length) {
    const proposed = answer.steps.map((s) => ({ action: String(s.action || '').trim(), expected: String(s.expected || '').trim() })).filter((s) => s.action);
    const all = proposed.map((s) => s.action).join('\n');
    const faithful = proposed.length > 0 && proposed.every((s) => coverage(s.action, source.action) >= 0.8) && coverage(source.action, all) >= 0.9;
    if (faithful) {
      const made = proposed.filter((s) => s.expected && !contains(source.expected || '', s.expected));
      const next = proposed.map((s) => newDraftStep({ action: s.action, expected: made.includes(s) ? '' : s.expected }));
      if (made.length) review.push(`AI proposed ${made.length === 1 ? 'an expected result that is' : `${made.length} expected results that are`} not in the file. ${made.length === 1 ? 'It was' : 'They were'} left out.`);
      const used = next.map((s) => s.expected).join('\n');
      const complete = !source.expected || coverage(source.expected, used) >= 0.95;
      const actual = matchResults(next, source.actual, 'actual');
      if (complete) {
        // The new match replaces the guesses made before.
        steps = actual.steps;
        for (let i = review.length - 1; i >= 0; i -= 1) if (/expected results|actual results/.test(review[i]) && draft.review.includes(review[i])) review.splice(i, 1);
        for (let i = notes.length - 1; i >= 0; i -= 1) if (/^One (expected|actual) result/.test(notes[i])) notes.splice(i, 1);
        review.push(...actual.review);
        notes.push(...actual.notes);
        if (source.expected && next.length > 1) review.push('AI matched the expected results to the steps.');
      } else {
        const matched = matchResults(next.map((s) => ({ ...s, expected: '' })), source.expected, 'expected');
        steps = matchResults(matched.steps, source.actual, 'actual').steps;
        matched.review.filter((t) => !review.includes(t)).forEach((t) => review.push(t));
      }
    } else review.push('AI rewrote the steps too freely, so the steps from the file were kept.');
  }

  (answer.uncertain || []).slice(0, 5).forEach((t) => review.push(`AI is not sure: ${String(t).slice(0, 300)}`));
  (answer.suggestions || []).slice(0, 5).forEach((t) => notes.push(`AI suggests: ${String(t).slice(0, 300)}`));
  return { ...draft, values, steps, review: [...new Set(review)], notes: [...new Set(notes)], ai: true };
}

/* ---------- Requests ---------- */

async function send(records, signal) {
  const res = await fetch(`${BASE}/ai/format-cases`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-TestDeck': '1' }, body: JSON.stringify({ records }), signal });
  const body = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(body?.records)) throw new Error(body?.error || 'The AI service did not answer.');
  return body.records;
}

/**
 * Formats drafts in small groups. A group that fails keeps its rule-based result.
 * Returns { drafts, failed, error }.
 */
export async function formatWithAi(drafts, { onProgress = () => {}, signal } = {}) {
  const groups = [];
  for (let i = 0; i < drafts.length; i += BATCH) groups.push(drafts.slice(i, i + BATCH));
  const done = new Map();
  let failed = 0;
  let finished = 0;
  let error = '';
  let stop = false;
  const worker = async () => {
    while (groups.length && !stop) {
      const group = groups.shift();
      try {
        const answers = await send(group.map((d) => ({ key: d.key, ...d.source })), signal);
        const byKey = new Map(answers.map((a) => [a.key, a]));
        group.forEach((d) => { if (byKey.has(d.key)) done.set(d.key, applyAnswer(d, byKey.get(d.key))); else failed += 1; });
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        failed += group.length;
        error = e.message;
        // The first group failing means the rest would too.
        if (!done.size) { stop = true; failed = drafts.length; }
      }
      finished += group.length;
      onProgress(finished, drafts.length);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return { drafts: drafts.map((d) => done.get(d.key) || d), failed, error };
}
