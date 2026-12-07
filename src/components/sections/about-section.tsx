import { ArrowUpRight } from "lucide-react";
import { Section } from "@/components/ui/section";
import { conference } from "@/content/competition";
import { aboutConferenceCopy } from "@/content/site-copy";
import type { CompetitionInformation } from "@/types/competition";

export function AboutSection({ competition }: { competition: CompetitionInformation }) {
  const facts = [
    { label: "Conference", value: conference.name },
    { label: "Dates", value: conference.dates },
    { label: "Venue", value: `${conference.venue}, ${conference.location}` },
    { label: "Teams", value: `Up to ${competition.teamLimit}, each with up to ${competition.studentLimitPerTeam} students and ${competition.leaderLimitPerTeam} team leader` },
  ];

  return (
    <Section id="about" labelledBy="about-heading">
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-6">
          <p className="eyebrow">{aboutConferenceCopy.eyebrow}</p>
          <h2 id="about-heading" className="mt-3 text-3xl leading-tight font-semibold md:text-4xl">{aboutConferenceCopy.heading}</h2>
          <div className="mt-6 max-w-[60ch] space-y-4 text-lg leading-8 text-(--body)">
            {aboutConferenceCopy.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
          <a href={conference.url} target="_blank" rel="noreferrer" className="link mt-6 inline-flex min-h-11 items-center gap-1.5">
            Visit the IEEE CDC 2026 website
            <ArrowUpRight size={16} aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>

        <aside aria-labelledby="glance-heading" className="self-start border-t border-(--line) pt-6 lg:col-span-5 lg:col-start-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
          <h3 id="glance-heading" className="eyebrow">At a glance</h3>
          <dl className="mt-5 divide-y divide-(--line)">
            {facts.map(({ label, value }) => (
              <div key={label} className="grid gap-1 py-3.5 first:pt-0 last:pb-0 sm:grid-cols-[6.5rem_1fr] sm:gap-4">
                <dt className="text-sm text-(--muted)">{label}</dt>
                <dd className="text-[15px] leading-6 text-(--strong)">{value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>
    </Section>
  );
}
