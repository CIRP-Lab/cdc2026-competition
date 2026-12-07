import assert from "node:assert/strict";
import { test } from "node:test";
import { PortalAccessError, type SubmissionInput } from "../src/services/portal/contracts";
import { createMockPortalService, demoLimits } from "../src/services/portal/mock-service";
import { syntheticInvalidFiles, syntheticJson, syntheticOversizedJson } from "./fixtures/synthetic-files";

function asFile({ name, buffer, mimeType }: ReturnType<typeof syntheticJson>) {
  return new File([new Uint8Array(buffer)], name, { type: mimeType });
}

test("team ownership, organizer filtering, inspection, and reset use one store", async () => {
  const service = createMockPortalService();
  assert.equal(service.getSession().identity, null);
  assert.equal(service.listDemoIdentities().length, 6);
  assert.equal(service.selectIdentity("unknown"), undefined);
  assert.throws(() => service.listTeamSubmissions(), PortalAccessError);

  service.selectIdentity("demo-team-01");
  for (const task of ["detection", "tracking", "prediction"] as const) {
    const result = await service.submitFiles({ task, syntheticOnly: true, files: [service.createExampleFile(task)] });
    assert.ok(result.ok);
    assert.equal(result.submissions[0].teamId, "demo-team-01");
  }
  assert.equal(service.listTeamSubmissions().length, 3);
  assert.throws(() => service.listOrganizerSubmissions(), PortalAccessError);
  assert.throws(() => service.setCompetitionStatus("closed"), PortalAccessError);
  assert.throws(() => service.inspectSubmission("demo-batch-1-1"), PortalAccessError);

  service.selectIdentity("demo-team-02");
  assert.deepEqual(service.listTeamSubmissions(), []);
  service.clearIdentity();
  service.selectIdentity("demo-organizer");
  assert.equal(service.listTeams().filter(({ kind }) => kind === "competition").length, 4);
  assert.equal(service.listOrganizerSubmissions().length, 3);
  const prediction = service.listOrganizerSubmissions({ teamId: "demo-team-01", task: "prediction" });
  assert.equal(prediction.length, 1);
  assert.equal(service.inspectSubmission(prediction[0].id)?.filename, "synthetic-prediction.json");

  service.setCompetitionStatus("closed");
  service.selectIdentity("demo-team-01");
  assert.deepEqual(
    (await service.submitFiles({ task: "detection", files: [service.createExampleFile("detection")], syntheticOnly: true })).ok, false,
  );
  service.selectIdentity("demo-organizer");
  service.resetDemo();
  assert.equal(service.getSession().identity, null);
  assert.equal(service.readCompetitionStatus(), "open");
  service.selectIdentity("demo-organizer");
  assert.equal(service.listOrganizerSubmissions().length, 0);
});

test("each basic validation failure rejects the batch without storing any files", async () => {
  const service = createMockPortalService();
  service.selectIdentity("demo-team-01");
  const good = service.createExampleFile("detection");
  for (const [bad, expected] of [
    [syntheticInvalidFiles.malformed, /not valid JSON/],
    [syntheticInvalidFiles.empty, /empty/],
    [syntheticInvalidFiles.primitive, /object or array/],
    [syntheticInvalidFiles.wrongExtension, /extension/],
    [syntheticOversizedJson(demoLimits.maxFileBytes), /exceeds the demo limit/],
  ] as const) {
    const result = await service.submitFiles({ task: "detection", syntheticOnly: true, files: [good, asFile(bad)] });
    assert.ok(!result.ok);
    assert.equal(result.code, "invalid-files");
    assert.equal(result.files?.[0].filename, bad.name);
    assert.match(result.files?.[0].message ?? "", expected);
    assert.equal(service.listTeamSubmissions().length, 0);
  }
  const noAcknowledgement = await service.submitFiles({ task: "detection", syntheticOnly: false, files: [good] });
  assert.ok(!noAcknowledgement.ok);
  assert.equal(noAcknowledgement.code, "acknowledgement-required");

  const goodArray = new File(['["synthetic array"]'], "synthetic-array.JSON");
  assert.ok((await service.submitFiles({ task: "detection", syntheticOnly: true, files: [good, goodArray] })).ok);
  assert.ok((await service.submitFiles({ task: "detection", syntheticOnly: true, files: [good] })).ok);
  assert.equal(new Set(service.listTeamSubmissions().map(({ id }) => id)).size, 3);
});

test("overlapping reads cannot exceed retention or commit after the identity changes", async () => {
  const file = asFile(syntheticJson("synthetic-race.json"));
  const service = createMockPortalService({ maxFileBytes: file.size, maxRetainedBytes: file.size });
  const request: SubmissionInput = { task: "tracking", syntheticOnly: true, files: [file] };
  service.selectIdentity("demo-team-01");
  const results = await Promise.all([service.submitFiles(request), service.submitFiles(request)]);
  assert.equal(results.filter(({ ok }) => ok).length, 1);
  assert.ok(results.some((result) => !result.ok && result.code === "retained-limit"));

  const isolated = createMockPortalService();
  isolated.selectIdentity("demo-team-01");
  const pending = isolated.submitFiles(request);
  isolated.selectIdentity("demo-team-02");
  const interrupted = await pending;
  assert.ok(!interrupted.ok);
  assert.equal(interrupted.code, "session-changed");
  assert.deepEqual(isolated.listTeamSubmissions(), []);
  isolated.selectIdentity("demo-organizer");
  assert.deepEqual(isolated.listOrganizerSubmissions(), []);
});

test("profile, credential simulations and the test reset stay isolated", async () => {
  const service = createMockPortalService();
  const login = service.simulateLogin("demo-team-01", "success");
  assert.ok(login.ok);
  assert.equal(service.simulateLogin("demo-team-02", "failure").ok, false);
  assert.equal(service.readAccount().identity.id, "demo-team-01");
  const profile = service.updateTeamProfile({
    displayName: "Synthetic Pelagic Team", biography: "Fictional profile",
    members: [{ name: "Demo Member A" }, { name: "Demo Member B" }],
  });
  assert.ok(profile.ok);
  const edited = service.updateTeamProfile({ ...profile.value, members: [{ ...profile.value.members[0], name: "Demo Member C" }] });
  assert.ok(edited.ok);
  assert.deepEqual(edited.value.members.map(({ name }) => name), ["Demo Member C"]);
  assert.equal(service.simulateCredentialChange("failure").ok, false);
  assert.ok(service.simulateCredentialChange("success").ok);
  assert.ok(service.changeLoginIdentifier("demo-pelagic").ok);
  assert.throws(() => service.resetTestAccount(), PortalAccessError);
  assert.throws(() => service.listProvisionedAccounts(), PortalAccessError);
  assert.ok((await service.submitFiles({ task: "detection", files: [service.createExampleFile("detection")], syntheticOnly: true })).ok);

  service.selectIdentity("demo-test");
  assert.ok(service.changeLoginIdentifier("demo-test-renamed").ok);
  assert.ok(service.updateTeamProfile({ displayName: "Synthetic Test Group", biography: "Test only", members: [] }).ok);
  const testBatch = await service.submitFiles({ task: "tracking", files: [service.createExampleFile("tracking")], syntheticOnly: true });
  assert.ok(testBatch.ok);
  assert.equal(testBatch.batch.teamKind, "test");

  service.selectIdentity("demo-team-01");
  assert.equal(service.changeLoginIdentifier("demo-test").ok, false);
  service.selectIdentity("demo-organizer");
  assert.equal(service.listProvisionedAccounts().length, 6);
  assert.ok(service.simulateOrganizerPasswordReset("demo-team-01").ok);
  service.resetTestAccount();
  assert.equal(service.listOrganizerBatches().length, 1);
  assert.ok(service.simulateLogin("demo-pelagic", "success").ok);
  assert.equal(service.readAccount().credentialState, "reset-required");
  assert.equal(service.readTeamProfile().displayName, "Synthetic Pelagic Team");
  assert.ok(service.simulateLogin("demo-test", "success").ok);
  assert.equal(service.readTeamProfile().displayName, "Demo Test Account");
  assert.equal(service.listTeamSubmissions().length, 0);
  service.expireSession();
  assert.equal(service.getSession().sessionState, "expired");
  assert.throws(() => service.readAccount(), { code: "session-expired" });
});

test("the task policy and scenario controls expose typed batch outcomes", async () => {
  const service = createMockPortalService();
  function scenario(value: Parameters<typeof service.setScenario>[0]) {
    service.selectIdentity("demo-organizer");
    service.setScenario(value);
    service.selectIdentity("demo-team-01");
  }

  service.selectIdentity("demo-team-01");
  const files = [service.createExampleFile("prediction"), service.createExampleFile("prediction")];
  const tooMany = await service.submitFiles({ task: "prediction", files, syntheticOnly: true });
  assert.ok(!tooMany.ok);
  assert.equal(tooMany.code, "invalid-file-count");

  const submission = { task: "tracking", syntheticOnly: true, files } as const;
  scenario("deadline-passed");
  const past = await service.submitFiles(submission);
  assert.ok(!past.ok);
  assert.equal(past.code, "deadline-passed");

  scenario("upload-failure");
  const failed = await service.submitFiles(submission);
  assert.ok(!failed.ok);
  assert.equal(failed.code, "upload-failure");
  assert.equal(service.listTeamBatches().length, 0);

  scenario("validation-failure");
  const invalidFormat = await service.submitFiles(submission);
  assert.ok(!invalidFormat.ok);
  assert.equal(invalidFormat.code, "validation-failure");
  assert.equal(service.listTeamBatches().length, 0);

  scenario("validation-pending");
  const review = await service.submitFiles(submission);
  assert.ok(review.ok);
  assert.equal(review.batch.validationState, "pending");
  assert.equal(review.batch.transferState, "received");
  assert.equal(review.batch.files.length, 2);

  scenario("resubmission-unavailable");
  const repeated = await service.submitFiles(submission);
  assert.ok(!repeated.ok);
  assert.equal(repeated.code, "resubmission-unavailable");

  scenario("evaluation-pending");
  const evaluation = await service.submitFiles({ ...submission, task: "detection" });
  assert.ok(evaluation.ok);
  assert.equal(evaluation.batch.evaluationStatus, "pending");
});
