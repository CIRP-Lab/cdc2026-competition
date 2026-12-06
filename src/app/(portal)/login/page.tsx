import type { Metadata } from "next";
import { PortalHeader } from "@/components/portal/portal-header";

export const metadata: Metadata = { title: "Login preview" };

export default async function LoginPage() {
  if (process.env.CDC_RESOLVED_MODE !== "demo") return null;
  const { DemoLogin } = await import("@/components/portal/account-views");

  return (
    <div className="container-page space-y-6 py-10">
      <PortalHeader title="Login preview" description="Choose a provisioned synthetic account and a demonstration outcome." />
      <DemoLogin />
    </div>
  );
}
