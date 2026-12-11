import type { TeamEligibility } from "../auth/contracts";

export interface DatasetFile {
  id: string;
  filename: string;
  mediaType: string;
  byteLength: number;
  sha256: string;
}

export type DatasetState = "pending" | "scheduled" | "available" | "unavailable";
export interface DatasetStatus {
  state: DatasetState;
  releaseAt: string | null;
  release?: { id: string; title: string; description: string | null; files: DatasetFile[] };
}

export interface DatasetRelease {
  id: string;
  title: string;
  description: string | null;
  audience: TeamEligibility;
  releaseAt: string;
  state: "draft" | "ready" | "suspended";
  participantState: DatasetState;
  expectedFiles: number;
  revision: number;
  files: DatasetFile[];
}
export interface OrganizerDatasets { storageConfigured: boolean; releases: DatasetRelease[] }
export interface DatasetVerification {
  complete: boolean;
  files: { id: string; state: "verified" | "missing" | "mismatch" | "unavailable" }[];
}
