/**
 * Reads the results of automated tests: JUnit XML, which nearly every test tool can write, and the JSON of Playwright.
 * Both become { tool, tests: [{ name, group, status, seconds, message }] }. status: Pass | Fail | Skipped
 */
export const RESULT_FILES = '.xml,.json';
const MAX_MB = 20;
const MAX_TESTS = 20_000;
const MAX_MESSAGE = 1500;

/* eslint-disable no-control-regex */
// The colors that tools print in a terminal. Some tools write them without the control character in front.
const COLORS = /\u001b\[[0-9;?]*[ -/]*[@-~]|\[\d{1,3}(?:;\d{1,3})*m/g;
// Not allowed in XML, but some tools write them anyway.
const CONTROLS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]|&#(?:x1b|27);/gi;
/* eslint-enable no-control-regex */
const tidy = (text) => String(text || '').replace(COLORS, '').replace(/\r\n?/g, '\n').trim().slice(0, MAX_MESSAGE);

/* ---------- JUnit XML ---------- */

function readJUnit(text, fileName) {
  // Parsed as an inert document: nothing in it loads or runs.
  const doc = new DOMParser().parseFromString(text.replace(CONTROLS, ''), 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error(`${fileName} is not a complete XML file. Run the tests again to write a new one.`);
  const cases = [...doc.getElementsByTagName('testcase')];
  if (!cases.length && !doc.querySelector('testsuite, testsuites')) throw new Error(`${fileName} is not a JUnit result file.`);
  const child = (el, name) => [...el.children].find((c) => c.tagName === name);
  const tests = cases.map((el) => {
    const bad = child(el, 'failure') || child(el, 'error');
    const seconds = Number(String(el.getAttribute('time') || '').replace(/,/g, ''));
    // The first line says what went wrong. The text below repeats it with details.
    const short = bad?.getAttribute('message') || '';
    const long = bad?.textContent || '';
    return {
      name: el.getAttribute('name') || 'No name', group: el.getAttribute('classname') || el.closest('testsuite')?.getAttribute('name') || '',
      status: bad ? 'Fail' : child(el, 'skipped') ? 'Skipped' : 'Pass', seconds: Number.isFinite(seconds) ? seconds : 0,
      message: tidy(long.includes(short) ? long : `${short}\n${long}`),
    };
  });
  return { tool: 'JUnit', tests };
}

/* ---------- Playwright JSON ---------- */

function readPlaywright(json, fileName) {
  if (!Array.isArray(json?.suites) || !json.config) throw new Error(`${fileName} is not a result file of Playwright. For other tools, choose their JUnit XML file.`);
  const tests = [];
  const visit = (suite, groups) => {
    (suite.specs || []).forEach((spec) => (spec.tests || []).forEach((t) => {
      const last = t.results?.at(-1);
      const errors = (t.results || []).flatMap((r) => r.errors || (r.error ? [r.error] : []));
      // "expected" also covers a test that was meant to fail and did. "flaky" passed on a later try.
      const status = { expected: 'Pass', flaky: 'Pass', skipped: 'Skipped' }[t.status] || 'Fail';
      tests.push({
        name: spec.title || 'No name', group: [...groups, t.projectName].filter(Boolean).join(' > '), status, seconds: (t.results || []).reduce((sum, r) => sum + (r.duration || 0), 0) / 1000,
        message: status === 'Fail' ? tidy(errors.map((e) => e.message || e.value).filter(Boolean).at(-1) || `Ended as ${last?.status || 'failed'}.`) : '',
      });
    }));
    (suite.suites || []).forEach((s) => visit(s, [...groups, s.title]));
  };
  json.suites.forEach((s) => visit(s, [s.title]));
  return { tool: 'Playwright', tests };
}

export async function readResults(file) {
  if (!/\.(xml|json)$/i.test(file.name)) throw new Error(`${file.name} is not supported. Choose a JUnit XML file or the JSON of Playwright.`);
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`${file.name} is larger than ${MAX_MB} MB. Leave attachments out of the report, or split it.`);
  const text = (await file.text()).replace(/^\ufeff/, '');
  if (!text.trim()) throw new Error(`${file.name} is empty.`);
  let result;
  if (/\.xml$/i.test(file.name)) result = readJUnit(text, file.name);
  else {
    let json;
    try { json = JSON.parse(text); } catch (e) { throw new Error(`${file.name} is not a complete JSON file. Run the tests again to write a new one.`, { cause: e }); }
    result = readPlaywright(json, file.name);
  }
  if (!result.tests.length) throw new Error(`${file.name} has no test results in it.`);
  if (result.tests.length > MAX_TESTS) throw new Error(`${file.name} has more than ${MAX_TESTS.toLocaleString()} tests. Split it into smaller files.`);
  return result;
}
