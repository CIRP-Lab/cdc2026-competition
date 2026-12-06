"use client";

import { AlertTriangle, CheckCircle2, FileJson, Loader2, Lock, Trash2, Upload, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { JsonStatus } from "@/components/portal/json-status";
import { StatusChip } from "@/components/ui/status-chip";
import { portalTasks } from "@/content/portal";
import { tasks as competitionTasks } from "@/content/competition";
import { submitCopy } from "@/content/portal-copy";
import { formatBytes, formatTimestamp } from "@/lib/format";
import { checkJsonFile, parseJsonFile } from "@/lib/validation/json";
import { usePortal } from "@/providers/portal-provider";
import type { PortalService, SubmissionAvailability, SubmissionInteraction, SubmissionResult } from "@/services/portal/contracts";
import type { CompetitionTask } from "@/types/portal";

type FileCheck = { state: "checking" } | { state: "valid" } | { state: "invalid"; message: string };
interface Entry { id: number; file: File }

function CheckLine({ check }: { check: FileCheck | undefined }) {
  if (!check || check.state === "checking") {
    return <span className="flex items-center gap-1.5 text-(--muted)"><Loader2 size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />Checking JSON…</span>;
  }
  if (check.state === "valid") {
    return <span className="flex items-center gap-1.5 text-teal"><CheckCircle2 size={14} aria-hidden="true" />Valid JSON</span>;
  }
  return <span className="flex items-start gap-1.5 text-sand"><XCircle size={14} aria-hidden="true" className="mt-0.5 shrink-0" /><span>Problem: {check.message}</span></span>;
}

function TaskUpload({ task, label, number, enabled, availability, service }: {
  task: CompetitionTask;
  label: string;
  number: number;
  /** True when submissions are open and the acknowledgement is checked. */
  enabled: boolean;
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
  const interaction: SubmissionInteraction = busy ? { state: "uploading" }
    : entries.length ? { state: "file-selected", fileCount: entries.length } : { state: "ready" };
  const description = competitionTasks.find(({ id }) => id === task)?.description;

  function addFiles(files: readonly File[]) {
    if (!enabled || busy || !files.length) return;
    setSelectionMessage("");
    const alreadySelected = maxFiles === 1 ? 0 : entries.length;
    if (maxFiles !== undefined && alreadySelected + files.length > maxFiles) {
      setSelectionMessage(`Select up to ${maxFiles} JSON ${maxFiles === 1 ? "file" : "files"} for this demo task.`);
      return;
    }
    const added = files.map((file) => ({ id: nextId.current++, file }));
    setEntries((current) => maxFiles === 1 ? added : [...current, ...added]);
    setResult(null);
    // Informational pre-check with the shared validators. The service remains the authority on submit.
    for (const { id, file } of maxFiles === 1 ? added : added) {
      const problem = checkJsonFile(file, service.limits.maxFileBytes);
      if (problem) {
        setChecks((current) => ({ ...current, [id]: { state: "invalid", message: problem.message } }));
        continue;
      }
      setChecks((current) => ({ ...current, [id]: { state: "checking" } }));
      void parseJsonFile(file).then((parsed) =>
        setChecks((current) => ({ ...current, [id]: parsed.ok ? { state: "valid" } : { state: "invalid", message: parsed.message } })),
      );
    }
  }

  async function confirmSubmission() {
    if (!enabled || busy) return;
    setBusy(true);
    try {
      const response = await service.submitFiles({ task, files: entries.map(({ file }) => file), syntheticOnly: enabled });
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
  const summary = interaction.state === "file-selected"
    ? `${interaction.fileCount} ${entries.length === 1 ? "file" : "files"} selected${problems ? `, ${problems} with problems` : checking ? ", checking" : ", all valid JSON"}.`
    : interaction.state === "uploading" ? "Reading selected files." : "No files selected.";

  return (
    <section id={`upload-${task}-section`} aria-labelledby={`upload-${task}`} className="card scroll-mt-24 flex min-w-0 flex-col gap-4 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full border border-teal/50 text-sm font-semibold text-teal tabular-nums">{number}</span>
        <div className="min-w-0">
          <h2 id={`upload-${task}`} className="scroll-mt-24 text-lg leading-8 font-semibold">{label}</h2>
          {description && <p className="text-sm leading-6 text-(--muted)">{description}</p>}
        </div>
      </div>

      {availability.state === "unavailable" && (
        <p className="flex items-start gap-2 rounded-control border border-sand/40 p-3 text-sm text-(--body)">
          <Lock size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-sand" />
          {availability.message}
        </p>
      )}

      <label
        onDragOver={(event) => { if (enabled) { event.preventDefault(); setDragging(true); } }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-card border border-dashed px-4 py-5 text-center text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal ${
          enabled ? "cursor-pointer border-teal/60 hover:bg-cloud/5" : "cursor-not-allowed border-(--line) opacity-60"
        } ${dragging ? "bg-cloud/10" : ""}`}
      >
        <Upload size={20} aria-hidden="true" className="text-teal" />
        <span className="font-medium text-cloud">Choose JSON files<span className="sr-only"> for {label.toLowerCase()}</span></span>
        <span className="text-xs text-(--muted)">{maxFiles === 1 ? "Select or drop one .json file for this demo" : "or drop them here · .json only"}</span>
        <input
          type="file"
          accept=".json,application/json"
          multiple={maxFiles !== 1}
          disabled={!enabled || busy}
          className="sr-only"
          onChange={(event) => {
            addFiles(Array.from(event.currentTarget.files ?? []));
            event.currentTarget.value = "";
          }}
        />
      </label>

      <button type="button" className="btn btn-quiet w-full disabled:opacity-60" disabled={!enabled || busy}
        onClick={() => addFiles([service.createExampleFile(task)])}>
        <FileJson size={16} aria-hidden="true" />
        Add built-in example
      </button>

      <p className="sr-only" aria-live="polite">{summary}</p>
      {selectionMessage && <p role="alert" className="text-sm text-(--error)">{selectionMessage}</p>}

      {entries.length > 0 && (
        <ul aria-label={`Selected files for ${label}`} className="divide-y divide-(--line) rounded-card border border-(--line)">
          {entries.map(({ id, file }, index) => (
            <li key={id} className="flex items-start gap-3 p-3 text-sm">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium break-all text-cloud">{file.name}</p>
                <p className="text-xs text-(--muted) tabular-nums">{formatBytes(file.size)}</p>
                <p className="text-xs"><CheckLine check={checks[id]} /></p>
              </div>
              <button type="button" disabled={busy}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-fog hover:text-sand disabled:opacity-60"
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
      )}

      {problems > 0 && (
        <p className="flex items-start gap-2 text-sm text-(--body)">
          <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-sand" />
          The whole batch is rejected if any selected file has a problem. Remove or replace the files marked above.
        </p>
      )}

      <button type="button" className="btn btn-primary w-full disabled:opacity-60" disabled={!enabled || busy || !entries.length}
        onClick={confirmSubmission}>
        {busy && <Loader2 size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
        {busy ? "Reading files…" : "Confirm demo submission"}
      </button>

      {result?.ok && (
        <div role="status" className="space-y-3 rounded-card border border-teal/50 bg-teal/5 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-cloud">Demo receipt {result.batchId}</p>
            <JsonStatus status={result.submissions[0]?.parsingStatus ?? "parsed"} />
          </div>
          <p className="text-(--body)">{result.submissions.length} {result.submissions.length === 1 ? "file recorded" : "files recorded"} locally.</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
            <dt className="text-(--muted)">Task</dt><dd className="text-(--body)">{label}</dd>
            <dt className="text-(--muted)">Recorded</dt><dd className="text-(--body)">{result.submissions[0] ? formatTimestamp(result.submissions[0].submittedAt) : ""}</dd>
          </dl>
          <ul className="space-y-2 text-xs">
            {result.submissions.map(({ filename, id }) => (
              <li key={id}>
                <span className="block wrap-anywhere text-(--body)">{filename}</span>
                <span className="block font-mono text-(--muted)">{id}</span>
              </li>
            ))}
          </ul>
          {result.batch.validationState === "pending" && <p>Demo validation pending.</p>}
          {result.batch.evaluationStatus === "pending" && <p>Demo evaluation pending.</p>}
          <p className="text-xs text-(--muted)">{submitCopy.receiptNote}</p>
        </div>
      )}

      {result && !result.ok && (
        <div role="alert" className="space-y-2 rounded-card border border-sand/60 p-4 text-sm">
          <p className="flex items-start gap-2 font-medium text-cloud"><XCircle size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-sand" />{result.message}</p>
          {result.files && (
            <ul className="list-disc space-y-1 pl-9 text-(--body)">
              {result.files.map(({ filename, message }, index) => <li key={index} className="break-words">{filename} — {message}</li>)}
            </ul>
          )}
        </div>
      )}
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
        <div className="space-y-3">
          <label className="flex w-fit items-start gap-3">
            <input type="checkbox" checked={syntheticOnly} onChange={(event) => setSyntheticOnly(event.currentTarget.checked)}
              className="mt-0.5 size-5 shrink-0 accent-teal" aria-describedby="ack-hint" />
            <span className="font-medium text-cloud">{submitCopy.acknowledgement}</span>
          </label>
          <p id="ack-hint" className="pl-8 text-sm text-(--muted)">{submitCopy.acknowledgementHint}</p>
        </div>
        <div className="space-y-2 text-sm">
          <p role="status" className="flex items-center gap-2 font-medium text-cloud">
            <StatusChip variant={open ? "accent" : "pending"}>{open ? "Open" : "Closed"}</StatusChip>
            Demo submissions {session.status}.
          </p>
          <p className="max-w-xs text-xs leading-5 text-(--muted)">
            Prototype limits: {limit.maxFileBytes.toLocaleString("en-US")} bytes per file and {limit.maxRetainedBytes.toLocaleString("en-US")} bytes retained in this tab.
            These are demo limits, not competition requirements.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {portalTasks.map(({ id, label }, index) => {
          const availability = service.submissionAvailability(id);
          return (
            <TaskUpload key={id} task={id} label={label} number={index + 1} service={service}
              availability={availability} enabled={availability.state === "available" && syntheticOnly} />
          );
        })}
      </div>

      <p className="text-sm text-(--muted)">
        Recorded files appear in your <Link href="/dashboard" className="link">team dashboard</Link> and in the organizer view without refreshing.
      </p>
    </div>
  );
}
