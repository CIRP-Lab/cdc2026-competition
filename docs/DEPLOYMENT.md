> Historical reference. The private Phase 3.1 competition operating manual supersedes deployment and release instructions here.

# Phase 2.1 public preview deployment

The public preview is a GitHub Pages project site at `/cdc2026-competition/`. The release workflow is `.github/workflows/pages.yml`. Use the consolidated `main` revision, which includes the Phase 2.1D visual QA and design freeze.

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
PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install chromium
CDC_APP_MODE=public CDC_BASE_PATH=/cdc2026-competition npm run build:static
CDC_BASE_PATH=/cdc2026-competition npm run test:static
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

## Configure the release repository

The private `lawpeter/cdc2026-competition` origin now uses `main` as its default branch and lists the Pages workflow as active. It can run a build-only check with **publish** unchecked. Publishing requires the intended `CIRP-Lab/cdc2026-competition` repository, whose setup is still to be verified. [GitHub manual workflow requirements](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)

1. Once the owner approves the repository and visibility for publication, use `CIRP-Lab/cdc2026-competition` with the approved revision and `.github/workflows/pages.yml` on `main`. In **Settings → Default branch**, select `main` if necessary. Open the commit shown on `main` and record its full SHA. [Change the default branch](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-branches-in-your-repository/changing-the-default-branch)
2. In **Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**. Confirm the repository's visibility and plan support Pages, and leave **Custom domain** empty for the repository-subpath release. [Configure the Pages source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. In **Settings → Environments → github-pages**, restrict **Deployment branches and tags** to the `main` branch. Add a required reviewer if the repository plan supports it. [Manage GitHub environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)

## Run the build and publish

1. In the intended repository, open **Actions → Build public GitHub Pages preview → Run workflow**. Select branch `main`, leave **publish** unchecked, and start the run. Confirm the build job passed and the deploy job was skipped. Verify the run's commit SHA, review the `github-pages` artifact, and obtain organizer approval of the roster and biographies.
2. Check that remote `main` still points to the tested SHA. If it moved, repeat the build-only run for the new revision. With owner approval, dispatch the same workflow on `main` with **publish** checked. Approve the `github-pages` environment job if prompted. Record the run URL, commit SHA, and the published URL from the deploy job.

The workflow only responds to manual dispatch. The build uses the lockfile, sets `CDC_APP_MODE=public`, verifies the export at the repository-derived base path, and uploads only `out/` as `github-pages`. The deploy job consumes that run's artifact and requires **publish** to be checked, a successful build, the `main` branch and the `CIRP-Lab` owner. [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Live smoke checks and rollback

Open the published URL in a fresh browser with the `/cdc2026-competition/` path. Load Overview, Challenge, Resources, Leaderboard, and Portal through the menu and by direct URL. Confirm the gallery alias redirects to Challenge, the approved sample (when supplied), fonts, and stylesheets load, an unknown URL returns the branded 404 with a working home link, and mobile navigation and appearance work. Verify that `/portal/`, `/login/`, `/dashboard/`, `/submit/`, `/account/`, `/admin/`, `/admin/submissions/`, and `/admin/accounts/` under the Pages prefix all show the unavailable state without credential, upload, or organizer operations. Check the official links and verify that the leaderboard contains no synthetic scores.

If a release regresses, identify the last successful deployment and its commit from Actions and the environment history. Revert the offending release changes with an ordinary commit on `main`, preserving the workflow needed to rebuild. Verify the reverted tree with the build-only workflow and repeat the manual approval and smoke checks. Record the rollback commit and run.

## Hosted portal link

The authenticated portal is deployed separately on Cloudflare and controlled through the [Phase 2B.8 activation handoff](PHASE2B_ACTIVATION_HANDOFF.md). Pages continues to publish `out/` and uses no Worker secret or storage binding.

After the production portal passes its hosted checks and the owner approves the link, set the repository Actions variable `CDC_PUBLIC_PORTAL_ORIGIN` to the verified HTTPS origin. Dispatch the Pages workflow on `main` with **activate_portal_link** checked and **publish** unchecked for a build-only verification. With publishing approval, dispatch the verified revision again with both inputs checked. Leaving **activate_portal_link** unchecked retains the availability message. Pages itself accepts no credentials or files.

## Private dataset release

Follow the [Phase 2B.7 dataset release handoff](PHASE2B_DATASET_RELEASE_HANDOFF.md) for the dedicated storage binding, private staging, organizer approval, and emergency fallback. The public Pages artifact contains no staged filenames, checksums, download routes, or dataset contents.
