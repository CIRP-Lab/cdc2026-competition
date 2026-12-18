import type { Metadata } from "next";
import { LeaderboardSection } from "@/components/leaderboard/leaderboard-section";
import { LiveResults } from "@/components/leaderboard/live-results";
import { PageIntro } from "@/components/ui/page-intro";
import { placeholderRegistry } from "@/content/placeholders";
import { leaderboardCopy } from "@/content/site-copy";
import { competitionData } from "@/lib/data/competition";

export const metadata: Metadata = { title: "Leaderboard" };

export default async function LeaderboardPage() {
  const datasets = await competitionData.getLeaderboards();

  const items = datasets.map((dataset) => {
    const message = dataset.publicationStatus === "awaiting-results"
      ? placeholderRegistry[dataset.placeholderId]?.currentValue
      : undefined;
    return {
      id: dataset.taskCategory,
      title: dataset.title,
      panel: <LeaderboardSection dataset={dataset} statusMessage={typeof message === "string" ? message : undefined} />,
    };
  });

  return (
    <>
      <PageIntro
        eyebrow="Results"
        title="Leaderboard"
        description="Official task rankings for detection, tracking, and prediction."
      />
      <div className="tone-navy py-12 md:py-16">
        <div className="container-page grid gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-8">
            <LiveResults items={items} endpoint={process.env.CDC_STATIC_EXPORT === "true" ? "https://cdc2026-portal.cirp-lab.workers.dev/api/results" : undefined} />
          </div>
          <aside aria-labelledby="about-results" className="self-start lg:col-span-4">
            <h2 id="about-results" className="eyebrow">About these results</h2>
            <p className="mt-4 text-[15px] leading-7 text-(--body)">{leaderboardCopy.pageContext}</p>
          </aside>
        </div>
      </div>
    </>
  );
}
