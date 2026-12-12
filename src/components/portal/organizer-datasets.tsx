"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { formatBytes } from "@/lib/format";
import { authRequest, AuthRequestError } from "@/services/auth/client";
import type { DatasetRelease, DatasetVerification, OrganizerDatasets } from "@/services/dataset/contracts";
import { DatasetDownload } from "./dataset-download";
import { formatHst } from "./submission-receipts";

const api = "/api/admin/datasets";

function ReleaseDetails({ release, storageConfigured, onChanged, onSessionError }: {
  release: DatasetRelease;
  storageConfigured: boolean;
  onChanged(): void;
  onSessionError(error: unknown): boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [verification, setVerification] = useState<DatasetVerification>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = `${api}/${release.id}`;
  const nextState = release.state === "ready" ? "suspended" : "ready";

  async function verify() {
    if (busy) return;
    setBusy(true);
    setVerification(undefined);
    setError("");
    try { setVerification(await authRequest<DatasetVerification>(`${path}/verify`)); }
    catch (err) { if (!onSessionError(err)) setError(err instanceof AuthRequestError ? err.message : "Verification failed."); }
    finally { setBusy(false); }
  }

  async function change() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await authRequest(path, { method: "PATCH", body: { state: nextState, revision: release.revision } });
      dialog.current?.close();
      onChanged();
    } catch (err) {
      dialog.current?.close();
      if (!onSessionError(err)) setError(err instanceof AuthRequestError ? err.message : "Could not update the release.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2"><StatusChip>{release.state}</StatusChip><StatusChip>{release.participantState}</StatusChip></div>
      <p className="text-sm">Scheduled for <time dateTime={release.releaseAt}>{Number.isFinite(Date.parse(release.releaseAt)) ? formatHst(release.releaseAt) : "Invalid timestamp"}</time></p>
      <p className="hint">{release.files.length} of {release.expectedFiles} expected files staged</p>
      {release.description && <p className="whitespace-pre-wrap">{release.description}</p>}
      {!!release.files.length && (
        <ul aria-label="Staged dataset files" className="divide-y divide-(--line) rounded-card border border-(--line)">
          {release.files.map((file) => <li key={file.id} className="space-y-2 p-3">
            <p className="font-medium wrap-anywhere">{file.filename} <span className="hint">· {formatBytes(file.byteLength)}</span></p>
            <p className="hint wrap-anywhere">SHA-256 <code>{file.sha256}</code></p>
            {verification && <p className="text-sm">Storage {verification.files.find(({ id }) => id === file.id)?.state}</p>}
            {storageConfigured && <DatasetDownload url={`${path}/files/${file.id}`} label={`Privately preview ${file.filename}`} onSessionError={onSessionError} />}
          </li>)}
        </ul>
      )}
      {verification && <Notice tone={verification.complete ? "success" : "warning"} role="status">
        {verification.complete ? "The complete staged inventory matches private storage." : "The staged inventory is incomplete or differs from private storage."}
      </Notice>}
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-quiet" disabled={busy || !storageConfigured} onClick={() => void verify()}>{busy ? "Working…" : "Verify staged files"}</button>
        <button type="button" className="btn btn-primary" disabled={busy || nextState === "ready" && !verification?.complete}
          onClick={() => dialog.current?.showModal()}>{nextState === "ready" ? "Review release approval" : "Review suspension"}</button>
      </div>
      <dialog ref={dialog} aria-labelledby="dataset-confirmation-heading"
        className="tone-navy m-auto w-[min(36rem,calc(100%-2rem))] space-y-4 rounded-card border border-(--line) p-6 backdrop:bg-(--overlay)"
        onCancel={(event) => { if (busy) event.preventDefault(); }}>
        <h3 id="dataset-confirmation-heading" className="text-xl font-semibold">{nextState === "ready" ? "Approve the dataset release?" : "Suspend dataset downloads?"}</h3>
        <div className="space-y-1 text-sm wrap-anywhere">
          <p className="font-semibold">{release.title}</p>
          <p>{release.audience === "competition" ? "Competition teams" : "Test identity"} · {release.files.length} of {release.expectedFiles} files · {formatBytes(release.files.reduce((total, file) => total + file.byteLength, 0))}</p>
          <p>{Number.isFinite(Date.parse(release.releaseAt)) ? formatHst(release.releaseAt) : "Invalid timestamp"} · UTC {release.releaseAt}</p>
          <p>Inventory {verification?.complete ? "verified" : verification ? "incomplete" : "not checked"}</p>
        </div>
        <p>{nextState === "ready"
          ? "Approval enables downloads for the selected audience when the scheduled time arrives. If that time has passed, access can begin immediately."
          : "Suspension blocks new participant downloads. Existing transfers and files already saved may remain available to their recipients."}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void change()}>{nextState === "ready" ? "Approve release" : "Suspend downloads"}</button>
        </div>
      </dialog>
    </div>
  );
}

export function OrganizerDatasetsPanel({ onSessionError }: { onSessionError(error: unknown): boolean }) {
  const [inventory, setInventory] = useState<OrganizerDatasets>();
  const [releaseId, setReleaseId] = useState("");
  const [details, setDetails] = useState<DatasetRelease>();
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const reload = useCallback(() => setRefresh((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    authRequest<OrganizerDatasets>(api, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setInventory(data);
        setError("");
        setReleaseId((id) => data.releases.some((release) => release.id === id) ? id : data.releases[0]?.id ?? "");
      })
      .catch((err) => {
        if (!controller.signal.aborted && !onSessionError(err)) setError("Could not load dataset releases.");
      });
    return () => controller.abort();
  }, [refresh, onSessionError]);

  useEffect(() => {
    if (!releaseId) return;
    const controller = new AbortController();
    authRequest<DatasetRelease>(`${api}/${releaseId}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) { setDetails(data); setError(""); }
      })
      .catch((err) => { if (!controller.signal.aborted && !onSessionError(err)) setError("Could not load the staged inventory."); });
    return () => controller.abort();
  }, [releaseId, refresh, onSessionError]);

  return (
    <section className="card space-y-4 p-5 sm:p-7" aria-labelledby="dataset-releases-heading">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="dataset-releases-heading" className="text-xl font-semibold">Dataset releases</h2>
        <button type="button" className="btn btn-quiet" onClick={reload}>Refresh releases</button>
      </div>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      {!inventory && !error && <p role="status">Loading dataset releases…</p>}
      {inventory && !inventory.storageConfigured && <Notice tone="warning">Private dataset storage is unavailable.</Notice>}
      {inventory?.releases.length === 0 && <p>No releases have been staged. Stage files in private storage and import the verified inventory.</p>}
      {!!inventory?.releases.length && (
        <div className="space-y-3">
          <label htmlFor="dataset-release-select" className="field-label">Release and audience</label>
          <select id="dataset-release-select" className="field max-w-xl" value={releaseId} onChange={(event) => setReleaseId(event.target.value)}>
            {inventory.releases.map((release) => <option key={release.id} value={release.id}>
              {release.title} · {release.audience === "test" ? "Test identity" : "Competition teams"} · {release.state}
            </option>)}
          </select>
          {details?.id === releaseId
            ? <ReleaseDetails key={`${details.id}:${details.revision}`} release={details} storageConfigured={inventory.storageConfigured}
                onChanged={reload} onSessionError={onSessionError} />
            : !error && <p role="status">Loading staged files…</p>}
        </div>
      )}
    </section>
  );
}
