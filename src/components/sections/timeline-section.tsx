import { Section, SectionHeading } from "@/components/ui/section";
import { StatusChip } from "@/components/ui/status-chip";
import { timelineCopy } from "@/content/site-copy";
import { getDateStates } from "@/lib/timeline";
import type { CompetitionDate } from "@/types/competition";

export function TimelineSection({ dates }: { dates: readonly CompetitionDate[] }) {
  const states = getDateStates(dates);
  const nextIndex = states.indexOf("upcoming");

  return (
    <Section id="timeline" tone="ocean" labelledBy="timeline-heading">
      <SectionHeading id="timeline-heading" eyebrow={timelineCopy.eyebrow} title={timelineCopy.heading} lead={timelineCopy.lead} />

      <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
        {dates.map(({ id, label, displayDate, date, description }, index) => {
          const passed = states[index] === "passed";
          const isNext = index === nextIndex;
          return (
            <li
              key={id}
              className="relative border-l border-(--line) pl-7 md:border-t md:border-l-0 md:pt-8 md:pl-0"
            >
              <span
                aria-hidden="true"
                className={`absolute -left-[7px] size-3.5 rounded-full md:top-[-8px] md:left-0 ${
                  passed ? "bg-fog/50" : isNext ? "bg-teal ring-4 ring-teal/25" : "border-2 border-teal bg-ocean"
                } top-1`}
              />
              <p className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-semibold tracking-wide text-teal uppercase">
                  {date ? <time dateTime={date}>{displayDate}</time> : displayDate}
                </span>
                <StatusChip variant={passed ? "neutral" : "accent"}>{passed ? "Date passed" : isNext ? "Next milestone" : "Upcoming"}</StatusChip>
              </p>
              <h3 className="mt-3 text-xl font-semibold">{label}</h3>
              <p className="mt-2 max-w-[40ch] text-[15px] leading-6 text-(--body)">{description}</p>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
