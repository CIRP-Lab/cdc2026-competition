import { CheckCircle2 } from "lucide-react";
import { StatusChip } from "@/components/ui/status-chip";
import type { Submission } from "@/types/portal";

/** JSON syntax status. Text plus icon, never color alone. Only syntax is checked in the demo. */
export function JsonStatus({ status }: { status: Submission["parsingStatus"] }) {
  return (
    <StatusChip variant="accent" className="gap-1.5">
      <CheckCircle2 size={12} aria-hidden="true" />
      {status === "parsed" ? "JSON syntax check passed" : status}
    </StatusChip>
  );
}
