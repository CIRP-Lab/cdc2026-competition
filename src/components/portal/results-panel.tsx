import { useEffect, useState } from "react";
import { disciplines, type Preview } from "@/lib/results";
import { authRequest } from "@/services/auth/client";
import { ResultsTable } from "../leaderboard/results-table";

const path = "/api/admin/results";
export function ResultsPanel() {
  const [preview,setPreview] = useState<Preview|null>();
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const live = preview?.state === "published";
  const label = live ? "Withdraw results" : "Publish results";
  useEffect(() => {
    const controller = new AbortController();
    authRequest<Preview|null>(path,{signal:controller.signal}).then(setPreview).catch(() => {
      if (!controller.signal.aborted) setMessage("Unable to load results. Refresh the page or sign in again.");
    });
    return () => controller.abort();
  },[]);
  async function decide() {
    if (!preview || busy || !window.confirm(live
      ? "Withdraw all three public leaderboards now? Previously viewed results cannot be recalled."
      : "Publish all 12 scores and team names on the public website now?")) return;
    setBusy(true);
    try {
      const next = await authRequest<Preview>(path,{method:"POST",body:{
        action:live?"withdraw":"publish", revision:preview.revision,
      }});
      setPreview(next);
      setMessage(next.state==="published"?"All three leaderboards are public.":"All three leaderboards are now private.");
    } catch {
      setPreview(undefined);
      setMessage("Could not confirm the change. Refresh the dashboard to check the current status before retrying.");
    } finally { setBusy(false); }
  }
  return <section className="card space-y-4 p-4 sm:p-6" id="results" aria-label="Leaderboard publication">
    <h2 className="text-2xl font-semibold">Leaderboard publication</h2>
    <p role="status">{message || (preview===undefined?"Loading results…":"")}</p>
    {preview===null && <p>Unpublished · No draft imported.</p>}
    {preview && <>
      <p className="font-semibold">{live?"Published":"Unpublished · Private preview"} · 12 of 12 scores</p>
      <p className="text-sm">{preview.state==="draft"?"Imported":live?"Published":"Withdrawn"} by {preview.organizer} · {new Date(preview.occurred).toLocaleString("en-US",{timeZone:"Pacific/Honolulu"})} HST</p>
      <p className="text-sm">Evaluator {preview.version.slice(0,8)} · Test split · 10 observed and 10 predicted frames · Stride 1</p>
      <div className="grid gap-4 xl:grid-cols-3">{disciplines.map(task => <ResultsTable key={task} task={task} boards={preview.boards} />)}</div>
      <button type="button" disabled={busy} className="btn btn-primary" onClick={decide}>{busy?"Updating…":label}</button>
    </>}
  </section>;
}
