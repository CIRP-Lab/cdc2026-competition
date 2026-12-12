> Historical reference. The private Phase 3.1 competition operating manual supersedes deployment and release instructions here.

# Phase 2B.8 activation handoff

The competition dataset release is **Tuesday, December 15, 2026 at 10:00 AM HST** (`2026-12-15T20:00:00Z`). Publishable Pages assets and the authenticated Cloudflare portal have separate builds and approvals. The production portal starts with submissions and photo uploads closed. Use the organizer's dataset approval only after confirming the private inventory and the scheduled time.

## Cloudflare inventory and test status

- [Synthetic staging portal](https://cdc2026-portal-staging.cirp-lab.workers.dev/login/) is running on Workers Free. The Phase 2B.6 version is `ce53d934-034c-4f58-b5a8-b87bccf64045`. The account is CIRP-Lab. Its staging D1 and private photo and submission R2 bucket are intact. The bucket has no public URL or custom domain. Wrangler verified `AUTH_SECRET` by name and `nodejs_compat` on the deployed Worker.
- Intended production origin is `https://cdc2026-portal.cirp-lab.workers.dev`. Inventory found only the staging Worker, D1 database, and R2 bucket. Production resources require owner authorization.
- The consolidated implementation through Phase 2B.7 is in local `main` at `3eff80a`. GitHub `main` was at `4276f02` when checked and requires a separate approved push before the Pages workflow can build these changes. D1 0001–0005 are applied in Phase 2B.6 staging. At the Phase 2B.8 audit, the pending migration was `0006_dataset_release.sql`. Its separate `DATASETS` binding is currently absent there. The Phase 2B.7 Worker and portal assets bundled successfully in a Wrangler dry run with all four proposed bindings.

| Area | Local implementation and verification | Hosted evidence |
| --- | --- | --- |
| Managed authentication, first-use rotation, sessions, organizer account administration | Better Auth, HTTPS origin checks, account/session controls, throttle and private credential provisioning. Local integration covers managed rotation, the local scrypt path and production guards. | Phase 2B.8 staging passed direct routes, D1 health, browser sign-in and logout, first-use activation after reset, secure cookies, persistence, expiry of one aged synthetic D1 session, deactivation and reactivation, session revocation, live organizer-role denial, cross-team restrictions, wrong Origin rejection, and throttle on the ninth attempt for a dedicated fictional identifier. |
| Participant onboarding and account settings | Required team, member and affiliation fields, optional private photograph with normalization, redirects and persistent account/profile views. | Phase 2B.8 staging passed synthetic profile edits and persistence, private photo upload and retrieval, and dashboard/account navigation at 390 and 1280 pixels. Production keeps photo uploads disabled. |
| Dataset approval and download | Private binding, test-audience isolation, immutable staged inventory, organizer audit and approval, timed availability, streaming, ranges and suspension. Local integration covers four concurrent teams and content integrity. | No dataset handler or binding on the Phase 2B.6 staging version. Full hosted dataset rehearsal pending. |
| Submission collection and organizer export | Manifest, upload, receipt, history, private preview and export of originals with checksums. Local integration covers export, retry, reset isolation and production locks. | Phase 2B.8 staging passed synthetic upload, finalization, persistent receipt and history after re-login, organizer detail and download, SHA-256-verified offline batch export, isolated reset and closure enforcement. Staging collection was closed again afterward. |
| Public Pages | Tracking illustration, appearance control and light/dark behavior, public static safety and a configurable HTTPS portal link. | Public release and link activation require separate approval. |

**Workers Free.** The current hosted config uses the established 192-bit generated access keys with Better Auth and salted SHA-256. The user-chosen password flow uses scrypt in local development. Free staging completed the managed authentication and synthetic submission workflows, including the small photo and export fixtures. The full hosted dataset workload still needs verification. A production upgrade requires observed capacity problems and owner approval. Hosting the local scrypt configuration would need more than the 10 ms Free request CPU budget. Compare the exact hosted operations, Cloudflare invocation CPU, errors, and expected package sizes before deciding on a capacity change. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Authentication implementation](PHASE2B_PRODUCTION_HANDOFF.md#authentication-on-workers-free)

## Rehearse Phase 2B.7 in isolated staging

Reuse `cdc2026-portal-staging`, `cdc2026-db-staging`, and the existing private photo and submission bucket. Once authorized, create the distinct `cdc2026-datasets-staging` bucket if it is absent. Verify its public URL is disabled and it has no custom domains. Add the `DATASETS` binding for this bucket to `backend/wrangler.portal-staging.json` and keep the existing staging secret. Before applying migrations, inspect the list. For current main against the Phase 2B.6 baseline, expect `0006_dataset_release.sql` and `0007_submission_formats.sql`. Keep collection closed during the upgrade and follow the [submission contract](PHASE2B_SUBMISSION_CONTRACT_HANDOFF.md#upgrade-and-configuration). Confirm there are no cloud-sync copies of SQL files in `backend/migrations/`. Prepare the public artifact from a clean checkout or source snapshot outside the iCloud synchronization directory if generated build copies recur.

```sh
npm run build:portal
npx wrangler deploy --config backend/wrangler.portal-staging.json --dry-run
npx wrangler d1 time-travel info DB --config backend/wrangler.portal-staging.json
npx wrangler d1 migrations list DB --config backend/wrangler.portal-staging.json --remote
npx wrangler d1 migrations apply DB --config backend/wrangler.portal-staging.json --remote
npx wrangler d1 migrations list DB --config backend/wrangler.portal-staging.json --remote
npx wrangler deploy --config backend/wrangler.portal-staging.json
npx wrangler secret list --config backend/wrangler.portal-staging.json
```

Use two independent synthetic fixtures and the staging R2 and D1 names when following the [private dataset staging steps](PHASE2B_DATASET_RELEASE_HANDOFF.md#stage-verified-objects-and-import-the-inventory). Set a near-future UTC schedule for the synthetic competition audience. After approval, check authenticated GET and HEAD denial before that time and four parallel downloads with matching checksums afterward. Confirm direct anonymous requests and cross-audience downloads are denied. Suspend both synthetic releases after the check. In staging only, enable fixture submission collection during the upload and export test, then close it and verify the server rejects a new draft.

## Deploy the production Worker after authorization

1. Use the verified `main` revision, Node 22 and `npm ci`. Run `npx wrangler whoami` and confirm CIRP-Lab. List existing resources with `npx wrangler deployments list --name cdc2026-portal`, `npx wrangler d1 list --json`, and `npx wrangler r2 bucket list`. Reuse production resources belonging to this portal where present. Confirm account ownership and private access before creating or binding anything.
2. For an approved production deployment and private R2 storage, create only the resources missing from inventory. Use `npx wrangler d1 create cdc2026-db`, `npx wrangler r2 bucket create cdc2026-private-storage`, and `npx wrangler r2 bucket create cdc2026-datasets`. Verify `r2 bucket dev-url get` reports public access disabled and `r2 bucket domain list` reports no custom domains for each bucket. Keep staging and production isolated.
3. Generate the ignored production config with the verified account and database IDs. Check `PORTAL_ENV=production`, `AUTH_LOCAL=false`, the exact HTTPS origin, `nodejs_compat`, and all four bindings. If an approved config already exists, inspect it and update the missing binding without overwriting its other values.

```sh
npm run portal:config -- production ACCOUNT_ID D1_DATABASE_UUID https://cdc2026-portal.cirp-lab.workers.dev cdc2026-datasets
npm run build:portal
npx wrangler deploy --config backend/wrangler.portal-production.json --dry-run
```

4. For an existing database, save the point-in-time bookmark with `npx wrangler d1 time-travel info DB --config backend/wrangler.portal-production.json` before applying migrations. Run the commands below against the checked production config. The release stays unavailable with an empty dataset inventory. The application enforces submission closure in production in addition to the stored setting.

```sh
npx wrangler d1 migrations list DB --config backend/wrangler.portal-production.json --remote
npx wrangler d1 migrations apply DB --config backend/wrangler.portal-production.json --remote
npx wrangler d1 migrations list DB --config backend/wrangler.portal-production.json --remote
npx wrangler d1 execute DB --config backend/wrangler.portal-production.json --remote --command 'UPDATE submission_settings SET enabled = 0 WHERE id = 1;'
```

5. For the first deploy only, use a private operator terminal with command tracing disabled and a restricted secret file outside the checkout. Store a recovery copy in the approved secret store. On later deployments retain the existing `AUTH_SECRET` and omit the one-time secret file. Verify its name with `wrangler secret list` without handling the secret value. Use the [Phase 2B.6 secret procedure](PHASE2B_PRODUCTION_HANDOFF.md#production-commands-after-written-authorization).
6. Record the deployed version and inspect Cloudflare's runtime errors. Verify `/login/` and the direct dashboard routes resolve, `/api/health` returns success, and anonymous requests for dataset, team and organizer APIs return 401. With only the designated isolated identity, complete hosted authentication and onboarding and confirm competition data and submission mutations remain closed. Test organizer access using the organizer identity in the owner's private terminal before distributing team keys. Rehearse exports and photo uploads in staging.

## Owner-only account issuance

Perform this in the production checkout on a trusted machine after approval and deployment. Use the existing production Wrangler config. Save the keys in an owner-only directory outside Git. Disable terminal tracing, recording and shared screen access for issuance and distribution.

```sh
set +x
umask 077
cdc_custody_dir=$(mktemp -d "$HOME/cdc2026-production-keys.XXXXXX")
npm run portal:provision -- production "$cdc_custody_dir/initial-access-keys.json"
```

The command creates four competition accounts (`team-01` to `team-04`), one `organizer`, and one ineligible `test` account. The protected file holds new keys and their account IDs. The D1 operator insert stores only the digests. An inventory check confirms all expected creations. An idempotent re-run against a verified inventory leaves current credentials intact. If the outcome is uncertain, keep the protected file and compare the expected account IDs in the authorized inventory before distributing anything.

Open the file only in the private operator workflow. Confirm organizer and isolated test activation first. Share each team identifier, separate temporary access key and verified HTTPS sign-in URL only with its designated recipient through the approved private channel. Each recipient signs in, generates and saves a new access key, then activates it with the temporary key. Keep the organizer key in the approved credential store. Use organizer **Account management → Reset access key** for team recovery and confirm old sessions are revoked. Deactivate accounts if needed without removing their records. For a lost sole organizer key, follow the [owner-controlled D1 recovery procedure](PHASE2B_PRODUCTION_HANDOFF.md#owner-controlled-account-issuance-and-recovery).

## Dataset staging and release

In staging, rehearse with independently generated fixtures. Approval of a synthetic competition-audience release applies only to the synthetic staging teams. Stage a separate synthetic release for the test identity. Confirm the download gate before and after the fixture's own time and suspend both test releases after verification. Production competition timing stays at `2026-12-15T20:00:00Z`.

Once the owner approves the actual provider and files, use the [private R2 staging procedure](PHASE2B_DATASET_RELEASE_HANDOFF.md#stage-verified-objects-and-import-the-inventory) in a private operator terminal. Set the production manifest's audience to `competition` and its release time to `2026-12-15T20:00:00Z`. Preserve original filenames. Upload to opaque keys, verify ETag and byte count, download each object through the private operator connection, and match its SHA-256 to the original. Generate private draft SQL with `npm run dataset:stage -- sql PRIVATE_MANIFEST PRIVATE_DRAFT_SQL` and import it via the production config. Keep the real manifest, SQL, storage credentials and files outside Git.

In **Organizer → Dataset releases**, select the intended competition release, click **Verify staged files**, privately preview the inventory, and compare the audience, expected count and displayed HST date and time with the approved manifest. Approve only after these checks. Confirm a participant sees the scheduled state without names, instructions or bytes before 10:00 AM HST. At release time the Worker checks both approval and server UTC. Check one authorized download against its private hash and verify the test identity and anonymous users cannot retrieve it. Actual-package verification and approval belong to the authorized owner and organizer.

## Recovery and remaining launch gates

- On an incorrect inventory, unexpected access or failed delivery, use **Review suspension** immediately. Suspension prevents new downloads. A transfer already admitted may finish. Keep the originals, objects, inventory and audit trail. Stage a fresh draft if any object version or timestamp changed. The [dataset fallback procedure](PHASE2B_DATASET_RELEASE_HANDOFF.md#limits-and-emergency-fallback) covers organizer UI failure and separate access-controlled delivery.
- On a Worker regression, record the observed failure and current version and run `npx wrangler rollback LAST_GOOD_VERSION --config backend/wrangler.portal-production.json` when a good version is available. For a first deployment without a verified predecessor, keep participant issuance and the public link on hold. Preserve D1 and R2 and repeat the relevant smoke checks after a corrected deploy. A D1 Time Travel restore requires separate approval and reconciles neither R2 nor subsequent writes.
- Public Pages link activation is separate. Set `CDC_PUBLIC_PORTAL_ORIGIN` to the verified production origin after approval and dispatch the workflow on `main` with **activate_portal_link** selected and **publish** clear. Inspect the public-only export, then publish only with the owner's specific approval. [Pages procedure](DEPLOYMENT.md#hosted-portal-link)
- Still pending are the approved production changes, full hosted Phase 2B.7 synthetic smoke, production owner account and access checks, approved storage and actual package verification, organizer approval, and optional public link authorization. Keep production submissions closed until official requirements are confirmed. Production submission storage and export are locked in production mode. Opening collection later requires an authorized implementation change as well as the approved settings.

## Local verification commands

Node 22.19.0 and Wrangler 4.171.0 passed lint, type checking, both Wrangler integration suites, 22 unit tests, 18 public and 13 demo Chromium tests, the Worker asset build, and the standard prefixed Pages export with the portal link both enabled and disabled. The enabled artifact linked directly to the configured HTTPS sign-in URL and passed the same public-only scan. Browser coverage includes the corrected tracking graphic and the appearance selector at mobile and desktop widths. A generated iCloud copy initially broke type checking. An older copy of migration 0006 also appeared in Wrangler's pending list. Both were preserved outside the checkout. Always check the pending migration list against `git ls-files backend/migrations` before a remote migration.


```sh
npm run lint
npm run typecheck
npm run test:auth
npm run test:dataset
npm test
npm run build:portal
CDC_BASE_PATH=/cdc2026-competition npm run build:static
CDC_BASE_PATH=/cdc2026-competition npm run test:static
```
