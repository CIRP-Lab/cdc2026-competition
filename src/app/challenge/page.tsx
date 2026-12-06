import type { Metadata } from "next";
import { DatasetSection } from "@/components/sections/dataset-section";
import { TasksSection } from "@/components/sections/tasks-section";
import { PageIntro } from "@/components/ui/page-intro";
import { competitionData } from "@/lib/data/competition";

export const metadata: Metadata = { title: "Challenge" };

export default async function ChallengePage() {
  const [competition, tasks] = await Promise.all([competitionData.getCompetition(), competitionData.getTasks()]);
  return (
    <>
      <PageIntro title="Challenge" description={competition.description} />
      <TasksSection competition={competition} tasks={tasks} />
      <DatasetSection />
    </>
  );
}
