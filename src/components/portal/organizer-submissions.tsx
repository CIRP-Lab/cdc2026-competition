"use client";

import { SampleChecks } from "./sample-checks";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { taskLabels } from "@/content/portal";
import { formatBytes } from "@/lib/format";
import { authRequest, AuthRequestError } from "@/services/auth/client";
import type { TeamListResponse, TeamSummary } from "@/services/profile/contracts";
import {
  competitionTasks, maxExportBatches, organizerPreviewMaxBytes, organizerSubmissionApi as api, transferStates, validationStates,
  type ExportManifest, type ManifestBatch, type OrganizerSubmission, type OrganizerSubmissionList, type PreparedExport,
} from "@/services/submissions/organizer-contracts";
import { formatHst, transportLabel } from "./submission-receipts";

type SessionError = (error: unknown) => boolean;
const displayState = (value: string) => value.replaceAll("_", " ");

function BatchInspection({ row, onClose, onSessionError }: {
  row: OrganizerSubmission; onClose(): void; onSessionError: SessionError;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [batch, setBatch] = useState<ManifestBatch>();
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ fileId: string; text?: string }>();
  const [copy, setCopy] = useState("");
  const path = `${api}/${row.id}`;
  useEffect(() => {
    const controller = new AbortController();
    dialog.current?.showModal();
    authRequest<ExportManifest>(`${path}/manifest`, { signal: controller.signal })
      .then((manifest) => setBatch(manifest.batches[0]))
      .catch((error) => {
        if (!controller.signal.aborted && !onSessionError(error)) setError(error instanceof AuthRequestError ? error.message : "Could not load the batch.");
      });
    return () => controller.abort();
  }, [path, onSessionError]);

  async function showPreview(fileId: string) {
    if (preview?.fileId === fileId) { setPreview(undefined); return; }
    setError("");
    setPreview({ fileId });
    try {
      const { text } = await authRequest<{ text: string }>(`${path}/files/${fileId}/preview`);
      setPreview((current) => current?.fileId === fileId ? { fileId, text } : current);
    } catch (error) {
      if (!onSessionError(error)) setError(error instanceof AuthRequestError ? error.message : "Could not load the preview.");
      setPreview((current) => current?.fileId === fileId ? undefined : current);
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="organizer-batch-heading"
      className="tone-navy m-auto max-h-[90svh] w-[min(52rem,calc(100%-2rem))] overflow-y-auto rounded-card border border-(--line) p-5 sm:p-7 backdrop:bg-(--overlay)">
      <div className="flex flex-wrap justify-between gap-3">
        <h2 className="text-xl font-semibold" id="organizer-batch-heading">Submission files</h2>
        <button type="button" className="btn btn-quiet" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      {!batch && !error && <p role="status">Loading submission metadata…</p>}
      {batch && <div className="mt-3 space-y-3">
        <p className="wrap-anywhere">{batch.teamName} · {taskLabels[batch.task]} · {formatHst(batch.finalizedAt)}</p>
        <p className="hint wrap-anywhere">Team ID {batch.teamId} · Batch ID {batch.batchId}</p>
        <p className="wrap-anywhere">Receipt <code>{batch.receiptId}</code></p>
        <p className="hint">{batch.fileCount} {batch.fileCount === 1 ? "file" : "files"} · {formatBytes(batch.totalBytes)} · Validation {displayState(batch.validationStatus)} · Evaluation {displayState(batch.evaluationStatus)}</p>
        <button type="button" className="btn btn-quiet" onClick={() => {
          navigator.clipboard.writeText(batch.receiptId).then(() => setCopy("Receipt ID copied."), () => setCopy("Select the receipt ID to copy it."));
        }}>Copy receipt ID</button>{" "}<span role="status" className="hint">{copy}</span>
        <ul className="divide-y divide-(--line) rounded-card border border-(--line)">
          {batch.files.map((file) => <li className="space-y-2 p-3 text-sm" key={file.fileId}>
            <div className="flex flex-wrap items-center gap-3">
              <a className="link wrap-anywhere" href={`${path}/files/${file.fileId}`} target="_blank" rel="noreferrer">{file.originalFilename}</a>
              <span className="hint">{formatBytes(file.byteLength)} · {transportLabel(file.transportStatus)}</span>
              {file.byteLength <= organizerPreviewMaxBytes && file.mediaType === "application/json" && (
                <button type="button" className="btn btn-quiet" aria-expanded={preview?.fileId === file.fileId}
                  onClick={() => void showPreview(file.fileId)}>{preview?.fileId === file.fileId ? "Hide preview" : "Preview JSON"}</button>
              )}
            </div>
            <p className="hint wrap-anywhere">SHA-256 <code>{file.sha256}</code> · Uploaded {formatHst(file.uploadedAt)}</p>
            {preview?.fileId === file.fileId && (preview.text === undefined ? <p role="status">Loading preview…</p>
              : <pre className="max-h-64 overflow-auto rounded-control border border-(--line) p-3 whitespace-pre-wrap wrap-anywhere" tabIndex={0}>{preview.text}</pre>)}
          </li>)}
        </ul>
      </div>}
    </dialog>
  );
}

const initialFilters = { status: "received", task: "", team: "", validation: "" };

export function OrganizerSubmissions({ onSessionError }: { onSessionError: SessionError }) {
  const params = useSearchParams();
  const [eligibility, setEligibility] = useState(params.get("eligibility") === "test" ? "test" : "competition");
  const [filters, setFilters] = useState(initialFilters);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [list, setList] = useState<OrganizerSubmissionList>();
  const [inspection, setInspection] = useState<OrganizerSubmission>();
  const [selection, setSelection] = useState<Record<string, OrganizerSubmission>>({});
  const [includeTest, setIncludeTest] = useState(false);
  const [prepared, setPrepared] = useState<PreparedExport>();
  const exportIntent = useRef<{ key: string; id: string } | null>(null);
  const [error, setError] = useState("");
  const [exportError, setExportError] = useState("");
  const [busy, setBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const chosen = Object.values(selection);

  useEffect(() => {
    const controller = new AbortController();
    authRequest<TeamListResponse>("/api/admin/teams", { signal: controller.signal })
      .then(({ teams }) => setTeams(teams))
      .catch((error) => { if (!controller.signal.aborted && !onSessionError(error)) setError("Could not load team filters."); });
    return () => controller.abort();
  }, [onSessionError]);

  const load = useCallback((signal?: AbortSignal, before?: string) => {
    const query = new URLSearchParams({ eligibility });
    for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
    if (before) query.set("before", before);
    return authRequest<OrganizerSubmissionList>(`${api}?${query}`, { signal })
      .then((result) => {
        setError("");
        setList((current) => before && current ? { ...result, submissions: [...current.submissions,
          ...result.submissions.filter((row) => !current.submissions.some((item) => item.id === row.id))] } : result);
      })
      .catch((error) => { if (!signal?.aborted && !onSessionError(error)) setError("Could not load the submission table."); });
  }, [eligibility, filters, onSessionError]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  function setFilter(key: keyof typeof initialFilters, value: string) {
    setError("");
    setList(undefined);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  async function prepare() {
    if (!chosen.length || exportBusy) return;
    setExportError("");
    setExportBusy(true);
    try {
      const batchIds = chosen.map((row) => row.id).sort();
      const key = JSON.stringify([batchIds, includeTest]);
      if (exportIntent.current?.key !== key) exportIntent.current = { key, id: crypto.randomUUID() };
      const result = await authRequest<PreparedExport>(`${api}/export`, { method: "POST",
        body: { exportId: exportIntent.current.id, batchIds, includeTest } });
      setPrepared(result);
    } catch (error) {
      if (!onSessionError(error)) setExportError(error instanceof AuthRequestError ? error.message : "Could not prepare the export.");
    } finally { setExportBusy(false); }
  }

  async function refreshExport(id: string) {
    setExportError("");
    try {
      const { status } = await authRequest<Pick<PreparedExport, "status">>(`${api}/export/${id}/status`);
      setPrepared((prior) => prior?.id === id ? { ...prior, status } : prior);
    } catch (error) {
      if (!onSessionError(error)) setExportError("Could not check the export status.");
    }
  }

  return (
    <section aria-labelledby="received-heading" className="space-y-4">
      <h2 id="received-heading" className="text-xl font-semibold">Submission management</h2>
      {list?.closesAt && <p>Finalize before <time dateTime={list.closesAt}>{formatHst(list.closesAt)}</time></p>}
      {list?.selectLatest && <p className="hint">Refresh before exporting. Selected for scoring marks the latest finalized competition receipt per team and task. Export checkboxes are independent.</p>}
      <SampleChecks teams={teams} onSessionError={onSessionError} />
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <legend className="sr-only">Submission filters</legend>
        <div><label className="field-label" htmlFor="filter-eligibility">Team eligibility</label>
          <select className="field" id="filter-eligibility" value={eligibility} onChange={(event) => {
            setList(undefined); setError(""); setEligibility(event.target.value); setFilters((current) => ({ ...current, team: "" }));
          }}>
            <option value="competition">Competition teams</option><option value="test">Noncompetitive test team</option>
          </select>
        </div>
        <div><label className="field-label" htmlFor="filter-team">Team</label>
          <select className="field" id="filter-team" value={filters.team} onChange={(event) => setFilter("team", event.target.value)}>
            <option value="">All teams</option>
            {teams.filter((team) => team.eligibility === eligibility).map((team) => <option key={team.id} value={team.id}>{team.displayName}</option>)}
          </select>
        </div>
        <div><label className="field-label" htmlFor="filter-task">Task</label>
          <select className="field" id="filter-task" value={filters.task} onChange={(event) => setFilter("task", event.target.value)}>
            <option value="">All tasks</option>{competitionTasks.map((task) => <option key={task} value={task}>{taskLabels[task]}</option>)}
          </select>
        </div>
        <div><label className="field-label" htmlFor="filter-transfer">Transfer status</label>
          <select className="field" id="filter-transfer" value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
            <option value="all">All statuses</option>{transferStates.map((state) => <option key={state} value={state}>{displayState(state)}</option>)}
          </select>
        </div>
        <div><label className="field-label" htmlFor="filter-validation">Validation status</label>
          <select className="field" id="filter-validation" value={filters.validation} onChange={(event) => setFilter("validation", event.target.value)}>
            <option value="">All statuses</option>{validationStates.map((state) => <option key={state} value={state}>{displayState(state)}</option>)}
          </select>
        </div>
      </fieldset>
      {error && <Notice tone="error" role="alert">{error} <button type="button" className="link" onClick={() => void load()}>Retry</button></Notice>}
      {!list && !error && <p role="status">Loading submissions…</p>}
      {list?.submissions.length === 0 && <p className="hint">{filters.status === "received" ? "No finalized submissions yet." : "No submissions match these filters."}</p>}
      {!!list?.submissions.length && <div className="overflow-x-auto rounded-card border border-(--line)" role="region" aria-label="Organizer submission table" tabIndex={0}>
        <table className="w-full min-w-[59rem] text-left text-sm">
          <thead><tr className="border-b border-(--line)">
            {["Export", "Team / task", "Receipt / time", "Files", "Transfer", "Validation", "Evaluation", "Files action"].map((label) =>
              <th key={label} scope="col" className="p-3">{label}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-(--line)">
            {list.submissions.map((row) => <tr key={row.id}>
              <td className="p-3">{row.receiptId && <input type="checkbox" aria-label={`Select receipt ${row.receiptId}`} checked={!!selection[row.id]}
                disabled={(!selection[row.id] && chosen.length >= maxExportBatches) || (row.eligibility === "test" && !includeTest)}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setSelection((current) => {
                    const next = { ...current };
                    if (checked) next[row.id] = row;
                    else delete next[row.id];
                    return next;
                  });
                }} />}</td>
              <td className="p-3"><strong>{row.teamName}</strong><p className="hint">{taskLabels[row.task]}</p></td>
              <td className="p-3">{row.receiptId && <><code>{row.receiptId}</code>{!!row.selected && <p className="font-semibold">Selected for scoring</p>}<p className="hint">{row.finalizedAt && formatHst(row.finalizedAt)}</p></>}</td>
              <td className="p-3">{row.status === "received" ? row.fileCount : `${row.uploadedFiles}/${row.fileCount}`}<p className="hint">{formatBytes(row.totalBytes)}</p></td>
              <td className="p-3">{displayState(row.status)}</td>
              <td className="p-3">{displayState(row.validationStatus)}</td>
              <td className="p-3">{displayState(row.evaluationStatus)}</td>
              <td className="p-3">{row.status === "received" && <button type="button" className="btn btn-quiet" onClick={() => setInspection(row)}>Show files</button>}</td>
            </tr>)}
          </tbody>
        </table>
      </div>}
      {list?.next && <button className="btn btn-quiet" type="button" disabled={busy} onClick={async () => {
        setBusy(true); try { await load(undefined, list.next ?? undefined); } finally { setBusy(false); }
      }}>Load more submissions</button>}
      {inspection && <BatchInspection row={inspection} onClose={() => setInspection(undefined)} onSessionError={onSessionError} />}
      <section className="card space-y-3 p-5" aria-labelledby="operational-export">
        <h3 className="text-lg font-semibold" id="operational-export">Operational export</h3>
        <p className="hint">Select finalized receipts across filters to prepare an offline export. Preparing an export does not change scoring selection.</p>
        <label className="flex items-center gap-2"><input type="checkbox" checked={includeTest} onChange={(event) => {
          setIncludeTest(event.target.checked);
          if (!event.target.checked) setSelection((current) => Object.fromEntries(Object.entries(current).filter(([, row]) => row.eligibility === "competition")));
        }} /> Include noncompetitive test batches</label>
        <div className="flex flex-wrap items-center gap-2">
          <span role="status" className="text-sm">{chosen.length} of {maxExportBatches} receipts selected</span>
          <button className="btn btn-primary" type="button" disabled={!chosen.length || exportBusy} onClick={() => void prepare()}>{exportBusy ? "Preparing…" : "Prepare export"}</button>
          {chosen.length > 0 && <button className="btn btn-quiet" type="button" onClick={() => setSelection({})}>Clear selection</button>}
        </div>
        {exportError && <Notice tone="error" role="alert">{exportError}</Notice>}
        {prepared && <Notice tone={prepared.status === "failed" ? "warning" : "info"} role="status">
          <p>Export {prepared.status} · {prepared.manifest.selectedReceiptIds.length} {prepared.manifest.selectedReceiptIds.length === 1 ? "receipt" : "receipts"}</p>
          <p className="wrap-anywhere">Export ID <code>{prepared.id}</code></p>
          <p className="hint">Run the organizer export utility with this ID and the current portal origin to retrieve and verify the selected files.</p>
          <button className="link" type="button" onClick={() => void refreshExport(prepared.id)}>Refresh export status</button>
        </Notice>}
      </section>
    </section>
  );
}
