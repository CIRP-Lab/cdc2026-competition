CREATE TABLE dataset_release (
  id TEXT PRIMARY KEY NOT NULL,
  audience TEXT NOT NULL CHECK (audience IN ('competition', 'test')),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  description TEXT CHECK (description IS NULL OR length(description) <= 2000),
  release_at TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'ready', 'suspended')),
  expected_files INTEGER NOT NULL CHECK (expected_files BETWEEN 1 AND 32),
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX one_ready_dataset_per_audience ON dataset_release(audience) WHERE state = 'ready';
CREATE INDEX dataset_release_audience ON dataset_release(audience, state, updated_at);

CREATE TABLE dataset_file (
  id TEXT PRIMARY KEY NOT NULL,
  release_id TEXT NOT NULL REFERENCES dataset_release(id) ON DELETE RESTRICT,
  filename TEXT NOT NULL COLLATE NOCASE,
  media_type TEXT NOT NULL,
  byte_length INTEGER NOT NULL CHECK (byte_length > 0),
  etag TEXT NOT NULL,
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
  UNIQUE (release_id, filename)
);

CREATE TRIGGER dataset_file_add_guard BEFORE INSERT ON dataset_file
WHEN (SELECT state FROM dataset_release WHERE id = NEW.release_id) IS NOT 'draft'
BEGIN
  SELECT RAISE(ABORT, 'Stage files on a draft release');
END;
CREATE TRIGGER dataset_file_update_guard BEFORE UPDATE ON dataset_file
BEGIN
  SELECT RAISE(ABORT, 'Use a new draft release for changed files');
END;
CREATE TRIGGER dataset_file_delete_guard BEFORE DELETE ON dataset_file
WHEN (SELECT state FROM dataset_release WHERE id = OLD.release_id) IS NOT 'draft'
BEGIN
  SELECT RAISE(ABORT, 'Approved file manifests are retained');
END;
CREATE TRIGGER dataset_file_revision_insert AFTER INSERT ON dataset_file
BEGIN
  UPDATE dataset_release SET revision = revision + 1 WHERE id = NEW.release_id;
END;
CREATE TRIGGER dataset_file_revision_delete AFTER DELETE ON dataset_file
BEGIN
  UPDATE dataset_release SET revision = revision + 1 WHERE id = OLD.release_id;
END;
CREATE TRIGGER dataset_release_immutable_metadata BEFORE UPDATE OF id, audience, title, description, release_at, expected_files ON dataset_release
BEGIN
  SELECT RAISE(ABORT, 'Use a new draft release for changed metadata or timing');
END;
CREATE TRIGGER dataset_release_starts_as_draft BEFORE INSERT ON dataset_release
WHEN NEW.state <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'A staged dataset must start as a draft');
END;
CREATE TRIGGER dataset_ready_requires_complete_inventory BEFORE UPDATE OF state ON dataset_release
WHEN NEW.state = 'ready' AND NEW.expected_files != (
  SELECT COUNT(*) FROM dataset_file WHERE release_id = NEW.id
)
BEGIN
  SELECT RAISE(ABORT, 'Stage the complete file inventory before approval');
END;
