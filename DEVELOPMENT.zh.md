[English](DEVELOPMENT.md) | 中文

- [总体](#总体)
- [本地开发](#本地开发)
- [自动发布](#自动发布)
- [总结](#总结)

```mermaid
flowchart TD
  A[修改 package.json 的 version] --> B[推送到 main]
  B --> C{version 变了?}
  C -->|是| D[Actions 打 macOS 和 Windows 包]
  C -->|否| E[不打包]
  D --> F[创建 GitHub Release]
  F --> G[固定下载地址指向新的安装包]
```

# 开发

修改 `package.json` 的 `version` 并推到 `main`。`version` 变化后，GitHub Actions 打 macOS 和 Windows 包并创建 Release。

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

## 自动发布

`.github/workflows/release.yml` 在 `main` 上 `package.json` 变更时运行。只有 `version` 和上一次 `main` 不同才打包。

Actions 用 pnpm 12 在 macOS 上执行 `pnpm build:mac`，在 Windows 上执行 `pnpm build:win`，然后创建 Release `v${version}`。附件包括：

- `happy-worktree-${version}.dmg`
- `happy-worktree.dmg`
- `happy-worktree-${version}-setup.exe`
- `happy-worktree-setup.exe`

当前 macOS 包是 ad-hoc 签名，没有公证。

## 总结

本地用 `pnpm install` 和 `pnpm dev` 开发。发版时抬高 `package.json` 的 `version`，再推到 `main`。Actions 发布带版本号和固定文件名的安装包，固定链接始终指向最新正式版。
