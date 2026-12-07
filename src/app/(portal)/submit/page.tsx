import { portalMetadata } from "@/lib/portal-metadata";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PortalDevNotes } from "@/components/portal/portal-dev-notes";
import { PortalHeader } from "@/components/portal/portal-header";
import { submitCopy } from "@/content/portal-copy";

export const metadata = portalMetadata("Submit synthetic JSON");

export default async function SubmitPage() {
  if (process.env.CDC_RESOLVED_MODE !== "demo") return null;

  const [{ PortalAccess }, { SubmissionForm }] = await Promise.all([
    import("@/components/portal/portal-access"),
    import("@/components/portal/submission-form"),
  ]);

  return (
    <div className="container-page space-y-8 py-8 md:py-10">
      <PortalHeader
        title={submitCopy.title}
        description={submitCopy.description}
        actions={
          <Link className="btn btn-quiet" href="/dashboard">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to team dashboard
          </Link>
        }
      />
      <PortalAccess role="team"><SubmissionForm /></PortalAccess>
      <PortalDevNotes ids={["PH-SUBMISSIONS-001", "PH-VALIDATION-001", "PH-STORAGE-001", "PH-DEADLINE-001"]} />
    </div>
  );
}
