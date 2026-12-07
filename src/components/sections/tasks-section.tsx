import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Section, SectionHeading } from "@/components/ui/section";
import { illustrativeCaption, overviewCopy, taskCopy } from "@/content/site-copy";
import type { ChallengeTask, CompetitionInformation } from "@/types/competition";
import { TaskDiagram } from "./task-diagrams";

/** Compact overview of the three tasks for the homepage. The Challenge page holds the full descriptions. */
export function TasksOverview({ competition, tasks }: { competition: CompetitionInformation; tasks: readonly ChallengeTask[] }) {
  return (
    <Section id="challenge" tone="ocean" labelledBy="challenge-heading">
      <SectionHeading id="challenge-heading" eyebrow={overviewCopy.eyebrow} title={overviewCopy.heading} lead={overviewCopy.progression} />

      <ol className="mt-12 grid gap-10 lg:grid-cols-3 lg:gap-8">
        {tasks.map((task) => {
          const copy = taskCopy[task.id];
          return (
            <li key={task.id} className="flex flex-col border-t border-(--line) pt-5">
              <p className="eyebrow">Task {task.position} of {tasks.length}</p>
              <h3 className="mt-2 text-2xl font-semibold">{task.title}</h3>
              <p className="mt-1 font-medium text-(--accent)">{copy.question}</p>
              <figure className="mt-5">
                <div className="overflow-hidden rounded-card ring-1 ring-(--line)">
                  <TaskDiagram task={task.id} label={copy.diagramLabel} />
                </div>
              </figure>
              <p className="mt-5 text-[15px] leading-7 text-(--body)">{task.description}</p>
              <Link href={`/challenge#${task.id}`} className="link mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm">
                {task.title} task details
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="mt-8 max-w-prose text-xs leading-5 text-(--muted)">{illustrativeCaption} {competition.evaluation}</p>
    </Section>
  );
}
