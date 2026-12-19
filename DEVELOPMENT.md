English | [中文](DEVELOPMENT.zh.md)

- [Overview](#overview)
- [Local development](#local-development)
- [Auto release](#auto-release)
- [Summary](#summary)

```mermaid
flowchart TD
  A[Bump version in package.json] --> B[Push to main]
  B --> C{version changed?}
  C -->|Yes| D[Actions builds macOS and Windows]
  C -->|No| E[Skip packaging]
  D --> F[Create GitHub Release]
  F --> G[Fixed download URLs point to the new installers]
```

# Development

Change `package.json` `version` and push to `main`. When `version` changes, GitHub Actions builds the macOS and Windows packages and creates a Release.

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

## Auto release

`.github/workflows/release.yml` runs on `main` when `package.json` changes. It packages only when `version` differs from the previous `main`.

Actions uses pnpm 12 to run `pnpm build:mac` on macOS and `pnpm build:win` on Windows, then creates Release `v${version}`. Assets include:

- `happy-worktree-${version}.dmg`
- `happy-worktree.dmg`
- `happy-worktree-${version}-setup.exe`
- `happy-worktree-setup.exe`

The macOS package is ad-hoc signed and not notarized.

## Summary

Develop locally with `pnpm install` and `pnpm dev`. To release, bump `package.json` `version` and push to `main`. Actions publishes versioned installers and fixed filenames, so the fixed download URLs always point to the latest release.
