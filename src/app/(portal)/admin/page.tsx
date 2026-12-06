import type { Metadata } from "next";
import { PortalDevNotes } from "@/components/portal/portal-dev-notes";
import { PortalHeader } from "@/components/portal/portal-header";
import { evaluationCopy } from "@/content/portal-copy";

export const metadata: Metadata = { title: "Demo organizer dashboard" };

export default async function AdminPage() {
  if (process.env.CDC_RESOLVED_MODE !== "demo") return null;

  const [{ OrganizerDashboard }, { PortalAccess }] = await Promise.all([
    import("@/components/portal/organizer-dashboard"),
    import("@/components/portal/portal-access"),
  ]);

  return (
    <div className="container-page space-y-8 py-8 md:py-10">
      <PortalHeader title="Demo organizer dashboard" description="Review all synthetic activity and control demo submission availability." />
      <PortalAccess role="organizer"><OrganizerDashboard /></PortalAccess>
      {/* PLACEHOLDER[PH-EVALUATION-001]: Evaluation is deferred until an approved pipeline exists. */}
      {/* PLACEHOLDER[PH-PUBLISH-001]: Publication is deferred until an authorized results workflow exists. */}
      <section aria-labelledby="evaluation-heading" className="rounded-card border border-dashed border-(--muted)/60 p-5">
        <h2 id="evaluation-heading" className="text-base font-semibold">{evaluationCopy.heading}</h2>
        <p className="mt-1 text-sm leading-6 text-(--muted)">
          {evaluationCopy.body}
        </p>
      </section>
      <PortalDevNotes ids={["PH-AUTH-001", "PH-AUTHORIZATION-001", "PH-DATABASE-001", "PH-STORAGE-001", "PH-TEAM-001", "PH-DEADLINE-001", "PH-EVALUATION-001", "PH-PUBLISH-001"]} />
    </div>
  );
}
