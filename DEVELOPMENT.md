English | [中文](DEVELOPMENT.zh.md)

- [Overview](#overview)
- [Local development](#local-development)
- [Generate a changeset](#generate-a-changeset)
- [Pull request](#pull-request)
- [Release](#release)
- [Summary](#summary)

```mermaid
flowchart TD
  A[Conventional Commits] --> B["pnpm changeset:gen"]
  B --> C[Commit the markdown without a type prefix]
  C --> D[Open a pull request]
  D --> E[PR CI alls-green]
  E --> F[Squash merge to main]
  F --> G[Actions opens a version PR]
  G --> H[Merge the version PR]
  H --> I[Actions builds macOS and Windows]
  I --> J[Fixed download URLs point to the new installers]
```

# Development

Commit with [Conventional Commits](https://www.conventionalcommits.org/), generate a changeset, and merge the change to `main` through a pull request. GitHub Actions opens a version PR. After that PR is merged, Actions builds the macOS and Windows packages and creates a Release.

User install and usage: [README.md](README.md).

## Local development

Need Node.js 20.19+ or 22.12+.

```bash
pnpm install
pnpm dev
```

Build locally without uploading:

```bash
pnpm build:mac
pnpm build:win
```

Local packaging does not create a GitHub Release. Output goes to `dist`.

`pnpm install` also sets up Husky. On commit, lint-staged formats staged files with Prettier and lints staged JavaScript, TypeScript, and Vue files with ESLint.

## Generate a changeset

```bash
pnpm changeset:gen
```

This command uses [`@samuelluo/changeset-conventional-commits-root`](https://www.npmjs.com/package/@samuelluo/changeset-conventional-commits-root). It reads Conventional Commits since the last release and writes markdown files in `.changeset/`.

`feat` bumps minor. `fix`, `perf`, and `revert` bump patch. A `!` or a `BREAKING CHANGE:` footer bumps major. Other types such as `chore` and `docs` do not bump the version.

Commit the generated `.changeset/*.md` with the code. Do not use a `feat:` or `fix:` prefix on this commit, or the next generation will write another file. Do not run `pnpm changeset version` on your machine.

## Pull request

After you open a pull request, [`.github/workflows/pr-ci.yml`](.github/workflows/pr-ci.yml) runs format check, lint, typecheck, and build. `alls-green` aggregates the results. The required check is `alls-green`.

## Release

After a merge to `main`, [`.github/workflows/release.yml`](.github/workflows/release.yml) handles the release. [Changesets](https://changesets.dev/) has `commit` set to `false`, so this workflow creates the version commit.

When `main` still has unconsumed `.changeset/*.md` files, the workflow opens a PR titled `chore: version package`, updates `package.json` and `CHANGELOG.md`, and deletes those markdown files. If new markdown is pushed while the version PR is still open, the same PR recalculates the version from the old and new changesets.

After that PR is merged, `package.json` `version` differs from the previous `main`. Actions uses pnpm 12 to run `pnpm build:mac` on macOS and `pnpm build:win` on Windows, then creates Release `v${version}`. Assets include:

- `happy-worktree-${version}.dmg`
- `happy-worktree.dmg`
- `happy-worktree-${version}-setup.exe`
- `happy-worktree-setup.exe`
- zip, blockmap, `latest-mac.yml`, and `latest.yml` for [electron-updater](https://www.electron.build/docs/features/auto-update/)

The macOS package is ad-hoc signed and not notarized. Auto-update can detect a new version. macOS installation of an update requires a signed build.

The version PR uses the same GitHub App as the reference Changesets workflow. The repository needs:

- Actions variable `CHANGESET_ROBOT_APP_CLIENT_ID`
- Actions secret `CHANGESET_ROBOT_APP_PRIVATE_KEY`
- Settings → Actions → General → Allow GitHub Actions to create and approve pull requests

## Summary

Develop locally with `pnpm install` and `pnpm dev`. Commit with Conventional Commits, run `pnpm changeset:gen`, and merge the markdown to `main` through a pull request. Merge the version PR that Actions opens. Actions then publishes versioned installers and fixed filenames, so the fixed download URLs always point to the latest release.
