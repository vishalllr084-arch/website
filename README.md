# TestDeck: test case management system

React and Tailwind CSS, with an Express server in TypeScript and PostgreSQL. `docs/PLAN.md` compares it with the full testing platform and plans the next phases.

## Run it

You need Node.js 22.18 or newer.

```
npm install
npm start
```

The window shows a link for the first start. Open it, choose what to begin with, and create your account. After that, TestDeck is at http://localhost:5173 and asks people to sign in.

There are two ways to run TestDeck:

| Command | Sign-in | Where the data is |
| --- | --- | --- |
| `npm start` | Yes | In a PostgreSQL database, shared by everyone who signs in |
| `npm run dev` | No password. To change to another user, log out in the menu at the top right and choose one on the login page | In this browser only |

Both use the same address, so only one can run at a time. Stop it with Ctrl+C.

| Other commands | What it does |
| --- | --- |
| `npm test` | Tests the server: sign-in, permissions, saving, backup |
| `npm run typecheck` | Checks the types of the server code |
| `npm run server` | Starts only the server, on port 4000 |
| `npm run build` | Creates the production files in `dist/` |
| `npm run preview` | Serves the production build locally |

### Move your data from the browser

Run `npm start` on the same computer and open the link in the same browser. The setup page finds the data and shows how many projects and test cases there are. It is copied: the original stays in the browser, and `npm run dev` still shows it. Later changes are not kept in step between the two.

A backup file from Settings, Data works too.

### Accounts and roles

- **Give someone access**: add them under User Management, then pass on the temporary password that is shown. It works for 7 days, and they choose their own password when they first sign in. People you had before also need one: select the key in their row.
- **Forgotten password**: any person who manages users can give a new temporary one. TestDeck sends no email.
- **Roles**: User Management, Roles and permissions. Add role has starting points for Manual Tester, Automation Tester, Developer and Project Manager. Nobody can give out a role that may do more than their own.
- **Close an account**: set it to Inactive. The person is signed out at once and their history stays.
- **Sign-in log**: a tab in User Management, with failed attempts.
- After 5 wrong passwords an account is locked for 30 seconds, then longer each time, up to 15 minutes. A session ends after a day without use, and after 14 days at most.

### The database

Without any setting, TestDeck uses the PostgreSQL built into it. The files are in `%LOCALAPPDATA%\TestDeck\database`, outside this folder on purpose: OneDrive can damage a database while it syncs. That also means nothing backs them up, so download a backup now and then under Settings, Data.

To use a PostgreSQL server, copy `.env.example` to `.env` and set `DATABASE_URL`. The tables are created at the first start. Move the data over with a backup.

### Before other computers use it

- **It listens on this computer only.** For a team, run it on a server behind HTTPS and set `COOKIE_SECURE=on`. Over plain HTTP, passwords can be read on the network. Hosting is planned for Phase 7 in `docs/PLAN.md`.
- **Attachments are stored inside the records**, up to 5 MB each. File storage is planned for Phase 3.
- **Every page loads all records at start.** That is comfortable for thousands of test cases.

## Where things are

```
src/
  main.jsx, App.jsx, index.css   Start-up, theme colors, light and dark mode
  routes/router.jsx              Every page address
  pages/                         One folder per sidebar item
  components/
    common/                      Buttons, fields, table, modal, drawer, status, attachments, comments
    layout/                      Sidebar, top bar, global search
    dashboard/ projects/ testsuites/ testcases/ generate/ import/ execution/ defects/ reports/ users/
  context/
    dataStore.js                 All records, and mutate(), the only way to change them
    sessionStore.js              Signing in and out, passwords
    uiStore.js                   Theme, project filter, messages
  hooks/useApp.js                Permissions, project access, forms, URL filters
  services/                      Business rules, one file per module
    api/                         mockAdapter (browser) and httpAdapter (REST), same interface
    importExport.js              Excel, CSV and PDF export
    pdf.js                       Layout shared by the enhancement and defect reports
    import/                      Reading files, matching columns, checking and saving imports
    reports.js                   The reports on the Test Reports page
    ai.js                        Asks the server to write test cases, and reads requirement files
    automation/                  Reading result files, and writing Playwright starters
  utils/                         Constants, dates, metrics, validation
  data/                          What a new installation starts with, and the one-time removal of old sample records
server/
  index.ts, app.ts, config.ts    Start-up, routes, settings
  access.ts                      Who may change what, for every type of record
  store.ts, schema.ts            Reading and saving, and where each record is stored
  db.ts, migrations/             PostgreSQL, built in or external, and its tables
  authRoutes.ts, sessions.ts, passwords.ts
  validate.ts, importData.ts     Checking requests, backups and browser data
  ai.js, generate.js             Optional AI: formatting imports, writing test cases
  aiOnly.ts                      The same AI requests for `npm run dev`
  tests/
scripts/start.mjs                npm start
```

### How a change is saved

A page calls a function in `services/`, for example `saveCase()`. That function uses `mutate(permission, build)`, which checks the role, collects every change (the record, its version, notifications, the audit log), and saves them together. If saving fails, nothing changes on screen.

With the server, the same change is checked again there by `server/access.ts`. It is refused if the role does not allow it, if the project belongs to others, if it alters a recorded result, or if someone else saved the record in the meantime.

### Keep pages looking the same

Colors are variables at the top of `src/index.css`, with one set for light mode and one for dark mode. Change them there, not in a page.

- `PageHeader` in `components/common/Page.jsx` starts every page. It takes the icon from `components/layout/navigation.js`.
- `Panel` is the white card. `<Panel deck>` is only for the progress of a project, suite, enhancement or cycle. It is white too, and navy in dark mode.
- `Toolbar` holds the search and filters above a table. Give the search field the class `SEARCH`.
- `StatStrip` shows a row of figures, and `StatusSummary` shows the results of a set of tests.

### Add a type of record

1. Add it to `COLLECTIONS` in `src/utils/constants.js`, and raise `DB_VERSION` in `mockAdapter.js`.
2. Add a table in a new file in `server/migrations/`, and an entry in `server/schema.ts`.
3. Add a rule in `server/access.ts` and a check in `server/validate.ts`. Without a rule, nobody can save it.

### REST API

`docs/PLAN.md` lists every request. Changes need the session cookie and the header `X-TestDeck: 1`.

## Enhancements

An enhancement is a name on a test case. The Enhancements page groups test cases by it and shows, for each one, how many are executed, passed, failed or blocked, and its open defects.

- **When you import a file**, fill in Enhancement under Import into. It applies to every test case in the file. A column named Enhancement works too.
- **For test cases you already have**, open the enhancement and use Assign test cases, or select them on the Test Cases page and use Bulk update.
- **To run the tests**, open the enhancement and select Run tests. This creates a test cycle and opens the first test. Continue testing goes back to the next test without a result.
- **To change a status directly**, select it wherever test cases are listed, or on the test case itself, and choose the new one. The result is saved in the newest open test cycle that has the test case. If there is none, it is saved in a cycle named Direct results, which is created when it is first needed.
- **To change several at once**, select the test cases and choose Change status. Every result is saved in the history, as if you changed them one by one.
- **For sign-off**, open the enhancement and choose Export, Test report. The PDF has the progress, failed tests, open defects, every test case and room for signatures.
- **To report a defect from a test**, select its status and choose Report defect. The defect is linked to the test case, and the test is marked as Fail unless it has already failed or is blocked.
- **To fill in or correct actual results**, open the test case, or the test in its cycle, and select Fill actual results or Edit actual results. The test does not have to run again.
- An enhancement exists as long as a test case has it. Capital letters make no difference.

## Run a test

Open a test cycle and select a test. Mark each step, or only the overall result. On a keyboard, P, F, B and S choose Pass, Fail, Blocked and Skipped, and Ctrl+Enter saves and opens the next test. The letters do nothing while you type in a field.

## Find test cases

Search and filters are kept in the address. Each filter shows as a chip that you can remove. **Views** saves the filters you use often, for you in this browser.

## Automation

The Automation page shows which test cases a script runs, which are planned, and which stay manual.

- **Plan**: choose the automation of a test case in the list, on its page, or for several at once. Good candidates lists tests that run often, are important, or are regression, smoke or API tests.
- **Script starters**: downloads a Playwright project with one unfinished test per test case. Its steps are comments to fill in. The tests are marked as not finished, so none of them can pass by accident.
- **Import results**: choose the JUnit XML file of your test tool (Playwright, Cypress, Selenium, pytest, Newman and most others write one) or the JSON of Playwright. Results are added to the history of the test cases, and earlier results stay.
- **How a test finds its test case**: by the ID in its name, such as `TC-101 A wrong password shows a message`, then by a name you linked before, then by exactly the same name. For the rest you choose.

TestDeck does not run scripts itself. That is planned for Phase 3 in `docs/PLAN.md`.

## Defects

- **Open one**: a defect has its own page with its details, test results, comments and activity.
- **Status**: select the status of a defect, or drag its card on the board. Only the next steps of the workflow are offered: New, Open, In Progress, Fixed, Retest, then Closed. A defect can be rejected or reopened on the way, with a reason.
- **Assign**: select the person in the list, on the card or on the defect. Select several defects to assign them, or change their status, together.
- **Retest**: when a defect moves to Retest, its linked test case can go back in the queue too. Once that test has run, the defect shows whether it passed and offers to close or reopen it. Nothing is closed automatically.
- **Quick views and filters**: the numbers at the top of the page are also filters. Filters are kept in the address, so a view can be shared as a link.
- **Duplicates**: while you type a title, defects with a similar title are listed. A rejected duplicate links to the original.
- **Analytics** is a tab on the Defects page and follows the same filters. Time to close runs from reported to closed. Fixes reopened is the share of defects marked Fixed in the period that were reopened afterwards.
- **Reports**: Export on the Defects page gives a defect report as PDF, or the list as Excel, CSV or PDF. Test Reports has defects by module, workload and age, and traceability from each enhancement to its test cases and defects.

## Export test cases

- **One test case**: select the download button in its row, or Download on its page. You get an Excel file named after the test case.
- **Several test cases**: use Export on the Test Cases page. It exports the selected test cases, or everything that matches the filters. Excel and CSV put them in one file. Separate folders gives a ZIP file with one folder per test case, each with its own Excel file.

Excel and CSV files have the same columns: Summary, Precondition, Step, Test Data and Expected Result. There is one row per step. In Excel, the details of a test case are merged over its steps.

The files can be imported again. They have no IDs, so test cases are found by name. Other fields, such as module, priority and status, are not exported.

## Import test cases

Select Import Test Cases in the sidebar, or use the button on the Test Cases page. The import opens as a full page. You need a project first. It reads Excel (`.xlsx`, `.xls`), CSV, JSON and Word (`.docx`) files up to 20 MB and 20,000 rows. Column names do not matter: the import matches the ones it recognizes, and you choose the rest. Nothing is saved until you confirm the import.

- **Layouts**: one row per test case with numbered steps in a cell, one row per step, or steps nested in JSON. The page shows sample files and downloads them, each with its own test cases. One has the same columns as the test case export.
- **Existing test cases** are found by ID, then by the ID in the original file, then by name. You choose whether to update them, skip them, or import copies.
- **New modules** in the file are added to Settings when you confirm the import, if your role may change settings. The Validate step lets you turn this off.
- **Columns with no matching field** can be ignored or kept as additional fields on the test case.
- **Saved mappings** are reused when a file has the same columns.
- **Import history** is a tab on the Test Cases page, with the error report of each import.

The steps are separate services in `src/services/import/`: `parseFile.js` reads files, `mapping.js` matches columns, `normalize.js` builds records, `check.js` validates them and `commit.js` saves them.

Excel files are read by SheetJS 0.18.5, the newest version on npm. It has known security problems with files made to attack it, so it runs in a separate worker that is closed after each file. SheetJS publishes fixed versions only on its own site, https://cdn.sheetjs.com.

### AI formatting (optional)

With Claude (see AI features), AI can split steps, tidy names and suggest improvements. Expected results it makes up are removed and the record is marked for checking. It runs only when someone ticks the box, and it then sends the text of those test cases to Anthropic.

## AI features

**Generate Test Cases** writes test cases from a requirement: typed text, or a text, Markdown or Word file. It lists them for review, marks ones you may have already, and saves only what you select. AI can be wrong, so read them. What it had to assume is written in the description. There are two ways, and both work with `npm start` and `npm run dev`.

### On your computer, with Ollama

Nothing is sent to the internet. Install Ollama from https://ollama.com, download a model, and TestDeck finds it:

```
ollama pull qwen3.5:4b
```

Without a graphics card, expect a minute or more for each test case. With several models installed, choose one with `AI_LOCAL_MODEL` in `.env`.

### With Claude

Faster and more thorough. When someone chooses Claude and agrees, this is sent to Anthropic: the requirement, the module and enhancement names, and the names of up to 100 test cases of the module. Usage is billed to your Anthropic account. Sign in on the computer that runs TestDeck, then start TestDeck again:

```
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

With `ant auth login`, also set `AI_FORMATTING=on` in `.env`. The default model is `claude-opus-5-6`, which needs 30-day data retention on your Anthropic account. Set `AI_MODEL` to use another one. If the model declines a request, Anthropic answers it with another Claude model.

## Backup and restore

Open Settings, Data. Download backup saves everything in one JSON file. Restore backup checks the file, shows what it contains, and replaces all data after you confirm. It downloads a copy of the current data first. Only roles that may change settings can do this, and with `npm start` only admins. Passwords are not in a backup. After a restore, people keep their password if their email address is in it. Backups hold names, email addresses and attachments, so keep them somewhere private.

## Terms

- **Pass percentage**: passed tests divided by executed tests (pass, fail or blocked).
- **Not Executed, In Progress and Retest**: the test still has to be run, so it does not count as executed. Earlier results stay in its history.
- **Skipped**: left out on purpose, with a reason. It does not count as executed and is not waiting to be run.
- **Coverage**: test cases executed at least once, divided by all test cases in the module.
