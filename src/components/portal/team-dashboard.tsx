"use client";

import { ArrowRight, FileJson, Inbox, Upload } from "lucide-react";
import Link from "next/link";
import { JsonStatus } from "@/components/portal/json-status";
import { StatusChip } from "@/components/ui/status-chip";
import { portalTasks, taskLabels } from "@/content/portal";
import { formatBytes, formatTimestamp } from "@/lib/format";
import { usePortal } from "@/providers/portal-provider";

export function TeamDashboard() {
  const { service, session } = usePortal();
  const batches = service.listTeamBatches();
  const submissions = batches.flatMap(({ files }) => files);
  const test = session.identity?.role === "team" && session.identity.teamKind === "test";
  const open = session.status === "open";

  const byTask = portalTasks.map((task) => ({ ...task, records: submissions.filter((item) => item.task === task.id) }));
  const tasksWithFiles = byTask.filter(({ records }) => records.length > 0).length;

  const stats = [
    { label: "Demo status", value: open ? "Open" : "Closed" },
    { label: "Tasks with demo submissions", value: `${tasksWithFiles} of ${portalTasks.length}` },
    { label: "Recorded demo batches", value: String(batches.length) },
    { label: "Evaluation", value: "Unavailable in demo" },
  ];

  return (
    <div className="space-y-10">
      <section aria-label="Team summary" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <p className="text-xl font-semibold text-cloud">{session.identity?.displayName}</p>
            <StatusChip>{test ? "Noncompetitive test account" : "Simulated team"}</StatusChip>
            <StatusChip variant={open ? "accent" : "pending"}>{open ? "Submissions open" : "Submissions closed"}</StatusChip>
          </div>
          <Link href="/submit" className="btn btn-primary">
            <Upload size={16} aria-hidden="true" />
            {open ? "Submit files" : "View submission status"}
          </Link>
        </div>
        <dl className="grid gap-px overflow-hidden rounded-card border border-(--line) bg-(--line) sm:grid-cols-2 lg:grid-cols-4">
          {stats.map(({ label, value }) => (
            <div key={label} className="bg-navy p-4">
              <dt className="text-xs font-semibold tracking-wider text-(--muted) uppercase">{label}</dt>
              <dd className="mt-1.5 text-lg font-semibold text-cloud tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="task-status-heading" className="space-y-4">
        <h2 id="task-status-heading" className="text-xl font-semibold">Task status</h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {byTask.map(({ id, label, records }) => (
            <li key={id} className="card flex flex-col gap-3 p-5">
              <h3 className="font-semibold text-cloud">{label}</h3>
              <p className="text-sm text-(--body)">
                {records.length
                  ? `${records.length} demo ${records.length === 1 ? "file" : "files"} recorded`
                  : "No demo submissions yet"}
              </p>
              {records[0] && <p className="text-xs text-(--muted)">Latest: {formatTimestamp(records[0].submittedAt)}</p>}
              <Link href={`/submit#upload-${id}`} className="link mt-auto inline-flex min-h-11 items-center gap-1.5 text-sm">
                Go to {label.toLowerCase()} upload
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {batches.length > 0 && <section aria-labelledby="demo-batch-heading" className="space-y-3">
        <h2 id="demo-batch-heading" className="text-xl font-semibold">Recorded batches</h2>
        <ul className="space-y-2">
          {batches.map((batch) => (
            <li key={batch.id} className="card p-4 text-sm">
              {batch.receiptId} · {taskLabels[batch.task]} · {batch.files.length} {batch.files.length === 1 ? "file" : "files"} ·
              Validation {batch.validationState} · Evaluation {batch.evaluationStatus}
            </li>
          ))}
        </ul>
      </section>}
      <section aria-labelledby="team-history-heading" className="space-y-4">
        <h2 id="team-history-heading" className="text-xl font-semibold">Submission history</h2>
        {submissions.length ? (
          <>
            <div aria-hidden="true" className="hidden grid-cols-[1fr_1.6fr_1.3fr_6rem_auto] gap-4 px-4 text-xs font-semibold tracking-wider text-(--muted) uppercase lg:grid">
              <span>Task</span><span>Filename</span><span>Demo timestamp</span><span>Size</span><span className="w-52">Validation</span>
            </div>
            <ul className="space-y-2">
              {submissions.map((submission) => (
                <li key={submission.id} className="card grid min-w-0 gap-x-4 gap-y-1.5 p-4 lg:grid-cols-[1fr_1.6fr_1.3fr_6rem_auto] lg:items-center">
                  <p className="text-sm font-medium text-cloud">{portalTasks.find(({ id }) => id === submission.task)?.label}</p>
                  <p className="flex min-w-0 items-center gap-2 font-medium text-cloud">
                    <FileJson size={16} aria-hidden="true" className="shrink-0 text-teal" />
                    <span className="min-w-0 break-all">{submission.filename}</span>
                  </p>
                  <p className="text-sm text-(--body)"><time dateTime={submission.submittedAt}>{formatTimestamp(submission.submittedAt)}</time></p>
                  <p className="text-sm text-(--body) tabular-nums">{formatBytes(submission.sizeBytes)}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:w-52">
                    <JsonStatus status={submission.parsingStatus} />
                  </div>
                  <p className="font-mono text-xs break-all text-(--muted) lg:col-span-5">Submission ID {submission.id}</p>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="card flex flex-col items-start gap-3 p-6 sm:p-8">
            <Inbox size={24} aria-hidden="true" className="text-teal" />
            <p className="text-lg font-semibold text-cloud">No synthetic submissions for this team.</p>
            <p className="max-w-prose text-[15px] leading-7 text-(--body)">
              Nothing has been recorded yet. Open the upload page and add the built-in example file for any task to see it appear here.
              Records last until this tab is refreshed.
            </p>
            <Link href="/submit" className="btn btn-quiet">Open the upload page</Link>
          </div>
        )}
      </section>
    </div>
  );
}
