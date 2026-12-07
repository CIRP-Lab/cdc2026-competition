import { AuthRequestError } from "../auth/client";
import type { AuthErrorResponse } from "../auth/contracts";
import type { SubmissionBatch } from "./contracts";

export function transferSubmissionFile(
  path: string, file: File, mediaType: string, progress: (loaded: number) => void, signal: AbortSignal,
) {
  return new Promise<{ batch: SubmissionBatch }>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const request = new XMLHttpRequest();
    request.open("PUT", path);
    request.timeout = 70_000;
    request.responseType = "json";
    request.setRequestHeader("Content-Type", mediaType);
    request.upload.onprogress = (event) => progress(event.loaded);
    request.upload.onload = () => progress(file.size);
    const abort = () => request.abort();
    const unavailable = () => reject(new AuthRequestError("SUBMISSION_UNAVAILABLE", "The transfer was interrupted. Try this file again."));
    request.onerror = unavailable;
    request.ontimeout = unavailable;
    request.onabort = () => reject(signal.reason);
    request.onloadend = () => signal.removeEventListener("abort", abort);
    request.onload = () => {
      const response = request.response as { batch: SubmissionBatch } | AuthErrorResponse | null;
      if (request.status === 200 && response && "batch" in response) resolve(response);
      else if (response && "error" in response) reject(new AuthRequestError(response.error.code, response.error.message));
      else unavailable();
    };
    signal.addEventListener("abort", abort, { once: true });
    request.send(file);
  });
}
