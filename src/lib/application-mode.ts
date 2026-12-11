export type ApplicationMode = "public" | "demo" | "backend";

export function resolveApplicationMode(environment: NodeJS.ProcessEnv): ApplicationMode {
  if (environment.CDC_STATIC_EXPORT === "true") return "public";
  if (environment.CDC_WORKERS_PORTAL_EXPORT === "true") return "backend";

  const mode = environment.CDC_APP_MODE;
  if (mode !== undefined) return mode === "demo" || mode === "backend" ? mode : "public";

  const legacyFlag = environment.CDC_ENABLE_DEMO_PORTAL;
  if (legacyFlag !== undefined) return legacyFlag === "true" ? "demo" : "public";
  return environment.NODE_ENV === "development" ? "demo" : "public";
}

export function resolveBasePath(value = "") {
  if (value === "" || value === "/") return "";
  if (!/^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/?$/i.test(value)) {
    throw new Error("CDC_BASE_PATH must be a URL path such as /cdc2026-competition.");
  }
  return value.replace(/\/$/, "");
}


export function resolvePublicPortalUrl(environment: NodeJS.ProcessEnv) {
  if (environment.CDC_PUBLIC_PORTAL_ENABLED !== "true") return undefined;
  const value = environment.CDC_PUBLIC_PORTAL_ORIGIN ?? "";
  const origin = new URL(value);
  if (origin.protocol !== "https:" || value !== origin.origin) {
    throw new Error("CDC_PUBLIC_PORTAL_ORIGIN must be an HTTPS origin without a path.");
  }
  return new URL("/login/", origin).href;
}
