-- Optional attribution of an organizer's preliminary sample. Existing jobs remain anonymous.
ALTER TABLE format_check ADD COLUMN team_id TEXT REFERENCES team(id) ON DELETE SET NULL;
