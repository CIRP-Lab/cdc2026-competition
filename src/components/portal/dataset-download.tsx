"use client";

import { useState } from "react";
import { Notice } from "@/components/ui/notice";
import { AuthRequestError } from "@/services/auth/client";

export function DatasetDownload({ url, label, onSessionError }: {
  url: string; label: string; onSessionError(error: unknown): boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function download() {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch(url, { method: "HEAD", cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(10_000) });
      if (response.status === 401) {
        onSessionError(new AuthRequestError("SESSION_EXPIRED", "Your session expired. Sign in again to download."));
        return;
      }
      if (!response.ok) {
        const reason = response.status === 403 ? "This release is currently unavailable for your account."
          : response.status === 404 ? "The staged file is missing. Contact the organizers."
          : response.status === 409 ? "The staged file differs from its verified inventory. Contact the organizers."
          : "The download service is unavailable. Try again shortly.";
        setProblem(reason);
        return;
      }
      if (!response.headers.get("content-disposition")?.startsWith("attachment;")) {
        setProblem("The download service returned an unexpected response. Refresh and try again.");
        return;
      }
      // The browser owns the transfer and can retry it without buffering the file in JavaScript.
      const link = document.createElement("a");
      link.href = url;
      link.click();
    } catch {
      setProblem("The download could not start. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button className="btn btn-quiet" type="button" disabled={busy} onClick={() => void download()}>{busy ? "Checking file…" : label}</button>
      {problem && <Notice tone="error" role="alert">{problem}</Notice>}
    </div>
  );
}
