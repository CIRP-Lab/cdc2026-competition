import { ExternalLink } from "lucide-react";
import { Section } from "@/components/ui/section";
import { overviewCopy } from "@/content/site-copy";
import type { CompetitionInformation } from "@/types/competition";

export function OverviewSection({ competition }: { competition: CompetitionInformation }) {
  const facts = [
    { label: "Event", value: competition.conference },
    { label: "Location", value: competition.location },
    { label: "Teams", value: `Up to ${competition.teamLimit}` },
    {
      label: "Team size",
      value: `Up to ${competition.studentLimitPerTeam} students and ${competition.leaderLimitPerTeam} team leader`,
    },
    { label: "Evaluation", value: competition.evaluation },
  ];

  return (
    <Section id="overview" labelledBy="overview-heading">
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-7">
          <p className="eyebrow">{overviewCopy.eyebrow}</p>
          <h2 id="overview-heading" className="mt-3 text-3xl leading-tight font-semibold md:text-5xl">
            {overviewCopy.heading}
          </h2>
          <div className="mt-6 max-w-[62ch] space-y-5 text-lg leading-8 text-(--body)">
            <p>{competition.description}</p>
            <p>{overviewCopy.progression}</p>
            <p className="text-base leading-7 text-(--muted)">{overviewCopy.framing}</p>
          </div>
        </div>

        <aside aria-labelledby="glance-heading" className="card self-start p-6 lg:col-span-5 lg:p-8">
          <h3 id="glance-heading" className="eyebrow">
            Competition at a glance
          </h3>
          <dl className="mt-5 divide-y divide-(--line)">
            {facts.map(({ label, value }) => (
              <div key={label} className="grid gap-1 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[7rem_1fr] sm:gap-4">
                <dt className="text-sm text-(--muted)">{label}</dt>
                <dd className="text-[15px] leading-6 text-cloud">{value}</dd>
              </div>
            ))}
          </dl>
          <a
            href={competition.officialLinks[0].url}
            target="_blank"
            rel="noreferrer"
            className="link mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm"
          >
            Official competition page
            <ExternalLink size={14} aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </aside>
      </div>
    </Section>
  );
}
