-- Phase 1: every TestDeck record in relational tables.
--
-- Each table keeps the complete record in "data". The columns that link or filter records are
-- generated from it by the database, so they can never disagree with the record.
-- Links are checked when a transaction ends, because one save can create a record and its parent.
-- Steps, results and defect history are lists inside a record in the app. They have tables of their own here.

CREATE TABLE app_state (
  id integer PRIMARY KEY CHECK (id = 1),
  change integer NOT NULL DEFAULT 0, -- goes up with every save; records store the number of their last save in "rev"
  set_up_at timestamptz
);
INSERT INTO app_state (id) VALUES (1);

CREATE TABLE app_meta (id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL);

CREATE TABLE roles (id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL);

CREATE TABLE users (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  email text GENERATED ALWAYS AS (lower(data->>'email')) STORED NOT NULL UNIQUE,
  role text GENERATED ALWAYS AS (data->>'role') STORED NOT NULL REFERENCES roles (id) DEFERRABLE INITIALLY DEFERRED,
  status text GENERATED ALWAYS AS (data->>'status') STORED NOT NULL
);
CREATE INDEX users_role ON users (role);

CREATE TABLE projects (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  lead_id text GENERATED ALWAYS AS (NULLIF(data->>'leadId', '')) STORED NOT NULL REFERENCES users (id) DEFERRABLE INITIALLY DEFERRED,
  status text GENERATED ALWAYS AS (data->>'status') STORED
);

CREATE TABLE suites (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  project_id text GENERATED ALWAYS AS (data->>'projectId') STORED NOT NULL REFERENCES projects (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  owner_id text GENERATED ALWAYS AS (NULLIF(data->>'ownerId', '')) STORED REFERENCES users (id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX suites_project ON suites (project_id);

CREATE TABLE test_cases (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  project_id text GENERATED ALWAYS AS (data->>'projectId') STORED NOT NULL REFERENCES projects (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  suite_id text GENERATED ALWAYS AS (NULLIF(data->>'suiteId', '')) STORED REFERENCES suites (id) DEFERRABLE INITIALLY DEFERRED,
  assigned_to text GENERATED ALWAYS AS (NULLIF(data->>'assignedTo', '')) STORED REFERENCES users (id) DEFERRABLE INITIALLY DEFERRED,
  module text GENERATED ALWAYS AS (data->>'module') STORED,
  status text GENERATED ALWAYS AS (data->>'status') STORED
);
CREATE INDEX test_cases_project ON test_cases (project_id, status);
CREATE INDEX test_cases_suite ON test_cases (suite_id);
CREATE INDEX test_cases_assigned ON test_cases (assigned_to);

CREATE TABLE test_case_steps (
  parent_id text NOT NULL REFERENCES test_cases (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  position integer NOT NULL, data json NOT NULL,
  PRIMARY KEY (parent_id, position)
);

CREATE TABLE test_case_versions (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  case_id text GENERATED ALWAYS AS (data->>'caseId') STORED NOT NULL REFERENCES test_cases (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX test_case_versions_case ON test_case_versions (case_id);

CREATE TABLE test_cycles (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  project_id text GENERATED ALWAYS AS (data->>'projectId') STORED NOT NULL REFERENCES projects (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  status text GENERATED ALWAYS AS (data->>'status') STORED
);
CREATE INDEX test_cycles_project ON test_cycles (project_id, status);

CREATE TABLE test_runs (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  project_id text GENERATED ALWAYS AS (data->>'projectId') STORED NOT NULL REFERENCES projects (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  cycle_id text GENERATED ALWAYS AS (data->>'cycleId') STORED NOT NULL REFERENCES test_cycles (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  case_id text GENERATED ALWAYS AS (data->>'caseId') STORED NOT NULL REFERENCES test_cases (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  assigned_to text GENERATED ALWAYS AS (NULLIF(data->>'assignedTo', '')) STORED REFERENCES users (id) DEFERRABLE INITIALLY DEFERRED,
  status text GENERATED ALWAYS AS (data->>'status') STORED
);
CREATE INDEX test_runs_project ON test_runs (project_id);
CREATE INDEX test_runs_cycle ON test_runs (cycle_id, status);
CREATE INDEX test_runs_case ON test_runs (case_id);
CREATE INDEX test_runs_assigned ON test_runs (assigned_to);

-- Every result ever recorded. The server only adds to it.
CREATE TABLE test_results (
  parent_id text NOT NULL REFERENCES test_runs (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  position integer NOT NULL, data json NOT NULL,
  status text GENERATED ALWAYS AS (data->>'status') STORED,
  executed_by text GENERATED ALWAYS AS (data->>'by') STORED,
  executed_at text GENERATED ALWAYS AS (data->>'at') STORED,
  PRIMARY KEY (parent_id, position)
);
CREATE INDEX test_results_when ON test_results (executed_at);

CREATE TABLE defects (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  project_id text GENERATED ALWAYS AS (data->>'projectId') STORED NOT NULL REFERENCES projects (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  case_id text GENERATED ALWAYS AS (NULLIF(data->>'caseId', '')) STORED REFERENCES test_cases (id) DEFERRABLE INITIALLY DEFERRED,
  run_id text GENERATED ALWAYS AS (NULLIF(data->>'runId', '')) STORED REFERENCES test_runs (id) DEFERRABLE INITIALLY DEFERRED,
  duplicate_of text GENERATED ALWAYS AS (NULLIF(data->>'duplicateOf', '')) STORED REFERENCES defects (id) DEFERRABLE INITIALLY DEFERRED,
  assigned_to text GENERATED ALWAYS AS (NULLIF(data->>'assignedTo', '')) STORED REFERENCES users (id) DEFERRABLE INITIALLY DEFERRED,
  severity text GENERATED ALWAYS AS (data->>'severity') STORED,
  status text GENERATED ALWAYS AS (data->>'status') STORED
);
CREATE INDEX defects_project ON defects (project_id, status);
CREATE INDEX defects_case ON defects (case_id);
CREATE INDEX defects_run ON defects (run_id);
CREATE INDEX defects_duplicate ON defects (duplicate_of);
CREATE INDEX defects_assigned ON defects (assigned_to);

CREATE TABLE defect_history (
  parent_id text NOT NULL REFERENCES defects (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  position integer NOT NULL, data json NOT NULL,
  status text GENERATED ALWAYS AS (data->>'status') STORED,
  changed_at text GENERATED ALWAYS AS (data->>'at') STORED,
  PRIMARY KEY (parent_id, position)
);

-- entity_id is a test case or a defect, so it cannot have a foreign key.
CREATE TABLE comments (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  entity_id text GENERATED ALWAYS AS (data->>'entityId') STORED NOT NULL,
  user_id text GENERATED ALWAYS AS (data->>'userId') STORED NOT NULL REFERENCES users (id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX comments_entity ON comments (entity_id);

CREATE TABLE shared_steps (id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL);
CREATE TABLE templates (id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL);

CREATE TABLE notifications (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  user_id text GENERATED ALWAYS AS (data->>'userId') STORED NOT NULL REFERENCES users (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX notifications_user ON notifications (user_id);

-- The audit log outlives the records it describes, so it has no foreign keys.
CREATE TABLE activity (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  project_id text GENERATED ALWAYS AS (data->>'projectId') STORED,
  at text GENERATED ALWAYS AS (data->>'at') STORED
);
CREATE INDEX activity_project ON activity (project_id, at);

CREATE TABLE imports (
  id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL,
  project_id text GENERATED ALWAYS AS (data->>'projectId') STORED NOT NULL REFERENCES projects (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX imports_project ON imports (project_id);

CREATE TABLE import_mappings (id text PRIMARY KEY, data json NOT NULL, rev integer NOT NULL);

-- Sign-in. Kept apart from users, so no list of users can ever contain a password hash.
CREATE TABLE credentials (
  user_id text PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  must_change boolean NOT NULL DEFAULT false,
  expires_at timestamptz, -- temporary passwords only
  failed_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY, -- the token itself exists only in the person's cookie
  id text NOT NULL UNIQUE,
  user_id text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  user_agent text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE security_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  type text NOT NULL,
  user_id text,
  by_user_id text,
  email text NOT NULL DEFAULT '',
  user_agent text NOT NULL DEFAULT ''
);
CREATE INDEX security_events_at ON security_events (at);
