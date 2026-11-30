-- Review Screen columns
-- Add footage/video URL fields to posts
ALTER TABLE posts ADD COLUMN IF NOT EXISTS footage_url TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS video_url   TEXT;

-- Link edits to posts (previously only linked to ideas)
ALTER TABLE edits ADD COLUMN IF NOT EXISTS post_id UUID REFERENCES posts(id) ON DELETE CASCADE;

-- review_notes should already exist from 001; ensure resolved column is present
ALTER TABLE review_notes ADD COLUMN IF NOT EXISTS resolved BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE review_notes ADD COLUMN IF NOT EXISTS round    INTEGER NOT NULL DEFAULT 1;
