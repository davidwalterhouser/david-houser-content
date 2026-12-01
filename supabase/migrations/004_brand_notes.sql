-- Brand notes table for ContentCoach / BrandNotes panel
CREATE TABLE IF NOT EXISTS brand_notes (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  text        TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT 'general',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE brand_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read/write brand_notes" ON brand_notes FOR ALL USING (true) WITH CHECK (true);
