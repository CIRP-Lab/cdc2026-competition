# Phase 2.1C consolidation and functional QA

## Repository reconciliation

The original checkout was on `phase-2.1b`. Git reported zero tracked edits and 12 untracked duplicate-named screenshots in `docs/screenshots/phase21b/`. All 12 were preserved byte-for-byte in `../cdc2026-competition-recovery-2026-12-06/docs/screenshots/phase21b/`. Eleven matched tracked screenshots and `01-overview-desktop-dark 2.png` differed.

| Reference after fetching origin | Revision | Relationship to the owner baseline |
| --- | --- | --- |
| Local `phase-2.1a` | `93676b9` | Engineering foundations and a parent of the Phase 2.1B integration |
| Local and remote `phase-2.1b` | `0fd8a9e` | UI and public-content work included by the integration |
| Remote `origin/phase-2.1a` | `71f8ab4` | PR #1 merge, containing both phase implementations |
| Remote `origin/main` | `8928195204009c8270b096f97ef3b63b5e7397ed` | Descendant of the PR merge and authoritative owner baseline |

The visible Git records establish why the old checkout showed an older state. It was tracking `origin/phase-2.1b`, had no local `main`, and its cached `origin/HEAD` pointed to Phase 2.1A. Fetching exposed `origin/main` and the updated Phase 2.1A remote ref. The exact earlier merge or pull command and its error are unavailable. PR #1 succeeded and is an ancestor of the owner's `main`.

Compared the phase trees and ancestry against the Phase 2.1A PRD and both implementation handoffs. The Phase 2.1B handoff supplied the scope for that pass because a separate Phase 2.1B PRD was unavailable. Both phase implementations were already present, including the theme system, public copy and organizer profiles, Challenge gallery and route alias, account and submission screens, organizer dashboard, shared mock services, mode separation, tests, and handoffs. The only tree difference between `0fd8a9e` and `8928195` was the owner's README title edit. The owner’s README, project organization, roster, public gallery decision, and existing implementation were retained. Recovery from historical branches and conflict resolution were unnecessary.

Created local `main` from `origin/main` and saved the exact starting revision in `recovery/phase-2.1c-main-8928195`. Phase 2.1C was developed on `qa/phase-2.1c` and integrated by fast-forward into local `main`. The original branch refs and remote are retained. The tested implementation revision is `c142608319d3d5928f3d05c5104b4ded19266cc9`. This handoff is its documentation-only successor on local `main`.

## Engineering changes

| Area | Change |
| --- | --- |
| Navigation | The leaderboard restores the default task when browser history clears the fragment. The mobile control references a persistent menu element, which stays hidden when closed. Browser coverage verifies active states, back and forward, role guards, and focus restoration from JSON inspection. |
| Not-found behavior | Removed the redundant `/not-found` page route. On static hosting that directory would have produced a 200 response for a 404 screen. The shared fallback serves the branded 404 for that path and other unknown URLs. |
| Simulated credentials | Sign-in and password-change fields discard all password text on every submitted attempt, including client validation failures. Password content stays out of the shared service. Invalid fields have associated errors and receive focus. |
| Simulated format validation | A dedicated organizer scenario rejects parsed synthetic JSON through the shared service. It gives the team a distinct alert, leaves the selection available for retry and creates no receipt or batch. |
| Dependencies and build | Updated Next.js and its ESLint config from 16.2.10 to 16.5.0, patched PostCSS and two transitive development tools, and verified the npm lockfile from a clean install. Typecheck regenerates public and demo route validators before TypeScript checks the working tree. |
| Static release | The artifact check inspects HTML, route data, JavaScript, CSS, demo routes, assets, and branded 404 responses. The existing Inter copyright and license now travel with the webfont in static exports. The Pages workflow packages the verified `out/` directory and requires a manual dispatch with a separate publish opt-in. |

## Functional results

| Coverage | Verified behavior |
| --- | --- |
| Public routes | Overview, Challenge, Resources, Leaderboard, Portal, Gallery alias, and shared 404. Main and mobile navigation, skip link, back and forward, active states, internal fragments, and broken-photo fallback. Leaderboard task tabs respond to keyboard, direct fragments, and browser history. All three show unpublished-results states. |
| Local roles | Four competition-team identities, an organizer, and the isolated test identity. Team and organizer dashboards, submission management, account management, and account settings are reachable in the correct role. Restoring a restricted route after switching roles still shows the guard. Returning to the public site preserves the tab’s demo state. |
| Account workflows | Simulated sign-in success, failure, loading and field validation, sign-out, session expiry, identifier and credential simulations, profile edits, optional biography, member add/edit/remove, and the unsaved-changes dialog. A different team sees its own history and the organizer sees shared synthetic records. |
| Submissions | Multiple detection and tracking JSON files and one prediction file, file removal, empty selection, malformed JSON, unsupported extension and root values, demo size limits, batch receipts and metadata, team history, organizer inspection and filters, closure/reopening, transfer failure, simulated format validation outcomes, and evaluation pending. File contents were invented, displayed as text, and absent from monitored network traffic. |
| Isolation and persistence | The isolated test batch was excluded from competition counts before reset. Test-account reset removed its records and kept the other team’s submission and profile. The separate whole-demo action required confirmation, cleared accounts and batches, and reopened submissions. Client navigation, identity changes, and theme changes preserved records. A new tab and a reload started fresh. Browser storage checks found no submission data. The appearance preference was the only application storage key observed. |
| Public mode boundary | Direct visits to `/portal`, `/login`, `/dashboard`, `/submit`, `/account`, `/admin`, `/admin/submissions`, and `/admin/accounts` show the public unavailable state without credential or file inputs, private team profiles, or organizer operations. The prefixed export stayed public with `CDC_APP_MODE=demo` supplied. |

## Accessibility and follow-up for Phase 2.1D

Chromium checks covered keyboard navigation, the skip link, active navigation state, tabs, heading structure, form labels and validation, dialog Escape and focus return, and status notices. Light, Dark and System were verified. System followed the browser preference, while explicit selection persisted independently of the demo.

Axe-core 4.14.1 ran with WCAG 2.0 and 2.1 A/AA and best-practice tags across 58 settled Chromium states. The final scan found zero violations and zero page errors. Axe marked contrast for manual review in 28 states across public page intros, SVG text, portal navigation, organizer tables, and the simulated format-validation failure. An early Light login scan during a theme switch flagged contrast that cleared after a fresh load with the saved preference and settled transitions. Phase 2.1D should manually verify the flagged text and focus-indicator contrasts and assess theme transitions and first-paint flash. Screen-reader, cross-browser and manual WCAG conformance reviews remain outstanding.

Potential overlap with Phase 2.1D is concentrated in `site-header.tsx`, `leaderboard-tabs.tsx`, `demo-login.tsx`, and `account-settings.tsx`. Preserve the menu target, history handling, focus behavior and credential clearing if those components receive visual changes. Rerun lint, typecheck, `npm test`, the prefixed export and static browser check on the combined revision.

## Public content and repository audit

- Rechecked the official competition and conference facts, public helper, public profiles and image source. The launch copy uses the IEEE task descriptions, date, capacity, location and contact. Unpublished results, metrics, exact submission deadlines and dataset downloads remain absent. Public resources use availability language. The supplied roster remains subject to organizer sign-off. [IEEE competition announcement](https://cdc2026.ieeecss.org/students/student-competition), [IEEE conference homepage](https://cdc2026.ieeecss.org/), [public helper repository](https://github.com/Lukas-Moroz/fish-tracking-coco-tools)
- The Challenge photo is a credited NOAA image and identified as illustrative. The task graphics are original. Inter includes its copyright and SIL Open Font License. The placeholder report has 15 open or optional items, one verified item and five removed items. Internal IDs remain in source and handoff material. [Content sources](CONTENT_SOURCES.md), [asset guide](ASSET_GUIDE.md)
- Reviewed tracked paths, initial untracked paths, public assets, synthetic fixture locations, development docs, environment-variable reads, ignore rules, and the four reachable baseline commits. Historical path and size inventory showed the pre-existing screenshots and illustrative assets. Filename-only secret-pattern checks covered common private-key headers, service tokens, credentials embedded in URLs, and private Google Drive/Docs URL forms. The checks returned no candidates. No restricted data was identified in the inspected paths or static artifact. The scoped review does not establish what may exist in inaccessible history, binary contents, or other working copies.
- Public artifacts were checked for fixture canaries, demo controls, placeholder IDs, filler and private-resource URL patterns, symlinks, and unexpected hidden files. The release contains the single illustrative photograph and the webfont with its license. It excludes `docs/`, test artifacts, and private environment files. The client-visible environment configuration is the repository base path.

## Verification commands

| Check | Result |
| --- | --- |
| Clean `npm ci` from the committed dependency manifests | Passed in a temporary directory. npm reported the existing ESLint 9 package is outside upstream support. |
| `npm run lint` and `npm run typecheck` | Passed. |
| `npm test` | 16 unit tests, 18 public Chromium tests and 13 demo Chromium tests passed. Both Next.js production builds passed. |
| `CDC_APP_MODE=public CDC_BASE_PATH='' npm run build:static` and root `npm run test:static` | Passed. |
| `CDC_APP_MODE=demo CDC_BASE_PATH=/cdc2026-competition npm run build:static` and prefixed `npm run test:static` | Passed. Same-document navigation, trailing-slash hrefs, direct loads, CSS, JS, webfont, photo, gallery redirect, branded 404, and inert demo routes were verified under the actual repository prefix. |
| `npm run placeholders:report` | Passed. |
| `npm audit --audit-level=low` and `npm audit --omit=dev --audit-level=low` | Zero reported advisories in both audits after dependency updates. |
| `actionlint .github/workflows/pages.yml` and local release guard inspection | Passed. GitHub-hosted execution and actual Pages deployment remain unverified. |
| Chromium axe-core and page error audit | 58 states scanned, zero settled violations and zero page errors. Manual contrast items are listed above. |

The initial baseline passed 16 unit, 16 public and 12 demo tests and the prefixed export. During QA, regenerating both sets of route types resolved a stale generated validator after the redundant 404 route was removed. New browser assertions were corrected to select the detection batch by task and expect an empty-file validation message. Those checks passed on rerun.

## Deployment readiness and handoff

The consolidated public preview is ready for the owner's release review. Essential in-scope workflows passed locally. The production portal, approved results, private datasets, and scoring integrations remain future or organizer work. Before publication, complete Phase 2.1D review, confirm the owner-supplied organizer copy, run the build-only workflow on the intended GitHub repository, and review the exact candidate. The [deployment runbook](DEPLOYMENT.md) records Pages settings, owner-approved manual publishing, live checks, and rollback.

Changed files are `.github/workflows/pages.yml`, `package.json`, `package-lock.json`, `scripts/check-static.ts`, `src/app/not-found/page.tsx` (removed), the four components listed above, `account-directory.tsx`, `team-dashboard.tsx`, `submission-form.tsx`, the shared portal contract and mock service, `tests/site.spec.ts`, `tests/portal.spec.ts`, `tests/portal.test.ts`, the Inter license moved to `public/`, `docs/CONTENT_SOURCES.md`, `docs/DEPLOYMENT.md`, and this handoff. Repository settings and the live site remain under the owner's control. All work is local.
