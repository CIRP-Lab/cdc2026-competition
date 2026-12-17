import type { AuthErrorCode, AuthErrorResponse } from "./contracts";

export class AuthRequestError extends Error {
  constructor(readonly code: AuthErrorCode, message: string) { super(message); }
}

export async function authRequest<T>(
  path: string, options: {
    method?: "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    sample?: { task: string; file: File; teamId?: string };
    photo?: { file: File; mediaType: string; extension: string };
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  try {
    const response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal,
      ...(options.sample ? {
        headers: { "Content-Type": "application/octet-stream", "X-Task": options.sample.task,
          "X-Team-ID": options.sample.teamId ?? "", "X-Filename": encodeURIComponent(options.sample.file.name) },
        body: options.sample.file,
      } : options.photo ? {
        headers: { "Content-Type": options.photo.mediaType, "X-Photo-Extension": options.photo.extension },
        body: options.photo.file,
      } : options.body === undefined ? {} : {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.body),
      }),
    });
    const result = await response.json() as T | AuthErrorResponse;
    if (!response.ok && result && typeof result === "object" && "error" in result) {
      throw new AuthRequestError(result.error.code, result.error.message);
    }
    if (!response.ok) throw new Error();
    return result as T;
  } catch (error) {
    if (error instanceof AuthRequestError || options.signal?.aborted) throw error;
    throw new AuthRequestError("SERVICE_UNAVAILABLE", "The authentication service is unavailable. Try again shortly.");
  }
}
