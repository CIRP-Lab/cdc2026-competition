-- This identity uses competition authorization. Exclude it from judging
-- even after deactivation and even when an export includes test receipts.
CREATE VIEW scoring_excluded_team AS
SELECT team_id FROM portal_account WHERE login_identifier = 'team-review' AND team_id IS NOT NULL;

DROP VIEW selected_submission;
CREATE VIEW selected_submission AS
SELECT b.id, b.receipt_id, b.team_id, b.task
FROM submission_batch b
WHERE b.eligibility = 'competition' AND b.status = 'received'
  AND NOT EXISTS (SELECT 1 FROM scoring_excluded_team e WHERE e.team_id = b.team_id)
  AND EXISTS (SELECT 1 FROM submission_settings WHERE id = 1 AND select_latest = 1)
  AND b.id = (
    SELECT x.id FROM submission_batch x
    WHERE x.team_id = b.team_id AND x.task = b.task AND x.status = 'received'
      AND x.eligibility = 'competition'
    ORDER BY x.finalized_at DESC, x.rowid DESC LIMIT 1
  );

CREATE TRIGGER exclude_review_from_organizer_export
BEFORE INSERT ON organizer_export
WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.batch_ids) ids
  JOIN submission_batch b ON b.id = ids.value
  JOIN scoring_excluded_team e ON e.team_id = b.team_id
)
BEGIN
  SELECT RAISE(ABORT, 'Review receipts cannot be exported for evaluation');
END;
