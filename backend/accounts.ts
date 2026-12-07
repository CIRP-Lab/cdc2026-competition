import type { D1Database } from "@cloudflare/workers-types";
import type { AccountRole, PortalAccount as AccountView, TeamEligibility } from "../src/services/auth/contracts";

export interface AccountRow {
  id: string;
  identifier: string;
  displayName: string;
  role: AccountRole;
  active: number;
  mustChangePassword: number;
  onboardingComplete: number;
  teamId: string | null;
  eligibility: TeamEligibility | null;
  version: number;
}

const accountSelect = `
  SELECT p.user_id AS id, p.login_identifier AS identifier,
    COALESCE(t.display_name, u.name) AS displayName, p.role, p.active,
    p.must_change_password AS mustChangePassword, p.onboarding_complete AS onboardingComplete,
    p.team_id AS teamId, t.eligibility, p.credential_version AS version
  FROM portal_account p JOIN "user" u ON u.id = p.user_id
  LEFT JOIN team t ON t.id = p.team_id
`;

export const accountById = (db: D1Database, id: string) =>
  db.prepare(accountSelect + "WHERE p.user_id = ?").bind(id).first<AccountRow>();

export const accountByIdentifier = (db: D1Database, identifier: string) =>
  db.prepare(accountSelect + "WHERE p.login_identifier = ?").bind(identifier).first<AccountRow>();

export const accountBySession = (db: D1Database, userId: string, token: string) =>
  db.prepare(accountSelect + 'JOIN "session" s ON s.userId = p.user_id WHERE p.user_id = ? AND s.token = ?')
    .bind(userId, token).first<AccountRow>();

export async function listAccounts(db: D1Database): Promise<AccountView[]> {
  const { results } = await db.prepare(accountSelect + "ORDER BY p.login_identifier").all<AccountRow>();
  return results.map(accountView);
}

export function accountView(row: AccountRow): AccountView {
  return {
    id: row.id,
    identifier: row.identifier,
    displayName: row.displayName,
    role: row.role,
    active: row.active === 1,
    mustChangePassword: row.mustChangePassword === 1,
    onboardingComplete: row.onboardingComplete === 1,
    team: row.teamId && row.eligibility ? { id: row.teamId, eligibility: row.eligibility } : null,
  };
}

export function audit(db: D1Database, kind: string, actor: string | null, target: string | null = null, afterChange = false) {
  return db.prepare(`
    INSERT INTO security_event (kind, actor_id, target_id, created_at)
    SELECT ?, ?, ?, ? ${afterChange ? "WHERE changes() = 1" : ""}
  `).bind(kind, actor, target, new Date().toISOString());
}
