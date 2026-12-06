import type { NextConfig } from "next";
import { resolveApplicationMode, resolveBasePath } from "./src/lib/application-mode";

const staticExport = process.env.CDC_STATIC_EXPORT === "true";
const mode = resolveApplicationMode(process.env);
const basePath = resolveBasePath(process.env.CDC_BASE_PATH);

const nextConfig: NextConfig = {
  basePath,
  env: { NEXT_PUBLIC_CDC_BASE_PATH: basePath, CDC_RESOLVED_MODE: mode },
  ...(staticExport
    ? { output: "export", trailingSlash: true, images: { unoptimized: true } }
    : { distDir: process.env.NODE_ENV === "production" && mode === "demo" ? ".next-demo" : ".next" }),
};

export default nextConfig;
