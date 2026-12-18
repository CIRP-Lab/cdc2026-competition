export const disciplines = ["detection","tracking","prediction"] as const;
export type Discipline = typeof disciplines[number];
export const explanations = {
  detection: "Mean F1 across eight IoU thresholds from 0.50 to 0.85.",
  tracking: "IDF1 measures how consistently fish identities are tracked.",
  prediction: "Exponential trajectory scoring with λ = 25 pixels.",
};
export type Boards = Record<Discipline, { rank: number; name: string; affiliation: string; percentage: string }[]>;
export type Preview = {
  revision: number; state: "draft" | "published" | "withdrawn";
  version: string; boards: Boards; occurred: string; organizer: string;
};
