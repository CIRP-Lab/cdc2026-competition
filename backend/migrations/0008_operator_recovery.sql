-- Operator-only write. A stale inventory or unexpected identity aborts the whole statement.
CREATE VIEW operator_recover_organizer AS
SELECT NULL AS id, NULL AS identifier, NULL AS version, NULL AS digest, NULL AS issued_at WHERE 0;

CREATE TRIGGER recover_organizer INSTEAD OF INSERT ON operator_recover_organizer
BEGIN
  SELECT CASE WHEN (SELECT count(*) FROM portal_account WHERE role = 'organizer') <> 1
    OR NOT EXISTS (SELECT 1 FROM portal_account WHERE role = 'organizer' AND user_id = NEW.id
      AND login_identifier = NEW.identifier AND credential_version = NEW.version AND active = 1)
    THEN RAISE(ABORT, 'Organizer inventory changed') END;
  UPDATE "account" SET password = NEW.digest, updatedAt = NEW.issued_at
    WHERE userId = NEW.id AND providerId = 'credential' AND password LIKE 'access-key-v1:%';
  -- credential_changed increments the version and removes sessions first.
  UPDATE portal_account SET must_change_password = 1
    WHERE user_id = NEW.id AND credential_version = NEW.version + 1;
  SELECT CASE WHEN changes() <> 1 OR EXISTS (SELECT 1 FROM "session" WHERE userId = NEW.id)
    THEN RAISE(ABORT, 'Credential invalidation failed') END;
  INSERT INTO security_event(kind, target_id, created_at) VALUES ('operator_recovery', NEW.id, NEW.issued_at);
END;
