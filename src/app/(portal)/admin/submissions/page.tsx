import { portalMetadata } from "@/lib/portal-metadata";
import { PortalHeader } from "@/components/portal/portal-header";

export const metadata = portalMetadata("Submission management");

export default async function AdminSubmissionsPage() {
  if (process.env.CDC_RESOLVED_MODE !== "demo") return null;
  const [{ PortalAccess }, { OrganizerDashboard }] = await Promise.all([
    import("@/components/portal/portal-access"),
    import("@/components/portal/organizer-dashboard"),
  ]);

  return (
    <div className="container-page space-y-6 py-10">
      <PortalHeader title="Submission management" description="Filter and inspect synthetic submissions and their batch states." />
      <PortalAccess role="organizer"><OrganizerDashboard view="submissions" /></PortalAccess>
    </div>
  );
}
