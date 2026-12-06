import { ArrowRight } from "lucide-react";
import { Section, SectionHeading } from "@/components/ui/section";
import { taskCopy } from "@/content/site-copy";
import type { ChallengeTask, CompetitionInformation } from "@/types/competition";
import { TaskDiagram } from "./task-diagrams";

export function TasksSection({ competition, tasks }: { competition: CompetitionInformation; tasks: readonly ChallengeTask[] }) {
  return (
    <Section id="challenge" tone="ocean" labelledBy="challenge-heading">
      <SectionHeading id="challenge-heading" eyebrow="The challenge" title="Three tasks, one progression" lead={competition.evaluation} />

      <ol className="mt-16 space-y-20 md:space-y-28">
        {tasks.map((task, index) => {
          const copy = taskCopy[task.id];
          const next = tasks[index + 1];
          const flip = index % 2 === 1;
          const number = String(task.position).padStart(2, "0");

          return (
            <li key={task.id} className="grid items-center gap-8 lg:grid-cols-12 lg:gap-14">
              <div className={`lg:col-span-5 ${flip ? "lg:order-2" : ""}`}>
                <p className="flex items-center gap-4">
                  <span aria-hidden="true" className="text-5xl leading-none font-light text-teal tabular-nums md:text-6xl">
                    {number}
                  </span>
                  <span aria-hidden="true" className="h-px flex-1 bg-teal/40" />
                  <span className="eyebrow">Task {task.position} of {tasks.length}</span>
                </p>
                <h3 className="mt-5 text-3xl font-semibold md:text-4xl">{task.title}</h3>
                <p className="mt-2 text-lg font-medium text-teal">{copy.question}</p>
                <p className="mt-4 max-w-[46ch] text-lg leading-8 text-(--body)">{task.description}</p>
                <p className="mt-6 flex items-start gap-2.5 border-t border-(--line) pt-5 text-sm leading-6 text-(--muted)">
                  {next && <ArrowRight size={16} aria-hidden="true" className="mt-1 shrink-0 text-teal" />}
                  <span>
                    {next && <span className="font-semibold text-cloud">Next, {next.title}. </span>}
                    {copy.next}
                  </span>
                </p>
              </div>

              <figure className={`lg:col-span-7 ${flip ? "lg:order-1" : ""}`}>
                <div className="overflow-hidden rounded-card ring-1 ring-cloud/10">
                  <TaskDiagram task={task.id} label={copy.diagramLabel} />
                </div>
                <figcaption className="mt-3 text-xs leading-5 text-(--muted)">
                  Illustrative diagram. Invented positions, not competition data, footage, or model output.
                </figcaption>
              </figure>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
