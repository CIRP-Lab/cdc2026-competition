import { randomUUID } from "node:crypto";
import { credentialCodec, temporaryPassword } from "./credentials";
import type { AccountRole, TeamEligibility } from "../src/services/auth/contracts";

interface HostedIdentity { identifier: string; displayName: string; role: AccountRole; eligibility: TeamEligibility | null }
interface ExistingIdentity { identifier: string; accountId: string; role: AccountRole; eligibility: TeamEligibility | null; managed: number; version?: number; active?: number }

export const provisioningInventory = `SELECT p.login_identifier AS identifier, p.user_id AS accountId, p.role, t.eligibility, p.active, p.credential_version AS version, p.must_change_password AS rotate,
  COALESCE(a.password LIKE 'access-key-v1:%', 0) AS managed
  FROM portal_account p LEFT JOIN team t ON t.id = p.team_id
  LEFT JOIN "account" a ON a.userId = p.user_id AND a.providerId = 'credential'`;

export async function hostedProvisioningPlan(stage: "staging" | "production", existing: ExistingIdentity[], bootstrap = false) {
  const prefix = stage === "staging" ? "demo-" : "";
  const title = stage === "staging" ? "Demo " : "";
  const accounts: HostedIdentity[] = [
    ...["01", "02", "03", "04"].map((number): HostedIdentity =>
      ({ identifier: `${prefix}team-${number}`, displayName: `${title}Team ${number}`, role: "team", eligibility: "competition" })),
    { identifier: `${prefix}organizer`, displayName: `${title}Organizer`, role: "organizer", eligibility: null },
    { identifier: `${prefix}test`, displayName: `${title}Test Team`, role: "team", eligibility: "test" },
  ];
  const byIdentifier = new Map(accounts.map((account) => [account.identifier, account]));
  for (const row of existing) {
    const expected = byIdentifier.get(row.identifier);
    if (!expected || row.role !== expected.role || row.eligibility !== expected.eligibility || row.managed !== 1) {
      throw new Error("Account inventory differs from the intended hosted environment.");
    }
    byIdentifier.delete(row.identifier);
  }

  const credentials: { identifier: string; accountId: string; temporaryAccessKey: string }[] = [];
  const rows = [];
  for (const input of byIdentifier.values()) {
    if (bootstrap && input.eligibility === "competition") continue;
    const accountId = randomUUID();
    const key = temporaryPassword();
    credentials.push({ identifier: input.identifier, accountId, temporaryAccessKey: key });
    rows.push({
      ...input, accountId, teamId: input.eligibility ? randomUUID() : null, credentialId: randomUUID(),
      digest: await credentialCodec(true).hash(key), createdAt: new Date().toISOString(),
    });
  }
  // The SQL file contains digests only. A conflicting insert rolls back the whole statement.
  const literal = JSON.stringify(rows).replaceAll("'", "''");
  const sql = `INSERT INTO operator_provision_account SELECT value ->> '$.accountId', value ->> '$.identifier',
    value ->> '$.displayName', value ->> '$.teamId', value ->> '$.eligibility', value ->> '$.role',
    value ->> '$.credentialId', value ->> '$.digest', value ->> '$.createdAt' FROM json_each('${literal}');\n`;
  return { credentials, sql };
}

export async function organizerRecoveryPlan(stage: "staging" | "production", rows: ExistingIdentity[], expectedId: string) {
  const organizers = rows.filter((row) => row.role === "organizer");
  const row = organizers[0];
  const identifier = stage === "production" ? "organizer" : "demo-organizer";
  if (organizers.length !== 1 || row.identifier !== identifier || !row.managed || !row.active
    || row.accountId !== expectedId || !/^[a-f0-9-]{36}$/.test(expectedId) || !Number.isSafeInteger(row.version)) {
    throw new Error("Check organizer identity and status.");
  }
  const temporaryAccessKey = temporaryPassword();
  const digest = await credentialCodec(true).hash(temporaryAccessKey);
  return {
    credentials: [{ identifier, accountId: expectedId, temporaryAccessKey }],
    sql: `INSERT INTO operator_recover_organizer VALUES ('${expectedId}', '${identifier}', ${row.version}, '${digest}', '${new Date().toISOString()}');`,
    nextVersion: row.version! + 1,
  };
}
