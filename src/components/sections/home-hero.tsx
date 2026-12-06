import Link from "next/link";
import type { ChallengeTask, CompetitionInformation } from "@/types/competition";

export function HomeHero({ competition, tasks }: { competition: CompetitionInformation; tasks: readonly ChallengeTask[] }) {
  const final = competition.dates.find(({ id }) => id === "final-competition");

  return (
    <section aria-labelledby="hero-heading" className="tone-navy border-b border-(--line)">
      <div className="container-page py-16 md:py-24">
        <div className="max-w-3xl animate-rise">
          <p className="inline-flex items-center gap-2 rounded-full border border-teal/40 bg-navy/60 px-3.5 py-1.5 text-xs font-semibold tracking-[0.14em] text-teal uppercase backdrop-blur-sm">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-teal" />
            CDC 2026 · {competition.location}
          </p>
          <h1 className="mt-6 text-5xl leading-[1.02] font-semibold tracking-tight sm:text-6xl md:text-7xl">{competition.title}</h1>
          <p className="mt-4 text-xl leading-8 font-medium text-cloud md:text-2xl">{competition.subtitle}</p>
          <p className="mt-5 max-w-xl text-base leading-7 text-(--body) md:text-lg md:leading-8">{competition.description}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/challenge" className="btn btn-primary">
              Explore the challenge
            </Link>
            <Link href="/resources" className="btn btn-secondary">
              View resources
            </Link>
            <Link href="/gallery" className="btn btn-secondary">
              Browse the gallery
            </Link>
          </div>
        </div>

        <dl className="mt-12 grid gap-x-8 gap-y-5 border-t border-(--line) pt-6 sm:grid-cols-3">
          <div>
            <dt className="eyebrow">Final competition</dt>
            <dd className="mt-1.5 text-base font-medium text-cloud">
              {final?.date ? <time dateTime={final.date}>{final.displayDate}</time> : "Date to be announced"}
            </dd>
          </div>
          <div>
            <dt className="eyebrow">Three tasks</dt>
            <dd className="mt-1.5 text-base font-medium text-cloud">{tasks.map(({ title }) => title).join(" · ")}</dd>
          </div>
          <div>
            <dt className="eyebrow">Evaluation</dt>
            <dd className="mt-1.5 text-base font-medium text-cloud">Separate for each task, on unseen video</dd>
          </div>
        </dl>

      </div>
    </section>
  );
}
