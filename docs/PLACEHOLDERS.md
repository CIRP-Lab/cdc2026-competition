# Placeholder inventory

`src/content/placeholders.ts` is canonical. Run `npm run placeholders:report` for lifecycle state, current use, and replacement instructions. `placeholder` means unresolved, `awaiting-approval` requires clearance, `verified` and `replaced` mean resolved, and `removed` preserves a historical ID for retired content. An unavailable image renders an image fallback.

| ID | State | Current use or next step |
| --- | --- | --- |
| `PH-HERO-001` | Unresolved | Credited Guam parrotfish still on the homepage gallery preview and gallery. Replace its reference, alt text, and credit in the registry and update the linked gallery caption. |
| `PH-GALLERY-001` | Unresolved | Credited Baker Island anthias still in the gallery and gallery preview. Update the registry and `reef-anthias` caption when replacing it. |
| `PH-GALLERY-002` | Unresolved | Credited Atlantic roughy still in the gallery and gallery preview. Update the registry and `atlantic-roughy` caption when replacing it. |
| `PH-DATASET-001` | Removed | Former dataset access panel. The homepage retains a verified general overview. |
| `PH-SPECIFICATIONS-001` | Removed | Former technical specifications access panel for registered teams. |
| `PH-PUBLIC-REFERENCE-001` | Resolved | Verified public helper repository linked from Resources. |
| `PH-SUBMISSIONS-001` | Unresolved | Reused for the future official submission API. The mock service records synthetic files in memory. |
| `PH-LEADERBOARD-001` | Unresolved | Detection publication state. Connect approved detection results when released. |
| `PH-LEADERBOARD-002` | Unresolved | Tracking publication state. Connect approved tracking results when released. |
| `PH-LEADERBOARD-003` | Unresolved | Prediction publication state. Connect approved prediction results when released. |
| `PH-ORGANIZER-LOGO-001` | Awaiting approval | Reserved organizer artwork slot. Obtain artwork permissions before using it. |
| `PH-GALLERY-SEQUENCE-001` | Awaiting approval | Reserved gallery feature. A future viewer requires approved consecutive frames. |
| `PH-AUTH-001` | Unresolved | Demo identity selector. Replace with approved real authentication in a separate adapter. |
| `PH-AUTHORIZATION-001` | Unresolved | Client-side role and team checks. Future production enforcement belongs on the server. |
| `PH-STORAGE-001` | Unresolved | Temporary browser memory for files. Future storage requires an approved private service. |
| `PH-DATABASE-001` | Unresolved | Runtime store. Future persistence belongs in the production adapter. |
| `PH-VALIDATION-001` | Unresolved | Demo JSON checks. Official validation requires organizer-approved specifications. |
| `PH-DEADLINE-001` | Unresolved | Internal marker for a publicly verified submission deadline. The demo uses manual availability controls. |
| `PH-EVALUATION-001` | Unresolved | Evaluation is deferred pending an approved pipeline. |
| `PH-PUBLISH-001` | Unresolved | Public results await an authorized publication workflow. |
| `PH-TEAM-001` | Unresolved | Four fictional teams and a noncompetitive test account. Use approved team records in a production adapter. |

Task illustration rows use independently drawn schematics. The task-to-photo content references are reserved for future use.

For replacements, find the ID and `usedBy` field in the registry. For image replacements see the [asset guide](ASSET_GUIDE.md). Update source and permission records, then run the content tests and report. Use the [Phase 2A handoff](CODEX_PHASE2A_HANDOFF.md) for service and route boundaries.
