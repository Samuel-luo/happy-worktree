[English](DEVELOPMENT.md) | 中文

- [总体](#总体)
- [本地开发](#本地开发)
- [记录变更](#记录变更)
- [升版本](#升版本)
- [自动发布](#自动发布)
- [总结](#总结)

```mermaid
flowchart TD
  A[Conventional Commits 提交] --> B["pnpm changeset:gen"]
  B --> C["pnpm changeset version"]
  C --> D[推送到 main]
  D --> E{version 变了?}
  E -->|是| F[Actions 打 macOS 和 Windows 包]
  E -->|否| G[不打包]
  F --> H[固定下载地址指向新的安装包]
```

# 开发

在 `main` 上用 [Conventional Commits](https://www.conventionalcommits.org/) 提交。发版时先生成 changeset，再升版本并推送。`package.json` 的 `version` 变化后，GitHub Actions 打 macOS 和 Windows 包并创建 Release。

安装和使用见 [README.zh.md](README.zh.md)。

## 本地开发

需要 Node.js 20.19+ 或 22.12+。

```bash
pnpm install
pnpm dev
```

只在本机出包、不上传：

```bash
pnpm build:mac
pnpm build:win
```

本地打包不会创建 GitHub Release。产物在 `dist` 目录。

## 记录变更

提交说明使用 Conventional Commits。`feat` 升 minor，带 `!` 或正文中有 `BREAKING CHANGE:` 升 major，`fix`、`chore` 等升 patch。

在 `main` 上执行：

```bash
pnpm changeset:gen
```

这条命令使用 [`@samuelluo/changeset-conventional-commits-root`](https://www.npmjs.com/package/@samuelluo/changeset-conventional-commits-root)，根据上次发版之后的 Conventional Commits，在 `.changeset/` 写入 markdown。

## 升版本

```bash
pnpm changeset version
```

[Changesets](https://changesets.dev/) 会抬高 `package.json` 的 `version`，写入 `CHANGELOG.md`，并自动做一次提交。把这次提交推到 `main`。

## 自动发布

`.github/workflows/release.yml` 在 `main` 上 `package.json` 变更时运行。只有 `version` 和上一次 `main` 不同才打包。

Actions 用 pnpm 12 在 macOS 上执行 `pnpm build:mac`，在 Windows 上执行 `pnpm build:win`，然后创建 Release `v${version}`。附件包括：

- `happy-worktree-${version}.dmg`
- `happy-worktree.dmg`
- `happy-worktree-${version}-setup.exe`
- `happy-worktree-setup.exe`

当前 macOS 包是 ad-hoc 签名，没有公证。

## 总结

本地用 `pnpm install` 和 `pnpm dev` 开发。日常用 Conventional Commits 提交。发版时执行 `pnpm changeset:gen` 和 `pnpm changeset version`，再把升版本的提交推到 `main`。Actions 发布带版本号和固定文件名的安装包，固定链接始终指向最新正式版。
