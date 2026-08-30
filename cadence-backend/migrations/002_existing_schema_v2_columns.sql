-- Additive upgrade for databases created by the previous schema.sql startup path.
ALTER TABLE users ADD COLUMN IF NOT EXISTS hours_per_day NUMERIC(5,2) NOT NULL DEFAULT 8;
ALTER TABLE users ADD COLUMN IF NOT EXISTS working_days SMALLINT[] NOT NULL DEFAULT ARRAY[1,2,3,4,5];
ALTER TABLE users ADD COLUMN IF NOT EXISTS rounding_minutes INTEGER NOT NULL DEFAULT 15;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES categories(id) ON DELETE RESTRICT;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS jira_issue_key TEXT;

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_status_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_status_check
  CHECK (status IN ('pending','in_progress','blocked','on_hold','in_review','done','cancelled'));

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_source_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_source_check
  CHECK (source IN ('voice','text','manual','jira'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_user_jira_key
  ON tasks(user_id, jira_issue_key) WHERE jira_issue_key IS NOT NULL;
