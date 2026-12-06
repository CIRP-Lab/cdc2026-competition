import type { CompetitionResource } from "../types/competition";
import { competition, officialCompetitionUrl } from "./competition";
import { placeholders } from "./placeholders";

export const resources = [
  {
    id: "official-competition",
    title: competition.officialLinks[0].label,
    description: "The conference’s announcement, participation rules, and competition dates.",
    type: "information",
    availability: "public",
    destination: { url: officialCompetitionUrl },
    source: officialCompetitionUrl,
  },
  {
    id: "technical-reference",
    title: "View public helper repository",
    description: "A public helper for working with COCO fish-tracking annotations. Refer to the organizers for competition requirements.",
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
