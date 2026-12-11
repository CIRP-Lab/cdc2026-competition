import type { WorkerEnv } from "./auth";
import type { SubmissionPolicy } from "../src/services/submissions/contracts";

export function allowsFixtureStorage(env: WorkerEnv) {
  return env.AUTH_LOCAL === "true" || env.PORTAL_ENV === "staging";
}

export function closeSubmissionPolicy(policy: SubmissionPolicy): SubmissionPolicy {
  return {
    ...policy,
    tasks: {
      detection: { ...policy.tasks.detection, available: false },
      tracking: { ...policy.tasks.tracking, available: false },
      prediction: { ...policy.tasks.prediction, available: false },
    },
  };
}
