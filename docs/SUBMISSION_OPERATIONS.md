# Submission collection and preliminary verification

Finalization closes Thursday, December 17, 2026 at **9 PM HST** (2026-12-18T07:00:00.000Z). The database must issue the receipt strictly before cutoff. Starting or completing a transfer does not reserve a receipt. See [readiness evidence](PHASE36C_READINESS.md).

## Run preliminary checks on the authorized Mac

Use a private terminal in the portal checkout with Node 22.19 and installed dependencies. Keep the Phase 2C.1 adapter in its trusted sibling directory. It and the locally installed evaluator are separate prerequisites outside this repository. For a new installation use that adapter's README and setup.sh. The tested upstream pin is 74c5313e74dd815f765bcb3a7cd13ee724938db5. Do not point these variables at participant-supplied code. Use an unprivileged account, private non-synced scratch space, a trusted read-only reference package and an OS-level memory limit for untrusted inputs.

```sh
umask 077
export CDC_BRIDGE="$(cd ../cdc2026-offline-evaluation && pwd)"
export CDC_PYTHON="$HOME/.cdc2026-evaluator-74c5313e/venv/bin/python"
export CDC_SOURCE="$HOME/.cdc2026-evaluator-74c5313e/source"
"$CDC_PYTHON" -I -B tests/format_checks.py -v
```

The tests build their own synthetic reference. For actual prediction verification ask Lukas for the approved local reference manifest and split. The participant ZIP alone is insufficient. Keep those settings private and fixed throughout each review session. With no reference settings the runner can still check tracking and detection. For prediction enter these values privately.

```sh
printf 'Absolute local package directory? '
IFS= read -r CDC_DATASET
printf 'Approved split? '
IFS= read -r CDC_SPLIT
CDC_STRIDE=1
export CDC_DATASET CDC_SPLIT CDC_STRIDE
```

Choose the correct portal. The staging URL is for invented data only. For authorized real use after production deployment set ORIGIN to https://cdc2026-portal.cirp-lab.workers.dev and ORGANIZER to your individual login identifier.

```sh
ORIGIN=https://cdc2026-portal-staging.cirp-lab.workers.dev
ORGANIZER=demo-organizer
npm run format:runner -- "$ORIGIN" "$ORGANIZER"
```

Enter the key at the hidden prompt. No key belongs in a command line, environment variable, shared log or chat. For local development supply the numeric loopback Worker origin and append the numeric loopback frontend origin as a third argument. The runner signs in separately, polls every five seconds, runs one job at a time and signs out after 25 minutes or Ctrl-C. Restart after a connection failure or timeout. Interrupted claims can be reclaimed after five minutes. No inbound listener or new Worker secret is needed.

1. On the same portal sign in as the same organizer. Choose **Submissions → Preliminary format checks**. Pick the task, attach one sample up to 8 MiB and select **Check sample**. No participant login or official receipt is needed.
2. Pending and processing update automatically while the panel is visible. After a long delay start the runner and click **Refresh checks**. A queued unavailable job can still be claimed. For a completed unavailable job, fix the environment and submit another copy. The list shows your latest 50 checks.
3. Review the result against the sample hash. Detection expects 340 files at `<chunk_id>/<image_stem>.json` with counts 75, 72, 43, 46, 31 and 73. Tracking expects six files at `<chunk_id>.json` with `image`, integer `track_id` and `bbox`. Boxes require finite x, y, width and height. With the authorized reference manifest, the runner also checks the archive filename inventory against that split. Structural checks cannot verify pixel bounds or scores.
4. Prediction uses the pinned prediction_format.py through Phase 2C.1 verify mode. No scorer is invoked. An unavailable result is inconclusive. Original bytes persist in the private preliminary prefix. Normalized output is temporary. The portal receives only a fixed diagnostic code. File names are visible to the submitting organizer, so avoid identifying or confidential names.
5. Test real samples personally only after sample storage is authorized. Close coding agents, screen sharing and recording before selecting any actual file. Never select a dataset, annotation package or answer file for upload. Keep the reference path exclusively on the operator machine. Confirm the approved split, stride and package version privately with each review. Keep actual submissions and exported bundles outside Git and synced directories.

The submission extractor limits archives to 10,000 entries, 32 MiB per member, 128 MiB expanded and a 200-fold compression ratio. It checks paths, special entries, collisions, CRCs and DEFLATE boundaries before accepting extracted content. Each child gets a restricted environment, no portal key, CPU/file limits and a wall timeout. The runner needs portal connectivity. Process limits alone do not provide a network sandbox. Use a restricted host or VM to isolate untrusted data and apply a hard memory ceiling on macOS.

## Collect and retrieve

Teams open **Submissions**, check availability, acknowledge, select the correct task, upload and then **Finalize batch**. Wait for the receipt in history. Retry interrupted transfers or reselect the original matching name and size after a refresh. A draft is not received. Closing collection blocks finalization even for a completed upload.

One file per task. Detection and tracking use separate ZIPs. Prediction uses JSON. The Worker checks ZIP framing without extracting or scoring. It parses JSON through 256 KiB, then checks the first token of larger originals. Each upload has a bounded buffer and R2 verifies its SHA-256. The browser additionally parses larger JSON. A direct API upload of large malformed JSON can have pending syntax. Receipts attest to storage only.

In organizer **Submissions** inspect finalized batches and download individual originals. Select up to 25 receipts across filters, leave test receipts excluded, then **Prepare export**. Use the same organizer and origin as the browser. Choose an existing owner-only output parent outside any checkout and sync location.

```sh
printf 'Private export parent? '
IFS= read -r OUTPUT
printf 'Export ID? '
IFS= read -r EXPORT
npm run organizer:export -- --origin "$ORIGIN" --organizer "$ORGANIZER" --export-id "$EXPORT" --out "$OUTPUT"
```

The utility checks response names, lengths and SHA-256, then publishes the local bundle atomically. Confirm the manifest receipt IDs against the intended selection and refresh export status. Repeat for additional selections. Failed transfers can be retried with the same ID. If the bundle already exists, inspect it before retrying into a fresh parent. Preserve the unsigned manifest with the trusted export. The Phase 2C.1 offline adapter consumes this bundle. The export contains only the selected receipt IDs. If latest selection is enabled, match each team and task to the displayed current receipt after closure. No scoring is performed.

## Synthetic runner practice

For a new practice session on staging, after setting CDC_BRIDGE, CDC_PYTHON and CDC_SOURCE above, use the Phase 2C.1 invented 20-frame package. This command writes a local synthetic reference only. The empty list is a minimal formatter smoke test. Upload only prediction.json.

```sh
practice=$(mktemp -d /private/tmp/cdc-practice.XXXXXXXX)
export CDC_DATASET="$practice/reference" CDC_SPLIT=test CDC_STRIDE=1
"$CDC_PYTHON" -I -B -c 'import os,sys,pathlib; sys.path.insert(0,os.environ["CDC_BRIDGE"]); import test_bridge; test_bridge.synthetic_dataset(pathlib.Path(os.environ["CDC_DATASET"]))'
printf '[]' > "$practice/prediction.json"
printf '%s\n' "$practice/prediction.json"
```

Run the staging runner command above. Expect a pass, then submit malformed JSON and confirm failure. Close this terminal before an actual review so that no synthetic settings carry over. Staging is always synthetic. Keep the browser account and the one runner signed in for the session. Repeated CLI starts count toward eight sign-in attempts per identifier per ten minutes.

## Production activation checklist

1. Confirm the production authorization and private sample storage policy. Confirm the permitted sample scope and retention, including R2 originals, D1 metadata and operator copies. This release does not automatically delete samples. Confirm task formats with Lukas, prediction reference settings, expected sizes, opening time and resubmission rules. The finalization deadline is fixed above.
2. Follow the private operating manual using the tested source revision. Archive the approved commit into a fresh temporary directory outside sync, install dependencies, run lint, typecheck, unit, authentication, dataset and Python tests, build the portal and verify the asset inventory. Keep all credentials, research data, private adapter files and CLI exports outside the build.
3. Reconfirm the account, deployed version and rollback target. Preserve AUTH_SECRET, exact production origin, private SUBMISSIONS and PHOTOS bindings and separate DATASETS binding. Verify D1 is production and enabled=0. Check public bucket URLs and domains remain disabled. Record a D1 recovery point. No billing or photo changes are needed.
4. Set cfg to the reviewed private Worker configuration in the temporary build. Check pending migrations and a deployment dry run. Expect only 0009_format_checks.sql and 0010_receipt_selection.sql against the eight-migration baseline. With authorization apply both once, initialize the closed policy, verify the returned row, then deploy the portal with SUBMISSION_ACCESS absent. Collection remains locked. These add the preliminary queue, index, default-off selection flag and receipt view.

```sh
cfg=backend/wrangler.portal-production.json
npx wrangler d1 migrations list DB --config "$cfg" --remote
npx wrangler deploy --config "$cfg" --dry-run
# Only for an authorized production rollout
npx wrangler d1 migrations apply DB --config "$cfg" --remote
npx wrangler d1 execute DB --config "$cfg" --remote --command "UPDATE submission_settings SET enabled=0, closes_at='2026-12-18T07:00:00.000Z', max_file_bytes=8388608, allow_resubmissions=0, select_latest=0, revision='$(uuidgen | tr '[:upper:]' '[:lower:]')' WHERE id=1 AND enabled=0 AND opens_at IS NULL AND max_batch_bytes>=8388608 RETURNING enabled,opens_at,closes_at,max_file_bytes,allow_resubmissions,select_latest"
# Stop unless exactly one row matches the intended values.
npx wrangler deploy --config "$cfg"
```

5. Confirm production authentication, existing dataset availability and closed submissions without changing any release or credentials. Test the preliminary panel with an invented sample. Check that sample activity does not affect the receipt list. Review the dashboard with the owner.
6. Before collection, check the 8 MiB limit. Resubmissions are confirmed. Set allow_resubmissions=1 while enabled=0 as part of authorized activation. Set select_latest=1 only after the organizers confirm latest finalized per task is the official selection rule. Both updates use a fresh revision. The existing submission_settings row id=1 holds allow_resubmissions (0 or 1), max_file_bytes (up to 8388608), max_batch_bytes, max_team_bytes, parallel_uploads, draft_ttl_seconds and opens_at (null or canonical UTC with milliseconds). Apply only approved values while closed, reread the row and check existing drafts. Warn teams if a policy change affects finalization. The Worker and D1 both enforce limits.
7. With separate authorization, keep D1 enabled=0 and add the string SUBMISSION_ACCESS set to enabled under vars in the reviewed production configuration. Dry-run and deploy that configuration. Keep the variable in future reviewed configurations while collection or export is needed. The standard configuration generator omits this opt-in. Recheck closed state, then use **Organizer dashboard → Submission availability → Edit availability** to select tasks and enter the approved finalization deadline in Hawaii time. Verify the saved UTC value. Enable collection only when authorized, using **Apply availability change**. Confirm availability with a team without collecting a participant key.
8. Check receipt integrity, private retrieval and a complete export. Watch Worker errors, timeouts, queue state, quota and storage. To close normally disable collection in the dashboard. Existing originals and exports remain available with the Worker opt-in. Confirm a new submission and finalization are blocked. For emergency closure use the authorized D1 command below and verify enabled=0. Restarting a receipt export does not reopen collection.

```sh
npx wrangler d1 execute DB --config "$cfg" --remote --command "UPDATE submission_settings SET enabled=0, revision='$(uuidgen | tr '[:upper:]' '[:lower:]')' WHERE id=1"
npx wrangler d1 execute DB --config "$cfg" --remote --command "SELECT enabled,opens_at,closes_at,allow_resubmissions,select_latest,max_file_bytes FROM submission_settings WHERE id=1"
```

9. For rollback, close first. Restore the last verified Worker and static portal assets with the original bindings, keep all receipts, D1 tables and R2 objects, and recheck authentication and released dataset access. Avoid wholesale D1 restoration over newer receipts or participant updates. The previous Worker locks export access. Reconcile before reopening.


## Prepare evaluator directories from verified exports

After verifying checksums, keep original ZIPs read-only and extract each selected detection or tracking original to its own new output directory outside sync. Use the same extractor as preliminary verification.

```sh
umask 077
scratch=$(mktemp -d /private/tmp/cdc-evaluator.XXXXXXXX)
"$CDC_PYTHON" -I -B scripts/safe_submission_zip.py detection "$DETECTION_ZIP" "$scratch/detection"
"$CDC_PYTHON" -I -B scripts/safe_submission_zip.py tracking "$TRACKING_ZIP" "$scratch/tracking"
```

Set DETECTION_ZIP and TRACKING_ZIP privately to the verified export paths. Pass the resulting folders to the authorized evaluation procedure only when official evaluation is approved. Keep prediction JSON intact. The extractor ignores recognized desktop metadata and removes one unambiguous enclosing folder. It preserves JSON bytes and names, rejects unsafe entries and enforces expansion limits. Discard the scratch directory if extraction fails.

## Emergency submission operations

- Interrupted transfer or response loss. Refresh history before retrying. If no receipt appears, reopen the existing draft, reselect the same source file, retry upload and finalize. Preserve the prior receipt. Send the organizer the task, error and timestamp without an access key.
- Suspension. Turn off collection under **Organizer dashboard → Submission availability**. If the dashboard is unavailable, use the D1 closure command above. Verify new drafts and finalization are blocked. With the Worker opt-in still enabled, use the export tool to retrieve finalized receipts.
- Worker rollback. With collection disabled, restore the recorded known-good Worker version and asset bundle. Leave the additive migration, D1 rows and R2 originals intact. Older deployments may hide export controls. Recover by deploying a known-good version that supports exports with D1 closed. A database Time Travel restore can discard later receipts and is a separate incident decision.
- Uploads above 8 MiB. Obtain the actual serialized size and confirm the submission is legitimate. Raise the D1 constraint, upload/download, sample, and extractor caps together with a reviewed migration and repeat the staging tests. Workers billing alone does not change the portal cap.
- Emergency private collection. Obtain organizer approval for the alternate channel and cutoff policy. Provide only the affected teams a private, access-controlled upload location. Record team, task, server receipt time, original filename, byte count and SHA-256 privately. Confirm receipt to the team, preserve all originals and reconcile with existing portal history. Keep alternate receipts separate until the committee decides how to apply its selection policy.
