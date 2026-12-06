import { DatasetSection } from "@/components/sections/dataset-section";
import { GalleryPreview } from "@/components/sections/gallery-preview";
import { HomeHero } from "@/components/sections/home-hero";
import { LeaderboardPreview } from "@/components/sections/leaderboard-preview";
import { OrganizersSection } from "@/components/sections/organizers-section";
import { OverviewSection } from "@/components/sections/overview-section";
import { TasksSection } from "@/components/sections/tasks-section";
import { TimelineSection } from "@/components/sections/timeline-section";
import { competitionData } from "@/lib/data/competition";

// Timeline status labels depend on today's date, so refresh the static page hourly.
export const revalidate = 3600;

export default async function HomePage() {
  const [competition, tasks, gallery, leaderboards] = await Promise.all([
    competitionData.getCompetition(),
    competitionData.getTasks(),
    competitionData.getGallery(),
    competitionData.getLeaderboards(),
  ]);

  return (
    <>
      <HomeHero competition={competition} tasks={tasks} />
      <OverviewSection competition={competition} />
      <TasksSection competition={competition} tasks={tasks} />
      <DatasetSection />
      <GalleryPreview items={gallery} />
      <TimelineSection dates={competition.dates} />
      <LeaderboardPreview datasets={leaderboards} />
      <OrganizersSection competition={competition} />
    </>
  );
}
