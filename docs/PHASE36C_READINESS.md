# Phase 3.6C submission readiness · December 16 HST

> Historical verification record. Phase 3.7C authorized the new December 17, 9 PM HST cutoff (2026-12-18T07:00:00Z). Consult the current submission operations guide for current policy.

Production remains closed on 3312e2d (Worker 65825dad-ea14-4630-97ef-9790657af845). Candidate 4e2aebfcf69b7f4f5a0eb28e70751d6cab526a1a is staged as bd0a2e5e-687a-47a8-a35f-538f8d32f6f7. Subsequent documentation commits do not change the bundle. Follow [operator instructions](SUBMISSION_OPERATIONS.md) for runner, export, deployment and rollback.

## Decision and cutoff

Finalize before Thursday December 17, 6 PM HST (2026-12-18T04:00:00.000Z). D1 checks its own clock at the write, strictly less than cutoff. An upload can settle after cutoff without creating a receipt. No grace period is implemented. A successful write remains valid if the HTTP response arrives late. Refresh history after a lost response before retrying. Teams should submit early.

Resubmission and current-receipt selection are separate settings. Pending owner confirmation, leave both off on closed deployment. If approved, enable both before opening. Each competitive team and task keeps its last successfully finalized receipt, with insertion order breaking same-millisecond ties under the one-draft constraint. Test receipts are excluded. Confirm the cutoff interpretation and how the committee handles service interruptions. History counts against 64 MiB per team including drafts and temporary retired attempts. Eight full-size files alone consume that quota. Monitor remaining capacity before encouraging repeated uploads.

## Evidence

All workloads were invented. Six lengths 75, 72, 43, 46, 31, 73 yield 56, 53, 24, 27, 12, 54 windows respectively. The earlier 4,938,381-byte benchmark also used all 226 windows at 40 fish. Ten observations advance by one frame per window and predict the next ten center positions in pixels within the chunk. No future inputs are allowed.

The table gives raw JSON bytes, ZIP bytes where applicable, local check wall and CPU seconds, then hosted PUT and finalize milliseconds on da98a96. Raw ZIP totals exclude container overhead. The concurrent 60-fish set included JSON whitespace up to 8 MiB. The table uses the independent unpadded 60-fish run. Timings are observations from one client, without draft creation.

| Fish | Task | Raw | ZIP | Check wall / CPU | PUT / finalize |
|---:|---|---:|---:|---|---|
|10|Detection|343149|199182|.118 / .103|2174 / 954|
|10|Tracking|495815|159835|.053 / .050|2032 / 954|
|10|Prediction|1251433|–|.217 / .191|1960 / 952|
|20|Detection|685619|345162|.114 / .111|2054 / 932|
|20|Tracking|994685|314739|.063 / .061|2016 / 935|
|20|Prediction|2475350|–|.361 / .298|2108 / 907|
|40|Detection|1371247|639954|.126 / .123|2273 / 925|
|40|Tracking|1993113|627293|.083 / .075|2240 / 961|
|40|Prediction|4923784|–|.593 / .541|3119 / 1055|
|60|Detection|2056943|932862|.149 / .141|2353 / 968|
|60|Tracking|2991609|937228|.097 / .093|2783 / 919|
|60|Prediction|7372524|–|.844 / .798|4105 / 969|
|80|Detection|2741786|1223037|.163 / .157|2058 / 1003|
|80|Tracking|3989252|1246084|.118 / .112|2226 / 927|
|80|Prediction|9820495|–|over limit|413 at draft|
|80|Separate three-decimal fixture|5125533|–|.912 / .852|2389 / 923|

Local child peak RSS reached 166,903,808 bytes. Hosted isolate memory was unavailable. To reproduce, set the three trusted adapter variables from the manual and run `CDC_DATASET="$(mktemp -d /private/tmp/cdc-load.XXXXXXXX)/synthetic" CDC_SPLIT=test CDC_STRIDE=1 "$CDC_PYTHON" -I -B tests/workload.py` from the repository. Never point this generator at real data.

Retain 8,388,608 bytes per task if teams confirm their serialized byte counts fit. The stress fixture would need 10 MiB rounded up to a whole MiB. Raising the cap requires a safe D1 constraint migration, matching upload, download, sample and runner caps and another concurrency rehearsal. Never change participant precision or normalize submitted originals to fit.

### Hosted synthetic runs

* da98a96 completed four simultaneous predictions of 8,388,605–8,388,608 bytes in 6.340 s and mixed tasks in 3.315 s. Limit +1 failed. Verified 20 originals (63,803,776 bytes) and receipt metadata in 26.763 s. Duplicate drafts conflicted, repeating finalize returned the same receipt, short PUT returned 400, incomplete finalize returned 409 and another team got 404. Expiring a synthetic session blocked upload, then login and retry succeeded. Earlier receipts survived failures.
* Simulated SQL checked −1, 0 and +1 ms. A delayed staging upload failed 2.731 s after a temporary cutoff, late finalize failed, and a replacement finalized 2.013 s before closure preserved history. Mobile dark (390 px) and desktop light (1440 px) showed selection and HST.
* A subsequent download and settings PATCH hit exceededCpu (123 and 10 ms reported). The storage write had succeeded. Recovered the identical original by verified export on 1f9d33e. R2 now verifies SHA-256 on PUT, downloads compare stored digest, size and ETag, and older objects are hashed before delivery. Export independently rehashes downloaded bytes. Four near-limit and mixed sets completed in 6.591 and 3.827 s. Eight files (40,290,409 bytes) verified in 15.117 s. The independent 226-window prediction sample passed through the hosted queue. Measured large PUTs still used 62–90 ms.
* Final candidate 4e2aebf sends the browser digest above 256 KiB, streams known-length bodies directly to R2 with checksum enforcement and checks the stored prefix before attaching. Small or legacy transfers retain bounded fallback checks. A deliberately wrong digest in local integration yielded no receipt. Hosted clients exercised the digest header. Near-limit PUTs took 3.457–5.270 s and finalization 0.971–1.024 s (6.248 s group). Detection and tracking at 80 fish plus 10- and 20-fish prediction took 3.427 s together. Eight files totaling 39,750,330 bytes and all ownership, timestamps, names and hashes verified in 14.104 s. Staging restored to disabled, 4 MiB, no cutoff, resubmission allowed but selection off, ten migrations.
* Final partial tail captured 42 API events, all OK, median CPU 15 ms, p95 32 ms, max 67 ms. Six observed PUTs took 14–23 ms CPU. 38 events exceeded the [published Workers Free CPU budget](https://developers.cloudflare.com/workers/platform/limits/) of 10 ms per request. Sampling and variable enforcement preclude a guarantee. Hold activation until headroom is resolved. Recommend a separately approved Workers Paid rehearsal and repeat the same workload before opening. No billing change made.
* Lint, typecheck, 24 unit, 18 public browser, 13 demo browser, seven local integration checks and one dataset suite passed. Three Python groups covered format checks. Portal build, production dry run and static repository-path verification passed. No Pages deployment required. Unchanged UI browser checks and cutoff faults were performed earlier in this phase. The final hosted run focused on transfer, selection controls and export.

## Format and access support

Detection ZIP (one JSON per image) and tracking ZIP (one per chunk) have advisory local structural checks. They detect broken archives, malformed JSON and incompatible shapes. Naming/layout flags need Lukas’s confirmation. Passing cannot prove that coordinates, identities, coverage or predictions are correct. A receipt attests only to collection. A formatter outage cannot prevent finalization. Preliminary originals, queue and diagnostics are separate. Only fixed result codes return to the portal and no score runs.

Lukas’s upstream main matched 74c5313e at inspection. Its prediction formatter accepts stride one, team integer track IDs unique in a window, frame10_bbox and ten coordinate pairs per track. It permits omitted windows and tracks. A format pass gives no credit determination for missing targets. The scoring code treats missing matches separately and missing-distance handling needs official configuration. No windowing mismatch found. Obtain the matching local reference manifest, correct split and version-specific release metadata from Lukas before relying on real checks. The formatter loads no labels. Keep all evaluation data offline. See [runner setup and recovery](SUBMISSION_OPERATIONS.md#run-preliminary-checks-on-the-authorized-mac).

Initial access permits a restricted session. Generating or copying an offer alone does not activate it. An invalid confirmation left synthetic requests restricted, including dataset and submission routes. Activation replaces the session. An authenticated portal download therefore indicates readiness at that moment. A later optional rotation can fail while the previous key remains active. The completion notice can disappear on navigation. No live account was diagnosed. Ask the participant to try the saved activated key once in a fresh private window. If prompted, generate, save and confirm a fresh offer within ten minutes. Record only time, step and sanitized error. If locked out, privately verify team identity, coordinate with teammates, then have the authorized organizer reset that team only in account management and securely deliver the temporary key. This revokes existing sessions and requires rotation again. Synthetic reset and recovery passed.

## Owner acceptance and authorization

1. Use separate browser profiles for [staging sign-in](https://cdc2026-portal-staging.cirp-lab.workers.dev/login/) as demo-organizer and demo-team-01. Use the private owner directory identified in the handoff. Never use production credentials on staging.
2. At [team submissions](https://cdc2026-portal-staging.cirp-lab.workers.dev/submit/) verify closed status and earlier receipts. At [organizer submissions](https://cdc2026-portal-staging.cirp-lab.workers.dev/admin/submissions/) download one synthetic original and verify its SHA-256 against the receipt. Run the synthetic practice in the manual. Confirm a valid and malformed sample produce different results without changing history.
3. For a personal upload rehearsal only, record existing settings at [staging admin](https://cdc2026-portal-staging.cirp-lab.workers.dev/admin/). Enable the three staging tasks with the committee deadline. Refresh the participant view. Check Hawaii time and use synthetic files below the restored 4 MiB limit. Finalize each task, refresh, and compare IDs and hashes in both views. Restore closed and clear the temporary cutoff. Report time, route and receipt ID privately, without any key, file or screenshot of sensitive content.
4. Production read-only inventory showed six active accounts, eight migrations, closed collection, 4 MiB and one ready competition release at 2026-12-15T20:00:00.000Z, with the test release suspended. Production cdc2026-db, cdc2026-private-storage and cdc2026-datasets are separate from their -staging counterparts. All four bucket public URLs were disabled with no custom domains. No live participant download was attempted. Have the owner confirm availability privately after deployment.
5. **GO for closed deployment only with authorization.** Record recovery point and version, apply 0009 and 0010, set the exact cutoff and 8 MiB while disabled with resubmission and selection off, deploy the candidate without SUBMISSION_ACCESS and smoke-test with the owner. Expect normal Worker rollout, possible brief transient requests and no planned outage. Leave identities, secrets, released dataset, photo restrictions, Pages and billing untouched. On rollback close first, restore the prior Worker and assets, preserve every D1 row and R2 original and reconcile newer receipts before reopening.
6. **NO-GO for collection.** Resolve CPU risk, confirm actual byte counts, selection and resubmission policy, task availability and opening time. Separately authorize the opt-in Worker configuration, approved policy and dashboard opening. Confirm sample retention before private real-sample testing. Evaluator details do not gate collection.
