ALTER TABLE submission_settings ADD COLUMN revision TEXT NOT NULL DEFAULT '';

CREATE TABLE organizer_operation (
  id INTEGER PRIMARY KEY,
  actor_id TEXT NOT NULL REFERENCES portal_account(user_id),
  operation TEXT NOT NULL,
  target TEXT NOT NULL,
  receipt_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(receipt_ids)),
  outcome TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX organizer_operation_actor ON organizer_operation (actor_id, created_at);

CREATE TABLE organizer_export (
  id TEXT PRIMARY KEY NOT NULL,
  actor_id TEXT NOT NULL REFERENCES portal_account(user_id),
  batch_ids TEXT NOT NULL CHECK (json_valid(batch_ids)),
  receipt_ids TEXT NOT NULL CHECK (json_valid(receipt_ids)),
  include_test INTEGER NOT NULL CHECK (include_test IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared', 'failed', 'completed')),
  created_at TEXT NOT NULL
);

CREATE TRIGGER audit_organizer_export_prepared AFTER INSERT ON organizer_export
BEGIN
  INSERT INTO organizer_operation (actor_id, operation, target, receipt_ids, outcome, created_at)
  VALUES (NEW.actor_id, 'submission_export', NEW.id, NEW.receipt_ids, NEW.status, NEW.created_at);
END;

CREATE TRIGGER audit_organizer_export_outcome AFTER UPDATE OF status ON organizer_export
WHEN OLD.status <> NEW.status
BEGIN
  INSERT INTO organizer_operation (actor_id, operation, target, receipt_ids, outcome, created_at)
  VALUES (NEW.actor_id, 'submission_export', NEW.id, NEW.receipt_ids, NEW.status, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE INDEX submission_organizer_list ON submission_batch
  (eligibility, COALESCE(finalized_at, created_at), id) WHERE status <> 'purged';
