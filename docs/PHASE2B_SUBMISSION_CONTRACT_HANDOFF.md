# Phase 2B.9 submission contract

**Local implementation verified with synthetic data. Real collection stays closed.** No remote migration, deployment, account change or billing change was made. Dataset approval remains independent, with the competition release scheduled for December 15, 2026 at 10 AM HST (20:00 UTC).

## Authenticated portal

| Task | Current default per batch | Intended contents |
| --- | --- | --- |
| Fish detection | One ZIP | One JSON file per image |
| Fish tracking | One ZIP | One JSON file per chunk |
| Motion prediction | One JSON | Prediction submission |

These are proposed transport rules. Each task has its own picker, drop checks and packaging guidance. Verify the filename and size, select **Upload selected files**, and watch the progress indicator. Retry a failed transfer, or reselect the same name and size after a reload. Use **Finalize batch** to record a receipt. A repeated finalization returns the same receipt. **Submission history** retains the receipt, original attachments and separate processing states. Public preview and the separate in-memory demo are unchanged.

| Stage | Meaning |
| --- | --- |
| Transfer | Uploaded bytes have passed basic transport checks. A draft can still be discarded. |
| Receipt | `received` records a finalized batch, with the team name, task, eligibility, time, count, size and unique receipt ID. |
| Format validation | `not_checked` before receipt, then `pending`. The model also supports `passed` and `failed` for an eventual private validation result. |
| Evaluation | `not_evaluated` at receipt. `pending`, `completed` and `failed` are independent states. |

No evaluator runs here. Official validation belongs in the private offline environment. The participant interface displays no scores, evaluator diagnostics or private storage paths.

## Upgrade and configuration

Stop the local Worker, use the project's Node version and run `npm run auth:migrate` against the existing local state. See [local setup](PHASE2B_SUBMISSIONS_HANDOFF.md#run-locally) for a new environment. Migration `0007_submission_formats.sql` adds ZIP and a task-to-extension mapping and sets all three file counts to one. It leaves stored files, attempts, receipts, accounts, collection switches, byte quotas and dataset records intact. Review any custom task counts before applying it.

Inspect local D1 with the Worker stopped.

```sh
npx wrangler d1 execute DB --config backend/wrangler.jsonc --local --persist-to .wrangler/state --command "SELECT task, min_files, max_files, extension, media_type FROM submission_task_policy LEFT JOIN submission_allowed_format USING (task) ORDER BY task"
```

- Configure allowed pairs in `submission_task_format`. The view exposes only the implemented ZIP and JSON MIME pairs. A task without a supported pair is unavailable. Configure `submission_task_policy.min_files` and `max_files` between 1 and 20. The dashboard shows the effective rules. Refresh availability after changes.
- Configure quotas in `submission_settings`. For example, in an isolated local rehearsal only, use the same command with `UPDATE submission_settings SET max_file_bytes = 8388608 WHERE id = 1` to exercise 8 MiB. Restore the previous value afterward.
- Review policy changes while collection is closed. A draft with obsolete packaging needs replacement files or a fresh draft. Previously received files remain readable even if current limits are lower. Use the task mapping and counts to revert policy while keeping migration 0007 and the matching Worker together.
- Before any authorized hosted rollout, check migration history, keep collection closed, and deploy the matching Worker and portal assets together. The Phase 2B.6 staging baseline needs both 0006 and 0007. The earlier Worker reads a global format list. Avoid serving it with collection open against the new schema. The production route guard remains in force even when local D1 defaults enable fixture uploads.

## Storage and checks

The Worker authenticates the actor, checks team ownership, origin, submission window, manifest, extension, MIME type, count and quotas, and reserves an upload attempt. A PUT must match the declared positive size. Transfers admitted before closure can finish. Finalization checks the window again, including the current task policy, batch revision and stored object sizes and ETags.

Original bytes live in private R2 under server-generated team, task, batch, file and attempt keys. D1 stores identifiers, original filename, size, MIME type, timestamps, SHA-256 and R2 references. Downloads verify size and hash. Failed writes use the existing retirement and retry path.

- ZIP streams through a fixed-length writer. The Worker checks the local header, nonempty central directory, end record, basic bounds and first directory signature. The post-write check uses an ETag-conditioned read of at most 65,557 bytes and, if necessary, another 46 bytes. A failed check prevents attachment to the draft. The API reports `zip_signature_checked` for stored ZIPs using their media type and stored state. The original D1 transport column retains its compatible `syntax_pending` value.
- Use ordinary single-disk ZIP files. ZIP64, split and self-extracting archives are outside the supported contract. Headers cannot prove that every entry is readable or safe. The Worker never extracts files or checks internal names, payload CRCs, JSON contents, counts or directory layout. Treat all archives as untrusted. Offline processing needs path, link, duplicate, entry-count and expanded-size checks before extraction.
- JSON up to 256 KiB receives strict UTF-8 decoding and syntax parsing. Larger JSON streams with only a plausible first-token check after whitespace. Full syntax remains pending for those files. No task schema checks run.

## Provisional capacity

| Constraint | Current implementation |
| --- | --- |
| Single file | Default 4 MiB (4,194,304 bytes). D1 ceiling 8 MiB (8,388,608 bytes). Both sizes passed local ZIP upload and verified export. |
| Storage reservations | 16 MiB per batch and 64 MiB per team by default. Prior attempts consume space. |
| Transfer | Single PUT, 60-second Worker transfer timer, 70-second browser timeout. Two concurrent uploads per team by default, four across the database. Drafts expire after 24 hours by default. |

[Workers limits](https://developers.cloudflare.com/workers/platform/limits/) specify 100,000 requests per day and 10 ms CPU per HTTP request on Free, with 128 MB shared per isolate. The Free and Pro zone request-body limit is 100 MB. [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) include 500 MB per Free database and 50 queries per Worker invocation. [R2 limits](https://developers.cloudflare.com/r2/platform/limits/) allow just under 5 GiB per single-part upload and about 4.995 TiB with multipart. The portal's smaller limits apply first.

Expected sizes remain unknown. Local success establishes the application boundaries. Hosted CPU and transfer reliability still require an authorized synthetic rehearsal at realistic sizes and concurrency. Above 8 MiB, migrate the D1 size constraint without losing records, review batch and team quotas, measure hashing cost, proxy limits and timeouts, and retest transfer, retrieval and export. For unreliable long transfers or bodies beyond the ingress cap, plan resumable multipart or scoped direct uploads with server authorization, private keys, quota reservations, integrity verification and cleanup of incomplete uploads. No paid upgrade is established as necessary.

## Organizer retrieval

Under **Submissions**, select **Show files** on a received batch and download the original attachment. Only JSON up to 64 KiB supports escaped text preview. For an offline bundle, select explicit receipts and use **Prepare export**. Competition scope excludes the isolated test account by default. No attempt is automatically designated for scoring.

For the local portal, run the following with an existing or newly created private directory outside Git. Replace `EXPORT_ID` with the prepared ID and enter credentials privately at the prompt. The CLI accepts numeric loopback origins only.

```sh
mkdir -p -m 700 "$HOME/cdc2026-exports"
npm run organizer:export -- --export-id EXPORT_ID --out "$HOME/cdc2026-exports"
```

The verified bundle contains `manifest.json` and files under `<teamId>/<task>/<batchId>/<originalFilename>`. The manifest includes receipt and file IDs, original names, task, timestamps, byte counts and SHA-256. Internal ZIP paths remain intact in the original archive. See [organizer operations](PHASE2B_ORGANIZER_HANDOFF.md) for recovery and explicit test exports.

## Verification and decisions

Local verification used isolated Wrangler D1 and R2, synthetic identities and generated files. Run the two integration suites sequentially in a Git checkout because they start the same Next.js app and test export paths outside Git.

- `npm run test:auth` passed all six tests including authentication, production locks, browser ZIP retry, prediction preview, server rejection of unsupported, empty, damaged and oversized inputs, stale drafts, duplicate finalization, receipts after restart, historical multi-JSON records, cross-team rejection and isolated reset. A single three-task export matched all originals byte for byte with correct SHA-256 and stable IDs.
- `npm run test:dataset` passed private approval, timed availability, streaming and four-team recovery. A separate check used a Python-generated compressed ZIP with 1,400 synthetic entries and verified two bounded reads against an in-memory range adapter.
- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build:portal` passed. Public static build and verification used `CDC_BASE_PATH=/cdc2026-competition`.

**Before enabling real collection**, confirm packaging and file counts, internal layout and names, expected archive sizes and entry counts, approved resource limits, collection window, retention and resubmission selection. Obtain deployment approval and rehearse hosted transfers on Workers Free. Coordinate official validation and scoring separately with Lukas.
