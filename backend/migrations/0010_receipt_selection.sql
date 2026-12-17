-- Separate permission to resubmit from the decision to use the latest receipt.
ALTER TABLE submission_settings ADD COLUMN select_latest INTEGER NOT NULL DEFAULT 0
  CHECK (select_latest IN (0,1));

-- Only one draft can exist per team/task. Insertion order breaks same-ms ties.
CREATE VIEW selected_submission AS
SELECT b.id, b.receipt_id, b.team_id, b.task
FROM submission_batch b
WHERE b.eligibility='competition' AND b.status='received'
  AND EXISTS (SELECT 1 FROM submission_settings WHERE id=1 AND select_latest=1)
  AND b.id = (
    SELECT x.id FROM submission_batch x
    WHERE x.team_id=b.team_id AND x.task=b.task AND x.status='received'
      AND x.eligibility='competition'
    ORDER BY x.finalized_at DESC, x.rowid DESC LIMIT 1
  );
