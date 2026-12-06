import { CheckCircle2, Clock, FileJson, MinusCircle } from "lucide-react";
import type { ReactNode } from "react";
import { JsonStatus } from "@/components/portal/json-status";
import { taskLabels } from "@/content/portal";
import { formatBytes, formatTimestamp } from "@/lib/format";
import type { SubmissionBatch } from "@/types/portal";

function Status({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-(--line) px-2.5 py-0.5 text-xs leading-5 whitespace-nowrap text-(--body)">
      {icon}
      <span className="text-(--muted)">{label}</span>
      <span className="font-medium text-(--strong)">{value}</span>
    </span>
  );
}

/**
 * Three separate facts about a batch: it was received, it passed demo checks, and it was evaluated.
 * Receipt and validation never imply a score, and the demo never evaluates anything.
 */
export function ReceiptStatus({ batch }: { batch: SubmissionBatch }) {
  const validated = batch.validationState === "passed";
  const evaluation = batch.evaluationStatus === "complete" ? "Evaluated"
    : batch.evaluationStatus === "pending" ? "Pending" : "Not evaluated";
  return (
    <div className="flex flex-wrap gap-2">
      <Status icon={<CheckCircle2 size={12} aria-hidden="true" />} label="File" value="Received" />
      <Status
        icon={validated ? <CheckCircle2 size={12} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
        label="Validation"
        value={validated ? "Demo checks passed" : "Pending"}
      />
      <Status
        icon={batch.evaluationStatus === "pending" ? <Clock size={12} aria-hidden="true" /> : <MinusCircle size={12} aria-hidden="true" />}
        label="Evaluation"
        value={evaluation}
      />
    </div>
  );
}

export const receiptNote = "Received means the demo stored the file in this tab. Passing demo checks means the JSON syntax is valid. Neither is an evaluation or an indication of score.";

/** One submission batch with an expandable file list. */
export function BatchCard({ batch, team }: { batch: SubmissionBatch; team?: string }) {
  const count = batch.files.length;
  return (
    <li className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="font-semibold text-(--strong) wrap-anywhere">Demo receipt <span className="font-mono text-[15px]">{batch.receiptId}</span></p>
          <p className="mt-0.5 text-sm text-(--body)">
            {team && <>{team} · </>}{taskLabels[batch.task]} · {count} {count === 1 ? "file" : "files"} ·{" "}
            <time dateTime={batch.submittedAt}>{formatTimestamp(batch.submittedAt)}</time>
            {batch.teamKind === "test" && " · Noncompetitive test"}
          </p>
        </div>
        <ReceiptStatus batch={batch} />
      </div>
      <details className="group mt-3 border-t border-(--line) pt-1">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-(--accent)">
          {count === 1 ? "Show file" : `Show all ${count} files`}
        </summary>
        <ul className="divide-y divide-(--line) text-sm">
          {batch.files.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
              <span className="flex min-w-0 items-center gap-2 font-medium text-(--strong)">
                <FileJson size={16} aria-hidden="true" className="shrink-0 text-(--accent)" />
                <span className="wrap-anywhere">{file.filename}</span>
              </span>
              <span className="flex flex-wrap items-center gap-3 text-xs text-(--muted)">
                <span className="tabular-nums">{formatBytes(file.sizeBytes)}</span>
                <span className="font-mono">{file.id}</span>
                <JsonStatus status={file.parsingStatus} />
              </span>
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}
