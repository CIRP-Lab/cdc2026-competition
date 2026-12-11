# Phase 2B.6 Cloudflare handoff

As of December 10, 2026 HST, the authorized staging portal is live on Workers Free. It uses isolated D1 and private R2, and contains synthetic accounts and fixtures only. Production provisioning, deployment, real account issuance, and Pages link activation require the owner's separate authorization. [Open staging](https://cdc2026-portal-staging.cirp-lab.workers.dev/login/)

## Baseline and access

The consolidated starting revision was `6f342c6`. The local baseline passed lint, type-checking, the authentication/profile/submission/organizer suite, and the prefixed Pages export. The code uses Better Auth sessions, versioned D1 migrations, private R2 photo and submission objects, organizer controls, and checksum-verified offline export. See the [authentication handoff](PHASE2B_AUTH_HANDOFF.md), [profile handoff](PHASE2B_PROFILE_HANDOFF.md), [submission handoff](PHASE2B_SUBMISSIONS_HANDOFF.md), and [organizer handoff](PHASE2B_ORGANIZER_HANDOFF.md).

Wrangler 4.171.0 authenticated to CIRP-Lab through the existing OAuth login. The account returned the `cirp-lab` Workers subdomain and an empty subscription list before staging. Worker deployment, D1 writes, R2 writes, and secret management were verified through staging operations. R2 initially returned code 10042 until the owner completed activation. The staging R2 managed public URL is disabled, and the bucket has no custom domains. [Wrangler account commands](https://developers.cloudflare.com/workers/wrangler/commands/general/) · [R2 activation](https://developers.cloudflare.com/r2/get-started/) · [Private R2 access](https://developers.cloudflare.com/r2/buckets/public-buckets/)

| Resource | Verified staging | Proposed production |
| --- | --- | --- |
| Worker | `cdc2026-portal-staging` | `cdc2026-portal` |
| D1 | `cdc2026-db-staging`, migrations 0001–0005 applied | `cdc2026-db`, fresh database |
| R2 | `cdc2026-private-storage-staging`, private | `cdc2026-private-storage`, private |
| Worker secret | Unique staging `AUTH_SECRET` installed | New independent `AUTH_SECRET` |
| URL | [Staging sign-in](https://cdc2026-portal-staging.cirp-lab.workers.dev/login/) | `https://cdc2026-portal.cirp-lab.workers.dev` once deployed |

## Authentication on Workers Free

Hosted builds use Better Auth with server-generated 192-bit access keys. The owner privately distributes a temporary key. At first sign-in, the user generates and saves a new key, then activates it by providing the temporary key. The server accepts a new key only with its signed, account-specific, versioned offer. Offers expire after ten minutes. The browser keeps the offered key in memory, and the user saves it before activation. D1 stores a versioned, salted SHA-256 digest for generated access keys. The local user-chosen password flow keeps its existing scrypt parameters and hash format. Hosted verification accepts only managed keys. The measured local scrypt CPU cost exceeds the 10 ms Free limit, so switching the hosted flow back to scrypt requires separate runtime validation and credential migration. [Workers CPU and memory limits](https://developers.cloudflare.com/workers/platform/limits/) · [NIST guidance on hashing high-entropy authentication secrets](https://pages.nist.gov/800-63-4/sp800-63b.html)

Existing session policy applies to both modes. Cookies are host-only, HttpOnly, Secure on HTTPS, and SameSite=Lax. Sessions expire after a 30-minute idle period or 12 hours total. Credential rotation, reset and activation changes revoke existing sessions. Mutation requests require the exact configured HTTPS Origin. Private API responses use `Cache-Control: no-store`. Better Auth's raw sign-up and recovery endpoints remain outside the facade.

## Production commands after written authorization

Use Node 22. First verify existing resources so you can reuse the intended ones. The commands below are specifically for production. The local `auth:*` tasks use the separate `backend/wrangler.jsonc` and explicit `--local` persistence.

```sh
nvm use
npm ci
npx wrangler whoami
npx wrangler d1 list --json
npx wrangler r2 bucket list
npx wrangler deployments list --name cdc2026-portal
```

If Wrangler is signed out, the owner can run `npx wrangler login` and complete the browser authorization. Obtain the exact account ID and verify the CIRP-Lab account before running remote operations. For approved resources that are missing, create only these:

```sh
npx wrangler d1 create cdc2026-db
npx wrangler r2 bucket create cdc2026-private-storage
npx wrangler r2 bucket dev-url get cdc2026-private-storage
npx wrangler r2 bucket domain list cdc2026-private-storage
```

The public URL must show disabled and the bucket must have no public custom domains. Copy the database UUID from Wrangler. Confirm that the database is the newly created private production database.

```sh
npm run portal:config -- production ACCOUNT_ID D1_DATABASE_UUID https://cdc2026-portal.cirp-lab.workers.dev
npm run build:portal
npx wrangler deploy --config backend/wrangler.portal-production.json --dry-run
npx wrangler d1 migrations apply DB --config backend/wrangler.portal-production.json --remote
npx wrangler d1 migrations list DB --config backend/wrangler.portal-production.json --remote
npx wrangler d1 execute DB --config backend/wrangler.portal-production.json --remote --command 'UPDATE submission_settings SET enabled = 0 WHERE id = 1;'
```

The config generator writes an ignored account-specific configuration. `portal-out/` is the authenticated frontend and is distinct from `out/` for Pages. Worker assets handle direct portal URLs. `/api` and `/api/*` route to the Worker before static assets. The production Worker guards upload, finalization, export, and creation of drafts regardless of stale D1 settings. Authorized organizer overview and listing remain available. Photograph uploads stay off for production onboarding pending approval of the production storage and image behavior. The dashboard distinguishes effective availability from the stored policy. [Workers asset routing](https://developers.cloudflare.com/workers/runtime-apis/bindings/assets/) · [D1 Wrangler operations](https://developers.cloudflare.com/workers/wrangler/commands/d1/)

From a private operator terminal, generate a unique signing secret in a protected location and deploy the verified artifact. Move the secret to the approved secret store for recovery. Reuse the existing hosted secret on subsequent deployments unless rotating intentionally.

```sh
umask 077
prod_secret_file="$HOME/cdc2026-production-worker-secret.json"
node -e 'const fs=require("node:fs"); const c=require("node:crypto"); fs.writeFileSync(process.argv[1], JSON.stringify({AUTH_SECRET:c.randomBytes(32).toString("base64url")}), {flag:"wx",mode:0o600})' "$prod_secret_file"
env -u AUTH_SECRET npx wrangler deploy --config backend/wrangler.portal-production.json --secrets-file "$prod_secret_file"
npx wrangler secret list --config backend/wrangler.portal-production.json
```

Verify the Worker name and deployed URL. Run the smoke checks below with an isolated test identity before sharing team credentials. Treat Free account limits as a deployment constraint. Staging verified functional requests at low concurrency. Keep concurrent first-use traffic under observation in the Cloudflare dashboard. Standard usage billing applies to R2 and its included allowances. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/)

## Owner-controlled account issuance and recovery

After authorization to provision participants, run the following on the owner's machine. The private output path must be new and outside the site repository. This operation creates the four competition accounts `team-01`–`team-04`, `organizer`, and the ineligible `test` identity. No names, profiles, credentials or files are copied from staging or local development.

```sh
umask 077
npm run portal:provision -- production "$HOME/cdc2026-production-access-keys.json"
```

The operator script verifies the existing account inventory, writes only newly generated temporary keys to an owner-readable file, atomically inserts their digests and account records via the operator SQL view, then verifies the account IDs. Existing credentials stay intact. Re-running against the verified six accounts issues zero keys. If the command reports an uncertain result, retain the private file and compare its account IDs with the records before distributing keys. Use the local console or authorized D1 inventory without selecting password or token columns. Share each temporary key privately with the designated organizer or team, and have them activate a new key immediately.

Organizers sign in at `/login/`, save and activate their new key, and then open **Account management**. Use **Reset access key** and confirm to issue a new temporary key for a participant. A reset revokes the participant's sessions and requires activation of a new key. On the same page, account access can be toggled and the isolated test profile and storage can be reset. A lost sole organizer key requires owner-controlled D1 recovery. Preserve the existing organizer ID and audit records, generate a managed key in a private operator session, replace only that account's credential digest, and enforce the first-use gate. Do not run the seed again to reset accounts.

## Staging verification

The authorized staging Worker was deployed with independent resources. The final staging Worker version is `ce53d934-034c-4f58-b5a8-b87bccf64045`. The live checks covered direct portal routes, same-origin Worker API routing, valid and invalid authentication, first-use activation, secure cookies, refresh and sign-out, session expiry, identifier throttling, Origin enforcement, and required onboarding with the optional photo skipped. Organizer account listing, cross-team denial, credential reset and session revocation, deactivation and reactivation also passed.

A synthetic PNG and JSON round-tripped through private R2. Anonymous and cross-team reads were denied. Resetting the test identity cleared its receipts and photo while preserving the separate synthetic competition profile. Closure was enforced by the server after the synthetic submission check. The dataset endpoint remained unavailable. Provisioning was checked against the existing six managed staging identities. Production-mode locks passed in isolated Workerd tests. The current staging URL is for operator review with synthetic identities.

On production after approval, repeat the direct login, cookie, onboarding, logout, organizer, role denial and isolated test-reset checks using the designated internal test identity. Confirm `/api/dataset` returns 404, photo uploads remain disabled, submission mutation returns a closed response, and the public Pages build still has no active account workflow. Record actual results separately from the staging results.

## Local verification

Lint, type-checking, the local auth and organizer integration suite, unit tests, public and demo Chromium tests, the hosted assets build, and the repository-prefixed Pages export passed. The additive provisioning migration also applied to the existing local development database. Pages continued to serve the unavailable portal state when built with the hosted export flag also present.

## Public corrections and release image

The Challenge tracking graphic now shows three irregular spatial paths with intersecting trajectories, identity labels, successive position marks and no time axis. The retired Guam fish-school photo is hidden from the dataset section. The existing approved photo remains in the asset registry as historical material. The new sample slot preserves its own image proportions.

When an organizer supplies a frame approved for public display, put only that image at `public/assets/competition-sample.jpg`. Update `PH-HERO-001` in `src/content/placeholders.ts` to point to `/assets/competition-sample.jpg`, set `role: "competition"`, and fill the actual width, height, alt text, credit, approval or license and source. Update the accompanying caption only if it gives accurate public context. Replace or retire the old asset registry entry as needed so the public asset check still passes. Build the Pages preview and inspect the sample on desktop and mobile before publishing.

The native appearance selector now reserves separate grid space for the current-mode icon, system text and chevron. Chromium baseline captures at 320, 768, 1024 and 1280 pixels did not reproduce a blocked neighboring control. Refreshed browser checks exercise those controls throughout the mobile, tablet and desktop breakpoints. Light, Dark and System selections remain available.

## Dataset authorization for Phase 2B.7

The release is December 15, 2026 at 10 AM HST, or `2026-12-15T20:00:00Z`. The team dashboard shows the location for future access. The subsequent Worker route should consume the existing `principal` and `requireReady` checks. At request time, check the active session and stable team ID, require `role === "team"` and competition eligibility, and enforce server UTC time and an explicit dataset release setting. Organizer inspection and test fixtures should have dedicated authorized handling. Inactive accounts have their sessions revoked by the existing account controls. Assign dataset objects their own private prefix or approved dedicated binding. Keep storage URLs and keys server-side. Establish download resumption, cache and range behavior and media access separately. This phase deployed no release gate, restricted files or dataset links.

## Rollback and recovery

Record the deployed Worker version ID from Wrangler. On a regression, keep the Pages link off, record the failing version and symptom, and restore the last known good version using the same environment-specific config:

```sh
npx wrangler deployments list --config backend/wrangler.portal-production.json
npx wrangler rollback PREVIOUS_VERSION_ID --config backend/wrangler.portal-production.json
```

Keep D1, R2 and existing accounts intact. The provisioning view is additive. Capture a D1 Time Travel bookmark before live migrations and verify the chosen restore point before any recovery operation. Restoring D1 is a separate destructive operator action and does not restore R2 or later writes. For missing objects, preserve their metadata and recover verified original bytes using the [organizer recovery procedure](PHASE2B_ORGANIZER_HANDOFF.md#recover-a-failed-export). [Workers rollback](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/) · [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
