# Phase 2.1A engineering handoff

December 6, 2026 · CDC 2026 Student Competition

## Repository audit

The existing Next.js 16.2.10, React 19, Tailwind 4, TypeScript and Playwright project remains in place. Phase 1 delivered the public pages and placeholder registry. Phase 2A delivered the loopback-only synthetic portal, shared provider, in-memory service, task uploads, organizer filters, and default-disabled portal modes. Lint, type checking, seven unit tests, 13 public and seven demo Chromium tests, and the root static build passed before changes. There were no baseline failures.

Phase 2A could export at the domain root. A GitHub Pages project site still needed repository-path support for images and internal navigation, directory indexes and a Pages-compatible 404. Public navigation formerly hid the portal. The demo had six team identities, lacked account and profile operations, and treated batches primarily as file records. The workspace was unversioned. Git was initialized locally on the user-approved `phase-2.1a` branch.

## Routes and application modes

| Route | Public preview | Local demo |
| --- | --- | --- |
| `/` | Typography-led overview, challenge anchors, limited licensed gallery imagery, timeline and organizer information | Same |
| `/challenge` | Standalone task and dataset overview using the existing sections | Same |
| `/gallery`, `/resources`, `/leaderboard` | Public content and unpublished results | Same |
| `/portal` | Intentional unavailable message linked from the site header | Shared entry, link to login preview, and a development identity shortcut |
| `/login` | Unavailable | Simulated account sign-in with selectable results |
| `/dashboard`, `/submit` | Unavailable | Team dashboard, batch history and task uploads |
| `/account` | Unavailable | Active account settings and team profile |
| `/admin`, `/admin/submissions` | Unavailable | Organizer controls, competition-only counts, and submission filtering and inspection |
| `/admin/accounts` | Unavailable | Provisioned accounts, synthetic password reset, isolated test reset and scenario controls |
| Unmatched URL | Shared 404 with a home link | Same |

`src/lib/application-mode.ts` resolves build availability. An ordinary production build uses `public`, and loopback development defaults to `demo`. Set `CDC_APP_MODE=public` to preview public mode in development. `npm run build:demo` and `npm run start:demo` set `CDC_APP_MODE=demo` and use `.next-demo`. Unsupported values such as `live` resolve to public mode. `CDC_ENABLE_DEMO_PORTAL` is a compatibility alias when `CDC_APP_MODE` is unset. A static export always resolves to public mode. Route-level guards suppress demo content, and the public root omits the demo provider. These flags control availability. Future authorization belongs on the server.

## Theme

`ThemeSelector` in `src/components/theme/theme-selector.tsx` is mounted by the shared header. It can be moved or restyled during the visual pass. `appearance.ts` owns the switch, pre-paint setup and cross-tab preference changes. System follows the browser via CSS `color-scheme`. The default is System, and the sole persistent key is `cdc2026-appearance`.

Use the semantic tokens in `src/app/globals.css`: `--page`, `--surface`, `--surface-strong`, `--strong`, `--body`, `--muted`, `--line`, `--action`, `--action-text`, `--secondary-action`, `--focus`, `--success`, `--warning`, `--error`, `--table` and `--overlay`. The `tone-*` classes provide existing ocean palette variants. Preserve visible focus, text status labels, and keyboard behavior in both appearance modes.

## Demo accounts and shared service

`src/types/portal.ts`, `src/services/portal/contracts.ts` and `mock-service.ts` are the shared contracts and adapter. All portal pages use the existing provider and `usePortal()`. The provider mounts above public and demo routes when enabled.

The fixtures provision Demo Team 01–04 (`demo-team-01` through `demo-team-04`), Demo Organizer (`demo-organizer`), and Demo Test Account (`demo-test`). Public IEEE content retains the announced capacity of six teams. Four is the demo configuration. The role union and provisioned-account collection can represent multiple organizers. Any account can choose only synthetic sign-in outcomes. There is no password entry, password value, token, external provider or network authentication in the demo.

| Operations | Contract |
| --- | --- |
| `listLoginOptions()`, `simulateLogin(identifier, outcome)`, `clearIdentity()`, `expireSession()` | List synthetic account choices and simulate success, failure or expired session. The existing `selectIdentity(id)` remains a development shortcut. An expired session clears the active identity and preserves records in the tab. |
| `readAccount()`, `changeLoginIdentifier(identifier)`, `simulateCredentialChange(outcome)` | Read the signed-in account, edit its synthetic identifier, and preview credential success or failure by changing only a status field. |
| `readTeamProfile()`, `updateTeamProfile(input)` | Read or update the active team’s name, optional biography and member collection. Existing members keep stable IDs. Name-only entries add members, and omitted members are removed. |
| `listProvisionedAccounts()`, `simulateOrganizerPasswordReset(id)` | Organizer-only account directory and reset-required status simulation. |
| `resetTestAccount()`, `resetDemo()` | Reset the single test account or all demo state. The test reset preserves competing teams’ records and account changes, competition availability and the selected scenario. |
| `submissionAvailability(task)`, `maxFilesForTask(task)`, `submitFiles(input)` | Task availability, configurable demo file selection and a local syntax/size check. A failed batch records no files. |
| `listTeamBatches()`, `listOrganizerBatches(filters?)`, `inspectSubmission(id)` | Batch history, organizer filtering and individual synthetic file inspection. Existing per-file methods remain available. |

The test account’s batches carry `teamKind: "test"`. Inspect them through the organizer filter, and exclude them from competition aggregates and future scoring. A refresh resets account changes, profiles, batches, role selection and scenarios. It preserves appearance only.

## Upload states and future integrations

Detection and tracking accept multiple JSON files. Prediction accepts one JSON file per demo batch. These are UI assumptions awaiting the approved production contract. Configurable `PortalOptions` also carries the synthetic identifier convention. The 5 MiB file and 20 MiB retained limits are demo resource limits. The shared mock parser checks local syntax and basic format.

`SubmissionBatch` separates receipt, transfer, validation, evaluation, team, task, timestamp, and files. `SubmissionAvailability`, `SubmissionInteraction`, `SubmissionResult` and `FileIssue` expose readiness, selection, uploading, received and typed failure states. The organizer account page can choose normal, deadline passed, resubmission unavailable, upload failure, validation pending, or evaluation pending. Resubmission blocking applies after the current team has a batch for that task. Pending states are demonstration labels. The public leaderboard stays unpublished and can later consume metric names and values, display precision, rank availability, evaluation state and publication state.

Future work belongs behind a production service adapter: pre-provisioned authentication and session expiry, server-enforced authorization, approved database and private submission storage, server validation, evaluation and publication. The external Python repository remains a public reference link. A structured results adapter can supply metrics after organizer approval.

## GitHub Pages build and checks

Use Node 22, `npm ci`, and `npm run dev`; the local dev server binds to loopback. Install Playwright Chromium with `npx playwright install chromium`. Then run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run placeholders:report`.

For a repository site, build and check using the same prefix:

```sh
CDC_BASE_PATH=/cdc2026-competition npm run build:static
CDC_BASE_PATH=/cdc2026-competition npm run test:static
```

`cdc2026-competition` is a suggested repository name. Omit `CDC_BASE_PATH` for root hosting. The generated `out/` contains directory indexes, static assets, `.nojekyll` and `404.html`. Next navigation handles the prefix and `publicAsset()` handles raw image URLs. Timeline values reflect the build date; static hosting needs a new build to refresh them. Hosting setup and deployment are outside this pass.

## Verification results

- Lint, strict TypeScript, 11 unit tests and 22 Chromium tests passed across the public and local-demo production builds.
- Static browser checks passed at the domain root and under `/cdc2026-competition`. The prefixed check verified same-document navigation, direct routes, gallery image URLs, inactive demo routes, and the 404 link. The static build remained public with `CDC_APP_MODE=demo` set.
- The published asset check found only the three credited NOAA photos under `out/assets/`. The exported JavaScript omitted the demo identity and submission fixture code. The portal privacy regression still checks requests, browser storage, and escaped JSON inspection.
- Testing used Chromium and local static serving. Verify visual polish and screen-reader behavior during the next pass, and confirm the final repository path before configuring Pages.

## Content and Claude Code handoff

See the [placeholder inventory](PLACEHOLDERS.md) and [verified sources](CONTENT_SOURCES.md). The historical hero-photo identifier now locates the same licensed image only in gallery presentations. The named public profile is the contact listed by IEEE, supported by the university faculty page. Collaborating units and the separate CIRP Lab directory remain accurately labeled.

The changes are concentrated in Next configuration, the shared theme and header, public content and challenge page, portal contracts, fixtures and service, the new account and login scaffolds, and integration tests. Maintain `PortalAccess`, route build guards, and `usePortal()`. Use the shared service responses to style scenario states. Keep the local demonstration banner and test-account distinction. Preserve the typography-led hero, gallery and original public task diagrams. Final visual polish and production integration remain separate phases.
