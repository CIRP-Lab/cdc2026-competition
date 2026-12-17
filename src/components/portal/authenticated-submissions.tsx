"use client";

import { useCallback, useEffect, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { portalTasks } from "@/content/portal";
import { submitCopy } from "@/content/portal-copy";
import { formatBytes } from "@/lib/format";
import { authRequest, AuthRequestError } from "@/services/auth/client";
import type { ReceivedSubmission, SubmissionBatch, TeamSubmissions } from "@/services/submissions/contracts";
import type { CompetitionTask } from "@/types/portal";
import { formatHst, SubmissionReceiptCard } from "./submission-receipts";
import { SubmissionTask } from "./submission-task";

const api = "/api/submissions";
type SessionError = (error: unknown) => boolean;

function mergeHistory(items: ReceivedSubmission[], extra: ReceivedSubmission[]) {
  const unique = new Map([...items, ...extra].map((item) => [item.id, item]));
  return Array.from(unique.values());
}

function HistoryList({ history, onSessionError }: {
  history: TeamSubmissions; onSessionError: SessionError;
}) {
  return history.submissions.length ? (
    <ul className="space-y-3">
      {history.submissions.map((submission) => <SubmissionReceiptCard key={submission.id}
        selected={history.selectedReceipts?.[submission.receipt.task] === submission.receipt.id} submission={submission} onSessionError={onSessionError} />)}
    </ul>
  ) : <p className="text-sm text-(--muted)">No finalized submissions yet.</p>;
}

export function AuthenticatedSubmissions({ onSessionError }: { onSessionError: SessionError }) {
  const [state, setState] = useState<TeamSubmissions>();
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirmation, setConfirmation] = useState<ReceivedSubmission>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await authRequest<TeamSubmissions>(api, { signal });
      setState(response);
      setError("");
    } catch (error) {
      if (signal?.aborted || onSessionError(error)) return;
      setError("Submissions are temporarily unavailable. Refresh to try again.");
    }
  }, [onSessionError]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));
    function preventFileNavigation(event: DragEvent) {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    }
    window.addEventListener("dragover", preventFileNavigation);
    window.addEventListener("drop", preventFileNavigation);
    return () => {
      controller.abort();
      window.removeEventListener("dragover", preventFileNavigation);
      window.removeEventListener("drop", preventFileNavigation);
    };
  }, [load]);

  function updateDraft(batch: SubmissionBatch | undefined, task: CompetitionTask) {
    setState((current) => current && ({
      ...current, drafts: [...current.drafts.filter((draft) => draft.task !== task), ...(batch ? [batch] : [])],
    }));
  }

  function finalized(submission: ReceivedSubmission) {
    setConfirmation(submission);
    void load();
    setState((current) => current && ({
      ...current, submissions: mergeHistory([submission], current.submissions),
    }));
  }

  async function more() {
    if (!state?.next || busy) return;
    setBusy(true);
    try {
      const response = await authRequest<TeamSubmissions>(`${api}?before=${state.next}`);
      setState((current) => current && ({
        ...current, selectedReceipts: response.selectedReceipts, submissions: mergeHistory(current.submissions, response.submissions), next: response.next,
      }));
    } catch (error) {
      if (!onSessionError(error)) setError(error instanceof AuthRequestError ? error.message : "Could not load earlier receipts.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      {(!state || error) && <button className="btn btn-quiet" type="button" onClick={() => void load()}>Refresh submissions</button>}
      {!state && !error && <p role="status">Loading submissions…</p>}
      {state && (
        <>
          {process.env.CDC_RESOLVED_HOSTED === "true" && !Object.values(state.policy.tasks).some((task) => task.available)
            ? <Notice tone="info">Collection is closed. {state.policy.closesAt && <>Finalization deadline {formatHst(state.policy.closesAt)}. </>}Existing receipts confirm delivery only.{" "}
              <button className="link" type="button" onClick={() => void load()}>Refresh availability</button></Notice>
            : <>
          <div className="card flex flex-wrap items-start justify-between gap-4 p-5">
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.currentTarget.checked)}
                className="mt-0.5 size-5 shrink-0 accent-(--accent)" />
              <span>{state.syntheticOnly ? submitCopy.acknowledgement : "I have selected the intended files for my team and understand that I must finalize each task to receive a receipt."}</span>
            </label>
            <div className="space-y-2 text-sm">
              <StatusChip variant={Object.values(state.policy.tasks).some((task) => task.available) ? "accent" : "pending"}>
                {Object.values(state.policy.tasks).some((task) => task.available) ? "Submissions open" : "Submissions unavailable"}
              </StatusChip>
              {state.policy.opensAt && <p>Opens <time dateTime={state.policy.opensAt}>{formatHst(state.policy.opensAt)}</time></p>}
              {state.policy.closesAt && <p>Finalize before <time dateTime={state.policy.closesAt}>{formatHst(state.policy.closesAt)}</time></p>}
              <p className="hint">Upload limits · {formatBytes(state.policy.maxFileBytes)} per file · {formatBytes(state.policy.maxBatchBytes)} per batch</p>
              <p className="hint">{state.policy.allowResubmissions ? "Resubmissions are enabled. Earlier receipts are retained." : "One received submission per task."}</p>
              <button className="btn btn-quiet" type="button" onClick={() => void load()}>Refresh availability</button>
            </div>
          </div>
          {confirmation && <Notice tone="success" role="status">
            Batch received. Receipt <span className="font-mono wrap-anywhere">{confirmation.receipt.id}</span> is in your submission history.
          </Notice>}
          <Notice tone="info">Upload files first, then finalize to get a receipt. Receipts confirm collection only. Organizers check the format and evaluate submissions offline.</Notice>
          <div className="space-y-6">
            {portalTasks.map(({ id }, index) => <SubmissionTask key={id} task={id} number={index + 1}
              selectedReceipt={state.selectedReceipts?.[id]} acknowledged={acknowledged && !error} policy={state.policy} draft={state.drafts.find((draft) => draft.task === id)}
              onBatch={updateDraft} onFinalize={finalized} onSessionError={onSessionError} onRefresh={() => void load()} />)}
          </div>
          </>}
          <section className="space-y-3" aria-labelledby="submission-history">
            <h2 className="text-xl font-semibold" id="submission-history">Submission history</h2>
            <HistoryList history={state} onSessionError={onSessionError} />
            {state.next && <button className="btn btn-quiet" type="button" disabled={busy} onClick={() => void more()}>Load earlier receipts</button>}
          </section>
        </>
      )}
    </div>
  );
}
