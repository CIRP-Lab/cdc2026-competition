import type { CompetitionTask } from "../../types/portal";
import type { TeamEligibility } from "../auth/contracts";
import type { TeamSummary } from "../profile/contracts";
import type { ReceivedSubmission, SubmissionBatch, SubmissionFile, SubmissionPolicy, SubmissionReceipt } from "./contracts";

export const organizerSubmissionApi = "/api/admin/submissions";
export const competitionSettingsApi = "/api/admin/competition/settings";
export const organizerPreviewMaxBytes = 64 * 1024;
export const maxExportBatches = 25;
export const submissionIdPattern = "[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}";
export const submissionId = new RegExp(`^${submissionIdPattern}$`);
export const transferStates = ["draft", "uploading", "ready", "received", "abandoned"] as const;
export const validationStates = ["not_checked", "pending", "passed", "failed"] as const;
export const competitionTasks = ["detection", "tracking", "prediction"] as const satisfies readonly CompetitionTask[];

export interface OrganizerSubmission {
  selected: number;
  id: string;
  teamId: string;
  teamName: string;
  eligibility: TeamEligibility;
  task: CompetitionTask;
  status: SubmissionBatch["status"];
  finalizedAt: string | null;
  receiptId: string | null;
  receipt: SubmissionReceipt | null;
  fileCount: number;
  totalBytes: number;
  uploadedFiles: number;
  validationStatus: ReceivedSubmission["validationStatus"];
  evaluationStatus: ReceivedSubmission["evaluationStatus"];
}

export interface OrganizerSubmissionList {
  closesAt?: string | null;
  selectLatest?: boolean;
  submissions: OrganizerSubmission[];
  next: string | null;
}

export interface OrganizerTaskActivity {
  task: CompetitionTask;
  finalized: number;
  latestFinalizedAt: string | null;
  draftStatus: "draft" | "uploading" | "ready" | null;
  latestValidationStatus: ReceivedSubmission["validationStatus"] | null;
}

export interface CompetitionSettingsUpdate {
  revision: string;
  enabled: boolean;
  closesAt: string | null;
  taskEnabled: Record<CompetitionTask, boolean>;
}

export interface CompetitionSettings extends CompetitionSettingsUpdate {
  collectionLocked?: boolean;
  policy: SubmissionPolicy;
}

export interface OrganizerOverview {
  teams: (TeamSummary & { activity: OrganizerTaskActivity[] })[];
  settings: CompetitionSettings;
}

export interface ManifestFile {
  fileId: string;
  originalFilename: string;
  relativePath: string;
  byteLength: number;
  mediaType: string;
  sha256: string;
  uploadedAt: string;
  transportStatus: NonNullable<SubmissionFile["transportStatus"]>;
}

export interface ManifestBatch {
  teamId: string;
  teamName: string;
  eligibility: TeamEligibility;
  task: CompetitionTask;
  batchId: string;
  receiptId: string;
  finalizedAt: string;
  fileCount: number;
  totalBytes: number;
  validationStatus: ReceivedSubmission["validationStatus"];
  evaluationStatus: ReceivedSubmission["evaluationStatus"];
  files: ManifestFile[];
}

export interface ExportManifest {
  version: 1;
  exportId: string | null;
  exportedAt: string | null;
  selectedReceiptIds: string[];
  batches: ManifestBatch[];
}

export interface ExportSelection {
  exportId: string;
  batchIds: string[];
  includeTest: boolean;
}

export interface PreparedExport {
  id: string;
  status: "prepared" | "failed" | "completed";
  preparedAt: string;
  manifest: ExportManifest;
}
