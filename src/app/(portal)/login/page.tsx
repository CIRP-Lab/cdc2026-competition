import { portalMetadata } from "@/lib/portal-metadata";
import { PortalHeader } from "@/components/portal/portal-header";

export const metadata = portalMetadata("Sign in");

export default async function LoginPage() {
  if (process.env.CDC_RESOLVED_MODE !== "demo") return null;
  const { DemoLogin } = await import("@/components/portal/demo-login");

  return (
    <div className="container-page space-y-8 py-8 md:py-12">
      <PortalHeader title="Sign in" description="The production sign-in page, rehearsed with simulated authentication and synthetic accounts." />
      <DemoLogin />
    </div>
  );
}
