import { AboutSection } from "@/components/sections/about-section";
import { DatasetSection } from "@/components/sections/dataset-section";
import { HomeHero } from "@/components/sections/home-hero";
import { LeaderboardPreview } from "@/components/sections/leaderboard-preview";
import { OrganizersSection } from "@/components/sections/organizers-section";
import { TasksOverview } from "@/components/sections/tasks-section";
import { TimelineSection } from "@/components/sections/timeline-section";
import { competitionData } from "@/lib/data/competition";

// Timeline status labels depend on today's date, so refresh the static page hourly.
export const revalidate = 3600;

export default async function HomePage() {
  const [competition, tasks, leaderboards] = await Promise.all([
    competitionData.getCompetition(),
    competitionData.getTasks(),
    competitionData.getLeaderboards(),
  ]);

  return (
    <>
      <HomeHero competition={competition} />
      <AboutSection competition={competition} />
      <TasksOverview competition={competition} tasks={tasks} />
      <DatasetSection linkToChallenge />
      <TimelineSection dates={competition.dates} />
      <OrganizersSection competition={competition} />
      <LeaderboardPreview datasets={leaderboards} />
    </>
  );
}
