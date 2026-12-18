import { z } from "zod";
import type { WorkerEnv } from "./auth";
import { activeActor, actorBindings, requireOrganizer, type Principal } from "./authorization";
import { body, json } from "./http";
import { disciplines, type Boards, type Preview } from "../src/lib/results";

const score = z.string().regex(/^(?:0(?:\.\d{1,20})?|1(?:\.0{1,20})?)$/);
export const snapshot = z.strictObject({
  version: z.string().regex(/^[0-9a-f]{40}$/),
  teams: z.array(z.strictObject({
    name: z.string().trim().min(1).max(60).regex(/^[\p{L}\p{N} .&'()-]+$/u),
    affiliation: z.string().trim().min(1).max(100).regex(/^[\p{L}\p{N} .&'()-]+$/u),
    detection: score, tracking: score, prediction: score,
  })).length(4),
}).refine(({teams}) => new Set(teams.map(t => t.name.toLowerCase())).size === 4 &&
  disciplines.every(k => new Set(teams.map(t => Number(t[k]))).size === 4));

export function boards(data: z.infer<typeof snapshot>) {
  return Object.fromEntries(disciplines.map(k => [k, [...data.teams]
    .sort((a,b) => Number(b[k])-Number(a[k]))
    .map((team,i) => ({ rank:i+1, name:team.name, affiliation:team.affiliation, percentage:(Number(team[k])*100).toFixed(4)+"%" }))])) as Boards;
}

const mutation = z.discriminatedUnion("action", [
  z.strictObject({ action:z.literal("import"), data:snapshot }),
  z.strictObject({ action:z.enum(["publish","withdraw"]), revision:z.number().int().positive() }),
]);
export async function published(env: WorkerEnv) {
  const row = await env.DB.prepare("SELECT snapshot FROM result_event WHERE revision=(SELECT MAX(revision) FROM result_event) AND state='published'").first<string>("snapshot");
  const response = json({ boards:row ? boards(snapshot.parse(JSON.parse(row))) : null });
  response.headers.set("Access-Control-Allow-Origin","*");
  response.headers.set("Cross-Origin-Resource-Policy","cross-origin");
  return response;
}

export async function manageResults(request: Request, env: WorkerEnv, actor: Principal) {
  requireOrganizer(actor);
  const db = env.DB;
  if (request.method === "POST") {
    const input = await body(request,mutation);
    // Compare the exact preview revision in the write. Concurrent or stale decisions fail closed.
    const statement = input.action === "import"
      ? db.prepare(`INSERT INTO result_event(revision,state,snapshot,organizer)
          SELECT 1,'draft',?,? WHERE NOT EXISTS(SELECT 1 FROM result_event) AND ${activeActor}`)
          .bind(JSON.stringify(input.data),actor.account.id,...actorBindings(actor))
      : db.prepare(`INSERT INTO result_event(revision,state,snapshot,organizer)
          SELECT revision+1,?,snapshot,? FROM result_event
          WHERE revision=? AND revision=(SELECT MAX(revision) FROM result_event)
          AND (state='published')=? AND ${activeActor}`)
          .bind(input.action==="publish"?"published":"withdrawn",actor.account.id,input.revision,
            Number(input.action==="withdraw"),...actorBindings(actor));
    if ((await statement.run()).meta.changes !== 1) return json({error:{code:"INVALID_INPUT",message:"Results changed or this action is unavailable. Refresh the preview."}},actor.headers,409);
  }
  const row = await db.prepare(`SELECT revision,state,snapshot,occurred_at AS occurred,p.login_identifier AS organizer
    FROM result_event JOIN portal_account p ON p.user_id=result_event.organizer ORDER BY revision DESC LIMIT 1`)
    .first<Omit<Preview,"boards"|"version"> & {snapshot:string}>();
  if (!row) return json(null,actor.headers);
  const data = snapshot.parse(JSON.parse(row.snapshot));
  return json({revision:row.revision,state:row.state,occurred:row.occurred,organizer:row.organizer,
    version:data.version,boards:boards(data)},actor.headers);
}
