"use client";

import { useState } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { taskLabels } from "@/content/portal";
import { formatBytes } from "@/lib/format";
import { authRequest, AuthRequestError } from "@/services/auth/client";
import type { ReceivedSubmission, SubmissionBatch, SubmissionFile } from "@/services/submissions/contracts";

const hawaiiTime = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Pacific/Honolulu",
});
export const formatHst = (iso: string) => `${hawaiiTime.format(new Date(iso))} HST`;

export function transportLabel(status: SubmissionFile["transportStatus"]) {
  if (status === "zip_signature_checked") return "ZIP headers checked";
  if (status === "json_syntax_checked") return "JSON syntax checked";
  return "JSON syntax pending";
}

export function SubmissionReceiptCard({ submission, selected, onSessionError }: {
  selected?: boolean; submission: ReceivedSubmission;
  onSessionError(error: unknown): boolean;
}) {
  const { id, receipt, validationStatus, evaluationStatus } = submission;
  const [detail, setDetail] = useState<SubmissionBatch>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const api = `/api/submissions/${id}`;

  async function showFiles() {
    if (detail) {
      setDetail(undefined);
      return;
    }
    setBusy(true);
    setMessage("");
    try { setDetail((await authRequest<{ batch: SubmissionBatch }>(api)).batch); }
    catch (error) {
      if (!onSessionError(error)) setMessage(error instanceof AuthRequestError ? error.message : "Could not load files.");
    } finally { setBusy(false); }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(receipt.id);
      setCopyStatus("Receipt ID copied.");
    } catch {
      setCopyStatus("Select the receipt ID to copy it.");
    }
  }

  return (
    <li className="card space-y-3 p-4">
      <p className="font-semibold text-(--strong) wrap-anywhere">Receipt <code>{receipt.id}</code></p>
      <p className="text-sm text-(--body)">
        {receipt.teamName} · {taskLabels[receipt.task]} · {receipt.fileCount} {receipt.fileCount === 1 ? "file" : "files"} ·{" "}
        {formatBytes(receipt.totalBytes)} · <time dateTime={receipt.finalizedAt}>{formatHst(receipt.finalizedAt)}</time>
      </p>
      <div className="flex flex-wrap gap-2">
        <StatusChip variant="accent">Received</StatusChip>
        {selected && <StatusChip variant="accent">Selected for scoring</StatusChip>}
        <StatusChip>Format validation {validationStatus.replace("_", " ")}</StatusChip>
        <StatusChip>Evaluation {evaluationStatus === "not_evaluated" ? "not started" : evaluationStatus}</StatusChip>
        {receipt.eligibility === "test" && <StatusChip>Noncompetitive test</StatusChip>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-quiet" type="button" onClick={() => void copy()}>Copy receipt ID</button>
        <button className="btn btn-quiet" type="button" onClick={() => void showFiles()} disabled={busy}
          aria-expanded={!!detail}>{busy ? "Loading files…" : detail ? "Hide files" : "Show files"}</button>
        <span role="status" className="hint">{copyStatus}</span>
      </div>
      {message && <Notice tone="error" role="alert">{message}</Notice>}
      {detail && (
        <ul className="divide-y divide-(--line) text-sm">
          {detail.files.map((file) => (
            <li key={file.id} className="flex flex-wrap justify-between gap-2 py-2">
              <a className="link wrap-anywhere" href={`${api}/files/${file.id}`} download={file.filename}>{file.filename}</a>
              <span className="text-(--muted)">{formatBytes(file.byteLength)} ·{" "}
                {transportLabel(file.transportStatus)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
