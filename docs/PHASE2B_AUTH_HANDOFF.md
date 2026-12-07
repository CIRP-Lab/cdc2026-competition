# Phase 2B.1 and 2B.2 authentication handoff

This phase adds a local, persistent authentication path to the existing portal. The public GitHub Pages export and the frontend-only demo keep their Phase 2.1 behavior. The backend is based on the consolidated `main` at `4276f02`, including the merged Pages release PR.

## Local setup

Run from the repository root with Node 22 selected by `.nvmrc`.

```sh
nvm use
npm ci
npm run auth:setup
npm run auth:migrate
npm run auth:provision -- phase2b-synthetic.json
```

Setup creates `backend/.dev.vars` with a random local signing secret and keeps it across runs. Migrations use Wrangler's `--local` mode and persist to `.wrangler/state/v3/d1/`. Provisioning inserts any missing accounts and writes their temporary credentials once to the specified new file in `.local-auth/`. The file is owner-readable and owner-writable only. Use it privately and remove it when the temporary passwords are no longer needed. Rerunning provisioning keeps existing accounts and passwords and writes nothing when all six exist. To recover access, use an authenticated organizer reset or a fresh isolated local database. Preserve the existing database if it contains work you want to keep.

Start the two servers in separate terminals from the repository root.

```sh
npm run auth:worker
```

```sh
npm run auth:frontend
```

Open [the local portal](http://127.0.0.1:3000/login) and use a provisioned synthetic identity. Complete the required password change after the first sign-in. The five team identifiers are `demo-team-01` through `demo-team-04` and `demo-test`. The organizer identifier is `demo-organizer`. The test team's database eligibility is `test`. Organizer password reset applies to that account just as it does to a competition account. Phase 2B.3 owns profile and onboarding data.

| Configuration | Value or purpose |
| --- | --- |
| `AUTH_SECRET` | Server signing secret in ignored `backend/.dev.vars`. Keep it stable to restore sessions after a restart. |
| `AUTH_ORIGIN` | Exact browser origin, default `http://127.0.0.1:3000`. It must match the address used in the browser. |
| `AUTH_LOCAL` | `true` permits local HTTP cookies only with an explicit numeric loopback address. An HTTPS origin and Secure cookies are required when local mode is off. |
| `CDC_AUTH_WORKER_PORT` | Next.js loopback proxy port, default `8787`. Set this if the Worker port changes. |
| `CDC_APP_MODE` | `backend` enables functional access. Development defaults to `demo`. Production defaults to `public`. |
| `CDC_BASE_PATH` | The public Pages prefix can be set independently. Backend local development uses the domain root. |

`npm run auth:types` generates ignored project bindings. Runtime D1 types come from the pinned `@cloudflare/workers-types` package. The Wrangler configuration contains a local-only database placeholder. The project does not need a Cloudflare account for these commands. [Wrangler local development](https://developers.cloudflare.com/workers/local-development/), [D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/)

## Architecture and schema

- `backend/wrangler.jsonc` binds local D1. `backend/index.ts` is the Worker entry point. `backend/auth.ts` configures Better Auth. `backend/accounts.ts`, `credentials.ts`, and `http.ts` handle account data, password primitives, and bounded API responses.
- `backend/migrations/0001_auth.sql` defines Better Auth's `user`, `account`, `session`, and `verification` tables, plus application-owned `portal_account`, `team`, `security_event`, and `login_attempt`. The account policy includes normalized unique identifiers, role, activation, required password change, a credential version, and an onboarding-completion flag. The team foreign key and eligibility are server-controlled, and the test team's eligibility is constrained to a single row. No submission, ranking, or participant profile tables are included.
- `backend/local.ts` and `backend/provision.ts` implement the operator-only workflow. Provisioning hashes credentials and commits the new accounts together in a D1 batch. `src/services/auth/` holds the shared contracts and frontend client. `src/components/portal/` retains the existing layout, typography and controls for the backend view. The mock service and its provider remain separate.
- Better Auth **1.7.29** provides credential verification through its email/password primitive, signed cookies, and persisted D1 sessions. Stable login identifiers map to internal, undeliverable aliases under `accounts.cdc.invalid`. Only the Worker facade is routed publicly in backend mode. The library's sign-up, recovery, and other raw routes are unreachable. Native D1 keeps the deployment to one storage system and avoids a separate database adapter or service. [Better Auth D1 support](https://better-auth.com/blog/1-5), [Better Auth session management](https://better-auth.com/docs/concepts/session-management)
- D1 prepared statements enforce account and session checks at mutation time. Credential writes use compare-and-update and D1 batches because D1 does not provide Better Auth's interactive transaction. Triggers advance the credential version and revoke sessions on password or activation changes. A user password change establishes a new session after the old sessions are revoked. An organizer reset issues a new random temporary password and requires another change. The organizer's own account cannot be reset or deactivated through the administrator interface.

## API

The Worker returns JSON with `Cache-Control: no-store`. Requests that mutate state require the exact configured browser Origin. JSON bodies are strictly validated and capped at 4 KiB. API responses exclude password hashes, internal aliases, and raw session tokens. Reset responses contain only the newly issued temporary password, delivered once to the authorized organizer.

| Method and path | Access and result |
| --- | --- |
| `GET /api/health` | Minimal database-backed health response. |
| `POST /api/auth/login` | Accepts `{identifier,password}`. Returns `{account}` and sets the session cookie. |
| `GET /api/auth/session` | Returns the signed-in account and its password-change state. |
| `POST /api/auth/logout` | Revokes the active session and clears its cookie. |
| `POST /api/auth/change-password` | Accepts `{currentPassword,newPassword}`. Returns `{account}` with a rotated session. |
| `GET /api/me` | Returns only the caller's account after any required password change. |
| `GET /api/admin/accounts` | Returns an organizer-safe list of provisioned accounts. |
| `POST /api/admin/accounts/:id/reset-password` | Organizer only. Revokes target sessions and returns `{temporaryPassword}`. |
| `PATCH /api/admin/accounts/:id/status` | Organizer only. Accepts `{active}`. A status change invalidates target sessions. |

Failures use `{error:{code,message}}`. Codes cover `INVALID_CREDENTIALS`, `AUTHENTICATION_REQUIRED`, `FORBIDDEN`, `PASSWORD_CHANGE_REQUIRED`, `SESSION_EXPIRED`, `RATE_LIMITED`, `INVALID_INPUT`, `SERVICE_UNAVAILABLE`, and `NOT_FOUND`. A required password change permits only session inspection, logout, and credential change on authenticated routes. Audit events store operation names, timestamps, and account IDs where relevant. They contain no passwords, session secrets, or request bodies.

## Sessions and release boundary

The local browser obtains its cookie from the same-origin Next.js `/api/*` rewrite. The rewrite exists only in backend mode and targets a numeric loopback Worker. Authenticated page loads restore the current session through the API. A Worker outage displays an unavailable state. The backend stores authorization in D1 and rechecks it on protected operations. The local frontend stores no credentials or session tokens in browser storage.

Cookies are host-only with path `/`, HttpOnly and SameSite=Lax. With HTTPS and local mode off they also carry Secure. The database enforces a 30-minute rolling idle limit, renewed at most once a minute, and a 12-hour absolute lifetime. D1 limits sign-in to eight attempts per normalized identifier in 10 minutes and 60 attempts globally per minute. A server-side cookie read and database revocation check are required on protected routes. Account and organizer permissions are derived from database records. [OWASP authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OWASP sessions](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

Pages static export always resolves to public mode and emits neither the API proxy nor the functional authentication UI. For a future production portal, keep the authenticated frontend and Worker API under one HTTPS origin. Workers Static Assets can serve an independently verified authenticated static frontend if needed later. The existing `out/` directory is the independent public Pages release, so it cannot serve the authenticated portal. Route `/api/*` to the Worker before any Static Assets fallback. [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/), [Worker-first routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)

## Password cost and production requirements

The implementation uses the platform's native `node:crypto` scrypt with `N=32768`, `r=8`, and `p=3`, an OWASP configuration with about 32 MiB of working memory. Each password has a fresh 128-bit salt and a versioned hash. New passwords require 15–128 characters. Temporary passwords contain 192 bits of randomness. This uses the maintained Node cryptographic primitive and Better Auth's documented password hooks. Cloudflare's Node compatibility provides native scrypt. [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [Workers crypto](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/)

Seven local Node 22 verification samples measured 132–145 ms process CPU, with a median of 137 ms. A Workerd integration run measured 129 ms for HTTP login and 354 ms for a password change, including D1 work and session rotation. These are local measurements. Plan for Workers Paid because the documented Free CPU budget is 10 ms per request. Confirm CPU, memory under concurrent authentication, timing behavior, account-scoped throttling, and overall limits in an approved Cloudflare staging environment before launch. Keep the selected hashing cost. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

Production is pending the Cloudflare account and deployment authorization, an actual D1 binding, managed secret rotation, a verified same-origin HTTPS route, and organizer approval of the provision/reset procedure. Before launch, also review per-client abuse controls alongside the current account and global limits, log retention, expired session cleanup, recovery procedures and audit monitoring. The local six-account seed is for synthetic use only. Production provisioning remains a separate operator procedure.

## Verification and Phase 2B.3

- `npm run test:auth` passed using an isolated Wrangler D1 directory and independently generated credentials. It covers migrations, repeated provisioning, cookie policy, valid and invalid login, throttling, mandatory rotation, rejected old passwords, idle and absolute expiration, CSRF, logout, organizer reset, deactivation, authorization, noncompetitive identity, and restart persistence. Chromium exercises the same-origin Next proxy, team and organizer interactions, refresh, sign-out and Worker-unavailable behavior. Live Cloudflare capacity and deployment were not exercised.
- `npm run lint`, `npm run typecheck`, and `npm test` passed. The existing suite ran 16 unit tests, 18 public Chromium tests and 13 demo Chromium tests. The static checks passed at `/cdc2026-competition/` with `CDC_APP_MODE=backend` set. The artifact contained neither login controls nor the backend client.
- For Phase 2B.3, add team-profile and member migrations linked to `team.id`. Reuse the Worker principal and derive the team ID and organizer permission from the database session. Apply the existing password gate before profile routes and expose onboarding completion through the existing account contract. Keep uploads behind an authorized backend with private storage in the later phase.
