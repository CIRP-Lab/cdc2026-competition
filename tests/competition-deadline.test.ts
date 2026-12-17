import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { clock, competitionDeadline, windowOpen } from "../backend/submission-policy";

test("D1 admission and finalization use the same exclusive HST boundary", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE submission_allowed_format(task TEXT); INSERT INTO submission_allowed_format VALUES ('prediction')");
    const query = db.prepare(`WITH s AS (SELECT 1 enabled, NULL opens_at, ? closes_at),
      p AS (SELECT 1 enabled, 'prediction' task), simulated AS (SELECT ? stamp)
      SELECT (${windowOpen.replaceAll(clock, "stamp")}) open FROM s, p, simulated`);
    for (const [offset, expected] of [[-1,1],[0,0],[1,0]]) {
      const stamp = new Date(Date.parse("2026-12-17T18:00:00-10:00") + offset).toISOString();
      assert.equal(query.get(competitionDeadline, stamp)?.open, expected);
    }
  } finally { db.close(); }
});
