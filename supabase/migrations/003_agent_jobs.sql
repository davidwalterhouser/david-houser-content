-- Agent jobs queue — local computer-use agent polls this table for work
CREATE TABLE IF NOT EXISTS agent_jobs (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  type         TEXT        NOT NULL DEFAULT 'descript_edit',
  post_id      UUID        REFERENCES posts(id) ON DELETE SET NULL,
  edit_id      UUID        REFERENCES edits(id) ON DELETE SET NULL,
  status       TEXT        NOT NULL DEFAULT 'queued',
  instructions JSONB       NOT NULL DEFAULT '{}',
  progress     TEXT,
  result       TEXT,
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE agent_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read/write agent_jobs"
  ON agent_jobs FOR ALL USING (true) WITH CHECK (true);

-- Realtime so web app gets live status updates
ALTER PUBLICATION supabase_realtime ADD TABLE agent_jobs;
