import { portalMetadata } from "@/lib/portal-metadata";
import { PortalHeader } from "@/components/portal/portal-header";

export const metadata = portalMetadata("Account management");

export default async function AccountsPage() {
  if (process.env.CDC_RESOLVED_MODE !== "demo") return null;
  const [{ PortalAccess }, { DemoAccountDirectory }] = await Promise.all([
    import("@/components/portal/portal-access"),
    import("@/components/portal/account-directory"),
  ]);

  return (
    <div className="container-page space-y-6 py-10">
      <PortalHeader title="Account management" description="Review provisioned synthetic accounts and demo controls." />
      <PortalAccess role="organizer"><DemoAccountDirectory /></PortalAccess>
    </div>
  );
}
