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
  INVALID_CREDENTIALS: [401, "The account identifier or password is incorrect."],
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

export function privateImage(bytes: ReadableStream, type: string, authHeaders: Headers): Response {
  const headers = new Headers({ ...commonHeaders, "Content-Type": type });
  for (const cookie of authHeaders.getSetCookie()) headers.append("Set-Cookie", cookie);
  return new Response(bytes, { headers });
}

export async function readBytes(
  request: Request, limit: number, tooLarge: AuthErrorCode = "INVALID_INPUT",
): Promise<Uint8Array> {
  if (!request.body) throw new ApiError("INVALID_INPUT");
  if (Number(request.headers.get("content-length")) > limit) throw new ApiError(tooLarge);
  const reader = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => {});
      throw new ApiError(tooLarge);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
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
