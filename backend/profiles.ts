import type { D1Database } from "@cloudflare/workers-types";
import { z } from "zod";
import { profileLimits, type TeamProfile, type TeamProfileInput, type TeamSummary } from "../src/services/profile/contracts";
import { audit } from "./accounts";
import { activeActor, actorBindings, type Principal } from "./authorization";
import { ApiError } from "./http";
import { photoMetadata, type PhotoRow } from "./storage";

const requiredText = (limit: number) => z.string().trim().min(1).max(limit);
const uuid = z.uuid();
export const profileInput: z.ZodType<TeamProfileInput> = z.strictObject({
  revision: z.union([z.literal(""), uuid]),
  displayName: requiredText(profileLimits.teamName),
  biography: z.string().trim().max(profileLimits.biography),
  members: z.array(z.strictObject({
    id: uuid.optional(),
    name: requiredText(profileLimits.memberName),
    affiliations: z.array(requiredText(profileLimits.affiliation)).min(1).max(profileLimits.affiliationsPerMember),
  })).min(1).max(profileLimits.members),
});

const revisionGuard = "EXISTS (SELECT 1 FROM team WHERE id = ? AND profile_revision = ?)";
const teamSelect = `
  SELECT t.id, t.display_name AS displayName, t.eligibility, t.biography, t.profile_revision AS revision,
    t.created_at AS createdAt, t.updated_at AS updatedAt, p.onboarding_complete AS onboardingComplete
  FROM team t JOIN portal_account p ON p.team_id = t.id
`;

type TeamRow = Omit<TeamProfile, "members" | "photo" | "photoUploadMaxBytes" | "onboardingComplete"> & {
  onboardingComplete: number;
};
interface MemberRow { id: string; name: string; affiliation: string }

export async function readProfile(db: D1Database, teamId: string, photoMax: number | null): Promise<TeamProfile> {
  const [teamRows, memberRows, photos] = await db.batch([
    db.prepare(teamSelect + "WHERE t.id = ?").bind(teamId),
    db.prepare(`SELECT m.id, m.name, a.affiliation FROM team_member m
      JOIN team_member_affiliation a ON a.member_id = m.id WHERE m.team_id = ?
      ORDER BY m.display_order, a.display_order`).bind(teamId),
    db.prepare("SELECT * FROM team_photo WHERE team_id = ?").bind(teamId),
  ]);
  const team = teamRows.results[0] as unknown as TeamRow | undefined;
  if (!team) throw new ApiError("NOT_FOUND");
  const members = new Map<string, TeamProfile["members"][number]>();
  for (const row of memberRows.results as unknown as MemberRow[]) {
    const entry = members.get(row.id) ?? { id: row.id, name: row.name, affiliations: [] };
    if (!members.has(row.id)) members.set(row.id, entry);
    entry.affiliations.push(row.affiliation);
  }
  const photo = photos.results[0] as unknown as PhotoRow | undefined;
  return {
    ...team,
    members: Array.from(members.values()),
    photo: photo ? photoMetadata(photo) : null,
    photoUploadMaxBytes: photoMax,
    onboardingComplete: team.onboardingComplete === 1,
  };
}

export async function listTeams(db: D1Database): Promise<TeamSummary[]> {
  const [teams, affiliations] = await db.batch([
    db.prepare(`SELECT t.id, t.display_name AS displayName, t.eligibility, p.onboarding_complete AS onboardingComplete,
      (SELECT COUNT(*) FROM team_member m WHERE m.team_id = t.id) AS memberCount
      FROM team t JOIN portal_account p ON p.team_id = t.id ORDER BY t.eligibility, t.display_name, t.id`),
    db.prepare(`SELECT DISTINCT m.team_id AS teamId, a.affiliation FROM team_member m
      JOIN team_member_affiliation a ON a.member_id = m.id ORDER BY a.affiliation`),
  ]);
  const byTeam = new Map<string, string[]>();
  for (const { teamId, affiliation } of affiliations.results as { teamId: string; affiliation: string }[]) {
    const values = byTeam.get(teamId) ?? [];
    if (!byTeam.has(teamId)) byTeam.set(teamId, values);
    values.push(affiliation);
  }
  const rows = teams.results as (Omit<TeamSummary, "affiliations" | "onboardingComplete"> & { onboardingComplete: number })[];
  return rows.map((row) => ({ ...row, affiliations: byTeam.get(row.id) ?? [], onboardingComplete: row.onboardingComplete === 1 }));
}

export async function saveProfile(db: D1Database, actor: Principal, teamId: string, input: TeamProfileInput, photoMax: number | null) {
  const previous = await readProfile(db, teamId, photoMax);
  if (previous.revision !== input.revision) throw new ApiError("PROFILE_CONFLICT", actor.headers);
  const owned = new Set(previous.members.map(({ id }) => id));
  const members = input.members.map(({ id, name, affiliations }) => {
    if (id && !owned.delete(id)) throw new ApiError("INVALID_INPUT", actor.headers);
    return { id: id ?? crypto.randomUUID(), name, affiliations };
  });
  const now = new Date().toISOString();
  const revision = crypto.randomUUID();
  const data = JSON.stringify(members);
  const [updated] = await db.batch([
    db.prepare(`UPDATE team SET display_name = ?, biography = ?, updated_at = ?, profile_revision = ?
      WHERE id = ? AND profile_revision = ? AND ${activeActor} RETURNING id`)
      .bind(input.displayName, input.biography, now, revision, teamId, input.revision, ...actorBindings(actor)),
    db.prepare(`DELETE FROM team_member WHERE team_id = ? AND ${revisionGuard}`).bind(teamId, teamId, revision),
    db.prepare(`INSERT INTO team_member (id, team_id, name, display_order)
      SELECT json_extract(m.value, '$.id'), ?, json_extract(m.value, '$.name'), m.key
      FROM json_each(?) m WHERE ${revisionGuard}`).bind(teamId, data, teamId, revision),
    db.prepare(`INSERT INTO team_member_affiliation (member_id, display_order, affiliation)
      SELECT json_extract(m.value, '$.id'), a.key, a.value
      FROM json_each(?) m JOIN json_each(m.value, '$.affiliations') a WHERE ${revisionGuard}`)
      .bind(data, teamId, revision),
    db.prepare(`UPDATE portal_account SET onboarding_complete = 1, updated_at = ?
      WHERE team_id = ? AND ${revisionGuard}`).bind(now, teamId, teamId, revision),
    audit(db, "team_profile_saved", actor.account.id, null, true),
  ]);
  if (updated.results.length !== 1) throw new ApiError("PROFILE_CONFLICT", actor.headers);
  return readProfile(db, teamId, photoMax);
}

export async function resetTestProfile(db: D1Database, actor: Principal, label: string) {
  const teamId = await db.prepare("SELECT id FROM team WHERE eligibility = 'test'").first<string>("id");
  if (!teamId) throw new ApiError("NOT_FOUND", actor.headers);
  const now = new Date().toISOString();
  const revision = crypto.randomUUID();
  const [updated] = await db.batch([
    db.prepare(`UPDATE team SET display_name = ?, biography = '', updated_at = ?, profile_revision = ?
      WHERE id = ? AND eligibility = 'test' AND ${activeActor} RETURNING id`)
      .bind(label, now, revision, teamId, ...actorBindings(actor)),
    audit(db, "test_team_profile_reset", actor.account.id, null, true),
    db.prepare(`DELETE FROM team_member WHERE team_id = ? AND ${revisionGuard}`).bind(teamId, teamId, revision),
    db.prepare(`DELETE FROM team_photo WHERE team_id = ? AND ${revisionGuard}`).bind(teamId, teamId, revision),
    db.prepare(`UPDATE portal_account SET onboarding_complete = 0, updated_at = ?
      WHERE team_id = ? AND ${revisionGuard}`).bind(now, teamId, teamId, revision),
    db.prepare(`UPDATE submission_batch SET status = 'purged'
      WHERE team_id = ? AND eligibility = 'test' AND status <> 'purged' AND ${revisionGuard}`)
      .bind(teamId, teamId, revision),
    db.prepare(`INSERT INTO organizer_operation (actor_id, operation, target, outcome, created_at)
      SELECT ?, 'test_account_reset', ?, 'records_cleared', ? WHERE ${revisionGuard}`)
      .bind(actor.account.id, teamId, now, teamId, revision),
  ]);
  if (updated.results.length !== 1) throw new ApiError("PROFILE_CONFLICT", actor.headers);
  return teamId;
}
