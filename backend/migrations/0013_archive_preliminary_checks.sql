-- Preserve completed jobs and originals while hiding verified fixture history.
ALTER TABLE format_check ADD COLUMN archived_at INTEGER;
