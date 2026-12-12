-- Change future admission only. Received batches keep their original files and receipts.
INSERT INTO submission_format (extension, media_type) VALUES ('.zip', 'application/zip');

CREATE TABLE submission_task_format (
  task TEXT NOT NULL REFERENCES submission_task_policy(task),
  extension TEXT NOT NULL REFERENCES submission_format(extension),
  PRIMARY KEY (task, extension)
);
INSERT INTO submission_task_format VALUES
  ('detection', '.zip'), ('tracking', '.zip'), ('prediction', '.json');

UPDATE submission_task_policy SET min_files = 1, max_files = 1
WHERE task IN ('detection', 'tracking', 'prediction');

-- Only expose formats with a corresponding transport check in the Worker.
CREATE VIEW submission_allowed_format AS
  SELECT t.task, f.extension, f.media_type
  FROM submission_task_format t JOIN submission_format f USING (extension)
  WHERE (f.extension = '.zip' AND f.media_type = 'application/zip')
     OR (f.extension = '.json' AND f.media_type = 'application/json');
