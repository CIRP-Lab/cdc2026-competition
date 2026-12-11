import type { ReactNode } from "react";
import { PortalUnavailable } from "@/components/portal/portal-unavailable";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  if (process.env.CDC_RESOLVED_MODE === "backend") {
    const { AuthenticatedPortal } = await import("@/components/portal/authenticated-portal");
    return <AuthenticatedPortal hosted={process.env.CDC_RESOLVED_HOSTED === "true"} />;
  }
  if (process.env.CDC_RESOLVED_MODE !== "demo") return <PortalUnavailable />;

  const { PortalShell } = await import("@/components/portal/portal-shell");

  return <PortalShell>{children}</PortalShell>;
}
