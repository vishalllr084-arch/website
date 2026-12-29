# TestDeck: from test case management to one testing platform

This document compares TestDeck with the platform you described, and plans the way there. Phase 1 is built, and version 1.2 added first parts of phases 2, 3 and 5. The rest is a proposal.

## 1. How TestDeck is built

| Part | What it is |
| --- | --- |
| App | React 19, React Router, Zustand, Tailwind 4, Vite. JavaScript |
| Rules | `src/services/`, one file per module. Every change goes through `mutate()`, which saves all parts of a change together |
| Storage | One interface with two versions: the browser (IndexedDB), or the server (`/api`) |
| Server | Express. Before Phase 1 it kept everything in one JSON file, without sign-in or permission checks |

What was good and stays: one place where data changes, one place that decides where data is stored, version history, append-only results, and a set of shared interface components.

What stood in the way of every other module: no sign-in, no permission checks outside the browser, and no database. Automation, database connections and AI keys cannot be added safely without those. That is why they came first.

## 2. What exists and what is required

| Module | Exists | Missing |
| --- | --- | --- |
| A Dashboard | Progress, trends, defects, your own work, open cycles, share of automated tests | Release readiness |
| B Projects | Members, environments, project page, activity | Archiving rules |
| C Requirements | Enhancements as names, with traceability to test cases, results and defects | Requirements as records of their own |
| D Test cases | Editing, bulk changes, templates, shared steps, versions, attachments, search, saved views, import and export, one file per case | Folders, review and approval |
| E Suites and planning | Suites, cycles, assignment, dates | Suite folders, recurring schedules, smoke, sanity and regression as cycle types |
| F Manual execution | Step results, screenshots, comments, all statuses, retest, history | None known |
| G Defects | Workflow, board, duplicates, retest, analytics, reports | Links to outside trackers. Videos only up to 5 MB |
| H Automation Studio | Planning, coverage, Playwright starters, import of results (JUnit XML, Playwright JSON) | Writing and running scripts in TestDeck, Appium |
| I API testing | None | All of it |
| J Database testing | None | All of it |
| K ETL testing | None | All of it |
| L Performance testing | None | All of it |
| M AI assistant | Test cases from a requirement, with Ollama or Claude. Formatting of imports, with Claude | Failure analysis, a setting per project |
| N Test data | A text field on each test case | Data sets, per environment |
| O Reports | 14 reports plus defect and enhancement reports, in Excel, CSV and PDF | Reports for the modules that do not exist yet |
| P Users and roles | **Phase 1:** sign-in, sessions, custom roles, permissions checked on the server, sign-in log. Before: audit log, five fixed roles | Sign-in with a company account |
| Q Releases | A build name on each cycle | Releases, readiness, approval |
| R Notifications and integrations | Notifications in the app | Email, GitHub, GitLab, Jira, CI/CD |

## 3. What is reused

- **Interface**: `components/common/` has the table, page header, tabs, forms, dialogs, attachments, comments, status and export menu. `components/reports/Charts.jsx` has the charts. New modules use these.
- **Logic**: `mutate()`, the hooks in `hooks/useApp.js`, validation, PDF and Excel export, and the import steps.
- **Patterns**: runs with a history suit automation, API and performance results too. The defect form can be opened from any failed result.

## 4. Recommended architecture

```
Browser (React)
   │  /api, session cookie
Server (Express, TypeScript)
   ├─ access.ts     who may change what
   ├─ store.ts      saves in one transaction
   ├─ PostgreSQL    built in, or your own server
   └─ job queue ──► Workers: Playwright, k6, Appium, SQL checks, AI   (from Phase 3)
```

Your specification names some tools that are not used, because it also asks to keep what works and not to add duplicate frameworks:

| You named | Used | Why |
| --- | --- | --- |
| PostgreSQL | PostgreSQL | As asked. It is built into TestDeck, because this computer has no PostgreSQL. `DATABASE_URL` switches to a real server |
| NestJS | Express 5 | Already in use. NestJS would mean rewriting the server without a new feature |
| Prisma | SQL migrations and parameterized queries | Small enough to do without. It can be added on the same tables |
| TypeScript | Strict on the new server code | The app is moved over one module at a time, when a module is changed anyway |
| Redis | Not yet | Nothing needs a queue before Phase 3. PostgreSQL can hold the first one |
| Docker | Not yet | Belongs to deployment, Phase 7 |
| WebSocket | A check every 8 seconds | Enough for changes by other people. Live test output in Phase 3 needs a stream |

## 5. Database

`server/migrations/001_foundation.sql` creates 25 tables, counting the list of migrations.

| Group | Tables |
| --- | --- |
| People | `users`, `roles`, `credentials`, `sessions`, `security_events` |
| Planning | `projects`, `suites`, `test_cases`, `test_case_steps`, `test_case_versions`, `shared_steps`, `templates` |
| Execution | `test_cycles`, `test_runs`, `test_results` |
| Defects | `defects`, `defect_history` |
| Around them | `comments`, `notifications`, `activity`, `imports`, `import_mappings` |
| Internal | `app_meta`, `app_state`, `schema_migrations` |

- A record is stored complete in a `data` column. Links and filters, such as `project_id` and `status`, are columns the database derives from it, with foreign keys and indexes. The two cannot disagree.
- Test cases, results and defect history are separate. Results and history can only be added to. Not even an admin can change one, except the text of an actual result, which is marked as edited.
- Attachments are still inside the records. They move to file storage in Phase 3, before videos and traces arrive.
- Later phases add `requirements`, `releases`, `automation_*`, `api_*`, `db_connections`, `test_data_*`, `jobs`, `ai_requests`.

## 6. API

All requests go to `/api` and need a session cookie. Changes also need the header `X-TestDeck: 1`.

| Request | Purpose | Who |
| --- | --- | --- |
| `GET /session`, `POST /session`, `DELETE /session` | Who am I, sign in, sign out | Everyone |
| `POST /setup` | First account, with the setup code | First start only |
| `POST /password` | Change your password | Signed in |
| `GET /sessions`, `DELETE /sessions` | Your devices, sign out the others | Signed in |
| `GET /accounts`, `POST /accounts/:id/password` | Who can sign in, temporary password | Manages users |
| `GET /security-events` | Sign-in log | Manages users |
| `GET /data`, `GET /change` | Everything you may see, and whether it changed | Signed in |
| `POST /batch` | Save several changes, all or none | By role |
| `GET`, `POST /:collection` and `GET`, `PUT`, `DELETE /:collection/:id` | One record. `If-Match` protects against overwriting | By role |
| `GET /backup`, `PUT /backup`, `POST /reset` | Backup, restore, delete all data | Admin |
| `GET /ai/status`, `POST /ai/generate-cases`, `POST /ai/format-cases` | Which AI is available, writing test cases, formatting imports | Edits test cases |
| `GET /health` | Is the server running | Everyone |

Errors have a message for people and a code for programs: `{ "error": "...", "code": "conflict" }`.

## 7. Phases

| Phase | Content | Needs |
| --- | --- | --- |
| **1 Foundation (done)** | Sign-in, roles, PostgreSQL, permissions on the server, moving data from the browser | |
| **2 Planning and releases** | Requirements, traceability matrix, folders, review and approval, cycle types and schedules, releases with readiness | |
| **3 Automation Studio, web** | Playwright scripts, runs in the background with live output, screenshots, video and trace, link to test cases, file storage | About 1 GB for the browsers |
| **4 API and database testing** | Collections, checks, environments with encrypted secrets, read-only SQL checks, source-to-target comparison | |
| **5 AI assistant** | Claude and Ollama behind one provider manager, generation and review, failure analysis. Each project decides whether data may leave this computer | An API key for Claude. Ollama is installed |
| **6 Mobile, performance, ETL, test data** | Appium, k6, ETL checks, data sets | Android tools, k6. iOS needs a Mac |
| **7 Integrations and deployment** | Email, GitHub, GitLab, Jira, CI/CD, HTTPS hosting, Docker | Accounts and a server |

## 8. Tasks

**Phase 1, done**

1. Database, migrations, built-in and external PostgreSQL
2. Passwords, sessions, setup, temporary passwords, sign-in log
3. Permission checks on the server for every type of record
4. Protection against overwriting changes by someone else
5. Sign-in, setup and password pages, custom roles
6. Copying the data from the browser or a backup
7. Tests on both databases, and all existing tests of the app

**Version 1.2, done**

1. Test cases written by AI from a requirement, reviewed before they are saved
2. Automation: planning, Playwright starters, import of results into the history
3. Defects as full pages, forms as dialogs instead of side panels
4. Dashboard with your own work and open cycles
5. Traceability and automation reports, saved views, filter chips, wider search, keyboard shortcuts

**Version 1.3, done**

1. One design for all pages: navy frame, page headers with an icon, the same search and filter bar everywhere
2. Dashboard that opens with the pass percentage, the test map and the totals together
3. Generate and Import use the full width, with the settings next to the text or file

**Phase 2, proposed order**

1. Requirements: list, page, attachments, link to test cases
2. Traceability matrix and its report
3. Folders for suites and test cases
4. Review and approval of test cases
5. Cycle types and schedules
6. Releases: builds, readiness, approval, history
7. Dashboard: requirement coverage and release readiness

## How existing work is protected

- `npm run dev` works as before, with the data in the browser. Sign-in and the database start only with `npm start`.
- Moving data copies it. The original stays in the browser.
- A copy of the code from before Phase 1 is in `TestDeck-before-phase-1.zip`, next to the project folder.
- Every phase ends with all earlier tests, and adds its own.
