# CDC 2026 engineering handoff

The project is ready for Claude Code’s visual implementation. The current pages use semantic HTML and baseline Tailwind styles to make routes, content, and accessibility behaviors reviewable. Design and responsive polish belong to the visual phase. This checkout targets conventional Node.js hosting for the lab.

## Routes and design entry points

| Route | Purpose | Presentation files |
| --- | --- | --- |
| `/` | Competition homepage with Overview, Challenge, Dataset, Timeline, and Organizers anchors | `src/components/sections/` |
| `/gallery` | Credited illustrative stills | `src/app/gallery/page.tsx`, `src/components/gallery/` |
| `/leaderboard` | Detection, tracking, and prediction availability | `src/app/leaderboard/page.tsx`, `src/components/leaderboard/` |
| `/resources` | Official links, registered-team materials, contact, and submission availability | `src/app/resources/page.tsx` |
| `/not-found` and unmatched paths | Shared 404 screen and homepage link | `src/app/not-found.tsx` |

The shared shell lives in `src/app/layout.tsx` and `src/components/layout/`. Keep navigation targets, main and section landmarks, descriptive link names, and visible focus styles when changing the layout. `src/components/ui/` contains the shared intro and responsive image renderer. Tailwind is configured and Lucide is available. The visual owner can add shadcn/ui primitives where appropriate.

## Content and backend integration

- `src/types/competition.ts` defines competition, task, resource, gallery, and leaderboard contracts. Record contract changes here and in the handoff during visual work.
- `src/content/` contains the local records. Pages retrieve them through the asynchronous `CompetitionDataSource` in `src/lib/data/competition.ts`. The pages currently prerender. When results move to a backend, choose a Next.js caching or request-time rendering policy at that point.
- `src/content/placeholders.ts` is the canonical replacement registry. `src/lib/data/assets.ts` resolves available local media, and `AssetImage` also handles browser image errors.
- Leaderboard data declares publication status, metric definitions, sortable flags, and ordering rules. For the MVP, all three task datasets are empty. The result table can display rows and metric columns from approved data. A future adapter should validate metrics and enforce publication and ordering rules before returning data, and the UI can use sortable flags to expose controls.
- The Submissions navigation link goes to `/resources#submissions`. It reserves an entry point for a future portal.

## Inputs still pending

- Obtain cleared competition photography or footage if the organizers want it displayed. The current NOAA stills are labeled as illustrative.
- Obtain approved data and technical documentation access instructions for their intended audience.
- Obtain published results and evaluation metadata before switching any task out of the awaiting-results state.
- The optional frame viewer is reserved for cleared, consecutive frames from the same clip. Organizer logo space is optional and pending artwork permission.

The placeholder inventory maps these items to exact IDs and usage. The visual phase can proceed with the current content.

## Verification

A separate production build verified that changing the hero image reference, a gallery image reference, and the training-data notice by ID updates the relevant pages through the registry. The check required no layout edits.

From the project directory, run `npm ci` and `npx playwright install chromium` for a clean setup. Then run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run placeholders:report`. Run `npm run dev` for layout work. After the visual phase, Codex should repeat the engineering checks and verify the final layout and accessibility on the production build.
