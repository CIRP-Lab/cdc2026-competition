# Local demo and public preview deployment

## Local development

Use Node 22 from `.nvmrc` and npm. From the repository root, run:

```sh
nvm use
npm ci
npm run dev
```

Open [the local site](http://127.0.0.1:3000). Development defaults to demo mode. The portal entry opens the synthetic identity selector, and `/login` opens the simulated sign-in form. Use invented identities and JSON only. Sign-out ends the session. A refresh discards the in-memory demonstration, while the appearance preference may persist. For a production-mode rehearsal on loopback, run `npm run build:demo && npm run start:demo`.

## Public production build

```sh
CDC_APP_MODE=public npm run build
CDC_APP_MODE=public npm run start -- --hostname 127.0.0.1
```

Public is the default production mode. The Portal link and the direct login, team, submission, account, and organizer URLs show the unavailable page. The leaderboard lists the three tasks with results awaiting publication.

## Build and preview the Pages artifact

From the repository root:

```sh
npx playwright install chromium
export CDC_BASE_PATH=/cdc2026-competition
CDC_APP_MODE=public npm run build:static
npm run test:static
```

The Pages workflow derives the path from the repository name. Use an empty `CDC_BASE_PATH` for a root site and build again whenever the serving path changes. Static export always selects public mode. The browser check serves `out/` on loopback at the configured prefix, tests client navigation and the asset path, and serves the exported `404.html` for unknown URLs. The export has directory indexes with trailing slashes and includes `.nojekyll`.

For interactive review under the same prefix, run the following with Python 3 installed. The simple preview server has its own generic 404 response. Use `npm run test:static` to verify the exported 404.

```sh
preview_dir="$(mktemp -d)"
ln -s "$PWD/out" "$preview_dir/cdc2026-competition"
python3 -m http.server 8080 --bind 127.0.0.1 --directory "$preview_dir"
```

Open [the prefixed static preview](http://127.0.0.1:8080/cdc2026-competition/). For a root build, serve `out/` directly with the same Python command.

[Next.js static export guide](https://nextjs.org/docs/app/guides/static-exports)

## Configure and run the Pages workflow

1. Once the owner authorizes publication, use the intended repository under `CIRP-Lab`. Confirm its default branch is `main`, verify the exact release commit and review repository visibility, history, and public content. The current `lawpeter` origin supports build-only validation.
2. In **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source. Restrict the `github-pages` environment to `main`. Enable a required reviewer where the repository plan supports it.
3. In **Actions → Build public GitHub Pages preview → Run workflow**, choose `main`. Leave **publish** unchecked on the first run. Review the successful tests and the `github-pages` artifact, which packages only `out/`.
4. With owner approval for that revision, run the workflow on `main` with **publish** checked. The release job also requires the `CIRP-Lab` owner and a successful build job. Approve the environment job if it requests review. Record the commit SHA and the deployed URL.

The workflow runs on manual dispatch. It uses the lockfile, selects public mode, and needs no site or portal secrets. Its deploy job receives the short-lived GitHub permissions needed by Pages. For a project site, use the URL reported by the Pages deployment, including the repository path.

[GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Live smoke checks and rollback

Open the deployed URL in a fresh browser. Load Overview, Challenge, Resources, Leaderboard, and Portal through the menu and by direct URL. Confirm the gallery alias redirects to Challenge, the photograph and fonts load, an unknown URL returns the branded 404 with a working home link, and mobile navigation and appearance work. Visit `/login/`, `/submit/`, and `/admin/` under the Pages prefix and verify the unavailable state. Check the official links and verify that the leaderboard contains no synthetic scores.

If a release regresses, identify the last successful deployment and its commit from Actions and the environment history. Revert the offending release changes with an ordinary commit on `main`, preserving the workflow needed to rebuild. Verify the reverted tree with the build-only workflow and repeat the manual approval and smoke checks. Record the rollback commit and run.

## Future live portal

Keep the live portal on separate server-capable hosting with its own origin and deployment configuration. Its authenticated sessions, role enforcement, database, private file storage, and server-side validation require a separate implementation and review. The Pages workflow should continue to publish the public application. After the live service is approved, update the public portal entry to link to its authorized address.
