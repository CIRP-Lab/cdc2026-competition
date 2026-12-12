import type { Metadata } from "next";
import { portalPublicCopy } from "@/content/site-copy";

/** Public builds render the prelaunch notice on every portal route, so the tab title must not describe demo screens. */
export function portalMetadata(demoTitle: string): Metadata {
  if (process.env.CDC_RESOLVED_HOSTED === "true") return { title: "Competition portal" };
  return { title: process.env.CDC_RESOLVED_MODE === "demo" ? demoTitle : portalPublicCopy.heading };
}
