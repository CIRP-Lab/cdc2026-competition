import { ArrowRight, Hourglass } from "lucide-react";
import Link from "next/link";
import { Section, SectionHeading } from "@/components/ui/section";
import { leaderboardCopy } from "@/content/site-copy";
import type { LeaderboardDataset } from "@/types/competition";

export function LeaderboardPreview({ datasets }: { datasets: readonly LeaderboardDataset[] }) {
  return (
    <Section id="leaderboard" labelledBy="leaderboard-preview-heading">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHeading
          id="leaderboard-preview-heading"
          eyebrow={leaderboardCopy.eyebrow}
          title={leaderboardCopy.heading}
          lead={leaderboardCopy.previewLead}
        />
        <Link href="/leaderboard" className="btn btn-secondary">
          Open leaderboard
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <div className="card mt-12 overflow-hidden">
        <ul className="flex flex-wrap gap-2 border-b border-(--line) p-3">
          {datasets.map(({ taskCategory, title }) => (
            <li key={taskCategory}>
              <Link
                href={`/leaderboard#${taskCategory}`}
                className="inline-flex min-h-11 items-center rounded-control px-4 text-sm font-medium text-cloud no-underline hover:bg-cloud/5 hover:text-teal"
              >
                {title}
              </Link>
            </li>
          ))}
        </ul>

        <div aria-hidden="true" className="hidden grid-cols-[4rem_1.5fr_1.5fr_1fr] gap-4 border-b border-(--line) px-6 py-3 text-xs font-semibold tracking-wider text-(--muted) uppercase sm:grid">
          {leaderboardCopy.columns.map((column) => <span key={column}>{column}</span>)}
        </div>

        <div className="flex flex-col items-center px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-full border border-(--line) text-teal">
            <Hourglass size={22} aria-hidden="true" />
          </span>
          <p className="mt-5 text-lg font-semibold text-cloud">{leaderboardCopy.emptyHeading}</p>
          <p className="mt-2 max-w-md text-[15px] leading-6 text-(--muted)">{leaderboardCopy.emptyBody}</p>
        </div>
      </div>
    </Section>
  );
}
