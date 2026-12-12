export type AccountRole = "team" | "organizer";
export type TeamEligibility = "competition" | "test";

export interface PortalAccount {
  id: string;
  identifier: string;
  displayName: string;
  role: AccountRole;
  active: boolean;
  mustChangePassword: boolean;
  onboardingComplete: boolean;
  team: { id: string; eligibility: TeamEligibility } | null;
}

export interface LoginRequest { identifier: string; password: string }
export interface PasswordChangeRequest { currentPassword: string; newPassword: string }
export interface AccessKeyOffer { key: string; proof: string }
export interface StatusRequest { active: boolean }
export interface AccountResponse { account: PortalAccount }
export interface AccountListResponse { accounts: PortalAccount[] }
export interface TemporaryPasswordResponse { temporaryPassword: string }

export type AuthErrorCode =
  | "INVALID_CREDENTIALS"
  | "AUTHENTICATION_REQUIRED"
  | "FORBIDDEN"
  | "PASSWORD_CHANGE_REQUIRED"
  | "SESSION_EXPIRED"
  | "RATE_LIMITED"
  | "INVALID_INPUT"
  | "SERVICE_UNAVAILABLE"
  | "NOT_FOUND"
  | "PROFILE_CONFLICT"
  | "INVALID_PHOTO"
  | "PHOTO_TOO_LARGE"
  | "SUBMISSIONS_CLOSED"
  | "SUBMISSION_CONFLICT"
  | "SUBMISSION_LIMIT"
  | "SUBMISSION_TOO_LARGE"
  | "UNSUPPORTED_SUBMISSION_FILE"
  | "INVALID_SUBMISSION_ZIP"
  | "INVALID_SUBMISSION_JSON"
  | "SUBMISSION_INCOMPLETE"
  | "UPLOAD_BUSY"
  | "SUBMISSION_UNAVAILABLE"
  | "SUBMISSION_OBJECT_MISSING"
  | "SUBMISSION_OBJECT_INVALID"
  | "PREVIEW_UNAVAILABLE"
  | "EXPORT_CONFLICT"
  | "EXPORT_FILENAME_COLLISION"
  | "SETTINGS_CONFLICT"
  | "DATASET_CLOSED"
  | "DATASET_UNAVAILABLE"
  | "DATASET_FILE_MISSING"
  | "DATASET_FILE_MISMATCH"
  | "DATASET_CONFLICT"
  | "DATASET_NOT_READY";

export interface AuthErrorResponse { error: { code: AuthErrorCode; message: string } }
export const minimumPasswordLength = 15;
export const maximumPasswordLength = 128;
