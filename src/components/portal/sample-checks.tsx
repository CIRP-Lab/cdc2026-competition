"use client";

import { useCallback, useEffect, useState } from "react";
import { authRequest, AuthRequestError } from "@/services/auth/client";
import { checksPath, feedback, sampleLimit, type Sample } from "@/services/submissions/checks";

import type { TeamSummary } from "@/services/profile/contracts";

export function SampleChecks({ teams, onSessionError }: { teams: TeamSummary[]; onSessionError(error: unknown): boolean }) {
  const [teamId, setTeamId] = useState("");
  const [task, setTask] = useState("detection");
  const [rows, setRows] = useState<Sample[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const result = await authRequest<{ samples: Sample[] }>(checksPath);
      setRows(result.samples);
    } catch (e) {
      if (!onSessionError(e)) setError("Verification unavailable. Refresh to retry.");
    }
  }, [onSessionError]);
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh]);
  const running = rows.some(row => ["pending","processing"].includes(row.status));
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 5000);
    return () => clearInterval(timer);
  }, [running, refresh]);

  const ext = task === "prediction" ? ".json" : ".zip";
  async function submit(form: HTMLFormElement) {
    const file = new FormData(form).get("sample");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(ext) || !file.size || file.size > sampleLimit) {
      setError(`Choose a nonempty ${ext} file up to 8 MiB.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await authRequest(checksPath, { method: "POST", sample: { task, file, teamId } });
      form.reset();
      await refresh();
    } catch (e) {
      if (!onSessionError(e)) setError(e instanceof AuthRequestError ? e.message : "Upload failed. Refresh before retrying.");
    } finally { setBusy(false); }
  }
  return <section className="card space-y-3 p-5" aria-labelledby="sample-title">
    <h3 id="sample-title" className="text-lg font-semibold">Preliminary format checks</h3>
    <p className="hint">Private samples only. No competition receipt or score. Start the local runner with your organizer account. Uploads are retained separately.</p>
    <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void submit(e.currentTarget); }}>
      <label>Team<select className="field" disabled={busy} value={teamId} onChange={e => setTeamId(e.target.value)}>
        <option value="">Unassigned sample</option>
        {teams.map(team => <option key={team.id} value={team.id}>{team.displayName}</option>)}
      </select></label>
      <label>Task<select className="field" disabled={busy} value={task} onChange={e => setTask(e.target.value)}>
        <option value="detection">Detection ZIP · structure</option>
        <option value="tracking">Tracking ZIP · structure</option>
        <option value="prediction">Prediction JSON · authoritative formatter</option>
      </select></label>
      <label className="min-w-0">Sample (8 MiB maximum)<input key={task} className="field max-w-full" name="sample" required type="file" accept={ext} disabled={busy}/></label>
      <button className="btn btn-primary" disabled={busy}>{busy ? "Uploading…" : "Check sample"}</button>
    </form>
    <button className="btn btn-quiet" onClick={() => { setError(""); void refresh(); }}>Refresh checks</button>
    {error && <p role="alert">{error}</p>}
    <ul aria-live="polite" className="space-y-3">{rows.map(row => <li key={row.id} className="wrap-anywhere">
      <strong>{row.filename}</strong> · {teams.find(team => team.id === row.teamId)?.displayName ?? "Unassigned sample"} · {row.task} · {row.task === "prediction" ? "authoritative formatter" : "structural only"} · {new Date(row.created).toLocaleString()}
      <p>{row.status === "unavailable" ? "Verification unavailable" : row.status}
        {row.status === "unavailable" && !row.result && " — Start the runner and refresh. The job is still queued."}
        {row.result && row.result !== "passed" && " — " + feedback[row.result]}</p>
      {row.result && <details><summary>Feedback to copy</summary><p>{feedback[row.result]}</p></details>}
      <details><summary>Sample SHA-256</summary><code>{row.sha256}</code></details>
    </li>)}</ul>
  </section>;
}
