# CDC 2026 visual handoff

Frontend MVP for the organizer review. Built on the Codex foundation without changing `src/types/` or the placeholder registry conventions. Screenshots at 390, 768, and 1440 px are in [`docs/screenshots/`](screenshots/) (production build, so placeholder badges are hidden).

## Pages delivered

| Route | What it contains |
| --- | --- |
| `/` | Hero, overview, three tasks, dataset and evaluation, gallery preview, timeline, leaderboard preview, organizers, footer |
| `/gallery` | Responsive grid, accessible lightbox (native `<dialog>`: Escape, arrow keys, focus return), credits, illustrative-image notice |
| `/leaderboard` | Detection / Tracking / Prediction tabs (keyboard arrows, `#task` deep links), empty states, table ready for real data |
| `/resources` | Official info and rules, dataset availability, specifications, dates, contact, submissions notice, FAQ |

## Visual decisions

- **Palette and tokens** are in `src/app/globals.css` (`@theme`). The PRD colors are used as given. Added: `abyss` (footer), `teal-deep` (accent text on light sections), `fog` (muted text on dark), `ink` and `ink-soft` (text on Sea Mist), `sand` (second color in concept diagrams only). Every text/background pair was checked for WCAG AA (lowest: teal-deep on mist, 5.3:1). Teal is never used for body paragraphs.
- **Tone classes** (`tone-navy | ocean | mist | abyss`) set semantic CSS variables (`--strong`, `--body`, `--muted`, `--accent`, `--line`, `--surface`), so one component works on dark and light sections. Section rhythm: navy, ocean, mist, navy, ocean, navy, mist.
- **Typography:** Inter via `next/font/google` (downloaded at build time; if builds must work offline, swap to a self-hosted font in `layout.tsx`). Tabular numerals for dates and numbers.
- **Radii:** cards `0.875rem`, controls `0.625rem`, pills full. Shadows are not used.
- **Motion:** one CSS entrance animation on the hero text, smooth anchor scrolling, hover color transitions. All disabled under `prefers-reduced-motion`. No animation libraries.
- **Task visuals:** each task shows its registry photograph plus a hand-drawn SVG concept diagram captioned "Schematic only, not competition data." Nothing is drawn over the photographs, so no decoration can read as algorithm output. Hero corner brackets are purely decorative.
- **Placeholder badges:** `PlaceholderBadge` shows the registry ID on every temporary image and notice in dev. Hidden in production unless `SHOW_PLACEHOLDER_BADGES=true`. Photographs always carry a visible "Illustrative photograph · credit" caption regardless of the flag.
- **Submissions:** header and footer show a dashed "Submissions · Not yet open" link to `/resources#submissions`. No button implies real submission.

## Content decisions

- Verified facts still come from `src/content/competition.ts` and `resources.ts`. Connecting prose, the FAQ, and display headings are in the new `src/content/site-copy.ts`, each restating the official page or making no claim about data or metrics.
- **Timeline states:** `src/lib/timeline.ts` labels milestones "Date passed" / "Next milestone" / "Upcoming" using today's date in Honolulu. The undated "Early October 2026" item is marked passed once the following dated item has passed. This labels the schedule only. It does not claim delivery. The homepage revalidates hourly so labels stay current.
- **Registration:** the October 15 deadline has passed as of this build date. The hero therefore does not invite visitors to register. Please confirm whether the organizers want any registration wording.
- **Frame viewer: omitted.** The registry has no cleared consecutive frames, and the PRD forbids presenting unrelated images as a sequence. `PH-GALLERY-SEQUENCE-001` stays reserved.
- **Gallery filters: omitted.** All three images are underwater scenes, so there is nothing to filter. Detection/tracking/prediction labels are deliberately not applied to stock photos.

## Changes outside presentation files (please review)

| Change | Reason |
| --- | --- |
| `src/content/gallery.ts`: added `parrotfish-guam` item (uses `PH-HERO-001`) and `usedBy` entries in `placeholders.ts` | Only two gallery stills existed. A third makes the homepage preview and gallery grid complete. No interface changed. |
| `tests/site.spec.ts` rewritten where the new layout changed behavior | "Home" nav link replaced by the logo; Submissions is now a status link; leaderboard shows one task at a time; gallery now has 3 images; the failure test uses `.first()` because several images fall back. Added tests for the mobile menu, lightbox, leaderboard tabs, and horizontal overflow at 390/768/1440. |
| `page.tsx`, `layout.tsx`, section components, `site-navigation.ts` (removed; navigation labels moved to `site-copy.ts`) | Presentation composition. |
| `AssetImage` gained `fit="cover"` and `className` props. `LeaderboardSection` takes a resolved `statusMessage` | Needed for fixed-aspect crops and for the client-side tab component. |
| `scripts/screenshots.ts` and `npm run screenshots` | Reproducible review screenshots. |

No change was made to `src/types/*`.

## Verification

`npm run lint`, `typecheck`, `test:content`, `build`, and all 10 Playwright tests pass. Manually reviewed in a browser at 390, 768, and 1440 px: no horizontal overflow on any route, mobile menu works, lightbox keyboard behavior works. A scripted audit found one `h1` per page, no skipped heading levels, no unnamed links or buttons, no missing alt text, and no duplicate IDs. Not done: screen-reader testing, and automated axe/Lighthouse runs.

## Unfinished items and recommendations

1. Replace the three NOAA stills with cleared competition imagery (see `ASSET_GUIDE.md`). Hero wants at least 2400 px wide, landscape.
2. Obtain organizer logos for `PH-ORGANIZER-LOGO-001`. The slot is reserved in the Organizers section.
3. When results exist, the leaderboard table needs sort controls (data already carries `sortable` flags) and a decision on how to show score direction.
4. If sequential frames are cleared, build the viewer from `PH-GALLERY-SEQUENCE-001` on `/gallery`.
5. Add Open Graph / social preview image and favicon (none exist yet).
6. Run an axe or Lighthouse pass and a screen-reader check before launch. Codex's final engineering verification should repeat on the production build.
