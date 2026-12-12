import assert from "node:assert/strict";
import { test } from "node:test";
import { accessKeyPattern, credentialCodec, issueAccessKey, temporaryPassword, validAccessKeyOffer } from "../backend/credentials";
import { hostedProvisioningPlan } from "../backend/hosted-provisioning";

test("managed keys use their own credential format and rotation proof is bound to the account version", async () => {
  const secret = temporaryPassword();
  const actor = ["synthetic-test-identity", 1] as const;
  const { key, proof } = issueAccessKey(secret, actor);
  assert.ok(accessKeyPattern.test(key));
  assert.ok(validAccessKeyOffer(secret, actor, key, proof));
  assert.ok(!validAccessKeyOffer(secret, [actor[0], 2], key, proof));
  assert.ok(!validAccessKeyOffer(secret, ["different-identity", 1], key, proof));
  assert.ok(!validAccessKeyOffer(secret, actor, temporaryPassword(), proof));
  const managed = credentialCodec(true);
  const digest = await managed.hash(key);
  assert.ok(await managed.verify({ hash: digest, password: key }));
  assert.ok(!await managed.verify({ hash: digest, password: temporaryPassword() }));
  assert.ok(!await credentialCodec(false).verify({ hash: digest, password: key }));
  await assert.rejects(managed.hash("a short user-chosen password"));
});

test("hosted provisioning chooses the intended scope and preserves existing managed accounts", async () => {
  const bootstrap = await hostedProvisioningPlan("production", [], true);
  assert.deepEqual(bootstrap.credentials.map(row => row.identifier), ["organizer", "test"]);
  const plan = await hostedProvisioningPlan("production", []);
  assert.equal(plan.credentials.map((entry) => entry.identifier).join(","), "team-01,team-02,team-03,team-04,organizer,test");
  assert.ok(plan.credentials.every((entry) => !plan.sql.includes(entry.temporaryAccessKey)));
  const staging = await hostedProvisioningPlan("staging", [{ identifier: "demo-team-01", accountId: "existing", role: "team", eligibility: "competition", managed: 1 }]);
  assert.equal(staging.credentials.length, 5);
  assert.ok(staging.credentials.every((entry) => entry.identifier !== "demo-team-01"));
  await assert.rejects(hostedProvisioningPlan("production", [{ identifier: "demo-team-01", accountId: "existing", role: "team", eligibility: "competition", managed: 1 }]));
});
