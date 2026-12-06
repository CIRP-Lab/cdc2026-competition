import type { Metadata } from "next";
import { PortalDevNotes } from "@/components/portal/portal-dev-notes";
import { PortalHeader } from "@/components/portal/portal-header";
import { selectorCopy } from "@/content/portal-copy";

export const metadata: Metadata = { title: "Demo portal" };

export default async function PortalPage() {
  if (process.env.CDC_RESOLVED_MODE !== "demo") return null;

  const { DemoIdentitySelector } = await import("@/components/portal/demo-identity-selector");

  return (
    <div className="container-page space-y-10 py-8 md:py-10">
      <PortalHeader title={selectorCopy.title} description={selectorCopy.description} />
      <DemoIdentitySelector />
      <PortalDevNotes ids={["PH-AUTH-001", "PH-AUTHORIZATION-001", "PH-TEAM-001"]} />
    </div>
  );
}
