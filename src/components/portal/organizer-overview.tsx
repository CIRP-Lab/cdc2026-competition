"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { taskLabels } from "@/content/portal";
import { formatBytes } from "@/lib/format";
import { authRequest, AuthRequestError } from "@/services/auth/client";
import {
  competitionSettingsApi, competitionTasks, organizerSubmissionApi,
  type CompetitionSettings, type OrganizerOverview,
} from "@/services/submissions/organizer-contracts";
import { formatHst } from "./submission-receipts";

function CollectionSettings({ settings, onSaved, onError }: {
  settings: CompetitionSettings;
  onSaved(settings: CompetitionSettings): void;
  onError(error: unknown): boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const localDeadline = settings.closesAt ? new Date(Date.parse(settings.closesAt) - 10 * 3_600_000).toISOString().slice(0, 16) : "";

  async function save(values: FormData) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const deadline = String(values.get("deadline"));
      const closesAt = deadline
        ? deadline === localDeadline ? settings.closesAt : new Date(`${deadline}:00-10:00`).toISOString()
        : null;
      const updated = await authRequest<CompetitionSettings>(competitionSettingsApi, {
        method: "PATCH",
        body: {
          revision: settings.revision, closesAt, enabled: values.has("enabled"),
          taskEnabled: Object.fromEntries(competitionTasks.map((task) => [task, values.has(task)])),
        },
      });
      onSaved(updated);
      dialog.current?.close();
    } catch (error) {
      if (!onError(error)) setError(error instanceof AuthRequestError ? error.message : "Enter a valid Hawaii deadline.");
    } finally { setBusy(false); }
  }

  const { policy } = settings;
  return (
    <section className="card space-y-4 p-5 sm:p-7" aria-labelledby="collection-settings">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="collection-settings" className="text-xl font-semibold">Submission availability</h2>
        {!settings.collectionLocked && <button className="btn btn-quiet" type="button" onClick={() => {
          setError("");
          dialog.current?.querySelector("form")?.reset();
          dialog.current?.showModal();
        }}>Edit availability</button>}
      </div>
      <div className="flex flex-wrap gap-2">
        {competitionTasks.map((task) => <StatusChip key={task} variant={policy.tasks[task].available ? "accent" : "pending"}>
          {taskLabels[task]} · {policy.tasks[task].available ? "Open" : "Closed"}
        </StatusChip>)}
      </div>
      {settings.collectionLocked && <p className="hint">Production collection is closed for onboarding.</p>}
      <p className="text-sm">Collection switch {settings.enabled ? "on" : "off"} · {policy.closesAt
        ? <>Finalize before <time dateTime={policy.closesAt}>{formatHst(policy.closesAt)}</time></> : "No deadline configured"}
        {policy.opensAt && <> · Opens <time dateTime={policy.opensAt}>{formatHst(policy.opensAt)}</time></>}</p>
      <p className="hint">{formatBytes(policy.maxFileBytes)} per file · {formatBytes(policy.maxBatchBytes)} per batch · {formatBytes(policy.maxTeamBytes)} per team · {policy.concurrentUploads} concurrent uploads per team</p>
      <p className="hint">{competitionTasks.map((task) => {
        const { minFiles, maxFiles, formats } = policy.tasks[task];
        const count = minFiles === maxFiles ? minFiles : `${minFiles}–${maxFiles}`;
        return `${taskLabels[task]} · ${count} ${maxFiles === 1 ? "file" : "files"} (${formats.map(({ extension }) => extension).join(", ") || "disabled"})`;
      }).join(" · ")}</p>
      {policy.selectLatest && <p>Latest finalized competition receipt per team and task selected for scoring.</p>}
      <p className="hint">Resubmission {policy.allowResubmissions ? "allowed, with all received attempts retained" : "disabled after a received attempt"}</p>
      <dialog ref={dialog} className="tone-navy m-auto max-h-[90svh] w-[min(36rem,calc(100%-2rem))] overflow-y-auto rounded-card border border-(--line) p-6 backdrop:bg-(--overlay)"
        aria-labelledby="confirm-availability" onCancel={(event) => { if (busy) event.preventDefault(); }}>
        <h3 id="confirm-availability" className="text-xl font-semibold">Change submission availability?</h3>
        <form key={settings.revision} className="mt-4 space-y-4" onSubmit={(event) => { event.preventDefault(); void save(new FormData(event.currentTarget)); }}>
          <Notice tone="warning">Availability changes affect new transfers and finalization as soon as you apply them.</Notice>
          <label className="flex items-center gap-2"><input name="enabled" type="checkbox" defaultChecked={settings.enabled} /> Enable submission collection</label>
          <fieldset className="space-y-2">
            <legend className="field-label">Enabled tasks</legend>
            {competitionTasks.map((task) => <label key={task} className="flex items-center gap-2">
              <input name={task} type="checkbox" defaultChecked={settings.taskEnabled[task]} /> {taskLabels[task]}
            </label>)}
          </fieldset>
          <label className="block space-y-1"><span className="field-label">Finalization deadline in Hawaii time</span>
            <input className="field" type="datetime-local" name="deadline" defaultValue={localDeadline} />
          </label>
          <p className="hint">The production deadline is fixed by the committee.</p>
          {error && <Notice tone="error" role="alert">{error}</Notice>}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-quiet" type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Applying…" : "Apply availability change"}</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

export function OrganizerDashboard({ onSessionError }: { onSessionError(error: unknown): boolean }) {
  const [overview, setOverview] = useState<OrganizerOverview>();
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback((signal?: AbortSignal) => {
    authRequest<OrganizerOverview>(`${organizerSubmissionApi}/overview`, { signal })
      .then((data) => { setOverview(data); setError(false); })
      .catch((error) => { if (!signal?.aborted && !onSessionError(error)) setError(true); });
  }, [onSessionError]);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (error) return <Notice tone="error" role="alert">Organizer activity is unavailable.{" "}
    <button type="button" className="link" onClick={() => load()}>Retry</button></Notice>;
  if (!overview) return <p role="status">Loading organizer activity…</p>;
  return (
    <div className="space-y-6">
      {saved && <Notice tone="success" role="status">Submission availability saved.</Notice>}
      <CollectionSettings settings={overview.settings} onError={onSessionError}
        onSaved={(settings) => { setOverview({ ...overview, settings }); setSaved(true); }} />
      {(["competition", "test"] as const).map((eligibility) => (
        <section key={eligibility} className="card space-y-4 p-5 sm:p-7" aria-labelledby={`activity-${eligibility}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold" id={`activity-${eligibility}`}>{eligibility === "test" ? "Noncompetitive test team" : "Competition teams"}</h2>
            <Link className="btn btn-quiet" href={eligibility === "test" ? "/admin/submissions?eligibility=test" : "/admin/submissions"}>
              Review {eligibility === "test" ? "test" : "competition"} submissions
            </Link>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {overview.teams.filter((team) => team.eligibility === eligibility).map((team) => (
              <article className="rounded-card border border-(--line) p-4 space-y-2" key={team.id}>
                <h3 className="font-semibold wrap-anywhere">{team.displayName}</h3>
                <StatusChip>{team.onboardingComplete ? "Profile complete" : "Profile incomplete"}</StatusChip>
                <ul className="divide-y divide-(--line) text-sm">
                  {team.activity.map((activity) => <li className="py-2" key={activity.task}>
                    <strong>{taskLabels[activity.task]}</strong> · {activity.finalized} finalized
                    {activity.draftStatus && <> · {activity.draftStatus}</>}
                    {activity.latestFinalizedAt && <p className="hint">Latest <time dateTime={activity.latestFinalizedAt}>{formatHst(activity.latestFinalizedAt)}</time> · Validation {activity.latestValidationStatus?.replace("_", " ")}</p>}
                  </li>)}
                </ul>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
