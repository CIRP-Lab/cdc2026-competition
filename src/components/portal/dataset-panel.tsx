"use client";

import { useEffect, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { formatBytes } from "@/lib/format";
import { authRequest } from "@/services/auth/client";
import type { DatasetState, DatasetStatus } from "@/services/dataset/contracts";
import { DatasetDownload } from "./dataset-download";
import { formatHst } from "./submission-receipts";

const messages: Record<DatasetState, { label: string; text: string }> = {
  pending: { label: "Dataset release pending", text: "The organizers are preparing the release." },
  scheduled: { label: "Release scheduled", text: "Files will become available at the scheduled release time." },
  available: { label: "Dataset available", text: "Save the dataset locally. If a transfer is interrupted, use your browser’s resume or retry action." },
  unavailable: { label: "Download unavailable", text: "Dataset downloads are currently unavailable. Refresh for the latest status." },
};

export function DatasetPanel({ isTest, onSessionError }: { isTest: boolean; onSessionError(error: unknown): boolean }) {
  const [status, setStatus] = useState<DatasetStatus>();
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    async function load() {
      if (running) return;
      running = true;
      try {
        const current = await authRequest<DatasetStatus>("/api/dataset", { signal: controller.signal });
        if (controller.signal.aborted) return;
        setStatus(current);
        setError(false);
      } catch (err) {
        if (!controller.signal.aborted && !onSessionError(err)) {
          setStatus(undefined);
          setError(true);
        }
      } finally { running = false; }
    }
    void Promise.resolve().then(load);
    const timer = window.setInterval(() => void load(), 30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [refresh, onSessionError]);

  const message = status && messages[status.state];
  return (
    <section className="card space-y-4 p-5 sm:p-7" aria-labelledby="competition-data-heading">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="competition-data-heading" className="text-xl font-semibold">{isTest ? "Test dataset" : "Competition data"}</h2>
        <button type="button" className="btn btn-quiet" onClick={() => setRefresh((value) => value + 1)}>Refresh dataset status</button>
      </div>
      {error && <Notice tone="error" role="alert">Dataset status is temporarily unavailable. Refresh to retry.</Notice>}
      {!status && !error && <p role="status">Checking dataset availability…</p>}
      {status && message && (
        <>
          <div className="space-y-2" aria-live="polite">
            <StatusChip>{message.label}</StatusChip>
            {status.releaseAt && <p className="text-sm">Release time <time dateTime={status.releaseAt}>{formatHst(status.releaseAt)}</time></p>}
            <p className="text-sm text-(--muted)">{message.text}</p>
          </div>
          {status.release && (
            <div className="space-y-3">
              <h3 className="text-lg font-semibold">{status.release.title}</h3>
              {status.release.description && <p className="whitespace-pre-wrap">{status.release.description}</p>}
              <ul aria-label="Dataset files" className="divide-y divide-(--line) rounded-card border border-(--line)">
                {status.release.files.map((file) => <li className="space-y-2 p-3" key={file.id}>
                  <p className="font-medium wrap-anywhere">{file.filename} <span className="hint">· {formatBytes(file.byteLength)}</span></p>
                  <p className="hint wrap-anywhere">SHA-256 <code>{file.sha256}</code></p>
                  <DatasetDownload url={`/api/dataset/files/${file.id}`} label={`Download ${file.filename}`} onSessionError={onSessionError} />
                </li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
