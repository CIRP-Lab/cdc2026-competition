-- No submission, team, evaluation or receipt foreign keys. Only preliminary originals.
CREATE TABLE format_check (
  id TEXT PRIMARY KEY NOT NULL,
  organizer TEXT NOT NULL,
  task TEXT NOT NULL CHECK(task IN ('detection','tracking','prediction')),
  filename TEXT NOT NULL,
  bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 8388608),
  sha256 TEXT NOT NULL,
  created INTEGER NOT NULL,
  lease TEXT,
  lease_until INTEGER,
  result TEXT,
  finished INTEGER
);
CREATE INDEX format_owner ON format_check(organizer,created);
