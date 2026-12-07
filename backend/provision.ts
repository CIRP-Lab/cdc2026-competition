import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import { accountByIdentifier, audit } from "./accounts";
import { credentialEmail, hashPassword, temporaryPassword } from "./credentials";

const identities = [
  { identifier: "demo-team-01", displayName: "Demo Team 01", role: "team", eligibility: "competition" },
  { identifier: "demo-team-02", displayName: "Demo Team 02", role: "team", eligibility: "competition" },
  { identifier: "demo-team-03", displayName: "Demo Team 03", role: "team", eligibility: "competition" },
  { identifier: "demo-team-04", displayName: "Demo Team 04", role: "team", eligibility: "competition" },
  { identifier: "demo-organizer", displayName: "Demo Organizer", role: "organizer", eligibility: null },
  { identifier: "demo-test", displayName: "Demo Test Team", role: "team", eligibility: "test" },
] as const;

interface ProvisionedCredential { identifier: string; temporaryPassword: string }

export async function provisionLocalAccounts(
  db: D1Database, recordCredentials: (issued: readonly ProvisionedCredential[]) => Promise<void>,
) {
  const statements: D1PreparedStatement[] = [];
  const issued: ProvisionedCredential[] = [];
  for (const { identifier, displayName, role, eligibility } of identities) {
    const existing = await accountByIdentifier(db, identifier);
    if (existing) {
      if (existing.role !== role || existing.eligibility !== eligibility) {
        throw new Error("Existing account classification differs from the local seed.");
      }
      continue;
    }
    const id = crypto.randomUUID();
    const teamId = eligibility ? crypto.randomUUID() : null;
    const credential = temporaryPassword();
    const hash = await hashPassword(credential);
    const now = new Date().toISOString();
    statements.push(db.prepare('INSERT INTO "user" (id, name, email, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)')
      .bind(id, displayName, credentialEmail(identifier), now, now));
    statements.push(db.prepare(`INSERT INTO "account"
      (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, 'credential', ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), id, id, hash, now, now));
    if (teamId) {
      statements.push(db.prepare("INSERT INTO team (id, display_name, eligibility, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
        .bind(teamId, displayName, eligibility, now, now));
    }
    statements.push(db.prepare(`INSERT INTO portal_account (user_id, login_identifier, team_id, role, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)`).bind(id, identifier, teamId, role, now, now));
    statements.push(audit(db, "local_account_provisioned", null, id));
    issued.push({ identifier, temporaryPassword: credential });
  }
  if (issued.length) {
    // Record recovery information before committing. A concurrent seed rolls back the entire batch.
    await recordCredentials(issued);
    await db.batch(statements);
  }
  return issued.length;
}
