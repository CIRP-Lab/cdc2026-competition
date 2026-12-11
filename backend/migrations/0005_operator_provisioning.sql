-- A single operator SQL statement provisions all selected accounts atomically.
-- This view has no application route and returns no credential material.
CREATE VIEW operator_provision_account AS
SELECT NULL AS id, NULL AS identifier, NULL AS display_name, NULL AS team_id, NULL AS eligibility,
  NULL AS role, NULL AS credential_id, NULL AS credential_hash, NULL AS created_at WHERE 0;

CREATE TRIGGER operator_provision_account_insert INSTEAD OF INSERT ON operator_provision_account
BEGIN
  INSERT INTO "user" (id, name, email, createdAt, updatedAt)
    VALUES (NEW.id, NEW.display_name, NEW.identifier || '@accounts.cdc.invalid', NEW.created_at, NEW.created_at);
  INSERT INTO "account" (id, accountId, providerId, userId, password, createdAt, updatedAt)
    VALUES (NEW.credential_id, NEW.id, 'credential', NEW.id, NEW.credential_hash, NEW.created_at, NEW.created_at);
  INSERT INTO team (id, display_name, eligibility, created_at, updated_at)
    SELECT NEW.team_id, NEW.display_name, NEW.eligibility, NEW.created_at, NEW.created_at WHERE NEW.team_id IS NOT NULL;
  INSERT INTO portal_account (user_id, login_identifier, team_id, role, created_at, updated_at)
    VALUES (NEW.id, NEW.identifier, NEW.team_id, NEW.role, NEW.created_at, NEW.created_at);
  INSERT INTO security_event (kind, target_id, created_at)
    VALUES ('hosted_account_provisioned', NEW.id, NEW.created_at);
END;
