import type {
  CompetitionStatus, CompetitionTask, DemoAccount, DemoIdentity, Submission, SubmissionBatch, Team, TeamProfile,
} from "../../types/portal";

export const demoScenarios = [
  "normal", "deadline-passed", "resubmission-unavailable", "upload-failure", "validation-failure", "validation-pending", "evaluation-pending",
] as const;
export type DemoScenario = (typeof demoScenarios)[number];

export interface PortalSession {
  readonly identity: DemoIdentity | null;
  readonly sessionState: "anonymous" | "active" | "expired";
  readonly status: CompetitionStatus;
  readonly scenario: DemoScenario;
  readonly revision: number;
}

export interface PortalLimits {
  readonly maxFileBytes: number;
  readonly maxRetainedBytes: number;
}

export interface PortalOptions {
  readonly loginIdentifierPattern?: RegExp;
  readonly maxFilesByTask?: Readonly<Partial<Record<CompetitionTask, number>>>;
}

export interface SubmissionInput {
  readonly task: CompetitionTask;
  readonly files: readonly File[];
  readonly syntheticOnly: boolean;
}

export interface SubmissionFilters {
  readonly teamId?: string;
  readonly task?: CompetitionTask;
}

export type FileIssueCode = "invalid-json" | "invalid-format" | "file-too-large" | "missing-file-content" | "read-failure";
export interface FileIssue {
  readonly filename: string;
  readonly code: FileIssueCode;
  readonly message: string;
}

export type UnavailableReason = "access-denied" | "session-expired" | "submissions-closed" | "deadline-passed" | "resubmission-unavailable";

export type SubmissionIssue = UnavailableReason |
  "session-changed" | "acknowledgement-required" | "invalid-task" | "no-files" | "invalid-files" | "invalid-file-count" | "retained-limit" | "upload-failure" | "validation-failure";

export type SubmissionAvailability =
  | { readonly state: "available" }
  | { readonly state: "unavailable"; readonly code: UnavailableReason; readonly message: string };

export type SubmissionInteraction =
  | { readonly state: "ready" }
  | { readonly state: "file-selected"; readonly fileCount: number }
  | { readonly state: "uploading" };

export type SubmissionResult =
  | { readonly ok: true; readonly batchId: string; readonly batch: SubmissionBatch; readonly submissions: readonly Submission[] }
  | { readonly ok: false; readonly code: SubmissionIssue; readonly message: string; readonly files?: readonly FileIssue[] };

export type DemoLoginOutcome = "success" | "failure" | "expired";
export type CredentialOutcome = "success" | "failure";
export type AccountFailure = {
  readonly ok: false;
  readonly code: "invalid-login" | "session-expired" | "invalid-identifier" | "identifier-in-use" | "invalid-profile" | "change-failed" | "account-not-found";
  readonly message: string;
};
export type AccountResult<Value> = { readonly ok: true; readonly value: Value } | AccountFailure;

export interface TeamProfileInput {
  readonly displayName: string;
  readonly biography: string;
  readonly members: readonly { readonly id?: string; readonly name: string }[];
}

export class PortalAccessError extends Error {
  constructor(readonly code: "access-denied" | "session-expired" = "access-denied") {
    super(code === "session-expired" ? "The demo session expired. Sign in again." : "This action requires the appropriate demo identity.");
    this.name = "PortalAccessError";
  }
}

export interface PortalService {
  readonly limits: PortalLimits;
  getSession(): PortalSession;
  subscribe(listener: () => void): () => void;
  listDemoIdentities(): readonly DemoIdentity[];
  listLoginOptions(): readonly { readonly displayName: string; readonly loginIdentifier: string }[];
  selectIdentity(identityId: string): DemoIdentity | undefined;
  clearIdentity(): void;
  simulateLogin(loginIdentifier: string, outcome: DemoLoginOutcome): AccountResult<DemoIdentity>;
  expireSession(): void;
  readAccount(): DemoAccount;
  changeLoginIdentifier(loginIdentifier: string): AccountResult<DemoAccount>;
  simulateCredentialChange(outcome: CredentialOutcome): AccountResult<DemoAccount>;
  readTeamProfile(): TeamProfile;
  updateTeamProfile(input: TeamProfileInput): AccountResult<TeamProfile>;
  listProvisionedAccounts(): readonly DemoAccount[];
  simulateOrganizerPasswordReset(accountId: string): AccountResult<DemoAccount>;
  resetTestAccount(): void;
  readCompetitionStatus(): CompetitionStatus;
  submissionAvailability(task: CompetitionTask): SubmissionAvailability;
  maxFilesForTask(task: CompetitionTask): number | undefined;
  listTeamSubmissions(): readonly Submission[];
  listTeamBatches(): readonly SubmissionBatch[];
  createExampleFile(task: CompetitionTask): File;
  submitFiles(input: SubmissionInput): Promise<SubmissionResult>;
  listTeams(): readonly Team[];
  listOrganizerSubmissions(filters?: SubmissionFilters): readonly Submission[];
  listOrganizerBatches(filters?: SubmissionFilters): readonly SubmissionBatch[];
  inspectSubmission(submissionId: string): Submission | undefined;
  setCompetitionStatus(status: CompetitionStatus): void;
  setScenario(scenario: DemoScenario): void;
  resetDemo(): void;
}
