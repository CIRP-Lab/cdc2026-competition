import type { AuthErrorCode, AuthErrorResponse } from "../src/services/auth/contracts";
import type { ZodType } from "zod";

const commonHeaders = {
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
  NOT_FOUND: [404, "This API route or account was not found."],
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

export async function body<T>(request: Request, schema: ZodType<T>): Promise<T> {
  const limit = 4096;
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" ||
      !request.body || Number(request.headers.get("content-length")) > limit) {
    throw new ApiError("INVALID_INPUT");
  }
  const reader = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new ApiError("INVALID_INPUT");
    }
    chunks.push(value);
  }
  try {
    return schema.parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {
    throw new ApiError("INVALID_INPUT");
  }
}
