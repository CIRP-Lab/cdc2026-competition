import type { AuthErrorCode, AuthErrorResponse } from "../src/services/auth/contracts";
import type { ZodType } from "zod";

const commonHeaders = {
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};

const errors = {
  INVALID_CREDENTIALS: [401, "The account identifier or credential is incorrect."],
  AUTHENTICATION_REQUIRED: [401, "Sign in to continue."],
  SESSION_EXPIRED: [401, "The session expired or was revoked. Sign in again."],
  FORBIDDEN: [403, "This operation is unavailable to the current account."],
  PASSWORD_CHANGE_REQUIRED: [403, "Change the temporary password to continue."],
  RATE_LIMITED: [429, "Too many attempts. Wait a few minutes before trying again."],
  INVALID_INPUT: [400, "Check the information entered and try again."],
  NOT_FOUND: [404, "This API route or resource was not found."],
  PROFILE_CONFLICT: [409, "The profile changed in another request. Reload the profile and try again."],
  INVALID_PHOTO: [415, "Choose a valid JPEG or PNG within the photo dimensions shown."],
  PHOTO_TOO_LARGE: [413, "The photo exceeds the local upload size limit."],
  SUBMISSIONS_CLOSED: [409, "This task is outside the submission window or is closed."],
  SUBMISSION_CONFLICT: [409, "The draft changed, expired, or conflicts with an existing file or attempt. Refresh and try again."],
  SUBMISSION_LIMIT: [409, "This selection exceeds the task, batch, or team storage limit."],
  SUBMISSION_TOO_LARGE: [413, "The file exceeds the configured or selected byte length."],
  UNSUPPORTED_SUBMISSION_FILE: [415, "The filename and file type must match an allowed format."],
  INVALID_SUBMISSION_ZIP: [422, "Choose a nonempty ZIP archive with intact file and directory headers."],
  INVALID_SUBMISSION_JSON: [422, "The file must contain valid UTF-8 JSON."],
  SUBMISSION_INCOMPLETE: [409, "Every selected file must be stored and verified before you finalize."],
  UPLOAD_BUSY: [409, "An upload is already active or the transfer limit is reached. Try again shortly."],
  SUBMISSION_UNAVAILABLE: [503, "The submission service could not complete the operation. Try again."],
  SUBMISSION_OBJECT_MISSING: [404, "The stored file is missing. Contact the competition organizer to recover it."],
  SUBMISSION_OBJECT_INVALID: [409, "The stored file does not match its receipt metadata."],
  PREVIEW_UNAVAILABLE: [413, "Preview is unavailable for this file. Use the private download."],
  EXPORT_CONFLICT: [409, "This export ID belongs to a different selection. Prepare a new export."],
  EXPORT_FILENAME_COLLISION: [409, "The selection contains a filename collision."],
  SETTINGS_CONFLICT: [409, "Competition settings changed. Reload them before applying your changes."],
  DATASET_CLOSED: [403, "Dataset downloads are unavailable for this account or release."],
  DATASET_UNAVAILABLE: [503, "Dataset storage is temporarily unavailable."],
  DATASET_FILE_MISSING: [404, "The staged dataset file is missing. Contact the organizers."],
  DATASET_FILE_MISMATCH: [409, "The stored dataset file differs from the verified inventory."],
  DATASET_CONFLICT: [409, "The release changed or another release for this audience is ready. Refresh first."],
  DATASET_NOT_READY: [409, "The complete dataset inventory must pass verification before approval."],
  SERVICE_UNAVAILABLE: [503, "Authentication is temporarily unavailable."],
} as const satisfies Record<AuthErrorCode, readonly [number, string]>;

export class ApiError extends Error {
  constructor(readonly code: AuthErrorCode, readonly authHeaders?: Headers) {
    super(errors[code][1]);
  }
}

export function json<T>(data: T, authHeaders?: Headers, status = 200): Response {
  const headers = new Headers(commonHeaders);
  for (const cookie of authHeaders?.getSetCookie() ?? []) headers.append("Set-Cookie", cookie);
  if (status === 429) headers.set("Retry-After", "600");
  return Response.json(data, { headers, status });
}

export function errorResponse(error: unknown): Response {
  const handled = error instanceof ApiError ? error : new ApiError("SERVICE_UNAVAILABLE");
  return json<AuthErrorResponse>({ error: { code: handled.code, message: handled.message } },
    handled.authHeaders, errors[handled.code][0]);
}

export function downloadHeaders(type: string, authHeaders: Headers, filename?: string, sha256?: string): Headers {
  const headers = new Headers({ ...commonHeaders, "Content-Type": type });
  for (const cookie of authHeaders.getSetCookie()) headers.append("Set-Cookie", cookie);
  if (filename) headers.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(filename).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)}`);
  if (sha256) headers.set("X-Content-SHA256", sha256);
  return headers;
}

export function privateFile(bytes: ReadableStream, type: string, authHeaders: Headers, filename?: string, sha256?: string): Response {
  return new Response(bytes, { headers: downloadHeaders(type, authHeaders, filename, sha256) });
}

export async function readBytes(
  request: Request, limit: number, tooLarge: AuthErrorCode = "INVALID_INPUT", signal?: AbortSignal, exactSize = false,
): Promise<Uint8Array> {
  if (!request.body) throw new ApiError("INVALID_INPUT");
  if (Number(request.headers.get("content-length")) > limit) throw new ApiError(tooLarge);
  const reader = request.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) cancel();
  let size = 0;
  const fixed = exactSize ? new Uint8Array(limit) : null;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (signal?.aborted) throw new ApiError("SUBMISSION_UNAVAILABLE");
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        cancel();
        throw new ApiError(tooLarge);
      }
      if (fixed) fixed.set(value, size - value.byteLength);
      else chunks.push(value);
    }
    if (fixed && size !== limit) throw new ApiError("INVALID_INPUT");
    return fixed ?? Buffer.concat(chunks, size);
  } finally {
    signal?.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export async function body<T>(request: Request, schema: ZodType<T>, limit = 4096): Promise<T> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new ApiError("INVALID_INPUT");
  }
  const bytes = await readBytes(request, limit);
  try {
    return schema.parse(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    throw new ApiError("INVALID_INPUT");
  }
}
