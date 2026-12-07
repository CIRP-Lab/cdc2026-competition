# Phase 2.1D visual QA and design freeze

December 6, 2026 · Worked sequentially on the consolidated `main` (starting revision `810c928`, clean tree). No other branch was used or resumed. Nothing was pushed, deployed, or force-updated.

**Implementation commit:** `16e1d07` (see the last section).

## Scope and method

Reviewed the Phase 2.1C result in Chromium (Playwright) against production builds: public mode on port 3210 and local demo mode on port 3212, using synthetic identities and invented JSON only. Reviews combined screenshot inspection with scripted checks. Scripted checks were throwaway tools kept outside the repository, so they are described rather than shipped:

- **Contrast:** every visible text node's colour was resolved (including alpha and ancestor opacity), composited over its effective background and compared with 4.5:1 (3:1 for large text). This is my own calculation, not axe. Text over gradients or images is flagged but not measured.
- **Layout:** document-level horizontal overflow, interactive targets under 24 × 24 CSS px, broken images, and visible `PH-*`, lorem, TODO or "placeholder" text.
- **Structure:** one `h1` per page, no skipped heading levels, form controls without labels, images without alternatives, vague link text, page titles and language.
- **Public wording:** a scan of every route in the public build for demo-only vocabulary.

Not available or not done: screen-reader testing, browsers other than Chromium, a physical device, and a formal WCAG audit. No conformance claim is made.

## Pages and states reviewed

| Area | Pages and states | Widths | Themes |
| --- | --- | --- | --- |
| Public | Overview, Challenge, Resources, Leaderboard, Portal, Gallery alias, 404, and each restricted route in public mode | 390, 768, 1440 | Light, Dark; System checked through the stored-preference and browser-preference paths already covered by Phase 2.1C tests |
| Demo | Identity selector, sign-in (empty, failed, success), team dashboard (empty, populated), submissions (gated, many files including a very long filename, invalid JSON, recorded), account settings (unsaved changes), organizer dashboard, submission management, batch and JSON dialogs, account management, leave-without-saving and reset dialogs | 390, 768, 1440 | Light, Dark |
| Navigation | Mobile menu open and closed, skip link, keyboard focus rings | 390, 1440 | Light, Dark |

Totals: 36 public and 84 demo scripted states, plus visual review of the dialogs at 390 and 768.

## Defects resolved

| Severity | Defect | Fix |
| --- | --- | --- |
| P1 | In the public build every portal route showed a demo-specific tab title (for example "Demo portal", "Submit synthetic JSON", "Demo team dashboard") above the prelaunch notice. This described controls the public site does not have. | New `src/lib/portal-metadata.ts`. All eight portal pages use it. Public builds title the page "Competition Portal"; demo builds keep their titles. A browser test asserts it. The static export was confirmed to contain the new title. |
| P1 | The JSON-inspection and batch dialogs squeezed the title into a narrow column beside the Close button at 390 px, and the explanatory text was 12 px. | Header stacks on small screens, Close button aligns left, description is 14 px. Unchanged at tablet and desktop. |
| P2 | The disabled upload zone (shown before the synthetic-data acknowledgement) dimmed its helper text below 3:1 in Light. | Opacity raised from 60% to 90%. It is still visibly disabled by border, cursor and the adjacent "Required before file selection is enabled" message. |

Everything else reviewed held up, so no broader redesign was made.

## Findings by PRD area

- **Overview:** typographic hero, no background photograph, official links prominent, organizer section professional. The hero graphic's decorative box was already moved clear of the date list in Phase 2.1B.
- **Challenge:** three tasks clearly distinguished, original diagrams labelled "Illustrative diagram. Invented positions, not competition data", one credited NOAA photograph labelled illustrative. No restricted links or downloads.
- **Gallery:** consolidated into Challenge. The `/gallery` route redirects there, including in the static export.
- **Leaderboard and public portal:** both read as intentional states, show no scores, rankings or empty tables, and offer contact and navigation alternatives. No input or button exposed in public mode.
- **Organizer profiles:** Monique Chyba, Huaijin Chen, Lukas Moroz and Peter Law; spellings match the sources recorded in `docs/CONTENT_SOURCES.md`. Initials avatars, no headshots, no invented titles. The layout was stable at all three widths.
- **Login and account:** purpose clear, no registration, labelled fields, visible simulation notice, and no real-password prompt. Errors appear beside fields.
- **Team and organizer portal:** team identity visible in the shell; tasks distinguishable; many-file and long-filename cases did not overflow; tables scroll inside focusable regions only; test-account activity is separated and excluded from competition counts; the two reset actions are clearly different. Wording never implies an official receipt or validation.
- **Responsive:** zero page-level horizontal overflow in all 120 scripted states. The mobile menu opens and closes, and dialogs fit within the viewport and scroll internally.

## Accessibility observations

- Scripted contrast calculation: **no text below 4.5:1 (or 3:1 large) in any public state, and none in any demo state except the gated upload zone** noted above, now improved. This addresses the manual-contrast items Phase 2.1C left open for the public intros, portal navigation and organizer tables. SVG text was not measured; the task diagrams were reviewed visually.
- Focus indicators are a 2 px teal outline with a 3 px offset in both themes and were clearly visible on navigation links, the skip link and buttons.
- One `h1` per page and no skipped levels on the pages checked; every form control labelled; no image without an alternative; no vague link text; `lang="en"`.
- The remaining small targets are the 20 px acknowledgement checkbox, whose label makes the effective target larger.
- Theme preference is applied by a pre-paint script, so no theme flash was observed; theme switching was not specifically exercised under every transition. `prefers-reduced-motion` disables animations and transitions.
- Still outstanding: screen reader testing, cross-browser checks, and a manual WCAG 2.2 review.

## Screenshots

`docs/screenshots/phase21d/` (49 images, about 16 MB, outside the deployed `out/` bundle; they replace the superseded `phase21b` set). Regenerate with `npm run screenshots` against local servers on 3210 (public) and 3212 (demo).

| PRD item | Files |
| --- | --- |
| Overview, light and dark | `01-overview-desktop-dark`, `02-overview-desktop-light` |
| Challenge, Resources, Leaderboard | `03`/`04-challenge-*`, `05-resources-desktop-dark`, `06`/`07-leaderboard-*` |
| Organizer profiles | the Organizing team section of the overview images |
| Public portal unavailable | `08`/`09-public-portal-desktop-*`, `14-public-portal-mobile-light` |
| Local login | `20-1`/`20-2` (dark), `30-1`/`30-2` (light), `40-1`/`50-1` (mobile) |
| Team dashboard | `20-3`, `20-6`, `30-3`, `30-6`, `40-3`, `50-3` |
| Submission page | `20-4`, `20-5`, `30-4`, `30-5`, `40-2`, `50-2` (mobile) |
| Account settings | `20-7`, `30-7` |
| Organizer dashboard and inspection | `20-8` to `20-12`, `30-8` to `30-12`, `40-4`/`40-5`, `50-4`/`50-5` |
| Mobile public site | `12-overview-mobile-light`, `13-challenge-mobile-dark`, `15-leaderboard-mobile-light` |

Intermediate review captures were kept outside the repository.

## Remaining publication blockers

None found in the frontend. Owner actions that gate publication, unchanged from earlier phases:

1. Organizer sign-off on the supplied roster and biographies.
2. The GitHub helper repository's owner and license remain unverified. It is linked, not redistributed.
3. Re-verify the dates and links on the IEEE pages immediately before publication.
4. Run the build-only Pages workflow on the intended repository and review the exact candidate. Deployment is the owner's decision.

## Optional refinements (P2, not done)

- Wider browser coverage and a screen-reader pass.
- Measure the contrast of SVG diagram text formally.
- The skip link overlaps the logo when focused. It is transient and legible.
- The 20 px checkbox could be enlarged.
- A shared status-chip component would remove a few near-duplicate chip class lists.
- Screenshots could be generated by CI rather than committed.

## Files modified

`src/lib/portal-metadata.ts` (new); the eight `src/app/(portal)/**/page.tsx` files (metadata only); `src/components/portal/organizer-dashboard.tsx` (dialog headers); `src/components/portal/submission-form.tsx` (disabled zone opacity); `tests/site.spec.ts` (title assertion); `scripts/screenshots-phase21b.ts` (default output directory); `README.md`; `docs/PHASE21B_CLAUDE_HANDOFF.md` (screenshot note); this document; `docs/screenshots/phase21d/` added and `docs/screenshots/phase21b/` removed.

No changes were made to the shared service, domain types, application-mode logic, deployment workflow, dependency manifests, fixtures or the Phase 2.1C functional fixes (menu target, history handling, focus restore, credential clearing). Because this pass ran on top of Phase 2.1C, there are no merge conflicts to resolve.

## Verification on this revision

| Check | Result |
| --- | --- |
| `npm run lint`, `npm run typecheck` | Passed |
| `npm test` | 16 unit, 18 public Chromium and 13 demo Chromium tests passed |
| `build:static` and `test:static`, public mode at the domain root | Passed |
| `build:static` and `test:static`, `CDC_APP_MODE=demo` with `CDC_BASE_PATH=/cdc2026-competition` | Passed. Demo routes stayed inert and show the prelaunch page. |
| `npm run placeholders:report` | Passed |
| Public restrictions | Public build and export expose no sign-in, upload, organizer or account controls and no demo titles. Direct visits to every portal route show the prelaunch page. |
| Local portal | All demo workflows exercised by the scripted passes and e2e suite still function. |
| Sensitive material | The change set adds only code, documentation and synthetic screenshots. No datasets, credentials, private URLs or unapproved assets were introduced and no dependencies changed. |

## Final visual readiness assessment

Ready for project-owner review and authorized publication from a visual and interaction standpoint. The design baseline is frozen. Subsequent work should concentrate on real submission and evaluation functionality. This assessment covers only the checks listed above; it is not a WCAG conformance statement.

## Commit

Implementation commit: `16e1d07` on `main`. This document is updated by a documentation-only successor commit.
