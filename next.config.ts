import type { NextConfig } from "next";
import { resolveApplicationMode, resolveBasePath } from "./src/lib/application-mode";

const staticExport = process.env.CDC_STATIC_EXPORT === "true";
const hostedPortal = !staticExport && process.env.CDC_WORKERS_PORTAL_EXPORT === "true";
// Pages is cross-origin. Each hosted Worker must read its own publication state.
const resultsEndpoint = hostedPortal ? "/api/results"
  : staticExport ? "https://cdc2026-portal.cirp-lab.workers.dev/api/results" : "";
const mode = resolveApplicationMode(process.env);
const basePath = resolveBasePath(process.env.CDC_BASE_PATH);
const backendPort = process.env.CDC_AUTH_WORKER_PORT ?? "8787";

if (mode === "backend" && (basePath || (!hostedPortal && (!/^[1-9]\d{0,4}$/.test(backendPort) || Number(backendPort) > 65_535)))) {
  throw new Error("Backend mode requires a root URL and a valid loopback Worker port.");
}

const nextConfig: NextConfig = {
  basePath,
  env: { CDC_RESULTS_ENDPOINT: resultsEndpoint, NEXT_PUBLIC_CDC_BASE_PATH: basePath, CDC_RESOLVED_MODE: mode, CDC_RESOLVED_HOSTED: hostedPortal ? "true" : "false" },
  ...(staticExport || hostedPortal
    ? { output: "export", trailingSlash: true, images: { unoptimized: true }, ...(hostedPortal ? { distDir: "portal-out" } : {}) }
    : { distDir: process.env.NODE_ENV === "production" && mode === "demo" ? ".next-demo" : ".next" }),
  ...(mode === "backend" && !hostedPortal ? {
    distDir: ".next-backend",
    async rewrites() {
      return [{ source: "/api/:path*", destination: `http://127.0.0.1:${backendPort}/api/:path*` }];
    },
  } : {}),
};

export default nextConfig;
