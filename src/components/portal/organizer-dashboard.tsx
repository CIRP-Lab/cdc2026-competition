"use client";

import { ArrowRight, Eye, FileJson, FilterX, FlaskConical, Layers, Lock, LockOpen, Minus, RotateCcw, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BatchCard, ReceiptStatus } from "@/components/portal/batch-views";
import { JsonStatus } from "@/components/portal/json-status";
import { StatusChip } from "@/components/ui/status-chip";
import { portalTasks, taskLabels } from "@/content/portal";
import { formatBytes, formatTimestamp } from "@/lib/format";
import { usePortal } from "@/providers/portal-provider";
import type { CompetitionTask, Submission, SubmissionBatch } from "@/types/portal";

const dialogClass = "tone-navy m-auto max-h-[92svh] w-[min(52rem,calc(100%-1rem))] overflow-hidden rounded-card border border-(--line) bg-(--page) p-0 text-(--body) backdrop:bg-(--overlay) backdrop:backdrop-blur-sm";

export function OrganizerDashboard({ view = "overview" }: { view?: "overview" | "submissions" }) {
  const router = useRouter();
  const { service, session } = usePortal();
  const [teamId, setTeamId] = useState("");
  const [task, setTask] = useState<CompetitionTask | "">("");
  const [search, setSearch] = useState("");
  const [inspected, setInspected] = useState<Submission>();
  const [batchInspected, setBatchInspected] = useState<string>();
  const inspectDialog = useRef<HTMLDialogElement>(null);
  const batchDialog = useRef<HTMLDialogElement>(null);
  const resetDialog = useRef<HTMLDialogElement>(null);

  const open = session.status === "open";
  const teams = service.listTeams();
  const competitionTeams = teams.filter(({ kind }) => kind === "competition");
  const allBatches = service.listOrganizerBatches();
  const competitionBatches = allBatches.filter(({ teamKind }) => teamKind === "competition");
  const testBatches = allBatches.filter(({ teamKind }) => teamKind === "test");
  const competitionFiles = competitionBatches.flatMap(({ files }) => files);
  const totalFiles = allBatches.reduce((count, batch) => count + batch.files.length, 0);
  const teamName = (id: string) => teams.find((team) => team.id === id)?.displayName ?? id;
  const filtering = Boolean(teamId || task || search.trim());

  const query = search.trim().toLowerCase();
  const filteredBatches = service.listOrganizerBatches({ teamId: teamId || undefined, task: task || undefined });
  const rows = filteredBatches.flatMap((batch) => batch.files.map((file) => ({ file, batch })))
    .filter(({ file, batch }) => !query || [file.filename, file.id, batch.receiptId].some((value) => value.toLowerCase().includes(query)));
  const rowBatches = new Set(rows.map(({ batch }) => batch.id)).size;

  const metrics = [
    { label: "Demo teams", value: competitionTeams.length },
    { label: "Teams with submissions", value: new Set(competitionFiles.map(({ teamId: id }) => id)).size },
    { label: "Competition batches", value: competitionBatches.length },
    { label: "Competition files", value: competitionFiles.length },
  ];

  function inspectFile(id: string) {
    const record = service.inspectSubmission(id);
    if (!record) return;
    batchDialog.current?.close();
    setInspected(record);
    inspectDialog.current?.showModal();
  }

  function inspectBatch(batch: SubmissionBatch) {
    setBatchInspected(batch.id);
    batchDialog.current?.showModal();
  }

  const batchForDialog = allBatches.find(({ id }) => id === batchInspected);
  const batchForFile = inspected ? allBatches.find(({ id }) => id === inspected.batchId) : undefined;

  return (
    <div className="space-y-10">
      {view === "overview" && <>
        <section aria-labelledby="controls-heading" className="card space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="controls-heading" className="text-lg font-semibold">Simulated competition controls</h2>
              <p className="mt-1 max-w-xl text-sm leading-6 text-(--muted)">
                These actions change local simulated state in this browser tab only. They do not affect the real competition.
              </p>
            </div>
            <p role="status" className="flex items-center gap-2 text-sm font-medium text-(--strong)">
              <StatusChip variant={open ? "accent" : "pending"}>{open ? "Open" : "Closed"}</StatusChip>
              Demo submissions {session.status}.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-secondary" onClick={() => service.setCompetitionStatus(open ? "closed" : "open")}>
              {open ? <Lock size={16} aria-hidden="true" /> : <LockOpen size={16} aria-hidden="true" />}
              {open ? "Close demo submissions" : "Reopen demo submissions"}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => resetDialog.current?.showModal()}>
              <RotateCcw size={16} aria-hidden="true" />
              Reset demo
            </button>
            <Link href="/admin/accounts" className="btn btn-quiet">Account and scenario controls</Link>
          </div>
          <p className="hint">
            Scenario in effect: <strong className="font-semibold text-(--strong)">{session.scenario.replaceAll("-", " ")}</strong>.
            Reset demo clears everything. The isolated test account has its own, narrower reset on the account page.
          </p>
        </section>

        <section aria-label="Overview metrics" className="space-y-2">
          <dl className="grid gap-px overflow-hidden rounded-card border border-(--line) bg-(--line) sm:grid-cols-2 lg:grid-cols-4">
            {metrics.map(({ label, value }) => (
              <div key={label} className="bg-(--page) p-4">
                <dt className="text-xs font-semibold tracking-wider text-(--muted) uppercase">{label}</dt>
                <dd className="mt-1.5 text-2xl font-semibold text-(--strong) tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="hint">Competition counts exclude the isolated test account.</p>
        </section>

        <section aria-labelledby="demo-teams-heading" className="space-y-4">
          <h2 id="demo-teams-heading" className="text-xl font-semibold">Team overview</h2>
          <div role="region" aria-label="Team overview table, scrolls horizontally on small screens" tabIndex={0} className="relative overflow-x-auto rounded-card border border-(--line) bg-(--table)">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead>
                <tr className="border-b border-(--line) text-xs tracking-wider text-(--muted) uppercase">
                  <th scope="col" className="px-4 py-3 font-semibold">Team</th>
                  {portalTasks.map(({ id, label }) => <th key={id} scope="col" className="px-4 py-3 font-semibold">{label}</th>)}
                  <th scope="col" className="px-4 py-3 font-semibold">Last demo submission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--line)">
                {competitionTeams.map((team) => {
                  const records = competitionFiles.filter((item) => item.teamId === team.id);
                  return (
                    <tr key={team.id}>
                      <th scope="row" className="px-4 py-3 font-medium text-(--strong)">{team.displayName}</th>
                      {portalTasks.map(({ id }) => {
                        const count = records.filter((item) => item.task === id).length;
                        return (
                          <td key={id} className="px-4 py-3 tabular-nums">
                            {count ? <span className="text-(--strong)">{count} {count === 1 ? "file" : "files"}</span>
                              : <span className="inline-flex items-center gap-1 text-(--muted)"><Minus size={14} aria-hidden="true" />None</span>}
                          </td>
                        );
                      })}
                      <td className="px-4 py-3 text-(--body)">{records[0] ? formatTimestamp(records[0].submittedAt) : <span className="text-(--muted)">No submissions yet</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="flex items-start gap-2 text-sm text-(--muted)">
            <FlaskConical size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            Isolated test account: {testBatches.length} {testBatches.length === 1 ? "batch" : "batches"} ·{" "}
            {testBatches.reduce((sum, batch) => sum + batch.files.length, 0)} files. Kept out of the table and metrics above.
          </p>
        </section>

        <section aria-labelledby="recent-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="recent-heading" className="text-xl font-semibold">Recent submissions</h2>
            <Link href="/admin/submissions" className="link inline-flex min-h-11 items-center gap-1.5 text-sm">
              Open submission management
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          {allBatches.length ? (
            <ul aria-label="Most recent batches" className="space-y-3">
              {allBatches.slice(0, 4).map((batch) => <BatchCard key={batch.id} batch={batch} team={teamName(batch.teamId)} />)}
            </ul>
          ) : (
            <div className="card p-6 text-center">
              <p className="font-medium text-(--strong)">No demo submissions have been recorded yet.</p>
              <p className="mt-1 text-sm text-(--muted)">Switch to a demo team, add a synthetic file, then return here. The record appears without a refresh.</p>
            </div>
          )}
        </section>
      </>}

      {view === "submissions" && (
        <section className="space-y-4" aria-labelledby="organizer-submissions-heading">
          <h2 id="organizer-submissions-heading" className="text-xl font-semibold">Synthetic submissions</h2>
          <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_auto] lg:items-end">
            <div className="space-y-1">
              <label htmlFor="filter-team" className="field-label">Filter by team</label>
              <select id="filter-team" value={teamId} onChange={(event) => setTeamId(event.target.value)} className="field">
                <option value="">All teams</option>
                {teams.map((team) => <option key={team.id} value={team.id}>{team.displayName}{team.kind === "test" ? " (noncompetitive)" : ""}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="filter-task" className="field-label">Filter by task</label>
              <select id="filter-task" value={task} onChange={(event) => setTask(portalTasks.find(({ id }) => id === event.target.value)?.id ?? "")} className="field">
                <option value="">All tasks</option>
                {portalTasks.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="filter-search" className="field-label">Search filename or receipt</label>
              <div className="relative">
                <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-(--muted)" />
                <input id="filter-search" type="search" className="field pl-9" value={search} onChange={(event) => setSearch(event.target.value)} autoComplete="off" />
              </div>
            </div>
            <button className="btn btn-quiet" type="button" disabled={!filtering} onClick={() => { setTeamId(""); setTask(""); setSearch(""); }}>
              <FilterX size={16} aria-hidden="true" />
              Clear filters
            </button>
          </div>

          <p role="status" className="text-sm font-medium text-(--strong) tabular-nums">
            {rows.length} {rows.length === 1 ? "matching file" : "matching files"} in {rowBatches} {rowBatches === 1 ? "batch" : "batches"}
          </p>

          {rows.length > 0 ? (
            <div role="region" aria-label="Submissions table, scrolls horizontally on small screens" tabIndex={0} className="relative overflow-x-auto rounded-card border border-(--line) bg-(--table)">
              <table className="w-full min-w-[64rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-(--line) text-xs tracking-wider text-(--muted) uppercase">
                    {["Team", "Task", "Filename", "Batch", "Size", "Timestamp", "JSON validation"].map((heading) => (
                      <th key={heading} scope="col" className="px-4 py-3 font-semibold">{heading}</th>
                    ))}
                    <th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">Inspect</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--line)">
                  {rows.map(({ file: submission, batch }) => (
                    <tr key={submission.id}>
                      <td className="px-4 py-3 whitespace-nowrap text-(--strong)">{teamName(submission.teamId)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{taskLabels[submission.task]}</td>
                      <td className="min-w-60 px-4 py-3">
                        <span className="flex items-center gap-2 font-medium wrap-anywhere text-(--strong)"><FileJson size={16} aria-hidden="true" className="shrink-0 text-(--accent)" />{submission.filename}</span>
                        <span className="mt-0.5 block font-mono text-xs text-(--muted)">{submission.id}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button type="button" className="link inline-flex min-h-11 items-center gap-1.5 font-mono text-xs" aria-label={`Inspect batch ${batch.receiptId}`} onClick={() => inspectBatch(batch)}>
                          <Layers size={14} aria-hidden="true" />
                          {batch.receiptId}
                        </button>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">{formatBytes(submission.sizeBytes)}</td>
                      <td className="px-4 py-3 whitespace-nowrap"><time dateTime={submission.submittedAt}>{formatTimestamp(submission.submittedAt)}</time></td>
                      <td className="px-4 py-3"><JsonStatus status={submission.parsingStatus} /></td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" className="btn btn-quiet min-h-11 px-3" aria-label={`Inspect ${submission.filename} (${submission.id})`} onClick={() => inspectFile(submission.id)}>
                          <Eye size={16} aria-hidden="true" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="card p-6 text-center">
              <p className="font-medium text-(--strong)">
                {totalFiles === 0 ? "No demo submissions have been recorded yet." : "No submissions match these filters."}
              </p>
              <p className="mt-1 text-sm text-(--muted)">
                {totalFiles === 0
                  ? "Switch to a demo team, add a synthetic file, then return here. The record appears without a refresh."
                  : `${totalFiles} ${totalFiles === 1 ? "submission exists" : "submissions exist"} in total. Clear the filters to see ${totalFiles === 1 ? "it" : "them"}.`}
              </p>
            </div>
          )}
        </section>
      )}

      <dialog ref={batchDialog} aria-labelledby="inspect-batch-heading" onClose={() => setBatchInspected(undefined)}
        onClick={(event) => { if (event.target === event.currentTarget) batchDialog.current?.close(); }} className={dialogClass}>
        <div className="flex max-h-[92svh] flex-col overflow-y-auto p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 id="inspect-batch-heading" className="text-lg font-semibold">Batch inspection</h2>
              <p className="mt-0.5 text-sm text-(--muted)">One submission batch and the files it contains.</p>
            </div>
            <button type="button" className="btn btn-quiet shrink-0 self-start" onClick={() => batchDialog.current?.close()}>
              <X size={16} aria-hidden="true" />
              Close batch
            </button>
          </div>
          {batchForDialog && (
            <>
              <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {[
                  ["Receipt", batchForDialog.receiptId],
                  ["Team", `${teamName(batchForDialog.teamId)}${batchForDialog.teamKind === "test" ? " (noncompetitive test)" : ""}`],
                  ["Task", taskLabels[batchForDialog.task]],
                  ["Timestamp", formatTimestamp(batchForDialog.submittedAt)],
                  ["Files", String(batchForDialog.files.length)],
                ].map(([term, value]) => (
                  <div key={term} className="flex min-w-0 gap-3">
                    <dt className="w-24 shrink-0 text-(--muted)">{term}</dt>
                    <dd className="min-w-0 break-all text-(--strong)">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4"><ReceiptStatus batch={batchForDialog} /></div>
              <ul className="mt-4 divide-y divide-(--line) rounded-card border border-(--line)">
                {batchForDialog.files.map((file) => (
                  <li key={file.id} className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium wrap-anywhere text-(--strong)">{file.filename}</span>
                      <span className="font-mono text-xs text-(--muted)">{file.id} · {formatBytes(file.sizeBytes)}</span>
                    </span>
                    <button type="button" className="btn btn-quiet min-h-11 px-3" aria-label={`Open file ${file.filename}`} onClick={() => inspectFile(file.id)}>
                      <Eye size={16} aria-hidden="true" />
                      Open file
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </dialog>

      <dialog ref={inspectDialog} aria-labelledby="inspect-json-heading" onClose={() => setInspected(undefined)}
        onClick={(event) => { if (event.target === event.currentTarget) inspectDialog.current?.close(); }} className={dialogClass}>
        <div className="flex max-h-[92svh] flex-col p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 id="inspect-json-heading" className="text-lg font-semibold">Synthetic JSON inspection</h2>
              <p className="mt-0.5 text-sm text-(--muted)">Content is shown as plain text. Nothing is executed or rendered as HTML.</p>
            </div>
            <button type="button" className="btn btn-quiet shrink-0 self-start" onClick={() => inspectDialog.current?.close()}>
              <X size={16} aria-hidden="true" />
              Close inspection
            </button>
          </div>
          {inspected && (
            <>
              <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {[
                  ["Team", teamName(inspected.teamId)],
                  ["Task", taskLabels[inspected.task]],
                  ["Filename", inspected.filename],
                  ["Size", formatBytes(inspected.sizeBytes)],
                  ["Timestamp", formatTimestamp(inspected.submittedAt)],
                  ["Submission ID", inspected.id],
                  ["Receipt", batchForFile?.receiptId ?? inspected.batchId],
                ].map(([term, value]) => (
                  <div key={term} className="flex min-w-0 gap-3">
                    <dt className="w-28 shrink-0 text-(--muted)">{term}</dt>
                    <dd className="min-w-0 break-all text-(--strong)">{value}</dd>
                  </div>
                ))}
              </dl>
              {batchForFile && (
                <div className="mt-3 space-y-2">
                  <ReceiptStatus batch={batchForFile} />
                  {batchForFile.teamKind === "test" && <p className="text-sm text-(--muted)">Noncompetitive test account.</p>}
                </div>
              )}
              <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-(--body)">
                <JsonStatus status={inspected.parsingStatus} />
                {inspected.validationMessages.join(" ")}
              </p>
              <pre role="region" tabIndex={0} aria-label="Synthetic JSON content"
                className="mt-4 min-h-24 flex-1 overflow-auto rounded-control border border-(--line) bg-(--surface-strong) p-4 font-mono text-[13px] leading-6 whitespace-pre text-(--strong)">{inspected.jsonText}</pre>
            </>
          )}
        </div>
      </dialog>

      <dialog ref={resetDialog} aria-labelledby="reset-heading" aria-describedby="reset-body"
        onClick={(event) => { if (event.target === event.currentTarget) resetDialog.current?.close(); }}
        className="tone-navy m-auto w-[min(30rem,calc(100%-1rem))] rounded-card border border-(--line) bg-(--page) p-0 text-(--body) backdrop:bg-(--overlay) backdrop:backdrop-blur-sm">
        <div className="p-5 sm:p-6">
          <h2 id="reset-heading" className="text-lg font-semibold">Reset the demonstration?</h2>
          <p id="reset-body" className="mt-2 text-sm leading-6 text-(--body)">
            This clears every demo submission and account change, reopens demo submissions, and signs out the active identity. It affects this browser tab only and cannot be undone.
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" className="btn btn-quiet" autoFocus onClick={() => resetDialog.current?.close()}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={() => {
              resetDialog.current?.close();
              service.resetDemo();
              router.replace("/portal");
            }}>
              Yes, clear all demo data
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
