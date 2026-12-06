import type { CompetitionTask, DemoIdentity, JsonContent, TeamProfile } from "../../types/portal";

// PLACEHOLDER[PH-TEAM-001]: Replace demo identity-to-team mappings with approved records in the future adapter.
export const testTeamId = "demo-test";

const competitiveTeams: TeamProfile[] = Array.from({ length: 4 }, (_, index) => {
  const suffix = String(index + 1).padStart(2, "0");
  return {
    id: `demo-team-${suffix}`, displayName: `Demo Team ${suffix}`, kind: "competition",
    biography: "", members: [],
  };
});

export const demoTeams: readonly TeamProfile[] = [
  ...competitiveTeams,
  { id: testTeamId, displayName: "Demo Test Account", kind: "test", biography: "", members: [] },
];

export const demoIdentities: readonly DemoIdentity[] = [
  { id: "demo-organizer", displayName: "Demo Organizer", role: "organizer" },
  ...demoTeams.map((team) => ({
    id: team.id,
    displayName: team.displayName,
    role: "team" as const,
    teamId: team.id,
    teamKind: team.kind,
  })),
];

const syntheticExamples = {
  detection: { synthetic: true, demoOnly: "Invented detection example", tokens: ["paper-fish", "cardboard-reef"] },
  tracking: { synthetic: true, demoOnly: "Invented tracking example", toyPath: ["left", "center", "right"] },
  prediction: { synthetic: true, demoOnly: "Invented prediction example", guesses: ["turn", "pause", "glide"] },
} as const satisfies Record<CompetitionTask, JsonContent>;

export function createExampleFile(task: CompetitionTask): File {
  return new File([JSON.stringify(syntheticExamples[task], null, 2)], `synthetic-${task}.json`, {
    type: "application/json",
  });
}
