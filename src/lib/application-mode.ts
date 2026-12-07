export type ApplicationMode = "public" | "demo" | "backend";

export function resolveApplicationMode(environment: NodeJS.ProcessEnv): ApplicationMode {
  if (environment.CDC_STATIC_EXPORT === "true") return "public";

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
