import type { TeamEligibility } from "../auth/contracts";

// Application capacity defaults, independent of competition eligibility rules.
export const profileLimits = {
  teamName: 100,
  memberName: 100,
  affiliation: 120,
  biography: 500,
  members: 24,
  affiliationsPerMember: 4,
} as const;

export const defaultPhotoBytes = 5 * 1024 * 1024;
export type PhotoType = "image/jpeg" | "image/png";

export interface TeamPhoto {
  mediaType: PhotoType;
  byteLength: number;
  width: number;
  height: number;
  updatedAt: string;
}

export interface TeamProfileInput {
  revision: string;
  displayName: string;
  biography: string;
  members: { id?: string; name: string; affiliations: string[] }[];
}

export interface TeamProfile extends Omit<TeamProfileInput, "members"> {
  id: string;
  eligibility: TeamEligibility;
  onboardingComplete: boolean;
  members: { id: string; name: string; affiliations: string[] }[];
  photo: TeamPhoto | null;
  photoUploadMaxBytes: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeamSummary {
  id: string;
  displayName: string;
  eligibility: TeamEligibility;
  onboardingComplete: boolean;
  memberCount: number;
  affiliations: string[];
}

export interface TeamProfileResponse { profile: TeamProfile }
export interface TeamListResponse { teams: TeamSummary[] }

export interface TestAccountResetResponse extends TeamProfileResponse {
  cleanupPending: number | null;
}
