import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { approvedProductionDeadline, clock, competitionDeadline, windowOpen } from "../backend/submission-policy";

test("D1 admission and finalization use the same exclusive HST boundary", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE submission_allowed_format(task TEXT); INSERT INTO submission_allowed_format VALUES ('prediction')");
    const query = db.prepare(`WITH s AS (SELECT 1 enabled, NULL opens_at, ? closes_at),
      p AS (SELECT 1 enabled, 'prediction' task), simulated AS (SELECT ? stamp)
      SELECT (${windowOpen.replaceAll(clock, "stamp")}) open FROM s, p, simulated`);
    assert.equal(competitionDeadline, "2026-12-18T07:00:00.000Z");
    assert.equal(query.get(competitionDeadline, "2026-12-18T04:00:00.000Z")?.open, 1);
    assert.equal(query.get(competitionDeadline, "2026-12-18T06:00:00.000Z")?.open, 1);
    assert.equal(query.get("2026-12-18T04:00:00.000Z", "2026-12-18T04:00:00.000Z")?.open, 0);
    assert.ok(approvedProductionDeadline(competitionDeadline));
    assert.ok(approvedProductionDeadline("2026-12-18T04:00:00.000Z"));
    assert.ok(!approvedProductionDeadline(null));
    assert.ok(!approvedProductionDeadline("2026-12-18T08:00:00.000Z"));
    for (const [offset, expected] of [[-1,1],[0,0],[1,0]]) {
      const stamp = new Date(Date.parse("2026-12-17T21:00:00-10:00") + offset).toISOString();
      assert.equal(query.get(competitionDeadline, stamp)?.open, expected);
    }
  } finally { db.close(); }
});

test("the official selection view retains history and selects receipts during the extension", async () => {
  const { readFile } = await import("node:fs/promises");
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE portal_account(login_identifier TEXT, team_id TEXT);
      CREATE TABLE submission_batch(id TEXT, receipt_id TEXT, team_id TEXT, task TEXT, eligibility TEXT, status TEXT, finalized_at TEXT);
      CREATE TABLE submission_settings(id INTEGER, select_latest INTEGER);
      CREATE TABLE organizer_export(batch_ids TEXT);
      CREATE VIEW selected_submission AS SELECT * FROM submission_batch;
      INSERT INTO portal_account VALUES ('team-01','official'), ('team-review','review');
      INSERT INTO submission_settings VALUES (1,1);
      INSERT INTO submission_batch VALUES
        ('earlier','r1','official','prediction','competition','received','2026-12-18T03:59:59.000Z'),
        ('extension','r2','official','prediction','competition','received','2026-12-18T06:59:59.999Z'),
        ('draft','r3','official','prediction','competition','draft',NULL),
        ('review','r4','review','prediction','competition','received','2026-12-18T06:59:59.999Z');
    `);
    db.exec(await readFile(new URL("../backend/migrations/0012_review_scoring_exclusion.sql", import.meta.url), "utf8"));
    assert.deepEqual(db.prepare("SELECT receipt_id FROM selected_submission").all().map(row => row.receipt_id), ["r2"]);
    assert.equal(db.prepare("SELECT count(*) AS n FROM submission_batch WHERE team_id='official' AND status='received'").get()?.n, 2);
  } finally { db.close(); }
});
