# Cloudflare Pages production versioning

Official production URL: https://mainichi-quest-63c.pages.dev/

## Version policy

The numeric series was `0.3.x` until server-side saving went live, and is `0.4.x` from then on. The last version managed by the former GitHub Pages release mechanism is anchored at Git tag `mq-prod-v0.3.61`. Cloudflare versions use `0.3.(61 + N)` where N is the count of **first-parent commits on main since that anchor**, so each mainline release has a stable, increasing number. From the main commit that first added `.github/release-series/0.4.md`, versions use `0.4.M`: that commit is `0.4.0` and M counts first-parent commits after it. Retried deployments of the same main commit retain the same number. Other branches and commits do not affect this count.

- Production: display `Version 0.3.62` (example) at the bottom right of the top screen and `<commit7>` next to the gear at the top right (MQ-51); numeric version plus the separately tracked deployed Git commit SHA.
- Preview: display `Version 0.3.62_P` (example) and `<commit7>` in the same two places; take the numeric version from the current main while exposing the actual Preview commit separately. Preview commits do not advance the number.
- `dist/release-meta.json`: generated at build time and contains `version`, `commit`, `branch`, `environment`, and `releaseCommit`. It must not be committed.
- **Important**: this policy counts *all* mainline commits as releases, including documentation-only changes. It does not automate semantic MINOR or MAJOR upgrades. Changes of series require an explicitly designed and tested migration of the baseline, as was done for 0.4.

## Required Cloudflare Pages configuration (dashboard verification pending)

- Repository: `Mickey25Lab/mainichi-quest`
- Production branch: `main`
- Build command: `node .github/scripts/prepare-cloudflare-release.mjs`
- Build output directory: `dist`
- Root directory: repository root
- Cloudflare must supply full `CF_PAGES_COMMIT_SHA` and `CF_PAGES_BRANCH` values.
- Git checkout must retain access to the origin and permit fetching history and `mq-prod-v0.3.61`.

The build script fails rather than emitting a wrong version if the required tag/ancestry cannot be found. The application continues to show its older embedded fallback version if Cloudflare does not execute the build script; treat that as a deployment configuration defect.

## Acceptance checks

After PR merge and Cloudflare deployment, inspect `https://mainichi-quest-63c.pages.dev/release-meta.json`: verify `environment=production`, `branch=main`, numerical `version` and full `commit` against deployed main SHA. Check the homepage displays the same version and abbreviated commit. On the Cloudflare Preview URL, verify `environment=preview`, `_P` display, and version based on main (no increment for Preview).

GitHub Actions CI checks generator behavior using a miniature Git repository (two main releases and one Preview). This PR does not change localStorage, profile IDs, migration tools, or installed PWA data. The former GitHub Pages site was closed on 2026-12-31 (MQ-172); keep the tag `mq-prod-v0.3.61`, which the version number still depends on.

## Safe cutover order (do not save Cloudflare settings early)

1. Keep the current Cloudflare Build command `node scripts/generate-preview-meta.mjs` unchanged while PR #222 is unmerged.
2. Obtain explicit merge approval, confirm all required CI checks pass, and merge PR #222 into main.
3. Wait for the automatic Cloudflare production deploy using the **old** Build command. This may still show the previous embedded number; it does not require client data migration.
4. In Cloudflare Settings → Build configuration, change Build command to **`node scripts/generate-preview-meta.mjs && node .github/scripts/prepare-cloudflare-release.mjs`**. Preserve `dist` output, root directory and `main` production branch.
5. Trigger a new Cloudflare deployment of the latest main commit (retry/redeploy) because merely saving Build command does not establish that the existing deployed artifact was rebuilt. Confirm successful deploy.
6. Confirm `/release-meta.json` for the production URL has the current main commit SHA, an increasing numeric version, `environment=production`, and `branch=main`. Confirm the app label.
7. Confirm Preview continues to produce `preview-meta.json` as well as `release-meta.json` and shows numeric version with `_P`. Only then proceed to PR-B and eventually PR-C.

Never reset localStorage or reinstall either child's PWA during this cutover. If the new build fails, restore the old Build command and redeploy the last known-good commit; do not alter saved data.
