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
