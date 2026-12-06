import { ArrowUpRight, Mail } from "lucide-react";
import { Section, SectionHeading } from "@/components/ui/section";
import { organizerProfiles } from "@/content/organizers";
import { organizersCopy } from "@/content/site-copy";
import type { CompetitionInformation } from "@/types/competition";

export function OrganizersSection({ competition }: { competition: CompetitionInformation }) {
  return (
    <Section id="organizers" tone="mist" labelledBy="organizers-heading">
      <SectionHeading id="organizers-heading" eyebrow={organizersCopy.eyebrow} title={organizersCopy.heading} lead={organizersCopy.lead} />

      <ul className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
        {organizerProfiles.map((person) => (
          <li key={person.id} className="flex gap-5 border-t border-(--line) pt-6">
            <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full border border-(--line) bg-(--surface-strong) text-lg font-semibold text-(--accent)">
              {person.initials}
            </span>
            <div className="min-w-0">
              <h3 className="text-xl font-semibold">{person.name}</h3>
              <p className="mt-0.5 text-[15px] font-medium text-(--strong)">{person.title}</p>
              <p className="text-sm text-(--muted)">{person.affiliation}</p>
              <p className="mt-3 text-[15px] leading-6 text-(--body)">{person.biography}</p>
              {person.note && <p className="mt-2 text-sm text-(--muted)">{person.note}</p>}
              <a href={person.link.url} target="_blank" rel="noreferrer" className="link mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm">
                {person.link.label}
                <span className="sr-only"> for {person.name}</span>
                <ArrowUpRight size={14} aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-14 grid gap-8 border-t border-(--line) pt-8 md:grid-cols-2">
        <div>
          <h3 className="eyebrow">Collaborating units</h3>
          <ul className="mt-3 space-y-1.5 text-[15px] text-(--body)">
            {competition.organizers.map((organizer) => <li key={organizer}>{organizer}</li>)}
          </ul>
          <p className="mt-4 text-xs text-(--muted)">{organizersCopy.reviewNote}</p>
        </div>
        <div>
          <h3 className="eyebrow">Questions</h3>
          <p className="mt-3 text-[15px] text-(--body)">Questions about the competition?</p>
          <a href={`mailto:${competition.contact}`} className="link inline-flex min-h-11 items-center gap-2 wrap-anywhere">
            <Mail size={18} aria-hidden="true" className="shrink-0" />
            {competition.contact}
          </a>
        </div>
      </div>
    </Section>
  );
}
