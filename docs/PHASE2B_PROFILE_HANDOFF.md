# Phase 2B.3 profile and onboarding handoff

Team onboarding and organizer review use the Phase 2B.1 and 2B.2 authentication stack. Profile data lives in local D1 and team photos live in local private R2. The GitHub Pages artifact remains a public preview. The frontend-only demo keeps its in-memory data.

## Run locally

Use Node 22 and run these commands at the repository root. Stop the local Worker before applying migrations.

```sh
nvm use
npm ci
npm run auth:setup
npm run auth:migrate
npm run auth:provision -- phase2b-synthetic.json
```

Provisioning creates the six synthetic accounts only when missing. An upgraded workspace keeps its existing credentials. Use the ignored, owner-only credential file described in the [authentication handoff](PHASE2B_AUTH_HANDOFF.md).

Start `npm run auth:worker` and `npm run auth:frontend` in separate terminals. Open [the local login](http://127.0.0.1:3000/login) using a provisioned account. The default Worker listens on port 8787 and Next.js proxies the browser's same-origin API requests to it. Use only independently generated synthetic profiles and images.

Teams change their initial password, enter a name, add members and affiliations, then save. The biography and photograph can be skipped. The dashboard links back to Account settings. Login identifiers are displayed separately and stay stable when a team name changes. The organizer dashboard lists competition teams, the noncompetitive test team, and organizer accounts separately. **View profile** opens the private inspection view. **Reset test profile** asks for confirmation. **Reset password** remains a separate credential operation.

## Database and validation

Migration `backend/migrations/0002_profiles.sql` extends the existing `team` row with biography and an opaque profile revision. It adds `team_member`, `team_member_affiliation`, `team_photo`, and `team_photo_cleanup`. Team and member IDs remain stable across edits. Photos have private storage references, media types, sizes, dimensions, and timestamps. D1 contains no image bytes.

The server requires a nonblank team name, at least one member, and at least one affiliation per member. It accepts per-member multiple affiliations and an optional biography. The defaults in `profileLimits` are 100 characters for team and member names, 120 for affiliations, 500 for biography, 24 members, and four affiliations per member. These are technical limits. The server trims input, rejects unexpected properties and member IDs from other teams, and applies completion only after a valid save. Profile edits use a revision precondition and a D1 batch. A stale update returns `PROFILE_CONFLICT`. A batch failure rolls back both the members and profile changes.

The test reset targets the one team with D1 eligibility `test`. Its name returns to the local seed label and its bio, members, photo reference, and onboarding completion are cleared in one batch. The operation keeps the test classification and account credentials. Other teams' records and photos are outside the reset.

## Profile API

All routes reuse the existing session, password-change, and Origin protections. Team routes derive ownership from the session. Organizer routes check the organizer role before returning an account's private information. Profile responses use JSON with the existing `{error:{code,message}}` format. Photos and JSON use `Cache-Control: no-store` and same-origin resource policy.

| Method and path | Result |
| --- | --- |
| `GET /api/team/profile` | Returns the active team's profile, members, onboarding status, and optional photo metadata. |
| `PUT /api/team/profile` | Saves `{revision,displayName,biography,members}`. Each member has `name`, `affiliations`, and an existing `id` if applicable. |
| `PUT /api/team/photo` | Accepts raw JPEG or PNG bytes with the corresponding media type and optional `X-Photo-Extension`. Returns the current profile after the photo is recorded. |
| `GET /api/team/photo` | Returns the current team's authorized private image. |
| `DELETE /api/team/photo` | Removes the current photo reference and returns the profile. |
| `GET /api/admin/teams` | Returns organizer-only team summaries with member counts and affiliations. |
| `GET /api/admin/teams/:id` | Returns the selected team's private profile to an organizer. |
| `GET /api/admin/teams/:id/photo` | Returns the selected team's private photo to an organizer. |
| `POST /api/admin/test-account/reset` | Clears only the noncompetitive test profile. Returns its reset profile. |

## Private photos and recovery

Wrangler binds `PHOTOS` to simulated R2. D1 and R2 both persist under the ignored `.wrangler/state/` directory. `backend/storage.ts` provides a small `put/get/delete` interface. The Worker generates opaque keys with a `team-photos/` prefix. Clients receive no storage keys or bucket URLs. The public leaderboard and artifact include no participant information. Uploading a photo grants access to the authorized team and organizers for this workflow. Public release requires a separate consent policy. [R2 Worker API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/)

The local upload defaults to 5 MiB. `PHOTO_MAX_BYTES` can lower it. The Worker counts streamed bytes, checks the declared format against the signature and optional extension, and limits input to 2,400 pixels per side and 3 megapixels. The pinned Photon Workerd package decodes the image and re-encodes pixels to the same format before storage. PNG animation and compressed ancillary metadata are excluded from the decode input. Normalized bytes omit source EXIF, GPS, and other ancillary metadata. JPEG EXIF orientation is not applied. The Worker rejects malformed files and normalized results that exceed the byte limit. [Photon Workerd codec](https://github.com/fineshopdesign/cf-wasm/tree/main/packages/photon)

Text and members save before an optional photo change so a failed upload leaves the text intact. A replacement writes the normalized R2 object, conditionally swaps the D1 reference, and retires the previous key after the swap. A failed swap checks whether the new key is referenced before trying to delete it. Removal and test reset queue obsolete objects atomically through D1 triggers. Local cleanup runs after photo changes and test reset. `PHOTO_RETENTION_SECONDS` sets when old referenced photos become eligible for removal and defaults to zero. Failed deletions remain queued for a later operation on the same team. If D1 is unavailable during compensation, a private unreferenced object can remain. A future operator cleanup job should reconcile old R2 keys against D1 references and respect retention and in-flight writes.

## Checks and release limits

- `npm run test:auth` passed using a fresh simulated D1 and R2 directory and images generated in Chromium. It exercised password-gated onboarding, required fields, member add/edit/remove, multiple affiliations, optional fields, stale edits, rollback on a member-write failure, private JPEG and PNG upload, filename/byte mismatches, size and dimension rejection, metadata stripping, replacement, deletion, D1 failure compensation, and restart persistence.
- The same suite checks browser save and refresh, a photo failure that preserves text, session expiry during editing, organizer profile inspection, test-reset confirmation and isolation, and absence of cross-team or unauthenticated access.
- Lint, type-checking, 16 unit tests, 18 public Chromium tests, and 13 demo Chromium tests passed. The prefixed export passed with `CDC_APP_MODE=backend`. All direct profile and photo API probes returned 404 in that export. Build and check the public route boundary with:

```sh
CDC_APP_MODE=backend CDC_BASE_PATH=/cdc2026-competition npm run build:static
CDC_BASE_PATH=/cdc2026-competition npm run test:static
```

Photo upload and retrieval are gated to local mode. Before production, approve the permissions and consent policy, review the codec and memory/CPU behavior with high-resolution and malformed inputs, agree on retention and cleanup, and provision private R2 through an authorized rollout. Production Cloudflare capacity and configuration were outside this phase.

For competition submissions, reuse the Worker session and request authorization checks and the private object-storage interface. Give submission objects separate keys and D1 metadata with team/task ownership and staged upload state. Establish quota and retention policy before enabling those routes. Exclude `team.eligibility = 'test'` when building official evaluation inputs.
