import type { CompetitionResource } from "../types/competition";
import { competition, officialCompetitionUrl, officialConferenceUrl } from "./competition";
import { placeholders } from "./placeholders";

export const resources = [
  {
    id: "official-competition",
    title: competition.officialLinks[0].label,
    description: "The IEEE announcement of the challenge: tasks, eligibility, team limits, dates, and the contact address.",
    type: "information",
    availability: "public",
    destination: { url: officialCompetitionUrl },
    source: officialCompetitionUrl,
  },
  {
    id: "official-conference",
    title: "IEEE CDC 2026 conference website",
    description: "Conference program, venue, registration, and committees for the 65th IEEE Conference on Decision and Control.",
    type: "information",
    availability: "public",
    destination: { url: officialConferenceUrl },
    source: officialConferenceUrl,
  },
  {
    id: "technical-reference",
    title: "View public helper repository",
    description: "A public helper repository for working with COCO-format fish-tracking annotations. It contains code and a small synthetic example, not competition data. Competition requirements come from the organizers.",
    type: "documentation",
    availability: "public",
    // PLACEHOLDER[PH-PUBLIC-REFERENCE-001]: Resolved with the verified public helper repository.
    destination: { url: placeholders["PH-PUBLIC-REFERENCE-001"].currentValue },
    source: placeholders["PH-PUBLIC-REFERENCE-001"].currentValue,
  },
  {
    id: "competition-contact",
    title: "Contact the organizers",
    description: "Email the organizers with questions about the competition.",
    type: "contact",
    availability: "public",
    destination: { url: `mailto:${competition.contact}` },
    source: officialCompetitionUrl,
  },
] as const satisfies readonly CompetitionResource[];
