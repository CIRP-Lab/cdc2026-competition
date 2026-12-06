import type { AssetPlaceholderId, PlaceholderId } from "./placeholders";

export type TaskCategory = "detection" | "tracking" | "prediction";

export interface OfficialLink {
  readonly label: string;
  readonly url: string;
}

export interface CompetitionDate {
  readonly id: string;
  readonly label: string;
  readonly displayDate: string;
  readonly date?: string;
  readonly description: string;
}

export interface CompetitionInformation {
  readonly title: string;
  readonly subtitle: string;
  readonly conference: string;
  readonly description: string;
  readonly location: string;
  readonly dates: readonly CompetitionDate[];
  readonly organizers: readonly string[];
  readonly contact: string;
  readonly officialLinks: readonly OfficialLink[];
  readonly teamLimit: number;
  readonly studentLimitPerTeam: number;
  readonly leaderLimitPerTeam: number;
  readonly evaluation: string;
}

export interface ChallengeTask {
  readonly id: TaskCategory;
  readonly title: string;
  readonly description: string;
  readonly position: number;
  readonly mediaAssetId: AssetPlaceholderId;
  readonly resourceIds: readonly string[];
  readonly status: "confirmed" | "pending";
}

export interface GalleryItem {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly assetId: AssetPlaceholderId;
  readonly type: "image";
  readonly category: "underwater-photography" | "competition-media";
  readonly alt: string;
  readonly credit: string;
  readonly placeholderStatus: "illustrative" | "approved";
}

export type ResourceDestination =
  | { readonly url: string; readonly assetId?: never }
  | { readonly assetId: AssetPlaceholderId; readonly url?: never };

export interface CompetitionResource {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly type: "information" | "dataset" | "documentation" | "contact" | "submission";
  readonly availability: "public" | "registered-teams" | "unavailable";
  readonly source: string;
  readonly destination?: ResourceDestination;
  readonly placeholderId?: PlaceholderId;
}

export interface LeaderboardEntry {
  readonly id: string;
  readonly teamDisplayName: string;
  readonly methodName: string;
  readonly taskCategory: TaskCategory;
  readonly metrics: Readonly<Record<string, number | null>>;
  readonly status: "provisional" | "official";
  readonly rank?: number;
}

export type EvaluationStatus = "unavailable" | "pending" | "complete";

// Future definitions come from the results source. The MVP defines no official metrics.
export interface LeaderboardMetric {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly sortable: boolean;
  readonly displayPrecision?: number;
  readonly status: "provisional" | "official";
}

export type LeaderboardOrderingRule =
  | { readonly field: "teamDisplayName"; readonly direction: "asc" | "desc" }
  | { readonly field: "metric"; readonly metricId: string; readonly direction: "asc" | "desc" };

interface LeaderboardTask {
  readonly taskCategory: TaskCategory;
  readonly title: string;
  readonly evaluationStatus?: EvaluationStatus;
  readonly rankingAvailability?: "unavailable" | "available";
}

export type LeaderboardDataset = LeaderboardTask & (
  | {
      readonly publicationStatus: "awaiting-results";
      readonly metricDefinitions: readonly [];
      readonly orderingRules: readonly [];
      readonly entries: readonly [];
      readonly placeholderId: PlaceholderId;
    }
  | {
      readonly publicationStatus: "provisional" | "published";
      readonly metricDefinitions: readonly LeaderboardMetric[];
      readonly orderingRules: readonly LeaderboardOrderingRule[];
      readonly entries: readonly LeaderboardEntry[];
    }
);
