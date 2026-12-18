-- One immutable certified snapshot. Only the latest event controls public visibility.
CREATE TABLE result_event (
  revision INTEGER PRIMARY KEY,
  state TEXT NOT NULL CHECK(state IN ('draft','published','withdrawn')),
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
  organizer TEXT NOT NULL REFERENCES portal_account(user_id),
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK((revision=1 AND state='draft') OR (revision>1 AND state!='draft'))
);
CREATE TRIGGER result_event_immutable BEFORE UPDATE ON result_event BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER result_event_retain BEFORE DELETE ON result_event BEGIN SELECT RAISE(ABORT,'immutable'); END;
