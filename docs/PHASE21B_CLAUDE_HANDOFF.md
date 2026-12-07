# Phase 2.1B handoff: final UI/UX and public content

December 6, 2026 · CDC 2026 Student Competition · Branch `phase-2.1b` (created from `phase-2.1a`; the PRD did not name a branch)

## Summary

Every public page and every simulated portal interface is now implemented, themed (light, dark, system), responsive and exercised by tests. The public site is typography-first, uses only facts from the public IEEE pages and publishes no dataset, statistic, score, or ranking. The portal is a local-only simulation. Nothing in this phase connects to a backend.

## Routes

| Route | Public build | Local demo build |
| --- | --- | --- |
| `/` Overview | Hero, About IEEE CDC, three-task overview with diagrams, dataset overview, verified timeline, organizers, results preview | Same |
| `/challenge` | Objective, dataset context, one section per task (input, expected output, objective, diagram), evaluation approach, public resources, one credited photograph | Same |
| `/gallery` | Redirects to `/challenge` (also in the static export) | Same |
| `/resources` | Official links, public helper repository, contact, FAQ | Same |
| `/leaderboard` | Intentional unpublished state per task, ready for structured results | Same |
| `/portal` | Prelaunch availability page. No login, no upload | Demo entry: sign-in link and identity shortcut |
| `/login` | Same prelaunch page | Simulated sign-in, no registration |
| `/dashboard`, `/submit`, `/account` | Prelaunch page | Team dashboard, three-task submissions, account settings |
| `/admin`, `/admin/submissions`, `/admin/accounts` | Prelaunch page | Organizer dashboard, submission management with inspection, account management |

Application modes are unchanged from Phase 2.1A (`CDC_APP_MODE`, `.next` vs `.next-demo`, static export always public).

## Design decisions

- **Visual language:** academic and typographic. Semantic tokens in `src/app/globals.css`; new shared classes `.field`, `.field-label`, `.hint`, `.notice` variants and disabled button styling. The only imagery is one credited NOAA photograph and original SVG diagrams.
- **Gallery:** consolidated into Challenge. Two of three photographs and `GalleryPreview`/`GalleryGrid` were deleted. Registry IDs stay as `removed`.
- **Official versus editorial text:** official facts live in `src/content/competition.ts` (`conference`, `eligibility`, dates). Editorial copy is in `src/content/site-copy.ts`.
- **Organizers:** `src/content/organizers.ts`. Initials avatars, neutral "Organizing team" label.
- **Placeholder badges** render only when `SHOW_PLACEHOLDER_BADGES=true`. No `PH-*` text is visible by default.
- **Login password field:** the PRD asks for a password field and also forbids collecting real credentials. The field is a masked simulation, the visible text says so, the value is cleared and never passed to the service. Quick-fill uses non-secret identifiers. The same applies to the password-change form.
- **Submissions:** per-file pre-checks reuse the shared `checkJsonFile`/`parseJsonFile`; the service remains the authority. Transfer, validation and evaluation are shown separately and the copy states that "received" and "passed demo checks" are not scores.
- **Modals** use native `<dialog>`. `role="status"`/`"alert"` are used sparingly because tests count them.

## Interface states covered

- **Login:** empty-field errors, loading, success, invalid account, expired session, simulated outcome selector.
- **Team dashboard:** empty state, populated state, per-task summaries, recent history with expandable file lists, links to submissions and settings, sign out. No completion percentages.
- **Account settings:** team name, add/edit/remove members, optional biography, unsaved-change banner, discard, leave-page confirmation, login identifier change, password change with simulated success and failure and confirmation-mismatch error.
- **Submissions:** per task: acknowledgement gate, no selection, selected, valid, invalid file, too large, wrong type, multi-file expandable list (detection and tracking), single file (prediction), uploading, received, failed, closed, resubmission unavailable, batch history. Scenario selector drives deadline passed, upload failure, validation pending and evaluation pending.
- **Organizer:** four synthetic teams, filters and search with clear, batch inspection, file inspection with escaped JSON, account management with isolated test-account reset distinct from full reset, simulated password reset, scenario controls, and deferred capabilities (evaluation, publishing, deadlines, real accounts) shown as intentional unavailable states.

## Files

Added: `src/content/organizers.ts`, `tests/content.test.ts`, `scripts/screenshots-phase21b.ts`, `src/components/ui/notice.tsx`, `src/components/portal/{portal-unavailable,demo-login,account-settings,account-directory,batch-views}.tsx`, `src/components/sections/{about-section,task-details,dataset-section,organizers-section,leaderboard-preview}.tsx`.
Rewritten: `home-hero`, `tasks-section`, portal `portal-shell`, `team-dashboard`, `submission-form`, `organizer-dashboard`, `site-header`, `site-footer`, `theme-selector`, `page-intro`, leaderboard components, the five public pages and `src/content/{site-copy,resources,gallery,placeholders}.ts`.
Removed: two photographs, `gallery-preview`, `gallery-grid`, `overview-section`, `account-views`, the Phase 2A and 1 screenshot sets and their scripts (replaced by `docs/screenshots/phase21b/`).

## Tests and verification

- Final run: lint and strict TypeScript clean; `npm test` passed with 16 unit tests, 16 public Chromium tests and 12 demo Chromium tests. Static export passes at the domain root and under `/cdc2026-competition`.
- Tests changed because the UI intentionally changed: login now goes through the sign-in form; dashboard and organizer assertions look for "Most recent batches" and "Submission management"; gallery tests assert the redirect; keyboard-navigation tests expect Leaderboard after Resources; the placeholder test requires source markers to match the registry exactly. Accessible names that Codex's tests relied on were preserved.
- New tests cover content policy (no dataset or download links, no fabricated numbers, official facts), organizer roster, login errors, profile editing and unsaved-change handling, credential simulation, expanded file lists, closed and resubmission states, and the test-account reset.
- Screenshots (synthetic data only) are in `docs/screenshots/phase21b/`: public pages in light and dark at 1440, tablet 768 and mobile 390; sign-in with errors; team dashboard empty and populated; submission page with valid, invalid and recorded states; account settings with unsaved changes; organizer dashboard, submission management, batch and file inspection, account management; mobile versions of the portal pages. Regenerate with `npm run screenshots` (needs both servers).
- Visual review fixes: a decorative box in the hero graphic overlapped the date list; the developer-shortcut select collapsed to nothing on mobile.

## Accessibility and responsiveness

Built to WCAG 2.2 AA principles: semantic landmarks, one `h1` per page, visible focus, text labels alongside colour, form errors tied to fields, reduced-motion respected, tables in focusable scroll regions. **No formal audit, automated contrast scan, or screen-reader test was performed. Do not claim compliance.** Layouts were reviewed at 390, 768 and 1440 in Chromium only.

## Content that needs a human decision

1. **Organizer roster and biographies** were supplied by the project owner. Only Monique Chyba is named by IEEE. Ask each organizer to review their entry (`src/content/organizers.ts`).
2. **No headshots or logos.** No source states reuse terms.
3. **GitHub helper repository:** the owner's identity and the license are unverified. The site links to it as a public helper and does not redistribute it.
4. **Registration deadline and early-October material timing** are shown as announced; the status labels derive from the build date, so redeploy to refresh them.
5. The conference homepage and the competition page may change; re-verify dates before launch.

## Known limitations and gotchas

- iCloud Drive creates `* 2*` duplicates inside `.next`, `.next-demo` and `out`, which can break `tsc` or the build. Delete only those duplicates in generated folders (or move the repo out of iCloud).
- `npm run build` and the static build both write `.next`; a dev server running at the same time may need a restart.
- All portal behaviour is simulated in browser memory. Deferred: real authentication, storage, validation, evaluation, publication, deadline enforcement.
- Not pushed and no pull request opened.

## Next steps

Confirm the roster with organizers, get headshot permission if wanted, supply approved results format for the leaderboard adapter, a formal accessibility pass, and backend integration behind the existing `PortalService` contract.
Screenshots in `docs/screenshots/phase21b/` (referenced above) were superseded by `docs/screenshots/phase21d/` in Phase 2.1D.
