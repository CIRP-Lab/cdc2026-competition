import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Section, SectionHeading } from "@/components/ui/section";
import { StatusChip } from "@/components/ui/status-chip";
import { leaderboardCopy } from "@/content/site-copy";
import type { LeaderboardDataset } from "@/types/competition";

/** Results preview. States plainly that nothing is published and shows no ranking or score. */
export function LeaderboardPreview({ datasets }: { datasets: readonly LeaderboardDataset[] }) {
  return (
    <Section id="results" labelledBy="leaderboard-preview-heading">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHeading
          id="leaderboard-preview-heading"
          eyebrow={leaderboardCopy.eyebrow}
          title={leaderboardCopy.heading}
          lead={leaderboardCopy.pending}
        />
        <Link href="/leaderboard" className="btn btn-secondary">
          Open leaderboard
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <ul className="mt-10 divide-y divide-(--line) border-y border-(--line)">
        {datasets.map(({ taskCategory, title }) => (
          <li key={taskCategory}>
            <Link
              href={`/leaderboard#${taskCategory}`}
              className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 text-(--strong) no-underline hover:text-(--accent)"
            >
              <span className="text-lg font-medium">{title}</span>
              <span className="ml-auto flex items-center gap-3">
                <StatusChip variant="pending">Awaiting organizer review</StatusChip>
                <ArrowRight size={16} aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
