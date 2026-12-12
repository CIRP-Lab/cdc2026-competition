> Historical reference. The private Phase 3.1 competition operating manual supersedes deployment and release instructions here.

# Phase 2B.7 dataset release handoff

The local portal stages and approves a private dataset release, enforces its schedule on the server, and streams authorized downloads. The confirmed production release time is **December 15, 2026 at 10:00 AM HST** (`2026-12-15T20:00:00Z`). Set it in the approved inventory manifest. The Worker reevaluates the time on each request, so launch requires no scheduled job.

This phase used local Wrangler. The existing Phase 2B.6 staging deployment is unchanged. At that point the production storage decision, real dataset staging, and hosted download tests remained pending. See the [Phase 2B.8 activation handoff](PHASE2B_ACTIVATION_HANDOFF.md) for current evidence and the Workers Free deployment policy.

## Release and access

Migration `0006_dataset_release.sql` adds `dataset_release` and `dataset_file`. D1 stores the release identifier, audience, title, instructions, UTC timestamp, expected count, state, revision, and timestamps. Each file records its opaque ID, original name, media type, byte length, storage ETag, and SHA-256. The Worker derives keys as `datasets/<release-id>/<file-id>` in the separate private `DATASETS` bucket. The photo and submission bindings and the test-account reset cannot address these keys.

- A staged release begins as a draft. An organizer can verify and preview its inventory before release. Approval verifies the full inventory again and checks the current revision. One release per audience can be ready at a time. Approval and suspension write the actor, release ID, time, and outcome to `organizer_operation`.
- An active team with a current session and completed first-use credential change can access only its own audience. Download admission requires both a ready release and Worker UTC time at or after the scheduled instant. Team profile completion is optional for this purpose. Pending and scheduled responses omit filenames and instructions.
- The test identity uses a separate audience. Stage independently generated synthetic files only for that audience. Organizer previews leave participant availability unchanged.
- Suspension blocks new downloads. A transfer already admitted may finish, and files already saved cannot be recalled. To correct the timestamp or inventory, stage a new draft under a new ID, suspend the prior ready release, then verify and approve the replacement. Resuming a suspended release also requires verification.

The participant panel refreshes every 30 seconds and has a manual refresh button. It displays HST. Once available, it shows the staged instructions, names, sizes, and SHA-256 values. The browser owns the download and can resume or retry without buffering the file in page JavaScript.

| API | Access |
| --- | --- |
| `GET /api/dataset` | Current team's status and any released metadata for its audience |
| `GET` or `HEAD /api/dataset/files/:fileId` | Authorized file and download preflight |
| `GET /api/admin/datasets`, `GET /api/admin/datasets/:releaseId` | Organizer release list and inventory |
| `GET /api/admin/datasets/:releaseId/verify` | Organizer verification of expected count, byte length, ETag, and SHA-256 metadata |
| `GET` or `HEAD /api/admin/datasets/:releaseId/files/:fileId` | Private organizer preview |
| `PATCH /api/admin/datasets/:releaseId` | Approval or suspension with `{state, revision}` and the configured same-origin request |

Responses use `Cache-Control: no-store` and authorized downloads use attachment filenames and the stored media type. A single byte range returns 206 with its range and length. Invalid or multipart ranges return 416. A mismatched `If-Range` returns the full object. Every resumed request must pass authorization again. The Worker streams the bytes after checking the registered ETag, size, and checksum metadata against R2. It also checks R2's stored SHA-256 when present. Do independent byte-for-byte SHA-256 readback at staging time.

The storage interface separates object inspection and streaming from the portal UI. An alternative storage service would need its own per-team authentication and permissions. An unrestricted external link provides no equivalent access control.

## Local organizer rehearsal

Use Node 22 and stop the local Worker before migration.

```sh
nvm use
npm ci
npm run auth:setup
npm run auth:migrate
npm run auth:provision -- phase2b-synthetic.json
fixture_dir=$(mktemp -d)
printf 'Synthetic dataset rehearsal only\n' > "$fixture_dir/synthetic-dataset.txt"
rehearsal_at=$(node -p 'new Date(Date.now() + 120000).toISOString()')
npm run dataset:stage -- local --title 'Synthetic competition rehearsal' --audience competition --release-at "$rehearsal_at" -- "$fixture_dir/synthetic-dataset.txt"
```

Provisioning preserves existing accounts. See the [authentication handoff](PHASE2B_AUTH_HANDOFF.md#local-setup) for credential recovery. The staging command uses only local Wrangler storage. It accepts `--persist-to` for separately migrated local state. Its 16 MiB per-file limit applies to synthetic fixtures only.

Start `npm run auth:worker` and `npm run auth:frontend` in separate terminals. Sign in through [the local portal](http://127.0.0.1:3000/login), open **Dataset releases** as organizer, verify the draft, and privately preview a file. Choose **Review release approval** and confirm. Sign in as a synthetic competition team before the scheduled instant, then refresh the dataset panel afterward to verify access without changing sessions. Rehearse **Review suspension**. Repeat with a different synthetic file and the test audience to verify isolation.

## Production activation after approval

1. Confirm deployment authorization and the current plan in the CIRP-Lab dashboard. Workers Free is preferred for the managed access-key portal. Verify `npx wrangler whoami`, the target account, and R2. Follow the [Phase 2B.6 handoff](PHASE2B_PRODUCTION_HANDOFF.md#production-commands-after-written-authorization) for the Worker, D1, HTTPS origin, and secret. Preserve the established authentication scheme.
2. If private R2 is selected and the dedicated bucket is missing, create it with `npx wrangler r2 bucket create cdc2026-datasets`. Verify `npx wrangler r2 bucket dev-url get cdc2026-datasets` and `npx wrangler r2 bucket domain list cdc2026-datasets`. Keep the public URL disabled and the custom-domain list empty. A hosted rehearsal uses a separate bucket.
3. Add the dedicated `DATASETS` binding. For an existing ignored production config, add `{ "binding": "DATASETS", "bucket_name": "cdc2026-datasets" }` to its `r2_buckets` list while preserving its other values. For a new config, pass the bucket name to the generator.

```sh
npm run portal:config -- production ACCOUNT_ID D1_DATABASE_UUID https://cdc2026-portal.cirp-lab.workers.dev cdc2026-datasets
npx wrangler d1 migrations apply DB --config backend/wrangler.portal-production.json --remote
npx wrangler d1 migrations list DB --config backend/wrangler.portal-production.json --remote
npm run build:portal
npx wrangler deploy --config backend/wrangler.portal-production.json --dry-run
```

After approval, deploy using the [production secret procedure](PHASE2B_PRODUCTION_HANDOFF.md#production-commands-after-written-authorization). Verify actual hosted authentication. Provision the real team accounts using the [owner-only provisioning procedure](PHASE2B_PRODUCTION_HANDOFF.md#owner-controlled-account-issuance-and-recovery), then distribute access keys privately. Keep real submissions closed.

### Stage verified objects and import the inventory

The owner operates from a trusted machine with an approved, bucket-scoped R2 S3 profile. Keep real files, manifests, and storage credentials outside the repository and coding-agent context. The example uses an existing AWS CLI profile named `cdc-dataset-operator`. [Cloudflare R2 S3 configuration](https://developers.cloudflare.com/r2/get-started/s3/) · [R2 multipart uploads](https://developers.cloudflare.com/r2/objects/upload-objects/)

Create one release UUID and use a fresh file UUID for each object. Derive the key from those IDs and keep the original filename in the manifest. Sample commands for one file follow.

```sh
dataset_release_id=$(uuidgen | tr 'A-F' 'a-f')
dataset_file_id=$(uuidgen | tr 'A-F' 'a-f')
dataset_endpoint="https://ACCOUNT_ID.r2.cloudflarestorage.com"
dataset_file="/private/operator/path/to/approved-file.zip"
dataset_key="datasets/$dataset_release_id/$dataset_file_id"
dataset_sha=$(shasum -a 256 "$dataset_file" | awk '{print $1}')
aws s3 cp "$dataset_file" "s3://cdc2026-datasets/$dataset_key" \
  --endpoint-url "$dataset_endpoint" --profile cdc-dataset-operator \
  --content-type application/zip --metadata "sha256=$dataset_sha"
aws s3api head-object --bucket cdc2026-datasets --key "$dataset_key" \
  --endpoint-url "$dataset_endpoint" --profile cdc-dataset-operator
set -o pipefail
aws s3 cp "s3://cdc2026-datasets/$dataset_key" - \
  --endpoint-url "$dataset_endpoint" --profile cdc-dataset-operator | shasum -a 256
```

Confirm the readback SHA-256 matches the original. Copy the ETag from `head-object` without quotes, including any multipart suffix. Check the byte count and SHA-256 metadata. Use the same release UUID when repeating for additional files. Record the confirmed inventory in a separate private file. The example below is a one-byte synthetic test file.

```json
{
  "id": "7c000000-0000-4000-8000-000000000001",
  "audience": "test",
  "title": "Synthetic rehearsal",
  "description": "Independent synthetic fixture for the isolated test account.",
  "releaseAt": "2026-12-15T20:00:00Z",
  "expectedFiles": 1,
  "files": [{
    "id": "7c000000-0000-4000-8000-000000000002",
    "filename": "synthetic.txt",
    "mediaType": "text/plain",
    "byteLength": 1,
    "etag": "cfcd208495d565ef66e7dff9f98764da",
    "sha256": "5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
  }]
}
```

Use `competition` for the real release and the confirmed UTC timestamp. Generate and import an unapproved draft only after the approved production D1 migrations are applied.

```sh
umask 077
npm run dataset:stage -- sql "$HOME/private-dataset-manifest.json" "$HOME/private-dataset-draft.sql"
npx wrangler d1 execute DB --config backend/wrangler.portal-production.json --remote --file "$HOME/private-dataset-draft.sql"
```

In **Dataset releases**, verify every file and the expected count, preview privately, then confirm the audience and HST time in the approval dialog. A partial import cannot become ready. Preserve the inventory when investigating failures. If the storage version or timestamp changes, stage a new draft.

Use the test audience and separately scheduled synthetic files to verify hosted authorization, browser attachment behavior, range resume, and actual throughput. Confirm that the competition release remains inaccessible before the approved instant and the test identity cannot access it. Keep the public portal link inactive until the production portal passes and the owner approves the manual [Pages link workflow](DEPLOYMENT.md#hosted-portal-link).

## Limits and emergency fallback

One release supports up to 32 files to bound the verification workload. This is an application safeguard. Cloudflare R2 requires multipart for uploads larger than the single-upload limit. The Worker streams downloads, including ranges, without loading the archive into memory. Actual archive size, expected network throughput, and concurrency on production need hosted verification. The local test used a roughly 2 MiB payload and four concurrent teams. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [R2 limits](https://developers.cloudflare.com/r2/platform/limits/)

If delivery fails, suspend the release in the organizer dashboard. If the dashboard is unavailable, the authorized operator can set the intended ready release to `suspended` in production D1 and record that intervention separately. Preserve the inventory and original objects. Recover missing bytes from an approved private backup, verify SHA-256, and stage a replacement if its storage ETag changed. See the [Worker rollback and D1 recovery procedure](PHASE2B_PRODUCTION_HANDOFF.md#rollback-and-recovery).

An emergency external provider must authenticate individual eligible teams and enforce access itself. Verify the fallback using synthetic data, preserve the approved audience and release time, and distribute access privately. Keep restricted data out of the Pages project.

Still confirm the provider, approximate total and largest file size, exact inventory and instructions, staging operator and approver, and independently authorized fallback.

## Verification

The Phase 2B.6 baseline passed before implementation. Phase 2B.7 passed lint, type-checking, 22 unit tests, the local dataset and authentication integration suites, 18 public and 13 demo Chromium tests, and both portal and Pages builds. The prefixed Pages probe returned 404 for both dataset API namespaces. Both staging utility modes produced draft releases in isolated local D1. Migration 0006 also applied to the existing local development database.

```sh
npm run lint
npm run typecheck
npm run test:unit
npm run test:dataset
npm run test:auth
npm test
npm run build:portal
CDC_APP_MODE=backend CDC_WORKERS_PORTAL_EXPORT=true CDC_BASE_PATH=/cdc2026-competition npm run build:static
CDC_BASE_PATH=/cdc2026-competition npm run test:static
```

The local dataset suite covers missing, unapproved and incomplete releases, exact time boundaries, an incorrect browser clock, organizer preview, role and test isolation, first-use rotation and recovery, audited approval and suspension, four concurrent verified downloads, interrupted transfer resume, missing and replaced objects, and persisted state after restart. The authentication, submission and export flows and the independently built Pages artifact have separate regression checks. No hosted dataset performance was measured.
