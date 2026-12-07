-- Better Auth 1.7 native D1 schema, followed by application-owned account policy.
CREATE TABLE "user" (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  emailVerified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE TABLE "session" (
  id TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL UNIQUE,
  userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  expiresAt TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  ipAddress TEXT,
  userAgent TEXT
);
CREATE INDEX session_user ON "session"(userId);
CREATE INDEX session_expiry ON "session"(expiresAt);
CREATE TABLE "account" (
  id TEXT PRIMARY KEY NOT NULL,
  accountId TEXT NOT NULL,
  providerId TEXT NOT NULL,
  userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  accessToken TEXT,
  refreshToken TEXT,
  idToken TEXT,
  accessTokenExpiresAt TEXT,
  refreshTokenExpiresAt TEXT,
  scope TEXT,
  password TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  UNIQUE(providerId, accountId)
);
CREATE INDEX account_user ON "account"(userId);
CREATE TABLE verification (
  id TEXT PRIMARY KEY NOT NULL,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expiresAt TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE INDEX verification_identifier ON verification(identifier);
CREATE TABLE team (
  id TEXT PRIMARY KEY NOT NULL,
  display_name TEXT NOT NULL,
  eligibility TEXT NOT NULL CHECK (eligibility IN ('competition', 'test')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX isolated_test_team ON team(eligibility) WHERE eligibility = 'test';
CREATE TABLE portal_account (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  login_identifier TEXT NOT NULL UNIQUE CHECK (login_identifier = lower(login_identifier)),
  team_id TEXT UNIQUE REFERENCES team(id),
  role TEXT NOT NULL CHECK (role IN ('team', 'organizer')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  must_change_password INTEGER NOT NULL DEFAULT 1 CHECK (must_change_password IN (0, 1)),
  onboarding_complete INTEGER NOT NULL DEFAULT 0 CHECK (onboarding_complete IN (0, 1)),
  credential_version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((role = 'team' AND team_id IS NOT NULL) OR (role = 'organizer' AND team_id IS NULL))
);
CREATE TABLE security_event (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  actor_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  target_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX security_event_time ON security_event(created_at);
CREATE TABLE login_attempt (
  bucket TEXT PRIMARY KEY NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
CREATE INDEX login_attempt_window ON login_attempt(window_start);

-- D1 executes these invalidations in the same transaction as the update.
CREATE TRIGGER credential_changed AFTER UPDATE OF password ON "account"
WHEN OLD.password IS NOT NEW.password AND NEW.providerId = 'credential'
BEGIN
  UPDATE portal_account SET must_change_password = 0,
    credential_version = credential_version + 1, updated_at = NEW.updatedAt
  WHERE user_id = NEW.userId;
  DELETE FROM "session" WHERE userId = NEW.userId;
END;
CREATE TRIGGER account_status_changed AFTER UPDATE OF active ON portal_account
WHEN OLD.active <> NEW.active
BEGIN
  UPDATE portal_account SET credential_version = credential_version + 1 WHERE user_id = NEW.user_id;
  DELETE FROM "session" WHERE userId = NEW.user_id;
END;
