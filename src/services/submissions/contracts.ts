import type { TeamEligibility } from "../auth/contracts";
import type { CompetitionTask } from "../../types/portal";

export interface SubmissionFileInput {
  filename: string;
  byteLength: number;
  mediaType: string;
}

export interface CreateSubmissionInput {
  task: CompetitionTask;
  files: SubmissionFileInput[];
}

export interface SubmissionFormat {
  extension: string;
  mediaType: string;
}

export interface SubmissionPolicy {
  opensAt: string | null;
  closesAt: string | null;
  allowResubmissions: boolean;
  selectLatest: boolean;
  maxFileBytes: number;
  maxBatchBytes: number;
  maxTeamBytes: number;
  concurrentUploads: number;
  draftTtlSeconds: number;
  formats: SubmissionFormat[];
  tasks: Record<CompetitionTask, { available: boolean; minFiles: number; maxFiles: number; formats: SubmissionFormat[] }>;
}

export interface SubmissionFile extends SubmissionFileInput {
  id: string;
  status: "pending" | "uploading" | "uploaded";
  uploadedAt: string | null;
  sha256: string | null;
  transportStatus: "json_syntax_checked" | "syntax_pending" | "zip_signature_checked" | null;
}

export interface SubmissionReceipt {
  id: string;
  teamName: string;
  eligibility: TeamEligibility;
  task: CompetitionTask;
  finalizedAt: string;
  fileCount: number;
  totalBytes: number;
  status: "received";
}

export interface ReceivedSubmission {
  id: string;
  receipt: SubmissionReceipt;
  validationStatus: "not_checked" | "pending" | "passed" | "failed";
  evaluationStatus: "not_evaluated" | "pending" | "completed" | "failed";
}

export interface SubmissionBatch {
  id: string;
  task: CompetitionTask;
  createdAt: string;
  expiresAt: string;
  status: "draft" | "uploading" | "ready" | "received" | "abandoned";
  files: SubmissionFile[];
  received: ReceivedSubmission | null;
}

export interface SubmissionHistory {
  submissions: ReceivedSubmission[];
  next: string | null;
}

export interface TeamSubmissions extends SubmissionHistory {
  policy: SubmissionPolicy;
  syntheticOnly: boolean;
  selectedReceipts: Partial<Record<CompetitionTask, string>>;
  drafts: SubmissionBatch[];
}
