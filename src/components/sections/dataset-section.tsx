import { Database, Layers, Video } from "lucide-react";
import { Section, SectionHeading } from "@/components/ui/section";
import { datasetCopy } from "@/content/site-copy";

const datasetIcons = {
  "training-overview": Database,
  "unseen-video": Video,
  "separate-evaluation": Layers,
};

export function DatasetSection() {
  return (
    <Section id="dataset" tone="mist" labelledBy="dataset-heading">
      <SectionHeading id="dataset-heading" eyebrow={datasetCopy.eyebrow} title={datasetCopy.heading} lead={datasetCopy.lead} />
      <ul className="mt-12 grid gap-4 md:grid-cols-3">
        {datasetCopy.facts.map(({ id, title, body }) => {
          const Icon = datasetIcons[id];
          return (
            <li key={id} className="card p-6">
              <span className="flex size-10 items-center justify-center rounded-control bg-(--surface-strong) text-(--accent)">
                <Icon size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-lg leading-snug font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-6 text-(--body)">{body}</p>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
