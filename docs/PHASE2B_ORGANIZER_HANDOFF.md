# Phase 2B.5 organizer handoff

Organizer management runs against local Wrangler D1 and private R2 with independently generated synthetic accounts and files. An organizer can inspect team activity, change collection availability, retrieve original files, and prepare explicit selections for offline export. The Pages artifact remains a public preview.

## Start the local portal

Use Node 22 and stop the local Worker before applying migrations.

```sh
nvm use
npm ci
npm run auth:setup
npm run auth:migrate
npm run auth:provision -- phase2b-synthetic.json
```

Setup creates or reuses the ignored local secrets and database. Provisioning issues credentials for missing synthetic accounts only. Use the owner-readable credential file in `.local-auth/` to sign in as `demo-organizer`, then change the temporary password in the browser. An already provisioned workspace keeps its existing accounts and passwords. See the [authentication handoff](PHASE2B_AUTH_HANDOFF.md#local-setup) for credential recovery and the local seed policy.

Start one server per terminal from the repository root.

```sh
npm run auth:worker
```

```sh
npm run auth:frontend
```

Open [the local portal](http://127.0.0.1:3000/login). The organizer dashboard shows the four competition teams, their onboarding status, task activity, finalized counts, latest received time, and current collection availability. Test activity has its own section. **Account management** opens the same organizer profile, credential, and test reset controls.

## Inspect and retrieve submissions

1. Open **Submissions**. The table defaults to received competition batches. Narrow it by team, task, transfer status, or validation status. Select the noncompetitive scope to inspect test activity.
2. Select **Show files** on a received row to see the receipt, team and batch IDs, original filenames, sizes, timestamps, SHA-256 values, and transport and validation information.
3. Choose **Preview JSON** for files up to 64 KiB. The portal escapes the text. Select the filename to download the original bytes.
4. A missing R2 object returns a distinct missing-file error. A storage object with mismatched metadata fails retrieval. Downloading checks the R2 ETag, size, and streamed SHA-256 against D1. The utility also checks the download name, actual byte length, and SHA-256 before keeping any file.

Organizer APIs require a signed-in organizer who completed the initial password change. The team download endpoint derives ownership from the session. Downloads are private, non-cacheable attachments with server-generated URLs. The Worker keeps storage keys and credentials private. [R2 binding API](https://developers.cloudflare.com/workers/runtime-apis/bindings/r2/)

## Export selected receipts

Select the received rows to export and choose **Prepare export**. Selections can span filters and pages. Each operation accepts up to 25 explicit batches. Competition scope is the default. Including test batches requires an explicit opt-in. The selected receipts are an operational choice for offline retrieval. Whether an attempt is scored remains a later decision.

Run the utility from the repo root. It prompts for the organizer password, opens a regular local session, and closes the session on exit. The output directory must already exist outside a Git checkout.

```sh
mkdir -p "$HOME/cdc2026-exports"
npm run organizer:export -- --export-id EXPORT_ID --out "$HOME/cdc2026-exports"
```

If the organizer UI is unavailable, start the local Worker and use its existing authorization facade directly. The `--auth-origin` value must match `AUTH_ORIGIN` in the local Worker configuration.

```sh
npm run organizer:export -- --origin http://127.0.0.1:8787 --auth-origin http://127.0.0.1:3000 --list
npm run organizer:export -- --origin http://127.0.0.1:8787 --auth-origin http://127.0.0.1:3000 --list --team TEAM_ID --task detection
npm run organizer:export -- --origin http://127.0.0.1:8787 --auth-origin http://127.0.0.1:3000 --batch BATCH_ID --batch OTHER_BATCH_ID --out "$HOME/cdc2026-exports"
```

Pass one `--batch` argument for each chosen batch. Listing enumerates finalized attempts with their stable team, batch, and receipt IDs. There is no bulk “latest attempt” shortcut. Use the organizer who prepared an existing export ID. Use `--include-test` only for an explicitly requested synthetic test export.

The utility prints progress as files pass integrity checks. It builds a private staging directory, verifies every download, then publishes the whole bundle to `cdc-export-EXPORT_ID/bundle/`. Files use `TEAM_ID/TASK/BATCH_ID/ORIGINAL_FILENAME`. This layout retains batch membership and separates attempts with identical filenames. The utility rejects unsafe paths, Unicode or case-folded collisions, and any pre-existing destination. The finished bundle has a `manifest.json` completion marker with the exact receipt IDs, raw file metadata, and the UTC export completion timestamp. A prepared API manifest has `exportedAt: null`.

### Synthetic manifest example

This excerpt shows one exported JSON value containing a single byte, `0`. The UUIDs and times are illustrative.

```json
{
  "version": 1,
  "exportId": "10000000-0000-4000-8000-000000000001",
  "exportedAt": "2026-12-07T20:05:00.000Z",
  "selectedReceiptIds": ["10000000-0000-4000-8000-000000000004"],
  "batches": [
    {
      "teamId": "10000000-0000-4000-8000-000000000002",
      "teamName": "Synthetic Export Team",
      "eligibility": "competition",
      "task": "detection",
      "batchId": "10000000-0000-4000-8000-000000000003",
      "receiptId": "10000000-0000-4000-8000-000000000004",
      "finalizedAt": "2026-12-07T20:00:00.000Z",
      "fileCount": 1,
      "totalBytes": 1,
      "validationStatus": "pending",
      "evaluationStatus": "not_evaluated",
      "files": [
        {
          "fileId": "10000000-0000-4000-8000-000000000005",
          "originalFilename": "synthetic.json",
          "relativePath": "10000000-0000-4000-8000-000000000002/detection/10000000-0000-4000-8000-000000000003/synthetic.json",
          "byteLength": 1,
          "mediaType": "application/json",
          "sha256": "5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9",
          "uploadedAt": "2026-12-07T19:59:00.000Z",
          "transportStatus": "json_syntax_checked"
        }
      ]
    }
  ]
}
```

## Availability and test reset

Select **Edit availability** on the dashboard. The confirmation dialog controls the global submission switch, each task switch, and the optional finalization deadline. Enter the deadline in Hawaii time. The Worker stores UTC and checks the window when a file is admitted and again when a batch is finalized. Previously admitted uploads may finish after closure. A stale form gets a conflict and can be reloaded. The dashboard shows actual effective availability, configured resource limits, and resubmission policy. Existing opening time, file count, format, and quota settings remain configurable in D1 as documented in the [submission handoff](PHASE2B_SUBMISSIONS_HANDOFF.md#configuration).

In account management, confirm **Reset test profile** to clear the isolated test profile and submissions. D1 clears those records together and queues private object retirement. The response reports whether the R2 cleanup finished. If the portal shows pending cleanup, allow any transfer leases and photo retention period to expire, then repeat the authorized reset to retry deletion. Competition teams, receipts, objects, settings, and organizer accounts are preserved. [D1 transaction batches](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)

## API and audit

| Organizer request | Result |
| --- | --- |
| `GET /api/admin/submissions/overview` | Effective settings, team profiles' completion flags, and task activity summaries |
| `GET /api/admin/submissions` | 25 metadata rows per page, using `team`, `task`, `status`, `validation`, `eligibility`, and the returned `before` cursor |
| `GET /api/admin/submissions/:id` | Received batch detail and stable team ID |
| `GET /api/admin/submissions/:id/manifest` | Versioned metadata and relative paths for one received receipt |
| `GET /api/admin/submissions/:id/files/:fileId` | Verified original file attachment |
| `GET /api/admin/submissions/:id/files/:fileId/preview` | Verified text for small JSON files |
| `POST /api/admin/submissions/export` | Prepares the explicit `{exportId,batchIds,includeTest}` selection |
| `GET /api/admin/submissions/export/:id` | Reloads the preparing organizer's export manifest |
| `GET /api/admin/submissions/export/:id/status` | Reports preparation or the utility's last reported outcome |
| `PATCH /api/admin/submissions/export/:id` | Records the utility's `{outcome:"completed"\|"failed"}` report |
| `GET /api/admin/competition/settings` | Returns global and task switches, effective policy, and the revision |
| `PATCH /api/admin/competition/settings` | Applies the confirmed `{revision,enabled,closesAt,taskEnabled}` settings atomically |
| `POST /api/admin/test-account/reset` | Returns the reset profile and remaining private object count, or `null` when cleanup could not be verified |

Migration `0004_organizer.sql` adds settings revision checks and audit records containing actor ID, operation, target, relevant receipt IDs, timestamp, and outcome. Settings audit targets identify the changed switches or deadline field. The existing `security_event` table retains account credential reset events. Export operations are idempotent by organizer, export ID, and explicit selection. A completed outcome stays complete. The audit records the local client's reported outcome independently of any official evaluation status.

### Recover a failed export

1. Check the utility's file or service error. If the session expired, sign in again. If the portal frontend is unavailable, use the direct local Worker commands above.
2. List finalized batches and compare their receipts with the selection. If R2 is temporarily unavailable, restore service and rerun the same export ID. A failed transfer leaves the selection available for retry and publishes no completed bundle.
3. If an object is missing or differs from the stored checksum, preserve the D1 row, receipt, and audit records. Recover the original bytes from an authorized backup or request organizer review. Verify SHA-256 before reusing restored bytes. Keep a separate receipt if a team submits another batch.
4. If the utility published a bundle but could not record the outcome, keep the verified bundle and its manifest. Retry to a new outside directory if an audited rerun is needed. A hard interruption can leave a hidden temporary directory and an empty export directory. Check for the absence of `bundle/manifest.json` before removing any partial output.

## Evaluation handoff and production

Lukas owns evaluation development and validation. The export contract carries original bytes, preserved filenames, receipt metadata, and stable grouping. The browser upload flow stores filenames without collecting source filesystem directories. The bundle layout preserves team, task, and batch grouping, and any mapping to evaluator input folders waits for Lukas's technical confirmation. Earlier Phase 2B.4 receipts retain the filenames already stored when those files were uploaded.

Cloudflare storage has supervisor approval. Production still requires a provisioned account, a private R2/D1 configuration, production credentials, a verified HTTPS frontend/API origin, and deployment authorization. Confirm official task packaging, limits, opening and closing times, resubmission selection, and retention before configuring production. Official validation, scoring, and any evaluator-specific transformation are separate integration work.

## Verification

Baseline authentication, profiles, persistent submissions, and Pages checks passed before implementation. Phase 2B.5 passed lint, type-check, the isolated Worker and Chromium integration suite, 16 unit tests, 18 public Chromium tests, 13 demo Chromium tests, and the backend production build. The prefixed Pages export passed and returned 404 for organizer settings, export, and manifest routes. Migration `0004_organizer.sql` was applied to the existing local D1 state and the regular Worker passed its health and authentication boundary checks.

Run `npm run lint`, `npm run typecheck`, `npm run test:auth`, and `npm test` from the repository root. Build the local portal with `CDC_APP_MODE=backend npm run build`. To check the independent Pages artifact, run:

```sh
CDC_APP_MODE=backend CDC_BASE_PATH=/cdc2026-competition npm run build:static
CDC_BASE_PATH=/cdc2026-competition npm run test:static
```

Integration uses a fresh Wrangler state directory. The organizer tests exercise role authorization, filtering, bounded inspection, private retrieval, deadline enforcement, availability revisions, export collision rejection, a missing object during export, retry with the same selection, multi-batch export, audit outcomes, and restart persistence. The browser tests cover settings confirmation, inspection, selection, download, and the existing account flows.
