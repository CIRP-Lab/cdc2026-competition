import { portalMetadata } from "@/lib/portal-metadata";
import { PortalDevNotes } from "@/components/portal/portal-dev-notes";
import { PortalHeader } from "@/components/portal/portal-header";

export const metadata = portalMetadata("Demo team dashboard");

export default async function DashboardPage() {
  if (process.env.CDC_RESOLVED_MODE !== "demo") return null;

  const [{ PortalAccess }, { TeamDashboard }] = await Promise.all([
    import("@/components/portal/portal-access"),
    import("@/components/portal/team-dashboard"),
  ]);

  return (
    <div className="container-page space-y-8 py-8 md:py-10">
      <PortalHeader title="Demo team dashboard" description="Review synthetic submissions for the active demo team." />
      <PortalAccess role="team"><TeamDashboard /></PortalAccess>
      <PortalDevNotes ids={["PH-AUTH-001", "PH-TEAM-001", "PH-DATABASE-001"]} />
    </div>
  );
}
