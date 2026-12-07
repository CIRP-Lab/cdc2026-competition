import { portalTasks } from "../../content/portal";
import { checkJsonFile, parseJsonFile } from "../../lib/validation/json";
import type { DemoAccount, DemoIdentity, Submission, SubmissionBatch, TeamProfile } from "../../types/portal";
import {
  PortalAccessError,
  type AccountFailure,
  type PortalLimits,
  type PortalOptions,
  type PortalService,
  type PortalSession,
  type SubmissionFilters,
  type SubmissionIssue,
  type SubmissionResult,
} from "./contracts";
import { createExampleFile, demoIdentities, demoTeams, testTeamId } from "./fixtures";

export const demoLimits: PortalLimits = { maxFileBytes: 5 * 1024 ** 2, maxRetainedBytes: 20 * 1024 ** 2 };

function rejection(code: SubmissionIssue, message: string): SubmissionResult {
  return { ok: false, code, message };
}

function accountFailure(code: AccountFailure["code"], message: string): AccountFailure {
  return { ok: false, code, message };
}

const initialSession = {
  identity: null, sessionState: "anonymous", status: "open", scenario: "normal",
} as const satisfies Omit<PortalSession, "revision">;

function initialAccount(identity: DemoIdentity): DemoAccount {
  return { identity, loginIdentifier: identity.id, credentialState: "initial" };
}

// PLACEHOLDER[PH-DATABASE-001]: Replace runtime state with approved production persistence in a separate adapter.
// PLACEHOLDER[PH-STORAGE-001]: Use approved private storage in the production adapter.
export function createMockPortalService(limits: PortalLimits = demoLimits, options: PortalOptions = {}): PortalService {
  let session: PortalSession = { ...initialSession, revision: 0 };
  const accounts = new Map(demoIdentities.map((identity) => [identity.id, initialAccount(identity)]));
  const profiles = new Map(demoTeams.map((team) => [team.id, team]));
  let batches: SubmissionBatch[] = [];
  let retainedBytes = 0;
  let changesDuringUpload = 0;
  let idSequence = 0;
  let memberSequence = 0;
  const listeners = new Set<() => void>();
  const identifierRule = options.loginIdentifierPattern ?? /^demo-[a-z0-9-]{1,32}$/;

  function update(next: Partial<Omit<PortalSession, "revision">> = {}) {
    session = { ...session, ...next, revision: session.revision + 1 };
    listeners.forEach((listener) => listener());
  }

  // PLACEHOLDER[PH-AUTHORIZATION-001]: Require server-enforced authorization in the production service.
  function requireIdentity() {
    if (!session.identity) throw new PortalAccessError(session.sessionState === "expired" ? "session-expired" : "access-denied");
    return session.identity;
  }

  function requireRole<Role extends DemoIdentity["role"]>(role: Role): Extract<DemoIdentity, { role: Role }> {
    const identity = requireIdentity();
    if (identity.role !== role) throw new PortalAccessError();
    return identity as Extract<DemoIdentity, { role: Role }>;
  }

  function profileFor(teamId: string): TeamProfile {
    const profile = profiles.get(teamId);
    if (!profile) throw new PortalAccessError();
    return profile;
  }

  function accountFor(identity: DemoIdentity) {
    const account = accounts.get(identity.id);
    if (!account) throw new PortalAccessError();
    return account;
  }

  function selectIdentity(identityId: string) {
    const identity = accounts.get(identityId)?.identity;
    if (identity) {
      changesDuringUpload += 1;
      update({ identity, sessionState: "active" });
    }
    return identity;
  }

  function expireSession() {
    changesDuringUpload += 1;
    update({ identity: null, sessionState: "expired" });
  }

  function matches({ teamId, task }: SubmissionFilters) {
    return (batch: SubmissionBatch) =>
      (teamId === undefined || batch.teamId === teamId) && (task === undefined || batch.task === task);
  }

  function retainedLimit(): SubmissionResult {
    return rejection("retained-limit", "This batch exceeds the demo’s total retained file limit. Select fewer files or ask the demo organizer to reset this tab.");
  }

  const service: PortalService = {
    limits,
    getSession: () => session,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    listDemoIdentities: () => Array.from(accounts.values(), ({ identity }) => identity),
    listLoginOptions: () => Array.from(accounts.values(), ({ identity, loginIdentifier }) => ({
      displayName: identity.displayName, loginIdentifier,
    })),
    // PLACEHOLDER[PH-AUTH-001]: Replace simulated sign-in with the approved authentication adapter.
    selectIdentity,
    clearIdentity() {
      changesDuringUpload += 1;
      update({ identity: null, sessionState: "anonymous" });
    },
    simulateLogin(loginIdentifier, outcome) {
      if (outcome === "expired") {
        expireSession();
        return accountFailure("session-expired", "The demo session expired. Choose a successful sign-in to continue.");
      }

      const account = Array.from(accounts.values()).find((entry) => entry.loginIdentifier === loginIdentifier);
      if (outcome === "failure" || !account) {
        return accountFailure("invalid-login", "The simulated sign-in failed. Check the selected demo identifier and try again.");
      }
      selectIdentity(account.identity.id);
      return { ok: true, value: account.identity };
    },
    expireSession,
    readAccount: () => accountFor(requireIdentity()),
    changeLoginIdentifier(loginIdentifier) {
      const current = service.readAccount();
      const next = loginIdentifier.trim();
      // A configurable demo identifier convention, independent of any password rules.
      identifierRule.lastIndex = 0;
      if (!identifierRule.test(next)) return accountFailure("invalid-identifier", "Use a synthetic identifier in the configured demo format.");
      if ((accounts.has(next) && next !== current.identity.id) || Array.from(accounts.values()).some((account) => account.identity.id !== current.identity.id && account.loginIdentifier === next)) {
        return accountFailure("identifier-in-use", "Another demo account is using this identifier.");
      }
      const updated = { ...current, loginIdentifier: next };
      accounts.set(updated.identity.id, updated);
      update();
      return { ok: true, value: updated };
    },
    simulateCredentialChange(outcome) {
      const current = service.readAccount();
      if (outcome === "failure") return accountFailure("change-failed", "The simulated password change failed. Try the success scenario to continue.");
      const updated = { ...current, credentialState: "changed" as const };
      accounts.set(updated.identity.id, updated);
      update();
      return { ok: true, value: updated };
    },
    readTeamProfile: () => profileFor(requireRole("team").teamId),
    updateTeamProfile(input) {
      const identity = requireRole("team");
      const previous = profileFor(identity.teamId);
      const displayName = input.displayName.trim();
      const ids = input.members.flatMap(({ id }) => id === undefined ? [] : [id]);
      if (!displayName || input.members.some(({ name }) => !name.trim()) ||
        new Set(ids).size !== ids.length || ids.some((id) => !previous.members.some((member) => member.id === id))) {
        return accountFailure("invalid-profile", "Enter a team name and a name for each member. Use the current profile when editing.");
      }

      const profile = {
        ...previous, displayName, biography: input.biography.trim(),
        members: input.members.map(({ id, name }) => ({ id: id ?? `demo-member-${++memberSequence}`, name: name.trim() })),
      };
      const active = { ...identity, displayName };
      profiles.set(profile.id, profile);
      accounts.set(identity.id, { ...accountFor(identity), identity: active });
      update({ identity: active });
      return { ok: true, value: profile };
    },
    listProvisionedAccounts() {
      requireRole("organizer");
      return Array.from(accounts.values());
    },
    simulateOrganizerPasswordReset(accountId) {
      requireRole("organizer");
      const current = accounts.get(accountId);
      if (!current) return accountFailure("account-not-found", "The synthetic account could not be found.");
      const updated = { ...current, credentialState: "reset-required" as const };
      accounts.set(accountId, updated);
      update();
      return { ok: true, value: updated };
    },
    resetTestAccount() {
      const identity = requireIdentity();
      if (identity.role !== "organizer" && identity.teamId !== testTeamId) throw new PortalAccessError();
      const original = demoIdentities.find(({ id }) => id === testTeamId)!;
      const profile = demoTeams.find(({ id }) => id === testTeamId)!;
      accounts.set(testTeamId, initialAccount(original));
      profiles.set(testTeamId, profile);
      batches = batches.filter(({ teamId }) => teamId !== testTeamId);
      retainedBytes = batches.flatMap(({ files }) => files).reduce((total, file) => total + file.sizeBytes, 0);
      if (identity.id === testTeamId) {
        changesDuringUpload += 1;
        update({ identity: original });
      } else {
        update();
      }
    },
    readCompetitionStatus: () => session.status,
    submissionAvailability(task) {
      const identity = session.identity;
      if (session.sessionState === "expired") return { state: "unavailable", code: "session-expired", message: "The demo session expired. Sign in to continue." };
      if (identity?.role !== "team") return { state: "unavailable", code: "access-denied", message: "Select a demo team before submitting." };
      if (session.status === "closed") return { state: "unavailable", code: "submissions-closed", message: "The organizer closed demo submissions." };
      if (session.scenario === "deadline-passed") return { state: "unavailable", code: "deadline-passed", message: "The simulated deadline has passed." };
      if (session.scenario === "resubmission-unavailable" && batches.some(matches({ teamId: identity.teamId, task }))) {
        return { state: "unavailable", code: "resubmission-unavailable", message: "The selected scenario blocks another batch for this task." };
      }
      return { state: "available" };
    },
    maxFilesForTask(task) {
      return options.maxFilesByTask?.[task] ?? (task === "prediction" ? 1 : undefined);
    },
    listTeamSubmissions: () => service.listTeamBatches().flatMap(({ files }) => files),
    listTeamBatches() {
      return batches.filter(matches({ teamId: requireRole("team").teamId }));
    },
    createExampleFile,
    // PLACEHOLDER[PH-SUBMISSIONS-001]: Replace the demo commit operation with an approved submission API.
    async submitFiles({ task, files, syntheticOnly }) {
      const availability = service.submissionAvailability(task);
      if (availability.state === "unavailable") return rejection(availability.code, availability.message);
      const identity = requireRole("team");
      if (!syntheticOnly) return rejection("acknowledgement-required", "Confirm that your files contain synthetic content only.");
      if (!portalTasks.some(({ id }) => task === id)) return rejection("invalid-task", "Choose one of the three demo tasks.");
      if (!files.length) return rejection("no-files", "Select at least one synthetic JSON file.");
      const maxFiles = service.maxFilesForTask(task);
      if (maxFiles !== undefined && files.length > maxFiles) {
        return rejection("invalid-file-count", `Select up to ${maxFiles} JSON ${maxFiles === 1 ? "file" : "files"} for this demo task.`);
      }

      const fileIssues = files.flatMap((file) => {
        const problem = checkJsonFile(file, limits.maxFileBytes);
        return problem ? [{ filename: file.name, ...problem }] : [];
      });
      const batchRejected = "No files were saved. Remove or replace the files listed below and try again.";
      if (fileIssues.length) return { ok: false, code: "invalid-files", message: batchRejected, files: fileIssues };

      const batchBytes = files.reduce((total, file) => total + file.size, 0);
      if (retainedBytes + batchBytes > limits.maxRetainedBytes) return retainedLimit();

      const uploadVersion = changesDuringUpload;
      const scenario = session.scenario;
      const parsedFiles = [];
      for (const file of files) {
        const parsed = await parseJsonFile(file);
        if (parsed.ok) parsedFiles.push({ file, parsed });
        else fileIssues.push({ filename: file.name, code: parsed.code, message: parsed.message });
      }

      const current = service.submissionAvailability(task);
      if (current.state === "unavailable" && current.code !== "access-denied") return rejection(current.code, current.message);
      if (uploadVersion !== changesDuringUpload) return rejection("session-changed", "The demo changed while reading the files. Select the files again under your active team.");
      if (fileIssues.length) return { ok: false, code: "invalid-files", message: batchRejected, files: fileIssues };
      if (retainedBytes + batchBytes > limits.maxRetainedBytes) return retainedLimit();
      if (scenario === "upload-failure") return rejection("upload-failure", "The simulated transfer failed. Your files remain selected so you can retry.");
      if (scenario === "validation-failure") return rejection("validation-failure", "Simulated format validation failed. No files were recorded. Your selection is available for a retry.");

      const batchId = `demo-batch-${++idSequence}`;
      const submittedAt = new Date().toISOString();
      const submissions: Submission[] = parsedFiles.map(({ file, parsed }, index) => ({
        id: `${batchId}-${index + 1}`, batchId, teamId: identity.teamId, task,
        filename: file.name, sizeBytes: file.size, submittedAt, parsingStatus: "parsed",
        validationMessages: ["JSON parsed successfully. Demo syntax checks only."],
        content: parsed.content, jsonText: parsed.jsonText,
      }));
      const batch: SubmissionBatch = {
        id: batchId, receiptId: batchId, teamId: identity.teamId, teamKind: identity.teamKind, task, submittedAt,
        transferState: "received", validationState: scenario === "validation-pending" ? "pending" : "passed",
        evaluationStatus: scenario === "evaluation-pending" ? "pending" : "unavailable",
        files: submissions,
      };
      retainedBytes += batchBytes;
      batches = [batch, ...batches];
      update();
      return { ok: true, batchId, batch, submissions };
    },
    listTeams() {
      requireRole("organizer");
      return Array.from(profiles.values());
    },
    listOrganizerSubmissions: (filters) => service.listOrganizerBatches(filters).flatMap(({ files }) => files),
    listOrganizerBatches(filters = {}) {
      requireRole("organizer");
      return batches.filter(matches(filters));
    },
    inspectSubmission(submissionId) {
      requireRole("organizer");
      return batches.flatMap(({ files }) => files).find(({ id }) => id === submissionId);
    },
    // PLACEHOLDER[PH-DEADLINE-001]: Configure an official deadline only from public organizer information.
    setCompetitionStatus(status) {
      requireRole("organizer");
      if (session.status !== status) {
        changesDuringUpload += 1;
        update({ status });
      }
    },
    setScenario(scenario) {
      requireRole("organizer");
      if (session.scenario !== scenario) {
        changesDuringUpload += 1;
        update({ scenario });
      }
    },
    resetDemo() {
      requireRole("organizer");
      changesDuringUpload += 1;
      retainedBytes = 0;
      batches = [];
      accounts.clear();
      profiles.clear();
      demoIdentities.forEach((identity) => accounts.set(identity.id, initialAccount(identity)));
      demoTeams.forEach((team) => profiles.set(team.id, team));
      update(initialSession);
    },
  };

  return service;
}
