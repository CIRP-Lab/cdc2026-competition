import type { ReactNode } from "react";
import Link from "next/link";
import { PageIntro } from "@/components/ui/page-intro";

export default async function PortalLayout({ children }: { children: ReactNode }) {
  if (process.env.CDC_RESOLVED_MODE !== "demo") {
    return (
      <>
        <PageIntro title="Demo portal unavailable" description="Competition inquiries can be directed to the organizers." />
        <div className="container-page py-10">
          <Link href="/resources" className="btn btn-secondary">Competition resources</Link>
        </div>
      </>
    );
  }

  const { PortalShell } = await import("@/components/portal/portal-shell");

  return <PortalShell>{children}</PortalShell>;
}
