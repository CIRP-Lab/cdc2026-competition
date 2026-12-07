ALTER TABLE team ADD COLUMN biography TEXT NOT NULL DEFAULT '';
ALTER TABLE team ADD COLUMN profile_revision TEXT NOT NULL DEFAULT '';

CREATE TABLE team_member (
  id TEXT PRIMARY KEY NOT NULL,
  team_id TEXT NOT NULL REFERENCES team(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  display_order INTEGER NOT NULL CHECK (display_order >= 0),
  UNIQUE (team_id, display_order)
);

CREATE TABLE team_member_affiliation (
  member_id TEXT NOT NULL REFERENCES team_member(id) ON DELETE CASCADE,
  display_order INTEGER NOT NULL CHECK (display_order >= 0),
  affiliation TEXT NOT NULL CHECK (length(trim(affiliation)) > 0),
  PRIMARY KEY (member_id, display_order)
);

CREATE TABLE team_photo (
  team_id TEXT PRIMARY KEY NOT NULL REFERENCES team(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL CHECK (media_type IN ('image/jpeg', 'image/png')),
  byte_length INTEGER NOT NULL CHECK (byte_length > 0),
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  created_at TEXT NOT NULL
);

CREATE TABLE team_photo_cleanup (
  object_key TEXT PRIMARY KEY NOT NULL,
  team_id TEXT NOT NULL,
  queued_at TEXT NOT NULL
);
CREATE INDEX team_photo_cleanup_team ON team_photo_cleanup (team_id, queued_at);

CREATE TRIGGER queue_previous_team_photo AFTER UPDATE OF object_key ON team_photo
WHEN OLD.object_key <> NEW.object_key
BEGIN
  INSERT INTO team_photo_cleanup (object_key, team_id, queued_at)
  VALUES (OLD.object_key, OLD.team_id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;

CREATE TRIGGER queue_removed_team_photo AFTER DELETE ON team_photo
BEGIN
  INSERT INTO team_photo_cleanup (object_key, team_id, queued_at)
  VALUES (OLD.object_key, OLD.team_id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;
