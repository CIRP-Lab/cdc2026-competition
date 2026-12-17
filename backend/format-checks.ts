import { z } from "zod";
import { checksPath, feedback, sampleLimit, type CheckCode } from "../src/services/submissions/checks";
import { requireOrganizer, activeActor, actorBindings, type Principal } from "./authorization";
import type { WorkerEnv } from "./auth";
import { ApiError, body, json } from "./http";
import { submissionTask } from "./submission-policy";

const completion = z.strictObject({
  id: z.uuid(), lease: z.uuid(), result: z.enum(Object.keys(feedback) as [CheckCode, ...CheckCode[]]),
});
const key = (id: string) => "preliminary/" + id;
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");

export async function formatChecks(request: Request, env: WorkerEnv, actor: Principal) {
  requireOrganizer(actor);
  const { pathname } = new URL(request.url);
  const db = env.DB, bucket = env.SUBMISSIONS, owner = actor.account.id, now = Date.now();
  const reply = (value: unknown) => json(value, actor.headers);
  if (pathname === checksPath && request.method === "GET") {
    const { results } = await db.prepare(`SELECT id, team_id AS teamId, task, filename, created, sha256, result,
      CASE WHEN result IN ('incomplete','review') THEN 'passed' WHEN result='reference' THEN 'unavailable' WHEN result IN ('passed','unavailable') THEN result WHEN result IS NOT NULL THEN 'failed'
        WHEN lease_until > ? THEN 'processing' WHEN lease IS NOT NULL OR created < ? THEN 'unavailable'
        ELSE 'pending' END AS status
      FROM format_check WHERE organizer=? AND archived_at IS NULL ORDER BY created DESC LIMIT 50`).bind(now, now-300000, owner).all();
    return reply({ samples: results });
  }
  if (pathname === checksPath && request.method === "POST") {
    const task = submissionTask.safeParse(request.headers.get("X-Task"));
    const size = Number(request.headers.get("Content-Length"));
    if (!Number.isSafeInteger(size) || size < 1 || size > sampleLimit || !request.body)
      throw new ApiError("SUBMISSION_TOO_LARGE");
    let filename: string;
    try { filename = decodeURIComponent(request.headers.get("X-Filename") ?? ""); }
    catch { throw new ApiError("INVALID_INPUT"); }
    if (!task.success || filename.length > 160 || !/^[\p{L}\p{N}][\p{L}\p{N} ._()-]*$/u.test(filename)
        || !filename.toLowerCase().endsWith(task.data === "prediction" ? ".json" : ".zip"))
      throw new ApiError("UNSUPPORTED_SUBMISSION_FILE");
    const teamId = request.headers.get("X-Team-ID") || null;
    if (teamId && (!z.uuid().safeParse(teamId).success || !await db.prepare("SELECT 1 FROM team WHERE id=?").bind(teamId).first())) {
      throw new ApiError("INVALID_INPUT");
    }
    const id = crypto.randomUUID(), data = await request.arrayBuffer();
    if (data.byteLength !== size) throw new ApiError("SUBMISSION_INCOMPLETE");
    const digest = await crypto.subtle.digest("SHA-256", data);
    await bucket.put(key(id), data, { sha256: digest });
    const row = await db.prepare(`INSERT INTO format_check(id,organizer,task,filename,bytes,sha256,created,team_id)
      SELECT ?,?,?,?,?,?,?,? WHERE ${activeActor} RETURNING id`)
      .bind(id,owner,task.data,filename,size,hex(digest),now,teamId,...actorBindings(actor)).first();
    if (!row) { await bucket.delete(key(id)); throw new ApiError("FORBIDDEN"); }
    return reply(row);
  }
  if (pathname === checksPath + "/claim" && request.method === "POST") {
    const lease = crypto.randomUUID();
    const job = await db.prepare(`UPDATE format_check SET lease=?, lease_until=? WHERE id=(
      SELECT id FROM format_check WHERE organizer=? AND archived_at IS NULL AND result IS NULL AND
        (lease_until IS NULL OR lease_until<=?) ORDER BY created LIMIT 1)
      AND ${activeActor} RETURNING id,task,sha256,bytes`)
      .bind(lease,now+300000,owner,now,...actorBindings(actor)).first<{id:string;task:string;sha256:string;bytes:number}>();
    if (!job) return reply(null);
    const object = await bucket.get(key(job.id));
    if (!object || object.size !== job.bytes) throw new ApiError("SUBMISSION_OBJECT_INVALID");
    const headers = new Headers(actor.headers);
    headers.set("Cache-Control","no-store");
    headers.set("Content-Type","application/octet-stream");
    headers.set("X-Content-Type-Options","nosniff");
    headers.set("X-Job",JSON.stringify({...job,lease}));
    return new Response(object.body as ReadableStream,{headers});
  }
  if (pathname === checksPath + "/result" && request.method === "POST") {
    const input = await body(request,completion);
    const row = await db.prepare(`UPDATE format_check SET result=?,finished=?,lease=NULL,lease_until=NULL
      WHERE id=? AND organizer=? AND lease=? AND lease_until>? AND result IS NULL AND ${activeActor} RETURNING id`)
      .bind(input.result,now,input.id,owner,input.lease,now,...actorBindings(actor)).first();
    if (!row) throw new ApiError("SUBMISSION_CONFLICT");
    return reply(row);
  }
  throw new ApiError("NOT_FOUND");
}
