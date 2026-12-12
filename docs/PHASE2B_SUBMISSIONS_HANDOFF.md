# Phase 2B.4 submission handoff

The authenticated local portal persists submissions in D1 and private R2. A team selects files for one task, uploads each file, then explicitly finalizes the batch to receive a receipt. The same account can reopen the portal and recover its drafts and finalized history after a restart. Organizers can retrieve files from finalized batches. Use independently invented synthetic data in this environment.

## Run locally

Use Node 22. Stop the local Worker before applying migrations. Existing workspaces keep their accounts, profiles, and photographs.

```sh
nvm use
npm ci
npm run auth:setup
npm run auth:migrate
```

For an empty local database, follow [synthetic account provisioning](PHASE2B_AUTH_HANDOFF.md#local-setup). In separate terminals, start `npm run auth:worker` and `npm run auth:frontend`. Sign in through [the local portal](http://127.0.0.1:3000/login), change the first-use password, and open **Submissions**. Choose files for Detection, Tracking, or Prediction, select **Upload selected files**, then select **Finalize batch** once all files show as uploaded.

Retry individual files without transferring the successful files again. After a refresh, pick the same name and size for an unfinished upload, or remove that entry and add a replacement. Drafts survive reloads until expiration. Discarding a draft retires all its files. Received batches remain in **Submission history** with copyable receipt IDs and private file links.

The organizer **Submissions** page defaults to competition teams. Select **Noncompetitive test team** to inspect that team's receipts separately. In account management, **Reset test profile** clears the test team's profile, drafts, and received submissions through the same authorized operation. Its finalized files are retired and removed from R2 by local cleanup. Competition records and objects are outside the reset.

## Configuration

Migration `backend/migrations/0003_submissions.sql` adds a singleton `submission_settings` row, task and format rules, and the submission tables. Configuration lives in local D1. To make local policy changes while the Worker is stopped, run `npx wrangler d1 execute DB --config backend/wrangler.jsonc --local --persist-to .wrangler/state --command '<SQL>'` with a statement such as `UPDATE submission_settings SET enabled = 0 WHERE id = 1;`. Inspect the rows before updating them. Reopen the submission page or use **Refresh availability** after changing policy. The server checks availability on each relevant write.

| Setting | Initial local policy |
| --- | --- |
| `submission_settings.enabled`, `submission_task_policy.enabled` | All three tasks enabled |
| `opens_at`, `closes_at` | Unset. When configured, use UTC ISO timestamps with milliseconds and `Z`. The opening is inclusive and the closing is exclusive. The frontend displays HST. |
| `allow_resubmissions` | Multiple immutable received attempts per team and task. Keep one open draft per task. Turning this off prevents creation of new drafts for a task with a received attempt. |
| `submission_task_policy.min_files`, `max_files` | One file per task after migration 0007. Configurable from 1 to 20. |
| `submission_task_format` | Detection and Tracking use ZIP. Prediction uses JSON. See the [current upload contract](PHASE2B_SUBMISSION_CONTRACT_HANDOFF.md). |
| `max_file_bytes`, `max_batch_bytes`, `max_team_bytes` | 4 MiB per file, 16 MiB per batch, and 64 MiB per team. File size can be configured up to 8 MiB in this implementation. |
| `parallel_uploads` | Two active transfers per team, configurable from one to four. Four active transfers across the local Worker database. |
| `draft_ttl_seconds` | 86,400 seconds from creation. |

These are provisional local technical settings. Outstanding reservations, received files, and retired objects awaiting cleanup count toward the team allowance. Filenames are normalized to NFC and compared case-insensitively within a draft. The filename policy accepts letters, numbers, spaces, periods, underscores, hyphens, and parentheses, with a letter or number first. The Worker rejects path separators, control characters, empty files, and unexpected media types. It counts actual bytes and checks them against the reserved size. The Worker generates every storage key from server-side IDs.

Upload admission requires an open window, a current session, a nonexpired draft, and an available upload slot. A file admitted before the window closes can finish after closure if its session, draft, and transfer lease are still valid. Finalization independently requires the window to be open when D1 commits the receipt. An already issued receipt can be read again after closure. The application retains prior received attempts. Selection for scoring awaits organizer policy.

## API

Team APIs derive ownership from the authenticated session. Both roles must complete the initial password change. Mutations require the configured browser Origin. Responses use `Cache-Control: no-store` and errors use the existing `{error:{code,message}}` envelope. Submission routes are available only in the local Worker mode.

| Method and path | Request and result |
| --- | --- |
| `POST /api/submissions` | Accepts `{task,files:[{filename,byteLength,mediaType}]}`. Reserves all entries together and returns `{batch}` with status 201. |
| `GET /api/submissions` | Own active drafts, current policy, and received history. Returns `{policy,drafts,submissions,next}`. Pass `?before=<next>` for another page of receipts. |
| `GET /api/submissions/:id` | Own draft or received batch and its file statuses. |
| `POST /api/submissions/:id/files` | Accepts `{files:[{filename,byteLength,mediaType}]}` to add entries to a draft. |
| `PUT /api/submissions/:id/files/:fileId` | Raw bytes with `Content-Type: application/json`. Returns `{batch}`. Repeating a successful transfer keeps the existing object. |
| `DELETE /api/submissions/:id/files/:fileId` | Removes a draft file and returns `{batch}`. |
| `POST /api/submissions/:id/finalize` | Verifies the current file set and returns `{submission}`. A successful retry returns the same receipt. |
| `GET /api/submissions/:id/receipt` | Returns `{receipt}` for a received batch. |
| `GET /api/submissions/:id/files/:fileId` | Downloads an authorized received file as a private attachment. |
| `DELETE /api/submissions/:id` | Abandons a draft. |
| `GET /api/admin/submissions` | Organizer-only received history. Supports `before` and `eligibility=competition\|test`. Defaults to competition. |
| `GET /api/admin/submissions/:id`, `/:id/receipt`, `/:id/files/:fileId` | Organizer-only received batch, receipt, and private attachment retrieval. |

The receipt snapshots the team's display name and eligibility. It includes the task, UTC finalization time, file count, byte total, unique receipt ID, and received status. A completed transfer reports **ZIP headers checked**, **JSON syntax checked** or **JSON syntax pending**. The receipt reports official validation as **pending** and evaluation as **not started**. Those states remain separate.

## Storage and recovery

The `SUBMISSIONS` binding points to a separate simulated private bucket named `cdc2026-submissions-local`. D1 and both R2 buckets persist under ignored `.wrangler/state/`. Each transfer reserves a short D1 lease before reading the request body. Its key contains the stable team, task, batch, and file IDs followed by a unique attempt ID. The original filename is stored in D1 and preserved in R2 metadata. The Worker keeps R2 keys and credentials on the server.

The Worker reads individual bodies and buffers JSON files up to 256 KiB for strict UTF-8 JSON syntax checks. ZIP archives and larger JSON files stream through a Workers fixed-length stream into R2 and defer syntax checking. Both paths compute SHA-256. Small JSON uploads supply the checksum to R2 for verification. Streamed uploads record the Worker-computed hash and R2's returned ETag and length. The Worker verifies each retained object by ETag and size before finalization. The receipt commit compares the current D1 batch revision so concurrent changes cannot silently change the file set. Concurrent finalize requests converge on one receipt.

If a transfer fails before D1 links it, the draft file remains pending and can be retried under a new key. The Worker checks for an existing reference before retiring an attempt after a D1 error. A known unreferenced write is eligible for immediate cleanup. An uncertain write stays in the cleanup records until ten minutes after its two-minute lease expires. Upload body reads have a 60-second timeout. A transfer interrupted by a Worker restart can require waiting for its lease before retrying the same file. The existing received file remains unchanged if a retry comes after a successful commit.

An attempt belongs to the cleanup set only after it is retired and has no file reference. Removing a draft file, abandoning or expiring a draft, and resetting the noncompetitive test team retire objects through D1 updates. Later local mutations for the team retry queued deletes. To reconcile a workspace with stale objects and no team traffic:

1. Stop both local servers and back up `.wrangler/state/` before maintenance.
2. Mark past-deadline draft rows as abandoned and expired writing attempts as retired. Use the stored draft expiration and lease timestamps. Keep the existing deletion timestamp for writing attempts.
3. Inspect the eligible cleanup records with the query below. If a referenced object is missing, preserve its record and investigate. Received references and their receipts remain intact.
4. For each verified unreferenced key, run `npx wrangler r2 object delete "cdc2026-submissions-local/<key>" --config backend/wrangler.jsonc --local --persist-to .wrangler/state`. Follow successful deletion by removing that retired attempt row with its exact ID and a repeated no-reference check. Resume both servers after maintenance.

```sql
SELECT a.id, a.object_key
FROM submission_attempt a
WHERE a.status = 'retired'
  AND a.delete_after <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  AND NOT EXISTS (SELECT 1 FROM submission_file f WHERE f.attempt_id = a.id);
```

Keep cleanup scoped to the private submissions bucket. Avoid a blanket bucket lifecycle expiration. The reset retains D1 tombstones for the private local audit and cleanup records. A future production reconciliation job should sweep expired leases and drafts, verify the relationship between D1 and R2, and alert on missing finalized objects.

## Runtime and production blockers

- Workers use up to 128 MB of memory per isolate. Incoming body limits are set by the Cloudflare zone plan, including 100 MB on Free and Pro. The application uses a much smaller per-file limit and a capped concurrency budget. R2 supports single PUTs below 5 GiB and multipart for larger objects. If the official package audit finds files above the tested limits, reassess Worker and proxy overhead and plan a narrowly scoped multipart or direct-upload flow with server verification and finalization. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [R2 upload options](https://developers.cloudflare.com/r2/objects/upload-objects/) · [R2 limits](https://developers.cloudflare.com/r2/platform/limits/) · [R2 binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/r2/)
- D1 batches commit related SQL statements together. R2 writes and deletions are separate operations. The cleanup ledger and receipt revision checks cover these boundaries locally. Test real Cloudflare CPU, throughput, memory, and failure recovery before enabling submissions. [D1 batch API](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)
- Obtain production Cloudflare authorization and provision private resources when approved. Confirm official task packaging, submission windows, limits, resubmission selection, retention, and recovery policies. Evaluation input must explicitly scope to received competition batches. The test team is noncompetitive. Official schema validation and evaluation integration remain future work.

## Verification

Baseline authentication and profile handoffs were reviewed against current main. Existing lint, type-check, authentication/profile integration, public and demo suites, and the prefixed static export passed before implementation after preserving conflicting iCloud copies outside the repo. The type-check initially failed because a copied generated Next.js declaration was included a second time. A copied SQL migration would also have been picked up by Wrangler. Baseline recovery only moved the sync copies.

Phase verification passed lint, type-check, the local Worker/D1/R2 integration suite and its Chromium flow, 16 unit tests, 18 public Chromium tests, 13 demo Chromium tests, and production builds in public, demo, and backend modes. The prefixed static export passed its page and API checks. Migration `0003_submissions.sql` was applied to the existing local D1 state, and the regular Worker returned a healthy response and required authentication for submission history.

Run the full checks from the repo root.

```sh
npm run lint
npm run typecheck
npm run test:auth
npm test
CDC_APP_MODE=backend npm run build
CDC_APP_MODE=backend CDC_BASE_PATH=/cdc2026-competition npm run build:static
CDC_BASE_PATH=/cdc2026-competition npm run test:static
```

The integration test creates its own local D1/R2 state and uses generated synthetic files and accounts. It exercises the existing auth and profile workflows, submission policies, bounded and streamed transfers, partial failure and retry, concurrent admission, mid-transfer closure and session expiry, R2 and D1 failure recovery, receipt idempotency, access control, test-reset isolation, and persistence after restart. Chromium covers the same-origin portal flow, including failed-file retry, receipt copy and history, and organizer download. The public export check probes submission and organizer endpoints and scans the artifact for active submission code.
