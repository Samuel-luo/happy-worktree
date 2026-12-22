English | [中文](DEVELOPMENT.zh.md)

- [Overview](#overview)
- [Local development](#local-development)
- [Commits](#commits)
- [Pull request](#pull-request)
- [Release](#release)
- [Summary](#summary)

```mermaid
flowchart TD
  A[Conventional Commits] --> B[Open a pull request]
  B --> C[PR CI alls-green]
  C --> D[Merge to main]
  D --> E[Actions opens a changeset PR]
  E --> F[Merge the changeset PR]
  F --> G[Actions opens a version PR]
  G --> H[Merge the version PR]
  H --> I[Actions builds macOS and Windows]
  I --> J[Fixed download URLs point to the new installers]
```

# Development

Commit with [Conventional Commits](https://www.conventionalcommits.org/) and merge the change to `main` through a pull request. After `main` updates, GitHub Actions opens a changeset PR from the last release tag. Merge that PR, and Actions opens a version PR. After the version PR is merged, Actions builds the macOS and Windows packages and creates a Release.

Install and usage are in [README.md](README.md).

## Local development

Requires Node.js 20.19+ or 22.12+.

```bash
pnpm install
pnpm dev
```

To package locally without uploading:

```bash
pnpm build:mac
pnpm build:win
```

Local packaging does not create a GitHub Release. Output goes to `dist`.

`pnpm install` also sets up Husky. On commit, lint-staged formats staged files with Prettier and lints staged JavaScript, TypeScript, and Vue files with ESLint.

## Commits

`feat` bumps minor. `fix`, `perf`, and `revert` bump patch. A `!` or a `BREAKING CHANGE:` footer bumps major. Other types such as `chore` and `docs` do not bump the version.

Local development does not generate a changeset. Do not run `pnpm changeset version` on your machine. Merge the pull request with a merge commit so the branch commits land on `main`. Merge commits do not generate a changeset.

## Pull request

After you open a pull request, [`.github/workflows/pr-ci.yml`](.github/workflows/pr-ci.yml) runs format check, lint, typecheck, and build. `alls-green` aggregates the results. The required check is `alls-green`.

[`.github/CODEOWNERS`](.github/CODEOWNERS) assigns every file to `@Samuel-luo`. After `main` enables Require review from Code Owners, every PR needs approval from `@Samuel-luo` before it can merge. If collaborators join later, update CODEOWNERS.

## Release

After a merge to `main`, [`.github/workflows/release.yml`](.github/workflows/release.yml) handles the release. [Changesets](https://changesets.dev/) has `commit` set to `false`, so this workflow creates the version commit.

After `main` updates, the workflow uses [`@samuelluo/changeset-conventional-commits-root`](https://www.npmjs.com/package/@samuelluo/changeset-conventional-commits-root) to read Conventional Commits since the last release tag and opens a PR titled `chore: generate changesets`. Later updates to `main` regenerate that same PR from the current `main`. The PR contains only `.changeset/*.md`.

After the changeset PR is merged, `main` still has unconsumed `.changeset/*.md` files. The workflow opens a PR titled `chore: version package`, updates `package.json` and `CHANGELOG.md`, and deletes those markdown files. If new changesets land while the version PR is still open, the same PR recalculates the version from the old and new changesets.

After that PR is merged, `package.json` `version` differs from the previous `main`. Actions uses pnpm 12 to run `pnpm build:mac` on macOS and `pnpm build:win` on Windows, then creates Release `v${version}`. Assets include:

- `happy-worktree-${version}.dmg`
- `happy-worktree.dmg`
- `happy-worktree-${version}-setup.exe`
- `happy-worktree-setup.exe`
- zip, blockmap, `latest-mac.yml`, and `latest.yml` for [electron-updater](https://www.electron.build/docs/features/auto-update/)

The macOS package is ad-hoc signed and not notarized. Auto-update can detect a new version. macOS installation of an update requires a signed build.

The changeset PR and the version PR use the same GitHub App as the reference Changesets workflow. The repository needs:

- Actions variable `CHANGESET_ROBOT_APP_CLIENT_ID`
- Actions secret `CHANGESET_ROBOT_APP_PRIVATE_KEY`
- Settings → Actions → General → Allow GitHub Actions to create and approve pull requests

## Summary

Develop locally with `pnpm install` and `pnpm dev`. Commit with Conventional Commits and merge the change to `main` through a pull request. Merge the changeset PR and the version PR that Actions opens. Actions then publishes versioned installers and fixed filenames, so the fixed download URLs always point to the latest release.
