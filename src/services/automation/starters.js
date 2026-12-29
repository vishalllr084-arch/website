import { downloadBlob } from '../../utils/files';
import { groupBy } from '../../utils/metrics';

/**
 * A Playwright project with one test per test case: its ID in the name, its steps in order, and nothing that pretends to pass.
 * Every test is marked "fixme" until someone writes the code for its steps.
 */

// A line break inside a comment would turn the rest of the text into code.
const oneLine = (text) => String(text || '').replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
const comment = (label, text, indent) => (oneLine(text) ? `${indent}// ${label}: ${oneLine(text)}\n` : '');
const quote = (text) => `'${oneLine(text).replace(/\\/g, '\\\\').replace(/'/g, '\\\'')}'`;
const fileName = (text) => oneLine(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'tests';

const testOf = (c) => `test.fixme(${quote(`${c.id} ${c.name}`)}, async ({ page }) => {
${comment('Preconditions', c.preconditions, '  ')}${comment('Test data', c.testData, '  ')}${c.steps.map((s, i) => `  await test.step(${quote(`${i + 1}. ${s.action}`)}, async () => {
${comment('Expected', s.expected, '    ')}    // TODO: do the step with page, then check the result with expect(...)
  });
`).join('')}});
`;

export const scriptFor = (cases) => `import { expect, test } from '@playwright/test';

// Remove ".fixme" from a test when its steps are written. Keep the ID in its name: TestDeck finds the test case by it.

${cases.map(testOf).join('\n')}`;

const CONFIG = `import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  // results.xml is the file to import in TestDeck.
  reporter: [['list'], ['junit', { outputFile: 'results.xml' }]],
  use: { baseURL: process.env.BASE_URL, trace: 'on-first-retry', screenshot: 'only-on-failure' },
});
`;
const PACKAGE = `${JSON.stringify({ name: 'automated-tests', private: true, type: 'module', scripts: { test: 'playwright test' }, devDependencies: { '@playwright/test': '^1.50.0' } }, null, 2)}\n`;
const README = `# Automated tests

These files came from TestDeck. Each test has the steps of one test case. The code for the steps is yours to write.

1. Install Node.js, then run \`npm install\` and \`npx playwright install\` in this folder.
2. Open a file in \`tests\`, write the code of a test and change \`test.fixme\` to \`test\`.
3. Set \`BASE_URL\` to the address of the app you test, and run \`npm test\`.
4. In TestDeck, open Automation, choose Import results and select \`results.xml\`.
`;

export async function downloadStarters(cases) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const used = new Set();
  groupBy(cases, (c) => c.module || 'Tests').forEach((list, module) => {
    let name = fileName(module);
    for (let i = 2; used.has(name); i += 1) name = `${fileName(module)}-${i}`;
    used.add(name);
    zip.file(`tests/${name}.spec.js`, scriptFor(list));
  });
  zip.file('playwright.config.js', CONFIG);
  zip.file('package.json', PACKAGE);
  zip.file('README.md', README);
  downloadBlob(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), 'playwright-tests.zip');
}
