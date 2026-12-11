import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { DatasetSection } from "@/components/sections/dataset-section";
import { TaskDetails } from "@/components/sections/task-details";
import { AssetImage } from "@/components/ui/asset-image";
import { ImageCredit } from "@/components/ui/media-frame";
import { PageIntro } from "@/components/ui/page-intro";
import { Section, SectionHeading } from "@/components/ui/section";
import { officialCompetitionUrl, officialConferenceUrl } from "@/content/competition";
import { overviewCopy, photoCopy } from "@/content/site-copy";
import { getImageAsset } from "@/lib/data/assets";
import { competitionData } from "@/lib/data/competition";

export const metadata: Metadata = { title: "Challenge" };

const sections = [
  { id: "objective", label: "Objective" },
  { id: "dataset", label: "Dataset" },
  { id: "detection", label: "Detection" },
  { id: "tracking", label: "Tracking" },
  { id: "prediction", label: "Prediction" },
  { id: "evaluation", label: "Evaluation" },
  { id: "technical-resources", label: "Resources" },
];

export default async function ChallengePage() {
  const [competition, tasks] = await Promise.all([competitionData.getCompetition(), competitionData.getTasks()]);
  const asset = getImageAsset("PH-HERO-001");
  const photo = asset?.role === "competition" ? asset : null;

  return (
    <>
      <PageIntro eyebrow="Student competition" title="Challenge" description={competition.description} />

      <nav aria-label="On this page" className="tone-navy sticky top-16 z-30 border-b border-(--line) bg-(--page)/95 backdrop-blur">
        <ul className="container-page flex gap-1 overflow-x-auto py-1.5">
          {sections.map(({ id, label }) => (
            <li key={id} className="shrink-0">
              <a href={`#${id}`} className="inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium text-(--body) no-underline hover:text-(--accent)">{label}</a>
            </li>
          ))}
        </ul>
      </nav>

      <Section id="objective" labelledBy="objective-heading" className="scroll-mt-28">
        <SectionHeading id="objective-heading" eyebrow="Objective" title={overviewCopy.heading} lead={overviewCopy.progression} />
        <p className="mt-5 max-w-2xl text-base leading-7 text-(--muted)">{overviewCopy.framing}</p>
        <ol className="mt-10 grid gap-4 sm:grid-cols-3">
          {tasks.map((task) => (
            <li key={task.id} className="border-t border-(--line) pt-4">
              <p className="eyebrow">Task {task.position}</p>
              <p className="mt-1 text-lg font-semibold text-(--strong)">
                <Link href={`#${task.id}`} className="no-underline hover:text-(--accent)">{task.title}</Link>
              </p>
              <p className="mt-1 text-sm leading-6 text-(--body)">{task.description}</p>
            </li>
          ))}
        </ol>
      </Section>

      <div className="scroll-mt-28">
        <DatasetSection
          photo={photo && (
            <figure>
              <AssetImage asset={photo} sizes="(min-width: 1024px) 440px, calc(100vw - 40px)" />
              <figcaption className="mt-3 text-xs leading-5 text-(--muted)">
                <span className="block">{photoCopy.caption}</span>
                <ImageCredit asset={photo} />
              </figcaption>
            </figure>
          )}
        />
        {/* PLACEHOLDER[PH-GALLERY-SEQUENCE-001]: Add a frame viewer when cleared consecutive frames are available. */}
      </div>

      <TaskDetails tasks={tasks} />

      <Section id="evaluation" tone="mist" labelledBy="evaluation-heading" className="scroll-mt-16">
        <SectionHeading
          id="evaluation-heading"
          eyebrow="Evaluation"
          title="General evaluation approach"
          lead="Final performance is evaluated on unseen data, with detection, tracking, and prediction evaluated separately."
        />
        <ul className="mt-8 max-w-2xl list-disc space-y-2 pl-5 text-[15px] leading-7 text-(--body)">
          <li>Teams build and tune their methods on annotated training data.</li>
          <li>At the start of the competition at CDC 2026, teams receive new, previously unseen video sequences and have time to test and refine their methods.</li>
          <li>The three tasks are assessed independently, so each has its own results.</li>
        </ul>
        <p className="mt-6 max-w-2xl text-sm leading-6 text-(--muted)">
          Scoring formulas and metric names are not published on this site. Registered teams receive technical specifications from the organizers.
        </p>
      </Section>

      <Section id="technical-resources" labelledBy="technical-resources-heading" className="scroll-mt-16">
        <SectionHeading id="technical-resources-heading" eyebrow="Resources" title="Public technical resources" lead="Official announcements and a public helper repository. No dataset is offered on this site." />
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { label: "Student competition announcement", url: officialCompetitionUrl },
            { label: "IEEE CDC 2026 conference", url: officialConferenceUrl },
            { label: "Fish-tracking COCO tools repository", url: "https://github.com/Lukas-Moroz/fish-tracking-coco-tools" },
          ].map(({ label, url }) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noreferrer" className="btn btn-quiet h-full w-full justify-between text-left">
                <span>{label}</span>
                <ArrowUpRight size={16} aria-hidden="true" className="shrink-0" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm"><Link href="/resources" className="link">All resources and frequently asked questions</Link></p>
      </Section>
    </>
  );
}
