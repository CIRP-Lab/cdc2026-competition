import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { conference } from "@/content/competition";
import { heroCopy } from "@/content/site-copy";
import type { CompetitionInformation } from "@/types/competition";

/** Understated original graphic: a coordinate grid, two detection boxes, and an observed-then-predicted path. */
function HeroGraphic() {
  const observed = [[60, 330], [130, 300], [205, 285], [275, 250]];
  const predicted = [[345, 228], [415, 196], [485, 178], [555, 142]];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 640 420"
      preserveAspectRatio="xMaxYMid slice"
      className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden h-full w-[56%] [mask-image:linear-gradient(to_right,transparent,black_40%)] lg:block"
    >
      <g stroke="var(--line)" strokeWidth="1">
        {[80, 160, 240, 320, 400, 480, 560].map((x) => <line key={x} x1={x} y1="0" x2={x} y2="420" />)}
        {[70, 140, 210, 280, 350].map((y) => <line key={y} x1="0" y1={y} x2="640" y2={y} />)}
      </g>
      <g fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.7">
        <rect x="90" y="86" width="96" height="58" rx="4" />
        <rect x="462" y="52" width="112" height="62" rx="4" />
      </g>
      <polyline points={observed.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2.5" />
      <polyline points={[observed.at(-1), ...predicted].map((point) => point!.join(",")).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" opacity="0.8" />
      {observed.map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="var(--accent)" />)}
      {predicted.map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="var(--page)" stroke="var(--accent)" strokeWidth="2" />)}
    </svg>
  );
}

export function HomeHero({ competition }: { competition: CompetitionInformation }) {
  const final = competition.dates.find(({ id }) => id === "final-competition");
  const facts = [
    { term: "Location", value: competition.location },
    { term: "Conference", value: conference.dates },
    { term: "Final competition", value: final?.date ? <time dateTime={final.date}>{final.displayDate}</time> : "Date to be announced" },
  ];

  return (
    <section aria-labelledby="hero-heading" className="tone-navy relative isolate overflow-hidden border-b border-(--line)">
      <HeroGraphic />
      <div className="container-page py-16 md:py-24">
        <div className="max-w-3xl">
          <p className="eyebrow">{heroCopy.eyebrow}</p>
          <h1 id="hero-heading" className="mt-5 text-5xl leading-[1.02] font-semibold tracking-tight sm:text-6xl md:text-7xl">{competition.title}</h1>
          <p className="mt-4 text-xl leading-8 font-medium text-(--strong) md:text-2xl">{competition.subtitle}</p>
          <p className="mt-6 max-w-xl text-base leading-7 text-(--body) md:text-lg md:leading-8">{competition.description}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/challenge" className="btn btn-primary">Explore the challenge</Link>
            <a href={conference.url} target="_blank" rel="noreferrer" className="btn btn-secondary">
              {conference.shortName} official website
              <ArrowUpRight size={16} aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
        </div>

        <dl className="mt-14 grid gap-x-8 gap-y-5 border-t border-(--line) pt-6 sm:grid-cols-3 lg:max-w-3xl">
          {facts.map(({ term, value }) => (
            <div key={term}>
              <dt className="eyebrow">{term}</dt>
              <dd className="mt-1.5 text-base font-medium text-(--strong)">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
