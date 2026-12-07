-- These are local technical limits. The submission window and packaging are provisional.
CREATE TABLE submission_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  opens_at TEXT,
  closes_at TEXT,
  allow_resubmissions INTEGER NOT NULL CHECK (allow_resubmissions IN (0, 1)),
  max_file_bytes INTEGER NOT NULL CHECK (max_file_bytes BETWEEN 1 AND 8388608),
  max_batch_bytes INTEGER NOT NULL CHECK (max_batch_bytes >= max_file_bytes),
  max_team_bytes INTEGER NOT NULL CHECK (max_team_bytes >= max_batch_bytes),
  parallel_uploads INTEGER NOT NULL CHECK (parallel_uploads BETWEEN 1 AND 4),
  draft_ttl_seconds INTEGER NOT NULL CHECK (draft_ttl_seconds BETWEEN 120 AND 604800),
  CHECK (opens_at IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', opens_at) IS opens_at)),
  CHECK (closes_at IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', closes_at) IS closes_at)),
  CHECK (opens_at IS NULL OR closes_at IS NULL OR opens_at < closes_at)
);

INSERT INTO submission_settings VALUES (1, 1, NULL, NULL, 1, 4194304, 16777216, 67108864, 2, 86400);

CREATE TABLE submission_task_policy (
  task TEXT PRIMARY KEY CHECK (task IN ('detection', 'tracking', 'prediction')),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  min_files INTEGER NOT NULL CHECK (min_files BETWEEN 1 AND max_files),
  max_files INTEGER NOT NULL CHECK (max_files BETWEEN 1 AND 20)
);
INSERT INTO submission_task_policy VALUES ('detection', 1, 1, 20), ('tracking', 1, 1, 20), ('prediction', 1, 1, 1);

CREATE TABLE submission_format (
  extension TEXT PRIMARY KEY NOT NULL,
  media_type TEXT NOT NULL UNIQUE
);
INSERT INTO submission_format VALUES ('.json', 'application/json');

CREATE TABLE submission_batch (
  id TEXT PRIMARY KEY NOT NULL,
  team_id TEXT NOT NULL REFERENCES team(id),
  task TEXT NOT NULL REFERENCES submission_task_policy(task),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'received', 'abandoned', 'purged')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  finalized_at TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  receipt_id TEXT UNIQUE,
  receipt_team_name TEXT,
  file_count INTEGER,
  total_bytes INTEGER,
  eligibility TEXT NOT NULL CHECK (eligibility IN ('competition', 'test')),
  validation_status TEXT NOT NULL DEFAULT 'not_checked' CHECK (validation_status IN ('not_checked', 'pending', 'passed', 'failed')),
  evaluation_status TEXT NOT NULL DEFAULT 'not_evaluated' CHECK (evaluation_status IN ('not_evaluated', 'pending', 'completed', 'failed')),
  CHECK (status <> 'received' OR (
    finalized_at IS NOT NULL AND receipt_id IS NOT NULL AND receipt_team_name IS NOT NULL
    AND file_count IS NOT NULL AND file_count > 0 AND total_bytes IS NOT NULL AND total_bytes > 0
  ))
);
CREATE INDEX submission_batch_team ON submission_batch (team_id, status, created_at, id);
CREATE INDEX submission_batch_received ON submission_batch (finalized_at, id) WHERE status = 'received';
CREATE UNIQUE INDEX submission_one_draft_per_task ON submission_batch (team_id, task) WHERE status = 'draft';

CREATE TABLE submission_file (
  id TEXT PRIMARY KEY NOT NULL,
  batch_id TEXT NOT NULL REFERENCES submission_batch(id),
  filename TEXT NOT NULL,
  filename_key TEXT NOT NULL,
  byte_length INTEGER NOT NULL CHECK (byte_length > 0),
  media_type TEXT NOT NULL,
  attempt_id TEXT REFERENCES submission_attempt(id),
  removed_at TEXT
);
CREATE INDEX submission_file_batch ON submission_file (batch_id);
CREATE UNIQUE INDEX submission_file_active_name ON submission_file (batch_id, filename_key) WHERE removed_at IS NULL;
CREATE UNIQUE INDEX submission_file_committed_attempt ON submission_file (attempt_id) WHERE attempt_id IS NOT NULL;

CREATE TABLE submission_attempt (
  id TEXT PRIMARY KEY NOT NULL,
  file_id TEXT NOT NULL REFERENCES submission_file(id),
  object_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('writing', 'stored', 'retired')),
  lease_until TEXT NOT NULL,
  delete_after TEXT NOT NULL,
  uploaded_at TEXT,
  sha256 TEXT,
  etag TEXT,
  transport_status TEXT CHECK (transport_status IN ('json_syntax_checked', 'syntax_pending')),
  CHECK (status <> 'stored' OR (
    uploaded_at IS NOT NULL AND sha256 IS NOT NULL AND etag IS NOT NULL AND transport_status IS NOT NULL
  ))
);
CREATE INDEX submission_attempt_file ON submission_attempt (file_id, status, lease_until);
CREATE INDEX submission_attempt_cleanup ON submission_attempt (status, delete_after);

-- A file loses its reference in the same transaction that retires its objects.
CREATE TRIGGER retire_submission_file AFTER UPDATE OF removed_at ON submission_file
WHEN OLD.removed_at IS NULL AND NEW.removed_at IS NOT NULL
BEGIN
  UPDATE submission_attempt SET
    delete_after = CASE WHEN status = 'stored' THEN NEW.removed_at ELSE delete_after END,
    status = 'retired'
  WHERE file_id = NEW.id AND status IN ('stored', 'writing');
END;

CREATE TRIGGER retire_submission_batch AFTER UPDATE OF status ON submission_batch
WHEN NEW.status IN ('abandoned', 'purged') AND NEW.status <> OLD.status
BEGIN
  UPDATE submission_file SET removed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), attempt_id = NULL
  WHERE batch_id = NEW.id AND removed_at IS NULL;
END;

-- The only collection-state exception is the existing noncompetitive test reset.
CREATE TRIGGER preserve_received_submission BEFORE UPDATE OF status, team_id, task, eligibility,
  receipt_id, receipt_team_name, finalized_at, file_count, total_bytes ON submission_batch
WHEN OLD.status = 'received' AND NOT (
  OLD.eligibility = 'test' AND NEW.status = 'purged'
  AND NEW.team_id = OLD.team_id AND NEW.task = OLD.task AND NEW.eligibility = OLD.eligibility
  AND NEW.receipt_id = OLD.receipt_id AND NEW.receipt_team_name = OLD.receipt_team_name
  AND NEW.finalized_at = OLD.finalized_at AND NEW.file_count = OLD.file_count AND NEW.total_bytes = OLD.total_bytes
)
BEGIN
  SELECT RAISE(ABORT, 'received submission is immutable');
END;
