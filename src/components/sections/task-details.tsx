import { Section } from "@/components/ui/section";
import { illustrativeCaption, taskCopy } from "@/content/site-copy";
import type { ChallengeTask } from "@/types/competition";
import { TaskDiagram } from "./task-diagrams";

/** Full description of each task: input, expected output, objective, and an illustrative example. */
export function TaskDetails({ tasks }: { tasks: readonly ChallengeTask[] }) {
  return (
    <>
      {tasks.map((task, index) => {
        const copy = taskCopy[task.id];
        return (
          <Section key={task.id} id={task.id} tone={index % 2 === 0 ? "ocean" : "navy"} labelledBy={`${task.id}-heading`} className="scroll-mt-16">
            <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-14">
              <div className="lg:col-span-5">
                <p className="eyebrow">Task {task.position} of {tasks.length}</p>
                <h2 id={`${task.id}-heading`} className="mt-3 text-3xl font-semibold md:text-4xl">{task.title}</h2>
                <p className="mt-2 text-lg font-medium text-(--accent)">{copy.question}</p>
                <p className="mt-4 text-lg leading-8 text-(--body)">{task.description}</p>
                <dl className="mt-8 divide-y divide-(--line) border-y border-(--line)">
                  {[
                    { term: "Input", value: copy.input },
                    { term: "Expected output", value: copy.output },
                    { term: "Research objective", value: copy.objective },
                  ].map(({ term, value }) => (
                    <div key={term} className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-4">
                      <dt className="text-sm font-semibold text-(--strong)">{term}</dt>
                      <dd className="text-[15px] leading-6 text-(--body)">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-5 text-sm leading-6 text-(--muted)">{copy.next}</p>
              </div>

              <figure className="lg:col-span-7">
                <div className="overflow-hidden rounded-card ring-1 ring-(--line)">
                  <TaskDiagram task={task.id} label={copy.diagramLabel} />
                </div>
                <figcaption className="mt-3 text-xs leading-5 text-(--muted)">{illustrativeCaption}</figcaption>
              </figure>
            </div>
          </Section>
        );
      })}
    </>
  );
}
