"use client";

import { AlertTriangle, CheckCircle2, CircleDashed, Clock, FileJson, Loader2, Lock, Trash2, Upload, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { BatchCard, receiptNote } from "@/components/portal/batch-views";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { tasks as competitionTasks } from "@/content/competition";
import { portalTasks } from "@/content/portal";
import { submitCopy } from "@/content/portal-copy";
import { formatBytes } from "@/lib/format";
import { checkJsonFile, parseJsonFile } from "@/lib/validation/json";
import { usePortal } from "@/providers/portal-provider";
import type { FileIssueCode, PortalService, SubmissionAvailability, SubmissionResult } from "@/services/portal/contracts";
import type { CompetitionTask } from "@/types/portal";

type FileCheck = { state: "checking" } | { state: "valid" } | { state: "invalid"; code: FileIssueCode; message: string };
interface Entry { id: number; file: File }

/** Short names for the typed failure codes that the shared validators return. */
const issueLabels: Record<FileIssueCode, string> = {
  "invalid-json": "Invalid JSON",
  "invalid-format": "Invalid format",
  "file-too-large": "Oversized file",
  "missing-file-content": "Invalid format",
  "read-failure": "File could not be read",
};

const collapseAfter = 5;

function CheckLine({ check }: { check: FileCheck | undefined }) {
  if (!check || check.state === "checking") {
    return <span className="flex items-center gap-1.5 text-(--muted)"><Loader2 size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Checking JSON…</span>;
  }
  if (check.state === "valid") {
    return <span className="flex items-center gap-1.5 text-(--success)"><CheckCircle2 size={14} aria-hidden="true" />Valid JSON</span>;
  }
  return (
    <span className="flex items-start gap-1.5 text-(--error)">
      <XCircle size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span><strong className="font-semibold">{issueLabels[check.code]}.</strong> Problem: {check.message}</span>
    </span>
  );
}

interface TaskState { label: string; tone: "neutral" | "accent" | "warn" | "error"; icon: ReactNode; detail: string }

function describeState(args: {
  availability: SubmissionAvailability;
  acknowledged: boolean;
  busy: boolean;
  entries: number;
  problems: number;
  checking: boolean;
  result: SubmissionResult | null;
}): TaskState {
  const { availability, acknowledged, busy, entries, problems, checking, result } = args;
  const icon = (node: ReactNode) => node;
  if (availability.state === "unavailable") {
    const label = availability.code === "resubmission-unavailable" ? "Resubmission unavailable"
      : availability.code === "submissions-closed" || availability.code === "deadline-passed" ? "Submissions closed" : "Unavailable";
    return { label, tone: "warn", icon: icon(<Lock size={16} aria-hidden="true" />), detail: availability.message };
  }
  if (busy) return { label: "Uploading", tone: "neutral", icon: <Loader2 size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />, detail: "Reading and checking the selected files." };
  if (result && !result.ok) {
    if (result.code === "no-files") return { label: "Missing files", tone: "error", icon: <AlertTriangle size={16} aria-hidden="true" />, detail: "Add at least one JSON file before confirming." };
    if (result.code === "upload-failure") return { label: "Upload failed", tone: "error", icon: <XCircle size={16} aria-hidden="true" />, detail: "Nothing was recorded. Your files are still selected, so you can retry." };
    if (result.code === "validation-failure") return { label: "Format validation failed", tone: "error", icon: <XCircle size={16} aria-hidden="true" />, detail: "The demo rejected this batch after reading the files." };
    if (result.code === "invalid-files") {
      const codes = new Set((result.files ?? []).map(({ code }) => code));
      const label = codes.has("invalid-json") ? "Invalid JSON" : codes.has("file-too-large") ? "Oversized file" : "Invalid format";
      return { label, tone: "error", icon: <XCircle size={16} aria-hidden="true" />, detail: "No files were recorded. Fix or remove the files listed below." };
    }
    return { label: "Not submitted", tone: "error", icon: <XCircle size={16} aria-hidden="true" />, detail: result.message };
  }
  if (result?.ok) {
    const pendingValidation = result.batch.validationState === "pending";
    const pendingEvaluation = result.batch.evaluationStatus === "pending";
    return {
      label: "Submission recorded",
      tone: "accent",
      icon: <CheckCircle2 size={16} aria-hidden="true" />,
      detail: pendingValidation ? "Received. Validation is pending." : pendingEvaluation ? "Received and checked. Evaluation is pending." : "Received and checked. It has not been evaluated.",
    };
  }
  if (!acknowledged) return { label: "Waiting for acknowledgement", tone: "neutral", icon: <CircleDashed size={16} aria-hidden="true" />, detail: "Confirm the synthetic-data statement above to enable this section." };
  if (entries === 0) return { label: "Ready", tone: "neutral", icon: <CircleDashed size={16} aria-hidden="true" />, detail: "No files selected yet." };
  if (problems > 0) return { label: "File selected", tone: "error", icon: <AlertTriangle size={16} aria-hidden="true" />, detail: `${problems} of ${entries} ${entries === 1 ? "file has" : "files have"} a problem. Remove or replace ${problems === 1 ? "it" : "them"}.` };
  if (checking) return { label: "File selected", tone: "neutral", icon: <Clock size={16} aria-hidden="true" />, detail: "Checking JSON…" };
  return { label: "Ready to submit", tone: "accent", icon: <CheckCircle2 size={16} aria-hidden="true" />, detail: `${entries} ${entries === 1 ? "file" : "files"} selected and valid JSON.` };
}

function TaskUpload({ task, label, number, enabled, acknowledged, availability, service }: {
  task: CompetitionTask;
  label: string;
  number: number;
  /** True when submissions are open and the acknowledgement is checked. */
  enabled: boolean;
  acknowledged: boolean;
  availability: SubmissionAvailability;
  service: PortalService;
}) {
  const [entries, setEntries] = useState<readonly Entry[]>([]);
  const [checks, setChecks] = useState<Readonly<Record<number, FileCheck>>>({});
  const [result, setResult] = useState<SubmissionResult | null>(null);
  const [selectionMessage, setSelectionMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const nextId = useRef(0);
  const maxFiles = service.maxFilesForTask(task);
  const single = maxFiles === 1;
  const description = competitionTasks.find(({ id }) => id === task)?.description;
  const taskBatches = service.listTeamBatches().filter((batch) => batch.task === task);

  function addFiles(files: readonly File[]) {
    if (!enabled || busy || !files.length) return;
    setSelectionMessage("");
    const alreadySelected = single ? 0 : entries.length;
    if (maxFiles !== undefined && alreadySelected + files.length > maxFiles) {
      setSelectionMessage(`Select up to ${maxFiles} JSON ${maxFiles === 1 ? "file" : "files"} for this demo task.`);
      return;
    }
    const added = files.map((file) => ({ id: nextId.current++, file }));
    setEntries((current) => single ? added : [...current, ...added]);
    setResult(null);
    // Informational pre-check with the shared validators. The service remains the authority on submit.
    for (const { id, file } of added) {
      const problem = checkJsonFile(file, service.limits.maxFileBytes);
      if (problem) {
        setChecks((current) => ({ ...current, [id]: { state: "invalid", ...problem } }));
        continue;
      }
      setChecks((current) => ({ ...current, [id]: { state: "checking" } }));
      void parseJsonFile(file).then((parsed) =>
        setChecks((current) => ({ ...current, [id]: parsed.ok ? { state: "valid" } : { state: "invalid", code: parsed.code, message: parsed.message } })),
      );
    }
  }

  async function confirmSubmission() {
    if (!enabled || busy) return;
    setBusy(true);
    setSelectionMessage("");
    try {
      const response = await service.submitFiles({ task, files: entries.map(({ file }) => file), syntheticOnly: acknowledged });
      setResult(response);
      if (response.ok) {
        setEntries([]);
        setChecks({});
      }
    } finally {
      setBusy(false);
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(Array.from(event.dataTransfer.files));
  }

  const problems = entries.filter(({ id }) => checks[id]?.state === "invalid").length;
  const checking = entries.some(({ id }) => !checks[id] || checks[id].state === "checking");
  const state = describeState({ availability, acknowledged, busy, entries: entries.length, problems, checking, result });
  const totalBytes = entries.reduce((sum, { file }) => sum + file.size, 0);

  const fileList = (
    <ul aria-label={`Selected files for ${label}`} className="divide-y divide-(--line) rounded-card border border-(--line)">
      {entries.map(({ id, file }, index) => (
        <li key={id} className="flex items-start gap-3 p-3 text-sm">
          <FileJson size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-(--accent)" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium break-all text-(--strong)">{file.name}</p>
            <p className="text-xs text-(--muted) tabular-nums">{formatBytes(file.size)}</p>
            <p className="text-xs"><CheckLine check={checks[id]} /></p>
          </div>
          <button type="button" disabled={busy}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-(--muted) hover:text-(--error) disabled:opacity-60"
            aria-label={`Remove ${file.name}, file ${index + 1}`}
            onClick={() => {
              setEntries((current) => current.filter((entry) => entry.id !== id));
              setResult(null);
              setSelectionMessage("");
            }}>
            <Trash2 size={18} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );

  const toneClass = { neutral: "text-(--body)", accent: "text-(--success)", warn: "text-(--warning)", error: "text-(--error)" }[state.tone];

  return (
    <section id={`upload-${task}-section`} aria-labelledby={`upload-${task}`} className="card scroll-mt-24 p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full border border-(--accent) text-sm font-semibold text-(--accent) tabular-nums">{number}</span>
          <div className="min-w-0">
            <h2 id={`upload-${task}`} className="scroll-mt-24 text-xl leading-8 font-semibold">{label}</h2>
            {description && <p className="text-sm leading-6 text-(--muted)">{description}</p>}
          </div>
        </div>
        <StatusChip>{single ? "One JSON file per batch" : "Multiple JSON files"}</StatusChip>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-3 lg:col-span-5">
          <label
            onDragOver={(event) => { if (enabled) { event.preventDefault(); setDragging(true); } }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`flex min-h-32 flex-col items-center justify-center gap-1.5 rounded-card border border-dashed px-4 py-6 text-center text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-(--focus) ${
              enabled ? "cursor-pointer border-(--accent) hover:bg-(--surface-strong)" : "cursor-not-allowed border-(--line) opacity-90"
            } ${dragging ? "bg-(--surface-strong)" : ""}`}
          >
            <Upload size={22} aria-hidden="true" className="text-(--accent)" />
            <span className="font-medium text-(--strong)">{single ? "Choose a JSON file" : "Choose JSON files"}<span className="sr-only"> for {label.toLowerCase()}</span></span>
            <span className="text-xs text-(--muted)">{single ? "Select or drop one .json file for this demo" : "or drop them here · .json only"}</span>
            <input
              type="file"
              accept=".json,application/json"
              multiple={!single}
              disabled={!enabled || busy}
              className="sr-only"
              onChange={(event) => {
                addFiles(Array.from(event.currentTarget.files ?? []));
                event.currentTarget.value = "";
              }}
            />
          </label>

          <button type="button" className="btn btn-quiet w-full" disabled={!enabled || busy}
            onClick={() => addFiles([service.createExampleFile(task)])}>
            <FileJson size={16} aria-hidden="true" />
            Add built-in example
          </button>
          <p className="hint">The built-in example is an invented synthetic file.</p>
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-7">
          <p aria-live="polite" className={`flex items-start gap-2 text-sm ${toneClass}`}>
            <span className="mt-0.5 shrink-0">{state.icon}</span>
            <span><strong className="font-semibold">{state.label}.</strong> <span className="text-(--body)">{state.detail}</span></span>
          </p>

          {entries.length > 0 && (
            entries.length > collapseAfter ? (
              <details className="rounded-card border border-(--line)">
                <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-4 text-sm font-medium text-(--strong)">
                  <span>{entries.length} files selected</span>
                  <span className="text-xs font-normal text-(--muted) tabular-nums">{formatBytes(totalBytes)} total · show list</span>
                </summary>
                <div className="max-h-80 overflow-y-auto p-2">{fileList}</div>
              </details>
            ) : fileList
          )}

          {problems > 0 && (
            <p className="flex items-start gap-2 text-sm text-(--body)">
              <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-(--warning)" />
              The whole batch is rejected if any selected file has a problem. Remove or replace the files marked above.
            </p>
          )}

          {result && !result.ok ? (
            <Notice tone="error" role="alert">
              <p className="font-medium text-(--strong)">{result.message}</p>
              {result.files && (
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {result.files.map(({ filename, code, message }, index) => (
                    <li key={index} className="break-words">{filename} — <strong className="font-semibold">{issueLabels[code]}:</strong> {message}</li>
                  ))}
                </ul>
              )}
            </Notice>
          ) : selectionMessage ? (
            <Notice tone="error" role="alert">{selectionMessage}</Notice>
          ) : null}

          <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={!enabled || busy} onClick={confirmSubmission}>
            {busy && <Loader2 size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
            {busy ? "Reading files…" : "Confirm demo submission"}
          </button>

          {result?.ok && (
            <Notice tone="success" role="status">
              <p className="font-medium text-(--strong)">{result.submissions.length} {result.submissions.length === 1 ? "file recorded" : "files recorded"} locally.</p>
              <p className="mt-1 text-(--body)">Receipt {result.batchId} is listed below. {submitCopy.receiptNote}</p>
              {result.batch.validationState === "pending" && <p className="mt-1">Demo validation pending.</p>}
              {result.batch.evaluationStatus === "pending" && <p className="mt-1">Demo evaluation pending.</p>}
            </Notice>
          )}
        </div>
      </div>

      <div className="mt-6 border-t border-(--line) pt-5">
        <h3 className="text-sm font-semibold text-(--strong)">Batches for this task</h3>
        {taskBatches.length === 0 ? (
          <p className="mt-2 text-sm text-(--muted)">No batches recorded yet.</p>
        ) : (
          <>
            <ul aria-label={`Latest batch for ${label}`} className="mt-3 space-y-3">
              <BatchCard batch={taskBatches[0]} />
            </ul>
            {taskBatches.length > 1 && (
              <details className="mt-3">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-(--accent)">Earlier batches ({taskBatches.length - 1})</summary>
                <ul aria-label={`Earlier batches for ${label}`} className="mt-2 space-y-3">
                  {taskBatches.slice(1).map((batch) => <BatchCard key={batch.id} batch={batch} />)}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function SubmissionForm() {
  const { service, session } = usePortal();
  const [syntheticOnly, setSyntheticOnly] = useState(false);

  useEffect(() => {
    // A file dropped outside an enabled input must not replace this tab with the file.
    function preventFileNavigation(event: globalThis.DragEvent) {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    }

    window.addEventListener("dragover", preventFileNavigation);
    window.addEventListener("drop", preventFileNavigation);
    return () => {
      window.removeEventListener("dragover", preventFileNavigation);
      window.removeEventListener("drop", preventFileNavigation);
    };
  }, []);
  const open = session.status === "open";
  const limit = service.limits;

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-start justify-between gap-x-8 gap-y-4 p-5">
        <div className="space-y-2">
          <label className="flex w-fit items-start gap-3">
            <input type="checkbox" checked={syntheticOnly} onChange={(event) => setSyntheticOnly(event.currentTarget.checked)}
              className="mt-0.5 size-5 shrink-0 accent-(--accent)" aria-describedby="ack-hint" />
            <span className="font-medium text-(--strong)">{submitCopy.acknowledgement}</span>
          </label>
          <p id="ack-hint" className="hint pl-8">{submitCopy.acknowledgementHint}</p>
        </div>
        <div className="space-y-2 text-sm">
          <p role="status" className="flex items-center gap-2 font-medium text-(--strong)">
            <StatusChip variant={open ? "accent" : "pending"}>{open ? "Open" : "Closed"}</StatusChip>
            Demo submissions {session.status}.
          </p>
          <p className="max-w-xs text-xs leading-5 text-(--muted)">
            Prototype limits: {limit.maxFileBytes.toLocaleString("en-US")} bytes per file and {limit.maxRetainedBytes.toLocaleString("en-US")} bytes retained in this tab.
            File selection rules are provisional demo choices. None are official competition requirements.
          </p>
        </div>
      </div>

      <Notice tone="info">
        <strong className="font-semibold text-(--strong)">Three different things.</strong> {receiptNote}
      </Notice>

      <div className="space-y-6">
        {portalTasks.map(({ id, label }, index) => {
          const availability = service.submissionAvailability(id);
          return (
            <TaskUpload key={id} task={id} label={label} number={index + 1} service={service}
              availability={availability} acknowledged={syntheticOnly} enabled={availability.state === "available" && syntheticOnly} />
          );
        })}
      </div>

      <p className="text-sm text-(--muted)">
        Recorded files appear in your <Link href="/dashboard" className="link">team dashboard</Link> and in the organizer view without refreshing.
      </p>
    </div>
  );
}
