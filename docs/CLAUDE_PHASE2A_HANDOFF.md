# Phase 1.1 and Phase 2A visual handoff

Presentation pass on top of Codex's Phase 2A service, provider, and baseline portal. All portal UI reads and writes through `usePortal()` and the shared mock service. No state, fixtures, authentication, or storage were added. Screenshots use invented synthetic content only and are in [`screenshots/phase2a/`](screenshots/phase2a/) (portal) and [`screenshots/`](screenshots/) (public, captured from the demo build).

## Pages

| Route | What changed |
| --- | --- |
| `/portal` | Selector rebuilt: organizer and team identity cards, "how the demo works" steps, a does / does-not list, return-to-public-site. Cards are the continue action (see Known issues). |
| `/dashboard` | Team header with status chips, four summary tiles, three task-status cards, submission history rows (task, filename, timestamp, size, JSON status, submission ID), intentional empty state. |
| `/submit` | Acknowledgement and status card, then three task sections: number, description, drop zone / file picker, built-in example, selected-file list with per-file checks, remove, confirm, receipt or error. |
| `/admin` | Simulated controls, derived metrics, team-by-task table, filtered submissions table, JSON inspection dialog, accessible reset confirmation, evaluation and publication notice (informational only). |
| `/`, `/resources`, `/gallery`, `/leaderboard` | Task illustrations replaced (below). Codex's updated content integrated without layout changes. |

## Components

New: `portal-shell.tsx` (persistent demo banner, portal toolbar, quick identity switch), `portal-header.tsx`, `json-status.tsx`, `portal-dev-notes.tsx`; `src/content/portal-copy.ts` (portal wording); `src/lib/format.ts` (size and time formatting); `scripts/screenshots-portal.ts`.
Rewritten: `demo-identity-selector`, `portal-access`, `team-dashboard`, `submission-form`, `organizer-dashboard`, the four `(portal)` pages and layout, `task-diagrams.tsx`, `tasks-section.tsx`.
Small edits: `site-header.tsx` (Portal entry styled as a dashed pill with an icon, active across portal routes), `leaderboard-section.tsx` (scroll wrapper positioned, see Defects fixed).

## Service contracts consumed

`getSession`, `subscribe`, `listDemoIdentities`, `selectIdentity`, `clearIdentity`, `listTeamSubmissions`, `createExampleFile`, `submitFiles`, `listTeams`, `listOrganizerSubmissions`, `inspectSubmission`, `setCompetitionStatus`, `resetDemo`, `limits`. The UI also calls the shared helpers `checkJsonFile` and `parseJsonFile` from `src/lib/validation/json.ts` for an informational per-file check on selection. The service stays the authority: Confirm remains enabled and a bad batch is rejected by `submitFiles`, with its messages shown in the alert. **No contract changes were needed.**

## Visual decisions

- Public pages keep the Phase 1 expressive style. Portal pages are a restrained dashboard: compact `h1`, hairline-separated summary tiles, no gradients or animation beyond a reduced-motion-safe spinner.
- **Demo labeling:** the exact required banner is on every portal page, above a toolbar showing the active simulated identity ("Simulated team", "Simulated organizer", "No identity"). Receipts say "Demo receipt", "recorded locally", "JSON syntax check passed", and "temporary… does not confirm an official competition submission". Evaluation shows "Unavailable in demo". The words "official", "secure", and "verified" are never used for portal outcomes. `portalNotice` in `src/content/portal.ts` now holds the specified banner sentence.
- **Switching identity:** toolbar link "Switch demo identity" plus a quick-switch select. Both are client-side navigation. Switching to a team on `/submit` stays on `/submit`. Records survive.
- **Status never relies on color:** chips and states carry text plus an icon (valid, problem, closed lock, checking spinner).
- **Public task visuals:** stock photos are removed from the three task rows. Original SVG diagrams replace them: detection (five fish, dashed boxes labeled "fish"), tracking (three fish across four time steps with ID labels), prediction (six observed and ten predicted positions, "up to 10 predicted frames"). Each is captioned "Illustrative diagram. Invented positions, not competition data, footage, or model output." Hero and gallery photos are unchanged.
- **Placeholders:** developer-only badges and a "Developer notes" panel list the registry IDs (PH-AUTH-001, PH-AUTHORIZATION-001, PH-STORAGE-001, PH-DATABASE-001, PH-SUBMISSIONS-001, PH-VALIDATION-001, PH-DEADLINE-001, PH-EVALUATION-001, PH-PUBLISH-001, PH-TEAM-001) on the pages where mock behavior stands in for them. They render from server pages only, and only in development or when `SHOW_PLACEHOLDER_BADGES=true`, so they never appear to visitors and cannot cause hydration mismatches. All `PLACEHOLDER[...]` source markers are preserved.

## Responsive and accessibility review

Reviewed from scripted Playwright captures at 390 px (mobile), 768 px (tablet, public pages), and 1440 px (desktop), plus a measured overflow check. The portal tables scroll inside focusable labeled regions on small screens; typography is not shrunk. Not done: screen-reader testing, axe/Lighthouse, tablet captures of the portal pages.

Built in: keyboard-operable controls and visible focus ring on the drop zone; labeled form controls; `<dialog>` modals for inspection and reset (focus trap, Escape, focus return); a polite live region announcing file counts and check results; `role="alert"` for rejected batches; `role="status"` for receipts and submission availability; `scope`d table headers; reduced-motion support.

## Defects found and fixed during review

- **Mobile page-wide horizontal overflow** on `/admin`: the `sr-only` "Inspect" header cell is absolutely positioned, so it escaped the table's scroll container and widened the layout viewport. Scroll wrappers are now `relative`. The same latent issue is fixed in the public leaderboard table wrapper, which would have appeared once rows exist.
- Receipt IDs and filenames broke mid-word; the organizer filename column wrapped per character. Both fixed.

## Changes to Codex-owned files (please review)

| File | Change | Why |
| --- | --- | --- |
| `tests/portal.spec.ts` | Team-overview check now counts `rowheader`s instead of headings. Reset flow uses the in-page dialog instead of `window.confirm`. | The team overview is a real table, and a custom dialog is accessible and testable. Everything else is unchanged. All 6 demo tests pass. |
| `src/content/portal.ts` | `portalNotice` text. | Specified banner wording. |
| `package.json`, `README.md` | `screenshots:portal` script and link. | Reproducible screenshots. |

## Verification

`npm run lint`, `typecheck` (see note), unit tests, the default build with 13 public Chromium tests, and the demo build with 6 portal tests all pass, including the check that the default build exposes no portal. I did not run `build:static`.

## Known issues and notes for integration

1. **iCloud duplicates break type-checking.** iCloud Drive created copies such as `.next/types/cache-life.d 2.ts`, which cause `Duplicate identifier` errors in `tsc` and `next build`. They are in generated folders only. Deleting `.next/**/* 2*` fixes it. Consider keeping the repo outside iCloud-synced folders or excluding `.next` and `.next-demo`.
2. **Selector has no separate Continue button.** Choosing an identity card is the continue action, which keeps Codex's tests and one-click flow. A "Continue as {identity}" button appears once an identity is active.
3. **Per-file checks read each file twice** (once on selection, once on submit). Fine at demo limits. A service-level `validateFiles` would remove the duplication if Codex prefers.
4. **`Submission.parsingStatus` is only `"parsed"`.** Failed files are never recorded, so the history cannot show a failure state. Matches the contract.
5. **Stale registry metadata:** `PH-HERO-001`, `PH-GALLERY-001`, and `PH-GALLERY-002` still list `tasks.*.mediaAssetId` in `usedBy`, but the task rows no longer render those photos (the gallery and hero still do). `tasks[].mediaAssetId` is now unused by the UI. Left untouched because the registry is Codex-owned.
6. Registration wording was deliberately kept out of the hero (the October 15 deadline has passed). No submission deadline or countdown is shown anywhere.

## Deferred and recommended next steps

P2 items not built: table sorting, JSON copy/download. Drag-and-drop was added because it was a few lines and does not affect the standard picker. Recommended: screen-reader and axe pass, portal tablet captures, then Codex's integration review repeating the full demo workflow on the demo build and the default-public safeguard checks.
