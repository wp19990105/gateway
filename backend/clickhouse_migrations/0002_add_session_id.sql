ALTER TABLE request_log ADD COLUMN IF NOT EXISTS session_id String DEFAULT '';
