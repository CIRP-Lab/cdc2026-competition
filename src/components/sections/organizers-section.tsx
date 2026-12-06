import { Building2, Mail } from "lucide-react";
import { PlaceholderBadge } from "@/components/ui/placeholder-badge";
import { Section, SectionHeading } from "@/components/ui/section";
import { organizerContact, relatedLabProfiles } from "@/content/organizers";
import { organizersCopy } from "@/content/site-copy";
import type { CompetitionInformation } from "@/types/competition";

export function OrganizersSection({ competition }: { competition: CompetitionInformation }) {
  return (
    <Section id="organizers" tone="mist" labelledBy="organizers-heading">
      <SectionHeading id="organizers-heading" eyebrow={organizersCopy.eyebrow} title={organizersCopy.heading} lead={organizersCopy.lead}>
        {/* PLACEHOLDER[PH-ORGANIZER-LOGO-001]: Use approved logos if the organizers supply them. */}
        <PlaceholderBadge id="PH-ORGANIZER-LOGO-001" className="mt-4 inline-block" />
      </SectionHeading>

      <article className="card mt-8 flex items-start gap-4 p-6">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-(--surface-strong) font-semibold text-(--accent)">{organizerContact.initials}</span>
        <div>
          <h3 className="text-lg font-semibold">{organizerContact.name}</h3>
          <p>{organizerContact.role}</p>
          <p className="my-2 text-sm text-(--muted)">{organizerContact.description}</p>
          <a className="link" href={organizerContact.profileUrl}>University profile</a>
        </div>
      </article>
      <ul className="mt-6 grid gap-4 md:grid-cols-3">
        {competition.organizers.map((organizer) => {
          const [unit, ...institution] = organizer.split(", ");
          return (
            <li key={organizer} className="card flex items-start gap-4 p-6">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-(--surface-strong) text-(--accent)">
                <Building2 size={20} aria-hidden="true" />
              </span>
              <span>
                <span className="block text-base leading-snug font-semibold text-(--strong)">{unit}</span>
                <span className="mt-1 block text-sm text-(--muted)">{institution.join(", ")}</span>
              </span>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-sm"><a className="link" href={relatedLabProfiles.url}>{relatedLabProfiles.label}</a></p>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-(--line) pt-8">
        <p className="text-base text-(--body)">Questions about the competition?</p>
        <a href={`mailto:${competition.contact}`} className="link inline-flex min-h-11 items-center gap-2">
          <Mail size={18} aria-hidden="true" />
          {competition.contact}
        </a>
      </div>
    </Section>
  );
}
