English | [中文](DEVELOPMENT.zh.md)

- [Overview](#overview)
- [Local development](#local-development)
- [Record changes](#record-changes)
- [Bump version](#bump-version)
- [Auto release](#auto-release)
- [Summary](#summary)

```mermaid
flowchart TD
  A[Conventional Commits] --> B["pnpm changeset:gen"]
  B --> C["pnpm changeset version"]
  C --> D[Push to main]
  D --> E{version changed?}
  E -->|Yes| F[Actions builds macOS and Windows]
  E -->|No| G[Skip packaging]
  F --> H[Fixed download URLs point to the new installers]
```

# Development

Commit on `main` with [Conventional Commits](https://www.conventionalcommits.org/). To release, generate a changeset, bump the version, and push. When `package.json` `version` changes, GitHub Actions builds the macOS and Windows packages and creates a Release.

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

## Record changes

Commit messages use Conventional Commits. `feat` bumps minor. A `!` or `BREAKING CHANGE:` in the body bumps major. `fix`, `chore`, and similar types bump patch.

On `main`, run:

```bash
pnpm changeset:gen
```

This command uses [`@samuelluo/changeset-conventional-commits-root`](https://www.npmjs.com/package/@samuelluo/changeset-conventional-commits-root). It reads Conventional Commits since the last release and writes markdown files in `.changeset/`.

## Bump version

```bash
pnpm changeset version
```

[Changesets](https://changesets.dev/) raises `package.json` `version`, writes `CHANGELOG.md`, and creates a commit. Push that commit to `main`.

## Auto release

`.github/workflows/release.yml` runs on `main` when `package.json` changes. It packages only when `version` differs from the previous `main`.

Actions uses pnpm 12 to run `pnpm build:mac` on macOS and `pnpm build:win` on Windows, then creates Release `v${version}`. Assets include:

- `happy-worktree-${version}.dmg`
- `happy-worktree.dmg`
- `happy-worktree-${version}-setup.exe`
- `happy-worktree-setup.exe`

The macOS package is ad-hoc signed and not notarized.

## Summary

Develop locally with `pnpm install` and `pnpm dev`. Commit with Conventional Commits. To release, run `pnpm changeset:gen` and `pnpm changeset version`, then push the version bump to `main`. Actions publishes versioned installers and fixed filenames, so the fixed download URLs always point to the latest release.
