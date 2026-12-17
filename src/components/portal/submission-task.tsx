"use client";

import { FileArchive, FileJson, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { taskLabels } from "@/content/portal";
import { formatBytes } from "@/lib/format";
import { authRequest, AuthRequestError } from "@/services/auth/client";
import { transferSubmissionFile } from "@/services/submissions/client";
import type {
  ReceivedSubmission, SubmissionBatch, SubmissionFile, SubmissionFileInput, SubmissionPolicy,
} from "@/services/submissions/contracts";
import type { CompetitionTask } from "@/types/portal";
import { formatHst, transportLabel } from "./submission-receipts";

const api = "/api/submissions";
function withoutFile<T>(current: Record<string, T>, id: string) {
  const next = { ...current };
  delete next[id];
  return next;
}
type BatchResponse = { batch: SubmissionBatch };
type Selected = SubmissionFileInput & { file: File };
type TransferState = { loaded: number; error?: string };

function packagingHint(task: CompetitionTask, limits: SubmissionPolicy["tasks"][CompetitionTask]) {
  const extensions = limits.formats.map(({ extension }) => extension);
  if (!extensions.length) return "No upload format is enabled for this task.";
  if (limits.maxFiles === 1 && extensions.length === 1) {
    if (extensions[0] === ".zip" && task === "detection") return "Upload one ZIP archive containing 340 JSON files, one per image. Use a folder named for each chunk ID and retain each image filename stem. The six folder counts are 75, 72, 43, 46, 31 and 73 in chunk order.";
    if (extensions[0] === ".zip" && task === "tracking") return "Upload one ZIP archive containing six JSON files, one per chunk, with each filename matching its chunk ID plus .json.";
    if (extensions[0] === ".json" && task === "prediction") return "Upload one JSON file containing your predictions.";
  }
  return `Choose ${limits.minFiles}–${limits.maxFiles} files per batch (${extensions.join(", ")}).`;
}

function FileIcon({ mediaType }: { mediaType: string }) {
  const Icon = mediaType === "application/zip" ? FileArchive : FileJson;
  return <Icon size={16} className="shrink-0 text-(--accent)" aria-hidden="true" />;
}

export function SubmissionTask({ task, selectedReceipt, number, policy, draft, acknowledged, onBatch, onFinalize, onSessionError, onRefresh }: {
  task: CompetitionTask;
  number: number;
  selectedReceipt?: string;
  policy: SubmissionPolicy;
  draft?: SubmissionBatch;
  acknowledged: boolean;
  onBatch(batch: SubmissionBatch | undefined, task: CompetitionTask): void;
  onFinalize(submission: ReceivedSubmission): void;
  onSessionError(error: unknown): boolean;
  onRefresh(): void;
}) {
  const [selected, setSelected] = useState<Selected[]>([]);
  const [prepared, setPrepared] = useState<Record<string, File>>({});
  const [transfers, setTransfers] = useState<Record<string, TransferState>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [dragging, setDragging] = useState(false);
  const lifetime = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  const title = taskLabels[task];
  const limits = policy.tasks[task];
  const available = limits.available && acknowledged;
  const accepts = limits.formats.map(({ extension }) => extension).join(",");
  const files = draft?.files ?? [];
  const incompatible = [...files, ...selected].some((file) => file.byteLength > policy.maxFileBytes
    || !limits.formats.some((format) => file.mediaType === format.mediaType && file.filename.toLowerCase().endsWith(format.extension)));
  const selectedCount = files.length + selected.length;
  const totalSize = [...files, ...selected].reduce((sum, file) => sum + file.byteLength, 0);
  const uploaded = files.filter((file) => file.status === "uploaded").length;
  const loaded = files.reduce((sum, file) => sum + (file.status === "uploaded" ? file.byteLength : transfers[file.id]?.loaded ?? 0), 0);
  const canSelect = available && !busy && files.length < limits.maxFiles;

  function select(incoming: File[]) {
    if (!canSelect || !incoming.length) return;
    setMessage("");
    const next = limits.maxFiles === 1 ? [] : [...selected];
    for (const file of incoming) {
      const filename = file.name;
      const format = limits.formats.find(({ extension }) => filename.toLowerCase().endsWith(extension));
      if (!format || !file.size || file.size > policy.maxFileBytes) {
        setMessage(`Choose a nonempty ${accepts} file up to ${formatBytes(policy.maxFileBytes)}.`);
        return;
      }
      if ([...files, ...next].some((entry) => entry.filename.normalize("NFC").toLowerCase() === filename.normalize("NFC").toLowerCase())) {
        setMessage("Each filename in a batch must be unique.");
        return;
      }
      next.push({ file, filename, byteLength: file.size, mediaType: format.mediaType });
    }
    if (files.length + next.length > limits.maxFiles
      || [...files, ...next].reduce((sum, file) => sum + file.byteLength, 0) > policy.maxBatchBytes) {
      setMessage(`Choose up to ${limits.maxFiles} files and ${formatBytes(policy.maxBatchBytes)} per batch.`);
      return;
    }
    setSelected(next);
  }

  function errorMessage(error: unknown, fallback: string) {
    return error instanceof AuthRequestError ? error.message : fallback;
  }

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    const signal = lifetime.current?.signal;
    if (busy || !signal || signal.aborted) return;
    setBusy(true);
    setMessage("");
    try { await operation(signal); }
    catch (error) {
      if (!signal.aborted && !onSessionError(error)) {
        setMessage(errorMessage(error, "The operation could not be completed."));
        if (error instanceof AuthRequestError && error.code !== "SUBMISSION_LIMIT") onRefresh();
      }
    } finally { if (!signal.aborted) setBusy(false); }
  }

  async function upload(batchId: string, entry: SubmissionFile, file: File, signal: AbortSignal) {
    try {
      if (entry.mediaType === "application/json" && file.size > 256 * 1024) {
        // The Worker streams larger originals. Give browser users a full syntax check too.
        try { JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer())); }
        catch { throw new AuthRequestError("INVALID_SUBMISSION_JSON", "Correct the UTF-8 JSON syntax and select the corrected file."); }
      }
      const { batch } = await transferSubmissionFile(`${api}/${batchId}/files/${entry.id}`, file, entry.mediaType,
        (loaded) => setTransfers((current) => ({ ...current, [entry.id]: { loaded } })), signal);
      onBatch(batch, task);
      setPrepared((current) => withoutFile(current, entry.id));
      setTransfers((current) => withoutFile(current, entry.id));
    } catch (error) {
      if (signal.aborted || onSessionError(error)) throw error;
      setTransfers((current) => ({ ...current, [entry.id]: { loaded: 0, error: errorMessage(error, "Transfer failed.") } }));
      if (error instanceof AuthRequestError && ["SUBMISSIONS_CLOSED", "SUBMISSION_CONFLICT"].includes(error.code)) onRefresh();
    }
  }

  function uploadSelected() {
    void run(async (signal) => {
      const manifest = selected.map(({ filename, byteLength, mediaType }) => ({ filename, byteLength, mediaType }));
      const path = draft ? `${api}/${draft.id}/files` : api;
      const { batch } = await authRequest<BatchResponse>(path, {
        method: "POST", body: draft ? { files: manifest } : { task, files: manifest }, signal,
      });
      const byName = new Map(selected.map((entry) => [entry.filename, entry.file]));
      const fresh = batch.files.flatMap((entry) => {
        const file = byName.get(entry.filename);
        return file ? [{ entry, file }] : [];
      });
      setPrepared((current) => ({ ...current, ...Object.fromEntries(fresh.map(({ entry, file }) => [entry.id, file])) }));
      setSelected([]);
      onBatch(batch, task);
      for (const { entry, file } of fresh) await upload(batch.id, entry, file, signal);
    });
  }

  function retry(entry: SubmissionFile) {
    const file = prepared[entry.id];
    if (draft && file) void run((signal) => upload(draft.id, entry, file, signal));
  }

  function remove(entry: SubmissionFile) {
    if (!draft) return;
    void run(async (signal) => {
      const { batch } = await authRequest<BatchResponse>(`${api}/${draft.id}/files/${entry.id}`, { method: "DELETE", signal });
      onBatch(batch, task);
      setPrepared((current) => withoutFile(current, entry.id));
      setTransfers((current) => withoutFile(current, entry.id));
    });
  }

  function finalize() {
    if (!draft) return;
    void run(async (signal) => {
      const { submission } = await authRequest<{ submission: ReceivedSubmission }>(`${api}/${draft.id}/finalize`, { method: "POST", signal });
      onBatch(undefined, task);
      setPrepared({});
      setTransfers({});
      onFinalize(submission);
    });
  }

  function abandon() {
    if (!draft) return;
    void run(async (signal) => {
      await authRequest(`${api}/${draft.id}`, { method: "DELETE", signal });
      onBatch(undefined, task);
      setPrepared({});
      setTransfers({});
    });
  }

  return (
    <section aria-labelledby={`task-upload-${task}`} className="card scroll-mt-24 p-5 sm:p-7" aria-busy={busy}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full border border-(--accent) text-sm font-semibold text-(--accent)">{number}</span>
          <h2 className="text-xl font-semibold" id={`task-upload-${task}`}>{title}</h2>
        </div>
        <StatusChip>{limits.maxFiles === 1 ? "One file per batch" : `Up to ${limits.maxFiles} files per batch`}</StatusChip>
      </div>
      <p className="mt-3 text-sm text-(--body)">{packagingHint(task, limits)}</p>
      <p className="hint">{limits.available ? "Open" : "Closed"} · {formatBytes(policy.maxFileBytes)} maximum per file
        {policy.closesAt && <> · Finalize before <time dateTime={policy.closesAt}>{formatHst(policy.closesAt)}</time></>}</p>
      <p className="hint">{policy.allowResubmissions && limits.available ? "You can resubmit this task before the deadline. Finalized receipts remain in history." : "Resubmissions are currently unavailable."}</p>
      {selectedReceipt && <p className="text-sm wrap-anywhere">Selected for scoring · receipt <code>{selectedReceipt}</code></p>}
      {task === "prediction" && <div className="mt-3 space-y-2 text-sm">
        <p>Observe 10 consecutive frames and predict fish center coordinates in pixels for the next 10. Advance one frame at a time within each chunk. Start over for each new chunk. Never use future frames to generate predictions. Omitted windows receive zero during evaluation.</p>
        <table className="w-full max-w-md text-left">
          <caption className="text-left">Sliding windows · 226 across six chunks</caption>
          <thead><tr><th>Window</th><th>Observed</th><th>Predicted</th></tr></thead>
          <tbody>{[1,2,3].map(n => <tr key={n}><th scope="row">{n}</th><td>{n}–{n+9}</td><td>{n+10}–{n+19}</td></tr>)}</tbody>
        </table>
      </div>}
      <p className="hint">Check submission history below for receipts. If interrupted, refresh, reselect the same file if prompted and retry. Finalize before closing. Earlier receipts remain intact.</p>
      {incompatible && <Notice tone="warning">The upload requirements changed. Remove incompatible files and choose replacements.</Notice>}
      <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-3 lg:col-span-5">
          <label className={`flex min-h-32 flex-col items-center justify-center gap-1.5 rounded-card border border-dashed px-4 py-6 text-center text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-(--focus) ${canSelect ? "cursor-pointer border-(--accent)" : "cursor-not-allowed opacity-70"} ${dragging ? "bg-(--surface-strong)" : ""}`}
            onDragOver={(event) => { event.preventDefault(); if (canSelect) setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); select(Array.from(event.dataTransfer.files)); }}>
            <Upload size={22} aria-hidden="true" className="text-(--accent)" />
            <span className="font-medium text-(--strong)">{limits.maxFiles === 1 ? "Choose a file" : "Choose files"}<span className="sr-only"> for {title}</span></span>
            <span className="hint">or drop here · {accepts || "uploads unavailable"}</span>
            <input type="file" className="sr-only" accept={accepts} multiple={limits.maxFiles > 1} disabled={!canSelect}
              onChange={(event) => { select(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ""; }} />
          </label>
          <button type="button" className="btn btn-quiet w-full" disabled={!available || busy || incompatible || !selected.length}
            onClick={uploadSelected}>Upload selected files</button>
          {!limits.available && <p className="hint">Submissions for this task are unavailable.</p>}
        </div>
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <p aria-live="polite" className="text-sm text-(--body)">{selectedCount} selected · {formatBytes(totalSize)} · {uploaded} uploaded</p>
          {selectedCount > 0 && <progress className="h-2 w-full accent-(--accent)" aria-label={`${title} batch transfer progress`}
            max={totalSize || 1} value={loaded} />}
          {selectedCount > 0 && (
            <ul className="divide-y divide-(--line) rounded-card border border-(--line) text-sm">
              {selected.map((file) => (
                <li key={file.filename} className="flex items-center gap-3 p-3">
                  <FileIcon mediaType={file.mediaType} />
                  <div className="min-w-0 flex-1 wrap-anywhere">{file.filename}<p className="hint">{formatBytes(file.byteLength)} · Selected</p></div>
                  <button type="button" className="btn btn-quiet" disabled={busy} aria-label={`Remove ${file.filename}`}
                    onClick={() => setSelected((items) => items.filter((item) => item !== file))}><Trash2 size={16} aria-hidden="true" /></button>
                </li>
              ))}
              {files.map((file) => {
                const transfer = transfers[file.id];
                const pending = file.status !== "uploaded";
                return (
                  <li key={file.id} className="space-y-2 p-3">
                    <div className="flex items-center gap-3">
                      <FileIcon mediaType={file.mediaType} />
                      <div className="min-w-0 flex-1 wrap-anywhere">{file.filename}
                        <p className="hint">{formatBytes(file.byteLength)} · {pending
                          ? transfer?.error ? "Transfer failed" : file.status === "uploading" || busy && transfer ? "Uploading" : "Awaiting transfer"
                          : `Uploaded · ${transportLabel(file.transportStatus)}`}</p>
                      </div>
                      <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => remove(file)}
                        aria-label={`Remove ${file.filename}`}><Trash2 size={16} aria-hidden="true" /></button>
                    </div>
                    {pending && transfer && !transfer.error &&
                      <progress className="h-2 w-full accent-(--accent)" aria-label={`Transfer progress for ${file.filename}`} max={file.byteLength} value={transfer.loaded} />}
                    {pending && transfer?.error && <Notice tone="error" role="alert">{transfer.error}</Notice>}
                    {pending && prepared[file.id] && <button type="button" className="btn btn-quiet" disabled={busy || !available}
                      onClick={() => retry(file)}>Retry {file.filename}</button>}
                    {pending && !prepared[file.id] && (
                      <label className="block space-y-1">
                        <span className="hint">Choose file again for {file.filename}</span>
                        <input type="file" className="field" accept={accepts} disabled={busy || !available}
                          onChange={(event) => {
                            const chosen = event.currentTarget.files?.[0];
                            if (chosen?.name.normalize("NFC") === file.filename.normalize("NFC") && chosen.size === file.byteLength) {
                              setPrepared((current) => ({ ...current, [file.id]: chosen }));
                              setMessage("");
                            } else setMessage("Choose a file with the same name and size, or remove this entry and select a replacement.");
                            event.currentTarget.value = "";
                          }} />
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {message && <Notice tone="error" role="alert">{message}</Notice>}
          {draft && (
            <>
              <p className="hint">Draft expires <time dateTime={draft.expiresAt}>{formatHst(draft.expiresAt)}</time>.</p>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-primary" type="button" onClick={finalize}
                  disabled={busy || !available || incompatible || selected.length > 0 || files.length < limits.minFiles || files.length > limits.maxFiles || uploaded !== files.length}>
                  Finalize batch
                </button>
                <button className="btn btn-quiet" type="button" disabled={busy} onClick={abandon}>Discard draft</button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
