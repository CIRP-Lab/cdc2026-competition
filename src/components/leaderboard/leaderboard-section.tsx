import { Hourglass } from "lucide-react";
import { StatusChip } from "@/components/ui/status-chip";
import { leaderboardCopy } from "@/content/site-copy";
import { formatMetric } from "@/lib/format";
import type { LeaderboardDataset } from "@/types/competition";

interface LeaderboardSectionProps {
  dataset: LeaderboardDataset;
  /** Resolved server-side from the placeholder registry while results are awaiting publication. */
  statusMessage?: string;
}

export function LeaderboardSection({ dataset, statusMessage }: LeaderboardSectionProps) {
  const headingId = `${dataset.taskCategory}-heading`;
  const showRank = dataset.rankingAvailability === "available";
  const awaiting = dataset.publicationStatus === "awaiting-results";

  return (
    <section id={dataset.taskCategory} aria-labelledby={headingId} className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--line) px-5 py-4 sm:px-6">
        <h2 id={headingId} className="text-xl font-semibold">{dataset.title}</h2>
        {awaiting ? (
          <StatusChip variant="pending">Awaiting organizer review</StatusChip>
        ) : (
          <StatusChip variant={dataset.publicationStatus === "provisional" ? "pending" : "accent"}>
            {dataset.publicationStatus === "provisional" ? "Provisional results" : "Official results"}
          </StatusChip>
        )}
      </div>

      {awaiting ? (
        <div className="flex flex-col items-start gap-3 px-5 py-10 sm:px-8 sm:py-12">
          <span className="flex size-11 items-center justify-center rounded-full border border-(--line) text-(--accent)">
            <Hourglass size={20} aria-hidden="true" />
          </span>
          <p className="text-lg font-semibold text-(--strong)">{leaderboardCopy.emptyHeading}</p>
          <p className="max-w-xl text-[15px] leading-7 text-(--body)">
            {statusMessage ?? leaderboardCopy.pending}
          </p>
          <p className="max-w-xl text-sm leading-6 text-(--muted)">{leaderboardCopy.emptyBody} {leaderboardCopy.willShow}</p>
        </div>
      ) : dataset.entries.length ? (
        <div
          role="region"
          aria-label={`${dataset.title} results table, scrolls horizontally on small screens`}
          tabIndex={0}
          className="relative overflow-x-auto"
        >
          <table className="w-full min-w-[34rem] bg-(--table) text-left text-sm">
            <caption className="sr-only">{dataset.title} results</caption>
            <thead>
              <tr className="border-b border-(--line) text-xs tracking-wider text-(--muted) uppercase">
                {showRank && <th scope="col" className="w-16 px-4 py-3 font-semibold sm:px-6">Rank</th>}
                <th scope="col" className="px-4 py-3 font-semibold">Team</th>
                <th scope="col" className="px-4 py-3 font-semibold">Method</th>
                {dataset.metricDefinitions.map((metric) => (
                  <th key={metric.id} scope="col" className="px-4 py-3 text-right font-semibold">{metric.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-(--line)">
              {dataset.entries.map((entry) => (
                <tr key={entry.id}>
                  {showRank && <td className="px-4 py-3.5 tabular-nums sm:px-6">{entry.rank ?? "Unavailable"}</td>}
                  <th scope="row" className="px-4 py-3.5 font-medium text-(--strong)">{entry.teamDisplayName}</th>
                  <td className="px-4 py-3.5">{entry.methodName}</td>
                  {dataset.metricDefinitions.map((metric) => (
                    <td key={metric.id} className="px-4 py-3.5 text-right tabular-nums">{formatMetric(entry.metrics[metric.id], metric.displayPrecision)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-6 py-12 text-center text-(--body)">No results are available for this task.</p>
      )}
    </section>
  );
}
