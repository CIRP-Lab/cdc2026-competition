import type { D1Database } from "@cloudflare/workers-types";
import { activeActor, actorBindings, type Principal } from "./authorization";
import { ApiError } from "./http";
import type { NormalizedPhoto } from "./image";
import type { ObjectStorage, PhotoRow } from "./storage";

export async function currentPhoto(db: D1Database, teamId: string) {
  return db.prepare("SELECT * FROM team_photo WHERE team_id = ?").bind(teamId).first<PhotoRow>();
}

export async function cleanRetiredPhotos(db: D1Database, store: ObjectStorage, teamId: string, retention: number) {
  const threshold = new Date(Date.now() - retention * 1000).toISOString();
  try {
    const queued = await db.prepare(`SELECT q.object_key FROM team_photo_cleanup q
      WHERE q.team_id = ? AND q.queued_at <= ?
      AND NOT EXISTS (SELECT 1 FROM team_photo p WHERE p.object_key = q.object_key)
      ORDER BY q.queued_at LIMIT 8`).bind(teamId, threshold).all<{ object_key: string }>();
    for (const { object_key } of queued.results) {
      await store.delete(object_key);
      await db.prepare("DELETE FROM team_photo_cleanup WHERE object_key = ?").bind(object_key).run();
    }
  } catch {
    // Leave queued entries for a later operation if storage or bookkeeping is unavailable.
  }
}

export async function replacePhoto(
  db: D1Database, store: ObjectStorage, actor: Principal, teamId: string,
  prepare: () => Promise<NormalizedPhoto>, retention: number,
) {
  const state = await db.prepare(`SELECT t.profile_revision AS revision, p.object_key AS previous
    FROM team t LEFT JOIN team_photo p ON p.team_id = t.id WHERE t.id = ?`)
    .bind(teamId).first<{ revision: string; previous: string | null }>();
  if (!state) throw new ApiError("NOT_FOUND", actor.headers);
  const photo = await prepare();
  const key = `team-photos/${crypto.randomUUID()}`;
  try {
    await store.put(key, photo.bytes, photo.mediaType);
    const now = new Date().toISOString();
    const [changed] = await db.batch([db.prepare(`
      INSERT INTO team_photo (team_id, object_key, media_type, byte_length, width, height, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${activeActor}
      AND EXISTS (SELECT 1 FROM team WHERE id = ? AND profile_revision = ?)
      AND (SELECT object_key FROM team_photo WHERE team_id = ?) IS ?
      ON CONFLICT(team_id) DO UPDATE SET object_key = excluded.object_key, media_type = excluded.media_type,
        byte_length = excluded.byte_length, width = excluded.width, height = excluded.height, created_at = excluded.created_at
      RETURNING team_id
    `).bind(teamId, key, photo.mediaType, photo.bytes.byteLength, photo.width, photo.height,
      now, ...actorBindings(actor), teamId, state.revision, teamId, state.previous),
      db.prepare("UPDATE team SET updated_at = ? WHERE id = ? AND changes() = 1").bind(now, teamId),
    ]);
    if (changed.results.length !== 1) throw new ApiError("PROFILE_CONFLICT", actor.headers);
  } catch (error) {
    try {
      // A failed response may follow a successful database commit. Check before deleting.
      const referenced = await db.prepare("SELECT 1 FROM team_photo WHERE object_key = ?").bind(key).first();
      if (!referenced) {
        try { await store.delete(key); }
        catch {
          await db.prepare("INSERT OR IGNORE INTO team_photo_cleanup (object_key, team_id, queued_at) VALUES (?, ?, ?)")
            .bind(key, teamId, new Date().toISOString()).run();
        }
      }
    } catch {
      // Retain an uncertain object for reconciliation. It has no externally accessible URL.
    }
    throw error;
  }
  await cleanRetiredPhotos(db, store, teamId, retention);
}

export async function removePhoto(db: D1Database, store: ObjectStorage, actor: Principal, teamId: string, retention: number) {
  const current = await currentPhoto(db, teamId);
  if (current) {
    const [dropped] = await db.batch([
      db.prepare(`DELETE FROM team_photo WHERE team_id = ? AND object_key = ?
        AND ${activeActor} RETURNING team_id`).bind(teamId, current.object_key, ...actorBindings(actor)),
      db.prepare("UPDATE team SET updated_at = ? WHERE id = ? AND changes() = 1").bind(new Date().toISOString(), teamId),
    ]);
    if (dropped.results.length !== 1) throw new ApiError("PROFILE_CONFLICT", actor.headers);
  }
  await cleanRetiredPhotos(db, store, teamId, retention);
}
