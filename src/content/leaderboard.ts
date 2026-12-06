import type { LeaderboardDataset, TaskCategory } from "../types/competition";
import type { PlaceholderId } from "../types/placeholders";
import { tasks } from "./competition";

const resultPlaceholders = {
  // PLACEHOLDER[PH-LEADERBOARD-001]: Populate the detection dataset when publication is approved.
  detection: "PH-LEADERBOARD-001",
  // PLACEHOLDER[PH-LEADERBOARD-002]: Populate the tracking dataset when publication is approved.
  tracking: "PH-LEADERBOARD-002",
  // PLACEHOLDER[PH-LEADERBOARD-003]: Populate the prediction dataset when publication is approved.
  prediction: "PH-LEADERBOARD-003",
} as const satisfies Record<TaskCategory, PlaceholderId>;

export const leaderboards: readonly LeaderboardDataset[] = tasks.map((task) => ({
  taskCategory: task.id,
  title: task.title,
  publicationStatus: "awaiting-results",
  rankingAvailability: "unavailable",
  evaluationStatus: "unavailable",
  metricDefinitions: [],
  orderingRules: [],
  entries: [],
  placeholderId: resultPlaceholders[task.id],
}));
