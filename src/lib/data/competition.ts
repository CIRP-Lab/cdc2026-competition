import { competition, tasks } from "../../content/competition";
import { gallery } from "../../content/gallery";
import { leaderboards } from "../../content/leaderboard";
import { placeholders } from "../../content/placeholders";
import { resources } from "../../content/resources";
import type {
  ChallengeTask,
  CompetitionInformation,
  CompetitionResource,
  GalleryItem,
  LeaderboardDataset,
} from "../../types/competition";
import type { ImageAsset } from "../../types/placeholders";

// Pages call these methods. An approved backend can replace a method without
// making the page responsible for transport, credentials, or data normalization.
export interface CompetitionDataSource {
  getCompetition(): Promise<CompetitionInformation>;
  getTasks(): Promise<readonly ChallengeTask[]>;
  getGallery(): Promise<readonly GalleryItem[]>;
  getResources(): Promise<readonly CompetitionResource[]>;
  getLeaderboards(): Promise<readonly LeaderboardDataset[]>;
}

export const competitionData: CompetitionDataSource = {
  async getCompetition() {
    return competition;
  },
  async getTasks() {
    return [...tasks].sort((first, second) => first.position - second.position);
  },
  async getGallery() {
    return gallery.map((item) => {
      const asset: ImageAsset | null = placeholders[item.assetId].currentValue;
      return {
        ...item,
        type: "image",
        category: asset?.role === "competition" ? "competition-media" : "underwater-photography",
        alt: asset?.alt ?? "",
        credit: asset?.credit ?? "",
        placeholderStatus: asset?.role === "competition" ? "approved" : "illustrative",
      };
    });
  },
  async getResources() {
    return resources;
  },
  async getLeaderboards() {
    return leaderboards;
  },
};
