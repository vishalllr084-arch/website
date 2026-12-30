/**
 * Writing test cases with AI. The app only talks to its own server at /api/ai: the key for Claude stays there,
 * and so does the connection to a local model.
 */
const BASE = `${import.meta.env.VITE_API_URL || '/api'}/ai`;

/** claude, local: { model, text, count } with the most characters and test cases at a time, or null when it is not set up. */
export async function aiStatus() {
  try {
    const res = await fetch(`${BASE}/status`);
    const body = res.ok ? await res.json() : null;
    return { claude: body?.claude || null, local: body?.local || null };
  } catch { return { claude: null, local: null }; } // no server, or a page instead of JSON
}

export const REQUIREMENT_FILES = '.txt,.md,.docx';
export const MAX_REQUIREMENT_MB = 5;

/** The plain text of a requirement file. It is read in the browser. */
export async function readRequirement(file) {
  const type = file.name.split('.').pop().toLowerCase();
  if (!REQUIREMENT_FILES.split(',').includes(`.${type}`)) throw new Error(`${file.name} is not supported. Choose a text, Markdown or Word (.docx) file, or paste the text.`);
  if (file.size > MAX_REQUIREMENT_MB * 1024 * 1024) throw new Error(`${file.name} is larger than ${MAX_REQUIREMENT_MB} MB. Paste only the part to test.`);
  let text;
  if (type === 'docx') {
    const { default: mammoth } = await import('mammoth');
    try { text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value; } catch (e) { throw new Error(`${file.name} could not be read. Open it in Word, save it again as .docx and retry.`, { cause: e }); }
  } else text = await file.text();
  text = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error(`${file.name} has no text.`);
  return text;
}

/** input: see readRequest() in server/generate.js. onCases gets each group as soon as it is written. Resolves to { questions, model }. */
export async function generateCases(input, { signal, onCases, onProgress }) {
  const res = await fetch(`${BASE}/generate-cases`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'X-TestDeck': '1' }, body: JSON.stringify(input) });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error || 'The AI service did not answer.');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) throw new Error('The connection was lost before all test cases were written.');
    rest += decoder.decode(value, { stream: true });
    const lines = rest.split('\n');
    rest = lines.pop();
    for (const line of lines.filter(Boolean)) {
      const event = JSON.parse(line);
      if (event.type === 'cases') onCases(event.cases);
      else if (event.type === 'progress') onProgress(event.written);
      else if (event.type === 'error') throw new Error(event.error);
      else if (event.type === 'done') return event;
    }
  }
}
