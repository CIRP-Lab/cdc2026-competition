# CDC 2026 engineering handoff for Phase 1.1 and Phase 2A

This checkout contains the verified public site and a working local submission lifecycle for organizer demonstrations. Portal components use the same Tailwind theme and UI primitives as the public pages. The next visual pass can replace portal presentation through the existing service and route contracts.

## Local preview and public safeguards

Use Node 22 LTS and `npm ci`. Run `npm run dev` and open `/portal`, or select **Demo portal** in the header. Development enables the demo by default. Set `CDC_ENABLE_DEMO_PORTAL=false` before starting Next to review development with the demo disabled.

Ordinary `npm run build` produces the public build in `.next`. It omits the portal link and displays an unavailable message on every portal URL. `npm run build:demo` produces a separately enabled build in `.next-demo`. Serve that artifact locally with `npm run start:demo`. Treat the flag as feature availability. Every demo user can select any synthetic identity through the selector.

`npm run build:static` generates a local public export in `out/` and disables the demo even if it was explicitly enabled in the shell. Images use bundled files in the static build. Timeline status labels reflect the export date. Repository base-path configuration and GitHub Pages publication are deferred.

## Routes and ownership

| Route | Behavior | Presentation owner |
| --- | --- | --- |
| `/`, `/gallery`, `/resources`, `/leaderboard` | Existing public pages and navigation. The leaderboard is independent of demo submissions. | Existing Phase 1 components |
| `/portal` | Shared entry and simulated identity selector. Clearing identity returns to public attendee while retaining submissions for the tab. | `DemoIdentitySelector` |
| `/dashboard` | Team-only submission history and submission navigation. | `PortalAccess`, `TeamDashboard` |
| `/submit` | Team-only upload sections for detection, tracking, and prediction. | `PortalAccess`, `SubmissionForm` |
| `/admin` | Organizer-only team counts, combined filters, JSON inspection, open/close and confirmed reset. | `PortalAccess`, `OrganizerDashboard` |

Role routes display an identity-selector link if the active identity lacks the demo role. `src/app/(portal)/layout.tsx` gates the route group and applies the demonstration notice. `src/app/layout.tsx` mounts the provider above all routes when enabled. Keep it at that level so crossing between public and portal pages preserves the active tab's state.

- **Codex engineering** owns `src/types/portal.ts`, `src/services/portal/`, `src/lib/validation/json.ts`, `src/providers/portal-provider.tsx`, route availability, content provenance, and the regression tests. Record any shared contract changes here.
- **Claude Code presentation** can edit `src/components/portal/` and the presentation in `src/app/(portal)/`. Reuse `usePortal()` and the service. Keep identity and file contents out of navigation URLs and preserve the acknowledgement, route guards, availability states, keyboard operation, and accessible feedback. The current demo already provides the complete lifecycle.

## Service contract

`usePortal()` returns `{ service, session }`. `PortalSession` contains the active `DemoIdentity | null`, `status: "open" | "closed"`, and a `revision` used for subscriptions. The provider constructs one service per application runtime and subscribes through `useSyncExternalStore`. Data returned from the service is read-only by contract.

`Demo Organizer` has identity ID `demo-organizer`. `Demo Team 01` through `Demo Team 06` use `demo-team-01` through `demo-team-06` for both identity and team IDs. A public attendee has a null identity.

| Method | Input | Output and error conditions |
| --- | --- | --- |
| `getSession` | None | Current `PortalSession` snapshot. |
| `subscribe` | `listener: () => void` | Returns `() => void` to unsubscribe. Successful state updates notify listeners. |
| `listDemoIdentities` | None | `readonly DemoIdentity[]` for the selector. |
| `selectIdentity` | `identityId: string` | `DemoIdentity | undefined`. Unknown ID leaves the session as-is. |
| `clearIdentity` | None | `void`. Clears the current identity and preserves records and status. |
| `readCompetitionStatus` | None | `CompetitionStatus`, open or closed. |
| `createExampleFile` | `task: CompetitionTask` | A local browser `File` containing invented JSON. |
| `listTeamSubmissions` | None | `readonly Submission[]` for the active team. Other roles throw `PortalAccessError`. |
| `submitFiles` | `{ task: CompetitionTask; files: readonly File[]; syntheticOnly: boolean }` | `Promise<SubmissionResult>`. Success returns a batch ID and one record per file. Failures carry a code and message, plus per-file messages where applicable. |
| `listTeams` | None | `readonly Team[]`. Non-organizers throw `PortalAccessError`. |
| `listOrganizerSubmissions` | Optional `{ teamId?: string; task?: CompetitionTask }` | `readonly Submission[]` matching all provided filters. Non-organizers throw `PortalAccessError`. |
| `inspectSubmission` | `submissionId: string` | `Submission | undefined`. Non-organizers throw `PortalAccessError`. |
| `setCompetitionStatus` | `status: CompetitionStatus` | `void`. Non-organizers throw `PortalAccessError`. |
| `resetDemo` | None | `void`. Restores open status, removes records, and clears identity. Non-organizers throw `PortalAccessError`. The UI asks for confirmation first. |

Example inside an acknowledged team form:

```tsx
const { service } = usePortal();
const result = await service.submitFiles({
  task: "tracking",
  files: [service.createExampleFile("tracking")],
  syntheticOnly: true,
});
if (result.ok) {
  setReceipt(result.batchId);
} else {
  setValidationMessage(result.message);
}
```

## Validation and state behavior

- The upload UI requires acknowledgement before enabling file selection or samples. The service requires the same acknowledgement on submission.
- A batch accepts multiple `.json` files. Each file must be nonempty, parse successfully, have an object or array root, and be at most 5 MiB. The runtime retains a maximum of 20 MiB of input file bytes. Defaults are configurable through `PortalLimits` in the mock service. Parsed values and original JSON text have additional memory overhead.
- The service rejects an entire batch when any file fails. Failure codes are `access-denied`, `submissions-closed`, `session-changed`, `acknowledgement-required`, `invalid-task`, `no-files`, `invalid-files`, and `retained-limit`. A receipt indicates local JSON validation and recording. Resubmissions create separate records.
- Each record stores the task, synthetic team ID, batch ID, filename, byte count, ISO timestamp, parse status, validation messages, parsed content, and JSON text. The organizer inspector displays the text in a React `pre`. Keep it escaped and avoid telemetry or logs containing payloads.
- Client-side navigation and identity switches keep the data. A full reload, new tab, or explicit reset starts from the initial state. Tabs and browsers have independent stores and do not simulate multi-user synchronization.
- There are no official schemas, submission deadlines, real accounts, upload endpoints, storage, or evaluation in the demonstration. The official deadline marker is internal because the public source does not confirm an exact submission deadline.

## Content and test references

The November 30 baseline passed lint, strict TypeScript, the default production build, all four content tests, and all ten Phase 1 browser tests. The earlier review found an offline build failure caused by the font download. Inter and its license are now bundled locally.

The [public sources](CONTENT_SOURCES.md) and [placeholder inventory](PLACEHOLDERS.md) explain the removed restricted-resource references, public helper link, approved illustrative photography, and deferred integrations. Only synthetic examples from `src/services/portal/fixtures.ts` and `tests/fixtures/` are used. Test fixture coverage includes malformed, empty, non-JSON, primitive, oversized, and multiple-file batches.

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build:static`, and `npm run placeholders:report`. The [README](../README.md) lists individual commands. The default and explicitly enabled production builds have distinct browser suites. Final engineering verification passed seven unit tests, 13 public Chromium tests, and six demo Chromium tests. The static export remained demo-disabled with the local-preview flag set, and a separate network-restricted Webpack build passed using the bundled font.

## Pass 3 integration results

Claude Code’s portal screens call the existing service through `usePortal()`. The shared service interface and provider are the same. This pass aligned the identity buttons’ accessible names with their visible text, labeled the keyboard-focusable JSON inspection region, and kept file drops on the submit page from triggering browser navigation. The upload target still requires the synthetic-data acknowledgement and an open demo. The generated-type exclusion was checked with an iCloud-style duplicate.

- Lint, strict TypeScript, seven unit tests, 13 public Chromium tests, and seven demo Chromium tests passed. The demo tests cover data sharing between identities, role guards, open/close, reset, refresh, independent tabs, file drops, and network and browser-storage assertions.
- The default production build and static export kept the portal inactive. The export stayed inactive with the local-preview flag present. Exported photo files matched the three credited NOAA originals byte for byte. The source and generated routes scan found neither restricted Drive links nor the synthetic test payload marker.
- The portal screenshot workflow reproduced all 17 captures in a temporary directory. Axe reported zero automated violations across the tested portal states. Keyboard checks confirmed focus return after closing JSON inspection and initial focus on Cancel in the reset dialog. Axe left some contrast nodes for manual review. Screen-reader validation is still pending.

The local demo is ready for an organizer walkthrough. GitHub Pages deployment and production integration are future work.
