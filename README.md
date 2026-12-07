# CDC 2026 Student Competition Repository

Local Next.js website for **Modeling Life Underwater**, a fish detection, tracking, and prediction challenge. Phase 2.1B finishes the public interface and the simulated portal: light, dark and system themes, typography-led pages, a prelaunch public portal state, and a local demo with simulated sign-in, account settings, three-task submissions, and organizer review.

## Run locally

Use Node.js 22 LTS and npm. The included `.nvmrc` selects Node 22.

```sh
npm ci
npm run dev
```

The development server binds to loopback. Open [127.0.0.1:3000](http://127.0.0.1:3000) and select **Demo portal** in the header. Open the sign-in page and use any synthetic identifier such as `demo-team-01` (the password field is simulated and its value is discarded), or choose an identity. Acknowledge synthetic-only input and add a built-in example or select your own independently invented JSON. Switch to **Demo Organizer** to inspect the results, filter submissions, and simulate opening or closing submissions.

Demo state stays in the current tab’s memory. Refresh or open a new tab to start over. Only appearance persists. The public build includes a portal information page and disables demo controls.

## Local authentication backend

For the persistent local portal, follow the [Phase 2B authentication handoff](docs/PHASE2B_AUTH_HANDOFF.md). The setup uses a loopback Cloudflare Worker and a simulated D1 database with six synthetic accounts. The [Phase 2B.3 profile handoff](docs/PHASE2B_PROFILE_HANDOFF.md) covers onboarding and private local R2 photos.

## Build and verify

| Command | Checks or output |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | Next.js route types and strict TypeScript |
| `npm run test:content` | Content and placeholder checks |
| `npm run test:unit` | Content, portal service, and validation tests |
| `npm run test:auth` | Isolated local D1 and R2, Worker authentication, and Chromium onboarding checks |
| `npm run build` | Default public production build in `.next/` |
| `npm run test:e2e` | Public route and demo-disabled checks. Run `npm run build` first. |
| `npm run build:demo` | Explicitly enabled local preview build in `.next-demo/` |
| `npm run start:demo` | Serve the demo build on loopback. Run `npm run build:demo` first. |
| `npm run test:e2e:demo` | Demo workflows, browser-storage and network checks. Run `npm run build:demo` first. |
| `npm run build:static` | Local public export to `out/`, with the demo disabled |
| `npm run test:static` | Serve and check the export from a loopback test server. Use the same `CDC_BASE_PATH` as the build. |
| `npm test` | Unit tests and browser tests on both build modes |
| `npm run screenshots` | Captures synthetic-data screenshots to `docs/screenshots/phase21d/`. Needs a public server (`PUBLIC_URL`, default port 3210) and a demo server (`DEMO_URL`, default port 3212), both loopback only. |
| `npm run placeholders:report` | Unresolved, resolved, and removed registry records |

Install the Chromium test browser once with `npx playwright install chromium`. Playwright starts its own production server on port 3210. [Phase 2.1A handoff](docs/PHASE21A_CODEX_HANDOFF.md) · [Phase 2.1B handoff](docs/PHASE21B_CLAUDE_HANDOFF.md) · [Phase 2.1C QA](docs/PHASE21C_CODEX_QA.md) · [Phase 2.1D visual QA](docs/PHASE21D_CLAUDE_VISUAL_QA.md)

[Placeholder inventory](docs/PLACEHOLDERS.md) · [Asset guide](docs/ASSET_GUIDE.md) · [Content sources](docs/CONTENT_SOURCES.md)
