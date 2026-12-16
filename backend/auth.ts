import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { betterAuth } from "better-auth";
import { maximumPasswordLength, minimumPasswordLength } from "../src/services/auth/contracts";
import { credentialCodec } from "./credentials";

export interface WorkerEnv {
  DB: D1Database;
  PHOTOS: R2Bucket;
  SUBMISSIONS: R2Bucket;
  SUBMISSION_ACCESS?: string;
  DATASETS?: R2Bucket;
  PHOTO_MAX_BYTES?: string;
  PHOTO_RETENTION_SECONDS?: string;
  AUTH_ORIGIN: string;
  AUTH_LOCAL: string;
  PORTAL_ENV?: "staging" | "production";
  AUTH_SECRET: string;
}

export const idleSeconds = 30 * 60;
export const absoluteSessionMs = 12 * 60 * 60 * 1000;
export const cookiePrefix = "cdc_auth";

export function configureAuth(env: WorkerEnv) {
  const origin = new URL(env.AUTH_ORIGIN);
  const local = env.AUTH_LOCAL === "true" && origin.protocol === "http:" && origin.hostname === "127.0.0.1";
  const invalidHostedMode = env.PORTAL_ENV !== undefined &&
    (env.AUTH_LOCAL !== "false" || !["staging", "production"].includes(env.PORTAL_ENV));
  if (invalidHostedMode || !env.AUTH_SECRET || env.AUTH_SECRET.length < 32 || origin.origin !== env.AUTH_ORIGIN ||
      (!local && (env.AUTH_LOCAL === "true" || origin.protocol !== "https:"))) {
    throw new Error("Invalid authentication configuration");
  }

  return betterAuth({
    database: env.DB,
    baseURL: origin.origin,
    secret: env.AUTH_SECRET,
    trustedOrigins: [origin.origin],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: minimumPasswordLength,
      maxPasswordLength: maximumPasswordLength,
      password: credentialCodec(!!env.PORTAL_ENV),
    },
    advanced: {
      cookiePrefix,
      useSecureCookies: !local,
      defaultCookieAttributes: { path: "/", sameSite: "lax", httpOnly: true, secure: !local },
      ipAddress: { disableIpTracking: true },
    },
    session: { expiresIn: idleSeconds, updateAge: 60, cookieCache: { enabled: false } },
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    logger: { disabled: true },
  });
}
