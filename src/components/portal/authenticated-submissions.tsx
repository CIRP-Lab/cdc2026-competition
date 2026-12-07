"use client";

import { useCallback, useEffect, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { portalTasks } from "@/content/portal";
import { submitCopy } from "@/content/portal-copy";
import { formatBytes } from "@/lib/format";
import { authRequest, AuthRequestError } from "@/services/auth/client";
import type { TeamEligibility } from "@/services/auth/contracts";
import type { ReceivedSubmission, SubmissionBatch, SubmissionHistory, TeamSubmissions } from "@/services/submissions/contracts";
import type { CompetitionTask } from "@/types/portal";
import { formatHst, SubmissionReceiptCard } from "./submission-receipts";
import { SubmissionTask } from "./submission-task";

const api = "/api/submissions";
type SessionError = (error: unknown) => boolean;

function mergeHistory(items: ReceivedSubmission[], extra: ReceivedSubmission[]) {
  const unique = new Map([...items, ...extra].map((item) => [item.id, item]));
  return Array.from(unique.values());
}

function HistoryList({ history, admin, onSessionError }: {
  history: SubmissionHistory; admin?: boolean; onSessionError: SessionError;
}) {
  return history.submissions.length ? (
    <ul className="space-y-3">
      {history.submissions.map((submission) => <SubmissionReceiptCard key={submission.id}
        submission={submission} admin={admin} onSessionError={onSessionError} />)}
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
    setState((current) => current && ({
      ...current, submissions: mergeHistory([submission], current.submissions),
    }));
  }

  async function more() {
    if (!state?.next || busy) return;
    setBusy(true);
    try {
      const response = await authRequest<SubmissionHistory>(`${api}?before=${state.next}`);
      setState((current) => current && ({
        ...current, submissions: mergeHistory(current.submissions, response.submissions), next: response.next,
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
          <div className="card flex flex-wrap items-start justify-between gap-4 p-5">
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.currentTarget.checked)}
                className="mt-0.5 size-5 shrink-0 accent-(--accent)" />
              <span>{submitCopy.acknowledgement}</span>
            </label>
            <div className="space-y-2 text-sm">
              <StatusChip variant={Object.values(state.policy.tasks).some((task) => task.available) ? "accent" : "pending"}>
                {Object.values(state.policy.tasks).some((task) => task.available) ? "Submissions open" : "Submissions unavailable"}
              </StatusChip>
              {state.policy.opensAt && <p>Opens <time dateTime={state.policy.opensAt}>{formatHst(state.policy.opensAt)}</time></p>}
              {state.policy.closesAt && <p>Finalize before <time dateTime={state.policy.closesAt}>{formatHst(state.policy.closesAt)}</time></p>}
              <p className="hint">Local limits · {formatBytes(state.policy.maxFileBytes)} per file · {formatBytes(state.policy.maxBatchBytes)} per batch</p>
              <button className="btn btn-quiet" type="button" onClick={() => void load()}>Refresh availability</button>
            </div>
          </div>
          {confirmation && <Notice tone="success" role="status">
            Batch received. Receipt <span className="font-mono wrap-anywhere">{confirmation.receipt.id}</span> is in your submission history.
          </Notice>}
          <Notice tone="info">Upload files first, then finalize to get a receipt. Receipts confirm collection only. Official validation and evaluation are separate.</Notice>
          <div className="space-y-6">
            {portalTasks.map(({ id }, index) => <SubmissionTask key={id} task={id} number={index + 1}
              acknowledged={acknowledged && !error} policy={state.policy} draft={state.drafts.find((draft) => draft.task === id)}
              onBatch={updateDraft} onFinalize={finalized} onSessionError={onSessionError} onRefresh={() => void load()} />)}
          </div>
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

export function OrganizerSubmissions({ onSessionError }: { onSessionError: SessionError }) {
  const [eligibility, setEligibility] = useState<TeamEligibility>("competition");
  const [history, setHistory] = useState<SubmissionHistory>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (signal?: AbortSignal, before?: string) => {
    try {
      const response = await authRequest<SubmissionHistory>(
        `/api/admin/submissions?eligibility=${eligibility}${before ? `&before=${before}` : ""}`, { signal });
      setError("");
      setHistory((current) => before && current
        ? { ...response, submissions: mergeHistory(current.submissions, response.submissions) } : response);
    } catch (error) {
      if (!signal?.aborted && !onSessionError(error)) setError("Could not load the private submission history.");
    }
  }, [eligibility, onSessionError]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => load(controller.signal));
    return () => controller.abort();
  }, [load]);

  async function more() {
    if (!history?.next || busy) return;
    setBusy(true);
    try { await load(undefined, history.next); }
    finally { setBusy(false); }
  }

  return (
    <section aria-labelledby="received-heading" className="space-y-4">
      <h2 id="received-heading" className="text-xl font-semibold">Received batches</h2>
      <div className="max-w-xs">
        <label className="field-label" htmlFor="submission-eligibility">Team eligibility</label>
        <select className="field" id="submission-eligibility" value={eligibility} disabled={busy}
          onChange={(event) => { setHistory(undefined); setError(""); setEligibility(event.target.value as TeamEligibility); }}>
          <option value="competition">Competition teams</option>
          <option value="test">Noncompetitive test team</option>
        </select>
      </div>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      {!history && !error && <p role="status">Loading finalized batches…</p>}
      {error && <button className="btn btn-quiet" type="button" onClick={() => void load()}>Refresh submissions</button>}
      {history && <HistoryList history={history} admin onSessionError={onSessionError} />}
      {history?.next && <button className="btn btn-quiet" type="button" disabled={busy} onClick={() => void more()}>Load earlier receipts</button>}
    </section>
  );
}
