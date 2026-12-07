import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Section, SectionHeading } from "@/components/ui/section";
import { datasetCopy } from "@/content/site-copy";

/** Dataset and evaluation context. Photo and link slots let the homepage and Challenge page share one source of text. */
export function DatasetSection({ photo, linkToChallenge = false }: { photo?: ReactNode; linkToChallenge?: boolean }) {
  return (
    <Section id="dataset" tone="mist" labelledBy="dataset-heading">
      <div className={photo ? "grid items-start gap-12 lg:grid-cols-12 lg:gap-14" : undefined}>
        <div className={photo ? "lg:col-span-7" : undefined}>
          <SectionHeading id="dataset-heading" eyebrow={datasetCopy.eyebrow} title={datasetCopy.heading} lead={datasetCopy.lead} />
          <ol className="mt-10 divide-y divide-(--line) border-y border-(--line)">
            {datasetCopy.facts.map(({ id, title, body }, index) => (
              <li key={id} className="grid gap-1 py-5 sm:grid-cols-[3rem_14rem_1fr] sm:gap-4">
                <span aria-hidden="true" className="text-sm font-semibold text-(--accent) tabular-nums">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="text-[15px] leading-6 text-(--body)">{body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-prose text-sm leading-6 text-(--muted)">{datasetCopy.limits}</p>
          {linkToChallenge && (
            <Link href="/challenge#evaluation" className="link mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm">
              Evaluation approach
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
        {photo && <div className="lg:col-span-5">{photo}</div>}
      </div>
    </Section>
  );
}
