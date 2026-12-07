"use client";

import { ArrowRight, Inbox, LogOut, Settings, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BatchCard, receiptNote } from "@/components/portal/batch-views";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { portalTasks } from "@/content/portal";
import { formatTimestamp } from "@/lib/format";
import { usePortal } from "@/providers/portal-provider";

const scenarioNotice: Record<string, string> = {
  "deadline-passed": "Simulated scenario: the deadline has passed, so new batches are unavailable.",
  "resubmission-unavailable": "Simulated scenario: a second batch for a task you already submitted is unavailable.",
  "upload-failure": "Simulated scenario: transfers fail, and files stay selected for a retry.",
  "validation-failure": "Simulated scenario: format validation rejects new batches.",
  "validation-pending": "Simulated scenario: new batches show validation as pending.",
  "evaluation-pending": "Simulated scenario: new batches show evaluation as pending.",
};

export function TeamDashboard() {
  const { service, session } = usePortal();
  const router = useRouter();
  const batches = service.listTeamBatches();
  const files = batches.flatMap((batch) => batch.files);
  const test = session.identity?.role === "team" && session.identity.teamKind === "test";
  const open = session.status === "open";
  const scenarioText = scenarioNotice[session.scenario];

  const byTask = portalTasks.map((task) => {
    const taskBatches = batches.filter((batch) => batch.task === task.id);
    return { ...task, batches: taskBatches, fileCount: taskBatches.reduce((sum, batch) => sum + batch.files.length, 0) };
  });
  const tasksWithBatches = byTask.filter(({ batches: list }) => list.length > 0).length;

  const stats = [
    { label: "Competition availability", value: open ? "Open (simulated)" : "Closed (simulated)" },
    { label: "Batches recorded", value: String(batches.length) },
    { label: "Files recorded", value: String(files.length) },
    { label: "Tasks with a batch", value: `${tasksWithBatches} of ${portalTasks.length}` },
  ];

  return (
    <div className="space-y-10">
      <section aria-label="Team summary" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-2xl font-semibold text-(--strong)">{session.identity?.displayName}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusChip>{test ? "Noncompetitive test account" : "Simulated team"}</StatusChip>
              <StatusChip variant={open ? "accent" : "pending"}>{open ? "Submissions open" : "Submissions closed"}</StatusChip>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/submit" className="btn btn-primary">
              <Upload size={16} aria-hidden="true" />
              {open ? "Submit files" : "View submission status"}
            </Link>
            <Link href="/account" className="btn btn-quiet">
              <Settings size={16} aria-hidden="true" />
              Team and login settings
            </Link>
            <button type="button" className="btn btn-quiet" onClick={() => { service.clearIdentity(); router.push("/login"); }}>
              <LogOut size={16} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>

        {scenarioText && <Notice tone="warning">{scenarioText}</Notice>}

        <dl className="grid gap-px overflow-hidden rounded-card border border-(--line) bg-(--line) sm:grid-cols-2 lg:grid-cols-4">
          {stats.map(({ label, value }) => (
            <div key={label} className="bg-(--page) p-4">
              <dt className="text-xs font-semibold tracking-wider text-(--muted) uppercase">{label}</dt>
              <dd className="mt-1.5 text-lg font-semibold text-(--strong) tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="hint">
          Counts describe demonstration records only. No official file counts or completion rules have been confirmed, so none are shown. Evaluation is unavailable in this demo.
        </p>
      </section>

      <section aria-labelledby="task-status-heading" className="space-y-4">
        <h2 id="task-status-heading" className="text-xl font-semibold">Task status</h2>
        <ul className="divide-y divide-(--line) border-y border-(--line)">
          {byTask.map(({ id, label, batches: list, fileCount }) => (
            <li key={id} className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[14rem_1fr_auto] md:items-center">
              <h3 className="font-semibold text-(--strong)">{label}</h3>
              <p className="text-sm text-(--body)">
                {list.length
                  ? `${list.length} ${list.length === 1 ? "batch" : "batches"} · ${fileCount} ${fileCount === 1 ? "file" : "files"} recorded · latest ${formatTimestamp(list[0].submittedAt)}`
                  : "No demo submissions yet"}
              </p>
              <Link href={`/submit#upload-${id}`} className="link inline-flex min-h-11 items-center gap-1.5 text-sm">
                Go to {label.toLowerCase()} upload
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="team-history-heading" className="space-y-4">
        <div>
          <h2 id="team-history-heading" className="text-xl font-semibold">Submission history</h2>
          <p className="mt-1 text-sm text-(--muted)">Most recent first. {receiptNote}</p>
        </div>
        {batches.length ? (
          <ul aria-label="Submission batches" className="space-y-3">
            {batches.map((batch) => <BatchCard key={batch.id} batch={batch} />)}
          </ul>
        ) : (
          <div className="card flex flex-col items-start gap-3 p-6 sm:p-8">
            <Inbox size={24} aria-hidden="true" className="text-(--accent)" />
            <p className="text-lg font-semibold text-(--strong)">No synthetic submissions for this team.</p>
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
