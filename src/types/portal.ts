import type { EvaluationStatus, TaskCategory } from "./competition";

export type CompetitionTask = TaskCategory;
export type PortalRole = "team" | "organizer";

export type DemoIdentity =
  | { readonly id: string; readonly displayName: string; readonly role: "team"; readonly teamId: string; readonly teamKind: TeamKind }
  | { readonly id: string; readonly displayName: string; readonly role: "organizer" };

export type TeamKind = "competition" | "test";

export interface Team {
  readonly id: string;
  readonly displayName: string;
  readonly kind: TeamKind;
}

export type CompetitionStatus = "open" | "closed";

type JsonValue = null | boolean | number | string | JsonContent;
export type JsonContent = { readonly [key: string]: JsonValue } | readonly JsonValue[];

export interface Submission {
  readonly id: string;
  readonly batchId: string;
  readonly teamId: string;
  readonly task: CompetitionTask;
  readonly filename: string;
  readonly sizeBytes: number;
  readonly submittedAt: string;
  readonly parsingStatus: "parsed";
  readonly validationMessages: readonly string[];
  readonly content: JsonContent;
  readonly jsonText: string;
}

export interface TeamMember {
  readonly id: string;
  readonly name: string;
}

export interface TeamProfile extends Team {
  readonly biography: string;
  readonly members: readonly TeamMember[];
}

export interface DemoAccount {
  readonly identity: DemoIdentity;
  readonly loginIdentifier: string;
  readonly credentialState: "initial" | "changed" | "reset-required";
}

export interface SubmissionBatch {
  readonly id: string;
  readonly receiptId: string;
  readonly teamId: string;
  readonly teamKind: TeamKind;
  readonly task: CompetitionTask;
  readonly submittedAt: string;
  readonly transferState: "received";
  readonly validationState: "passed" | "pending";
  readonly evaluationStatus: EvaluationStatus;
  readonly files: readonly Submission[];
}
