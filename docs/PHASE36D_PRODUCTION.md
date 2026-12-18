# Phase 3.6D closed production handoff

> Historical verification record. Phase 3.7C authorized the new December 17, 9 PM HST cutoff (2026-12-18T07:00:00Z). Consult the current submission operations guide for current policy.

| Item | Verified value |
|---|---|
| Production application commit | f220fb9b1a60c7ca7641bd51217baf6f0ad62d05 |
| Production Worker | b0186e08-6f82-48f1-86da-8d67d0ad9d2e |
| Previous Worker for rollback | 65825dad-ea14-4630-97ef-9790657af845 (3312e2d) |
| Staging Worker at the same code | d72cfdb1-6203-48f3-8ffe-b361290cb8a1 |
| D1 migrations | 0009 and 0010 applied, ten total |
| Collection | Locked in the Worker and disabled in D1 |
| Deadline | December 17, 2026 at 6 PM HST (2026-12-18T04:00:00.000Z), exclusive at finalization |
| Limit | 8,388,608 bytes per task |
| Policy flags | Resubmissions off until opening, latest receipt selection off pending confirmation |

The deployment reused the existing private R2 and D1 bindings. Production and staging targets were verified distinct. Production bucket public URLs and custom domains were disabled. The D1 recovery bookmark was recorded in a private deployment log. Retain the prior version and use the [operations manual](SUBMISSION_OPERATIONS.md) for rollback, checksum-verified export, interruption recovery and emergency private collection.

## Staging and capacity

Lint, type checking, portal build, production dry run, 24 unit tests, seven Wrangler authentication and submission checks, one dataset suite and four Python groups passed. The deadline tests include the server-side cutoff boundary. Safe extraction fixtures exercised common desktop metadata, an enclosing folder, incomplete inventories, malformed JSON, conflicting paths, and rejected special entries. Hosted organizer verification passed full 340-file detection, six-file tracking, 226-window prediction and an omitted-window prediction sample. Four concurrent near-limit finals completed in 6.194 s, then a mixed task group in 3.654 s. Eight synthetic originals totaling 39,750,330 bytes exported in 13.473 s. Every checksum and receipt relationship matched. Temporary staging collection was closed after the test.

On Workers Free, redacted telemetry captured 62 events with a 14 ms median and 69 ms maximum CPU. Seven captured successful PUTs used 13–21 ms. No new CPU termination occurred in this sample. Two real CPU terminations occurred in Phase 3.6C. The direct R2 upload and native checksum path is already in place. Further reductions would need evidence from profiling shared authentication or request paths. Workers Paid is necessary for reliable collection at the tested workload unless a Free-compatible improvement is demonstrated. Rehearse near-limit uploads, downloads and exports again after an approved upgrade. See [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).

## Production regression

The live Worker served login, team submissions, organizer dashboard and organizer submissions with HTTP 200 and security headers. Signed-out session, dataset, organizer settings, organizer submission, preliminary check and submission APIs returned HTTP 401. The account inventory stayed at one active organizer and five active team identities. The ready competition release retained its release time and one registered file. The test release remained suspended. Both official receipts and preliminary jobs counted zero. Complete the authenticated browser checks below with the existing owner credentials.

## Personal production acceptance

1. Sign in privately with your existing organizer credentials at [Production login](https://cdc2026-portal.cirp-lab.workers.dev/login/). Review [Organizer dashboard](https://cdc2026-portal.cirp-lab.workers.dev/admin/). Confirm collection closed, the 6 PM HST deadline and 8 MiB per file. Review the team directory and dataset release without editing either.
2. Open [Organizer submissions](https://cdc2026-portal.cirp-lab.workers.dev/admin/submissions/). Confirm preliminary checks are accessible and the official receipt list remains clear. Follow the manual to run one invented sample, then verify a result appears without creating an official receipt.
3. In a separate browser profile use your own isolated test account at [Participant submissions](https://cdc2026-portal.cirp-lab.workers.dev/submit/). Confirm closed state with no upload controls and that organizer routes deny the account. The isolated test account should not see the competition dataset. Have one eligible team confirm availability in its own session without sharing its key or dataset contents. Do not use anyone else's credentials.
4. Report time in HST, page and sanitized error privately if a check fails.

## Preliminary samples and opening

Use the [runner instructions](SUBMISSION_OPERATIONS.md#run-preliminary-checks-on-the-authorized-mac) with the production origin. Keep the approved reference manifest and split on the operator machine. Queue one or more approved samples in the organizer panel. The runner claims sequentially and writes a fixed result code. Inspect each result and SHA-256, and keep official receipt inspection separate. For real checks, ask Lukas to confirm the match between the released chunk/image names and the authorized local evaluation reference. The evaluator pin reads paths from that reference, including version-specific release metadata. No hard-coded production filenames were inferred.

**NO-GO on current CPU evidence.** Before opening, resolve CPU headroom, get owner approval for the actual opening time and confirm the latest-finalized scoring policy. The committee has approved resubmissions. With separate activation authorization, deploy production config with `SUBMISSION_ACCESS` set to the string `enabled` while D1 stays closed. Set `allow_resubmissions=1` and keep `select_latest=0` unless the committee confirms it. Use a new settings revision. In **Organizer dashboard → Submission availability → Edit availability**, retain the prescribed HST cutoff, select detection, tracking and prediction and apply the authorized opening. Verify a team can reach the three tasks and confirm the closure path. Keep the official evaluation offline and retain all historical receipts.
