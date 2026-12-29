/** Splitting of cells that hold several steps, and matching of results to them. Text is never dropped or made up. */

// "1. ", "2)", "3:", "4 - ", "Step 5". Not "10:30" or "1.5".
const LINE_NUMBER = /^\s*(?:step\s*#?(\d{1,3})\s*[.):\-–]?|(\d{1,3})\s*[.):](?!\d)|(\d{1,3})\s+[-–]\s)\s*/i;
const BULLET = /^\s*[-*•▪◦●–]\s+/;
const INLINE_NUMBER = /(?:^|\s)(?:step\s*#?(\d{1,3})\s*[.):\-–]?|(\d{1,3})[.)])\s+(?=\S)/gi;

/**
 * Returns { parts: [{ n, text }], how }
 *   how  'numbered' (n is the number written in the text) | 'bullets' | 'lines' | 'single'
 */
export function splitSteps(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { parts: [], how: 'single' };

  const numbered = [];
  const before = [];
  lines.forEach((line) => {
    const m = line.match(LINE_NUMBER);
    const n = m && Number(m[1] ?? m[2] ?? m[3]);
    if (m && n > (numbered.at(-1)?.n ?? 0) && n <= (numbered.at(-1)?.n ?? 0) + 5) numbered.push({ n, text: line.slice(m[0].length) });
    else if (numbered.length) numbered.at(-1).text += `${numbered.at(-1).text ? '\n' : ''}${line}`;
    else before.push(line);
  });
  if (numbered.length > 1 || (numbered.length === 1 && lines.length === 1 && numbered[0].text)) {
    if (before.length) numbered[0].text = `${before.join('\n')}\n${numbered[0].text}`;
    // "1. Open the page 2. Sign in" on one line gives one match above, so it is checked below first.
    if (numbered.length > 1) return { parts: numbered, how: 'numbered' };
  }

  if (lines.length === 1) {
    const marks = [];
    [...lines[0].matchAll(INLINE_NUMBER)].forEach((m) => { if (Number(m[1] ?? m[2]) === marks.length + 1) marks.push({ start: m.index, end: m.index + m[0].length }); });
    if (marks.length > 1 && marks[0].start === 0) return { parts: marks.map((m, i) => ({ n: i + 1, text: lines[0].slice(m.end, marks[i + 1]?.start).trim() })), how: 'numbered' };
    return numbered.length ? { parts: numbered, how: 'numbered' } : { parts: [{ n: 1, text: lines[0] }], how: 'single' };
  }
  const bullets = lines.every((l) => BULLET.test(l));
  return { parts: lines.map((l, i) => ({ n: i + 1, text: bullets ? l.replace(BULLET, '') : l })), how: bullets ? 'bullets' : 'lines' };
}

const LABEL = { expected: 'expected result', actual: 'actual result' };

/**
 * Puts each part of a result cell on the step it belongs to. Returns the steps and what needs a second look.
 * Where the match is a guess, the full text goes on the last step and the guess is reported.
 */
export function matchResults(steps, text, field) {
  if (!text || !steps.length) return { steps, review: [], notes: [] };
  const { parts, how } = splitSteps(text);
  const put = (map) => steps.map((s, i) => (map.has(i) ? { ...s, [field]: map.get(i) } : s));
  if (steps.length === 1) return { steps: put(new Map([[0, parts.length === 1 ? parts[0].text : text]])), review: [], notes: [] };
  if (how === 'numbered' && parts.every((p) => p.n <= steps.length)) return { steps: put(new Map(parts.map((p) => [p.n - 1, p.text]))), review: [], notes: [] };
  if (parts.length === steps.length) {
    return { steps: put(new Map(parts.map((p, i) => [i, p.text]))), review: [`The ${LABEL[field]}s have no numbers, so they were matched to the steps in order.`], notes: [] };
  }
  const last = put(new Map([[steps.length - 1, text]]));
  if (parts.length === 1) return { steps: last, review: [], notes: [`One ${LABEL[field]} for ${steps.length} steps. It is on the last step.`] };
  return { steps: last, review: [`${parts.length} ${LABEL[field]}s for ${steps.length} steps. All are on the last step. Check where each one belongs.`], notes: [] };
}
