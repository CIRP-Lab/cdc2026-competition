# Phase 3.6E submission operations

Collection opens only after the owner's signed-in production checks and explicit opening authorization. The cutoff remains December 17, 2026 at 6 PM HST (2026-12-18T04:00:00Z), exclusive at finalization. The latest successful finalized receipt per task is selected. Earlier receipts and originals remain accessible.

## Owner checks before opening

1. Sign in at [Production login](https://cdc2026-portal.cirp-lab.workers.dev/login/) with your existing key. In the [organizer dashboard](https://cdc2026-portal.cirp-lab.workers.dev/admin/), verify collection closed, all three task policies, 8 MiB per file, 16 MiB per batch, 64 MiB per team, resubmissions and 6 PM HST. Leave availability disabled.
2. At [Organizer submissions](https://cdc2026-portal.cirp-lab.workers.dev/admin/submissions/), run one synthetic preliminary sample, select its team if appropriate, and confirm its private result leaves the official receipt list intact. Review the organizer export panel.
3. Use a separate profile to check [Participant submissions](https://cdc2026-portal.cirp-lab.workers.dev/submit/) through your isolated test identity. Verify closed state, no organizer access and no competition dataset. Have an eligible team check its own released dataset privately.
4. Send explicit authorization when ready to open. After opening, each team should confirm a finalized receipt in history. Test receipts are noncompetitive and excluded from scoring selection.

## Preliminary formatting

From the portal checkout, use the trusted evaluator installation and the approved **competition_dataset** package with its root manifest and split **validate**. Obtain the absolute directory from the organizer machine. Detection and tracking compare names and inventories against that split. Prediction uses the pinned formatter and compares window coverage to that split. Use the private test release only for official scoring.

```sh
umask 077
export CDC_BRIDGE="$(cd ../cdc2026-offline-evaluation && pwd)"
export CDC_PYTHON="$HOME/.cdc2026-evaluator-74c5313e/venv/bin/python"
export CDC_SOURCE="$HOME/.cdc2026-evaluator-74c5313e/source"
export CDC_SPLIT=validate CDC_STRIDE=1
printf 'Authorized competition_dataset directory: '
IFS= read -r CDC_DATASET
export CDC_DATASET
test -r "$CDC_DATASET/manifest.json" || { printf 'Manifest unavailable\n'; exit 1; }
printf 'Production organizer identifier: '
IFS= read -r ORGANIZER
npm run format:runner -- https://cdc2026-portal.cirp-lab.workers.dev "$ORGANIZER"
```

Enter the key at the hidden prompt. Select the team and task in **Preliminary format checks** and upload the approved original. Pending jobs are processed sequentially. Expand **Feedback to copy** and compare the SHA-256 to the intended file. Valid incomplete prediction means the formatter accepted the records with windows omitted. Review means an archive is readable with questionable box or tracking records. Unknown window can mean the wrong split or a malformed identifier. Missing reference means check the local manifest and split. A temporary service error or runner interruption is inconclusive. Restart after 25 minutes, on failure, or after Ctrl-C. Abandoned leases expire after five minutes. Keep actual samples separate from official receipts. The portal has no organizer deletion control for samples. Agree with organizers on a private retention period through feedback and dispute resolution, then use a separately authorized cleanup covering D1, R2 and local copies.

## Deadline and official evaluation checklist

1. At 6 PM HST refresh participant availability and confirm closure. Close manually if needed. Check the receipt timestamps strictly precede cutoff. Record the selected official receipt ID per team and task in a private inventory. Account for missing tasks and separately reconcile any approved emergency receipts before choosing the final set.
2. Export the selected receipts and verify original filenames, lengths and SHA-256. Preserve the raw bundles. Extract detection and tracking in separate new scratch directories through the [safe extraction procedure](SUBMISSION_OPERATIONS.md#prepare-evaluator-directories-from-verified-exports). Preserve prediction JSON as submitted.
3. On the approved private machine use Lukas's pinned evaluator and the official test package. Set LAMBDA to the same committee-approved positive finite pixel scale for every team. Run these commands from the evaluator root after evaluation is authorized. Save stdout, stderr, exit code, version, receipt ID, split and flags separately per team/task.

```sh
python3 detection_tracking_evaluate.py detection "$DETECTIONS_DIR" --dataset data/releases/wave_003_cropped_r1/private --split test
python3 detection_tracking_evaluate.py tracking "$TRACKS_DIR" --dataset data/releases/wave_003_cropped_r1/private --split test
python3 prediction_evaluate.py "$PREDICTIONS_JSON" --dataset data/releases/wave_003_cropped_r1/private --split test --lambda-pixels "${LAMBDA:?Set the approved positive lambda}"
```

4. Distinguish successful zero metrics from nonzero exit status, missing result or malformed output. Keep source outputs, produce private per-task rankings using the approved metrics, and use the evaluator's prediction comparison for score ties. Lower comparable mean FDE wins. When missing or invalid predictions leave FDE undefined, obtain the official missing-FDE or tie decision from the organizers. Do not assume a value. Ask a second organizer to reproduce one export, run and ranking, then deliver the verified results privately.
5. Confirm lambda, undefined-FDE ties, missing-task treatment and any permitted emergency receipt reconciliation with the committee. No official scoring is part of activation.

## Competition workload and recovery

The 226-window 60-fish fixture was 7.37 MB compact and 15.41 MB with two-space indentation. The 80-fish case was 9.82 MB compact and 20.53 MB indented. A 16 MiB cap would fit the 60-fish indented case, and 32 MiB would fit the 80-fish indented case. A higher approved cap requires tested D1 schema, batch/team quotas, fallback and export memory bounds, browser hashing and parser behavior, and runner/extractor caps. Keep 8 MiB for the current rollout. Ask for byte counts in advance. Removing insignificant JSON whitespace locally can help, and a compact file still above the limit needs organizer assistance. The 64 MiB quota includes history and draft bytes, so monitor cumulative uploads during repeated revisions.

Monitor Worker error and exceeded-CPU counts, latency, D1 queries, private R2 transfer failures, finalize responses and the count of teams with selected receipts. Keep request bodies and credentials out of logs. Recover interrupted transfers by refreshing receipt history before retrying the original draft. For account problems use the existing private key recovery process. For export retries reuse the export ID and verify hashes. Follow the [emergency and rollback procedures](SUBMISSION_OPERATIONS.md#emergency-submission-operations) if there is a capacity incident or outage. The organizer decides deadline exceptions and documents alternative receipt timestamps and hashes privately.

## Participant announcement after opening

> CDC 2026 submissions are open at https://cdc2026-portal.cirp-lab.workers.dev/submit/. Finalize each task before **Thursday, December 17 at 6:00 PM HST**. Each task accepts one file up to **8 MiB**.
>
> Detection accepts one ZIP with 340 JSON files, one per image, in the six chunk directories. Tracking accepts one ZIP with six JSON files, one per chunk. Prediction accepts one JSON covering the sliding windows. For each window use only the ten observed frames to predict the next ten fish-center positions in pixels. Advance by one frame and keep windows within each chunk. The full clips are available for detection and tracking. Omitted prediction windows score zero.
>
> You can resubmit any task before the deadline. The latest successfully finalized receipt for each task is graded. Upload early, select **Finalize batch**, and verify your receipt and selected submission in history. If you run into an error, send the organizers your team, task, timestamp, error message and receipt ID if available. Keep access keys and files out of support messages.

## Deployment and verification record

| Item | Verified value |
|---|---|
| Application commit | `72bb789ba8f6c1cc629681cd33903d933b8ad058` |
| Production Worker | `ffc62885-a6b3-4244-90a0-9e52a52dd77c` |
| Prior rollback Worker | `b0186e08-6f82-48f1-86da-8d67d0ad9d2e` |
| Staging Worker | `c1e4b32e-fcce-4981-b7a5-ccdfcbf62c11` |
| Migration | `0011_format_check_team.sql`, eleven applied |
| Production controls | Worker submission opt-in on, D1 closed, cutoff verified, resubmissions and latest finalized selection enabled |
| Production inventory | Four active competition identities, one isolated test identity and one organizer. Ready competition release unchanged. Zero official receipts and zero preliminary jobs at verification. |
| Public checks | Login, team and organizer pages return 200 with browser security headers. Signed-out protected APIs return 401. Authenticated owner production acceptance pending. |

Workers Paid is active for this account. Both Workers use Standard and have no explicit CPU override. The default HTTP CPU allowance is 30 seconds, isolate memory 128 MB. This does not lift the zone-dependent HTTP body cap or application limits. Keep the direct R2 stream and native SHA-256 verification, the bounded 8 MiB fallback, the 256 KiB server JSON syntax threshold, the limited ZIP metadata checks and the private local Python runner. Do not parse full human-readable archives or run scoring in the Worker. The app permits two parallel uploads per team and four across the Worker upload lease pool, has a 60-second body transfer timeout, 16 MiB batch and 64 MiB team caps. Earlier receipt history counts toward quota. Authentication throttles and runner lease limits reduce misuse. Restart the runner if its session expires.

Staging Paid rehearsal finalized four near-limit predictions in 5.275 seconds and mixed tasks in 3.164 seconds. A failed replacement preserved its predecessor and a later success selected the replacement. Nine files totaling 44,674,114 bytes exported in 11.476 seconds with verified hashes and metadata. Redacted tail captured 58 events with 6.5 ms median and 12 ms maximum CPU, five observed PUTs at 7–12 ms and zero runtime terminations in the sample. Synthetic validation split jobs confirmed detection, tracking, all-window prediction and omitted-window prediction. The first hosted attempt detected a wrong split in the synthetic manifest. The corrected fixture passed. Staging closed after the rehearsal. Prior boundary, expiration and interrupted-transfer cases were exercised by the retained local regression suites. No production write rehearsal was performed with real accounts.

Passed lint, typecheck, 24 unit tests, 18 public and 13 demo browser tests, seven portal integration checks, dataset regression, four Python test groups, portal build and production dry run. The runner's evaluator is pinned to 74c5313e. Confirm the authorized actual validation and test reference paths on the owner machine before using either. Local synthetic checks did not use evaluation data.

Estimated competition-only Worker usage is well below the Paid inclusion of ten million requests and 30 million CPU milliseconds per month. As a planning bound, 10,000 requests at 70 ms average would use 700,000 CPU milliseconds. Four teams at 64 MiB each account for up to 256 MiB of portal-tracked submission bytes before separate samples, datasets and other account activity. Expect the $5/month Workers subscription plus any separately metered account-wide R2, D1 and observation usage. See [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).

## Temporary production acceptance account

The `team-review` login uses the same competition-team access and upload controls as the four official teams. Migration `0012_review_scoring_exclusion.sql` excludes its receipts from the scoring selection view and rejects organizer bundle creation if any review receipt is included. This holds even with the test-export option enabled and after account deactivation. Review receipts can still be inspected individually for acceptance testing. Use the selected official receipts and standard organizer bundle for judging.

During organizer-controlled acceptance, use synthetic fixtures for uploads. Locate the `team-review` login in **Account management** and choose **Deactivate** when testing is complete. This revokes that account's sessions and preserves the receipts and scoring exclusion. The deployment uses the existing Worker and adds only a database migration.
