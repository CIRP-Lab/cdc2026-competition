import { portalMetadata } from "@/lib/portal-metadata";
import { PortalHeader } from "@/components/portal/portal-header";

export const metadata = portalMetadata("Account settings");

export default async function AccountPage() {
  if (process.env.CDC_RESOLVED_MODE !== "demo") return null;
  const [{ PortalAccess }, { DemoAccountSettings }] = await Promise.all([
    import("@/components/portal/portal-access"),
    import("@/components/portal/account-settings"),
  ]);

  return (
    <div className="container-page space-y-6 py-10">
      <PortalHeader title="Account settings" description="Manage the active synthetic account and team profile." />
      <PortalAccess><DemoAccountSettings /></PortalAccess>
    </div>
  );
}
