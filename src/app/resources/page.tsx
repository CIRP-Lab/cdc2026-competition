import { ArrowUpRight, ChevronDown, Mail } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PageIntro } from "@/components/ui/page-intro";
import { PlaceholderBadge } from "@/components/ui/placeholder-badge";
import { StatusChip } from "@/components/ui/status-chip";
import { availabilityLabels, faq, resourceHeadings } from "@/content/site-copy";
import { publicAsset } from "@/lib/public-asset";
import { getImageAsset } from "@/lib/data/assets";
import { competitionData } from "@/lib/data/competition";
import { getDateStates } from "@/lib/timeline";
import type { CompetitionDate, CompetitionResource } from "@/types/competition";

export const metadata: Metadata = { title: "Resources" };
export const revalidate = 3600;

function Panel({ id, eyebrow, title, children, badge }: { id: string; eyebrow: string; title: string; children: ReactNode; badge?: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="card scroll-mt-24 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 id={`${id}-heading`} className="mt-2 text-2xl font-semibold">{title}</h2>
        </div>
        {badge}
      </div>
      <div className="mt-5 space-y-4 text-[15px] leading-7 text-(--body)">{children}</div>
    </section>
  );
}

function ResourcePanel({ resource }: { resource: CompetitionResource }) {
  const heading = resourceHeadings[resource.id] ?? { eyebrow: "Resource", title: resource.title };
  const destination = resource.destination;
  const asset = destination?.assetId ? getImageAsset(destination.assetId) : null;
  const url = asset ? publicAsset(asset.src) : destination?.url;
  const isMail = url?.startsWith("mailto:");
  const chips = (
    <div className="flex flex-wrap items-center gap-2">
      <StatusChip variant={resource.availability === "public" ? "accent" : "pending"}>
        {availabilityLabels[resource.availability]}
      </StatusChip>
      {resource.placeholderId && <PlaceholderBadge id={resource.placeholderId} />}
    </div>
  );

  return (
    <Panel id={resource.id} eyebrow={heading.eyebrow} title={heading.title} badge={chips}>
      <p>{resource.description}</p>
      {resource.availability === "public" && url && (
        <a
          href={url}
          {...(isMail ? {} : { target: "_blank", rel: "noreferrer" })}
          className="btn btn-quiet max-w-full"
        >
          {isMail ? <Mail size={16} aria-hidden="true" className="shrink-0" /> : null}
          <span className="min-w-0 wrap-anywhere text-left">{isMail ? url.replace("mailto:", "") : resource.title}</span>
          {isMail ? null : <ArrowUpRight size={16} aria-hidden="true" />}
          {isMail ? null : <span className="sr-only">(opens in a new tab)</span>}
        </a>
      )}
      {resource.availability === "public" && !url && <p className="text-(--muted)">Resource link unavailable.</p>}
    </Panel>
  );
}

function DatesPanel({ dates }: { dates: readonly CompetitionDate[] }) {
  const states = getDateStates(dates);
  return (
    <Panel id="important-dates" eyebrow="Schedule" title="Important dates">
      <ol className="divide-y divide-(--line)">
        {dates.map(({ id, label, displayDate, date, description }, index) => (
          <li key={id} className="grid gap-1 py-4 first:pt-0 last:pb-0 sm:grid-cols-[11rem_1fr] sm:gap-6">
            <p className="font-semibold text-cloud">
              {date ? <time dateTime={date}>{displayDate}</time> : displayDate}
            </p>
            <div>
              <p className="flex flex-wrap items-center gap-2 font-medium text-cloud">
                {label}
                <StatusChip variant={states[index] === "passed" ? "neutral" : "accent"}>
                  {states[index] === "passed" ? "Date passed" : "Upcoming"}
                </StatusChip>
              </p>
              <p className="mt-1 text-(--body)">{description}</p>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function FaqPanel() {
  return (
    <Panel id="faq" eyebrow="Questions" title="Frequently asked questions">
      <div className="divide-y divide-(--line) border-y border-(--line)">
        {faq.map(({ id, question, answer }) => (
          <details key={id} className="group py-1">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-control py-2 font-medium text-cloud marker:hidden [&::-webkit-details-marker]:hidden">
              {question}
              <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-teal transition-transform group-open:rotate-180" />
            </summary>
            <p className="pb-4 text-(--body)">{answer}</p>
          </details>
        ))}
      </div>
    </Panel>
  );
}

export default async function ResourcesPage() {
  const [resources, competition] = await Promise.all([competitionData.getResources(), competitionData.getCompetition()]);
  const byId = (id: string) => resources.find((resource) => resource.id === id);

  const sections: { id: string; label: string; node: ReactNode }[] = [];
  const addResource = (id: string) => {
    const resource = byId(id);
    if (resource) sections.push({ id, label: resourceHeadings[id]?.title ?? resource.title, node: <ResourcePanel resource={resource} /> });
  };
  addResource("official-competition");
  addResource("technical-reference");
  sections.push({ id: "important-dates", label: "Important dates", node: <DatesPanel dates={competition.dates} /> });
  addResource("competition-contact");
  sections.push({ id: "faq", label: "FAQ", node: <FaqPanel /> });

  return (
    <>
      <PageIntro
        eyebrow="Reference"
        title="Resources"
        description="Public competition information, technical references, and organizer contacts."
      />
      <div className="tone-navy py-12 md:py-16">
        <div className="container-page grid gap-10 lg:grid-cols-[14rem_1fr] lg:gap-14">
          <nav aria-label="On this page" className="lg:sticky lg:top-24 lg:self-start">
            <p className="eyebrow">On this page</p>
            <ul className="mt-3 flex flex-wrap gap-2 lg:block lg:space-y-1">
              {sections.map(({ id, label }) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="inline-flex min-h-11 items-center rounded-control border border-(--line) px-3 text-sm text-cloud/90 no-underline hover:border-teal hover:text-teal lg:w-full lg:border-transparent lg:px-2"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0 space-y-6">
            {sections.map(({ id, node }) => <div key={id} className="contents">{node}</div>)}
          </div>
        </div>
      </div>
    </>
  );
}
