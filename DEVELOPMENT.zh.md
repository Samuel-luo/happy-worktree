[English](DEVELOPMENT.md) | 中文

- [总体](#总体)
- [本地开发](#本地开发)
- [提交](#提交)
- [Pull request](#pull-request)
- [发布](#发布)
- [总结](#总结)

```mermaid
flowchart TD
  A[Conventional Commits 提交] --> B[打开 pull request]
  B --> C[PR CI alls-green]
  C --> D[合并到 main]
  D --> E[Actions 生成 changeset PR]
  E --> F[合并 changeset PR]
  F --> G[Actions 开版本 PR]
  G --> H[合并版本 PR]
  H --> I[Actions 打 macOS 和 Windows 包]
  I --> J[固定下载地址指向新的安装包]
```

# 开发

用 [Conventional Commits](https://www.conventionalcommits.org/) 提交，通过 pull request 合并到 `main`。`main` 更新后，GitHub Actions 按上次发版 tag 生成 changeset PR。合并该 PR 后，Actions 再开版本 PR。合并版本 PR 后，Actions 打 macOS 和 Windows 包并创建 Release。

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

`pnpm install` 还会装好 Husky。提交时 lint-staged 会用 Prettier 格式化已暂存文件，并用 ESLint 检查已暂存的 JavaScript、TypeScript 和 Vue 文件。

## 提交

`feat` 升 minor，`fix`、`perf`、`revert` 升 patch。带 `!` 或脚注中有 `BREAKING CHANGE:` 升 major。`chore`、`docs` 等其他类型不升版本。

本地开发不生成 changeset，也不要在本机执行 `pnpm changeset version`。用 merge commit 把 pull request 合进 `main`，让分支上的提交进入 `main`。merge commit 不生成 changeset。

## Pull request

打开 pull request 后，[`.github/workflows/pr-ci.yml`](.github/workflows/pr-ci.yml) 会跑格式检查、lint、类型检查和构建，由 `alls-green` 汇总。必须通过的检查是 `alls-green`。

[`.github/CODEOWNERS`](.github/CODEOWNERS) 把全部文件交给 `@Samuel-luo`。`main` 打开 Require review from Code Owners 后，所有 PR 都需要 `@Samuel-luo` 批准才能合并。以后如果有协作者，再改 CODEOWNERS。

## 发布

合并到 `main` 后，[`.github/workflows/release.yml`](.github/workflows/release.yml) 负责发版。[Changesets](https://changesets.dev/) 的 `commit` 为 `false`，版本提交由这个工作流完成。

`main` 更新后，工作流用 [`@samuelluo/changeset-conventional-commits-root`](https://www.npmjs.com/package/@samuelluo/changeset-conventional-commits-root) 读取上次发版 tag 之后的 Conventional Commits，开一个标题为 `chore: generate changesets` 的 PR。之后 `main` 再有更新，同一个 PR 会按当前 `main` 重新生成。这个 PR 只包含 `.changeset/*.md`。

合并 changeset PR 后，`main` 上还有未消费的 `.changeset/*.md`。工作流开一个标题为 `chore: version package` 的 PR，更新 `package.json` 和 `CHANGELOG.md`，并删掉这些 markdown。版本 PR 未合并时再合入新的 changeset，同一个 PR 会把新旧 changeset 合在一起重算版本。

合并该 PR 后，`package.json` 的 `version` 和上一次 `main` 不同。Actions 用 pnpm 12 在 macOS 上执行 `pnpm build:mac`，在 Windows 上执行 `pnpm build:win`，然后创建 Release `v${version}`。附件包括：

- `happy-worktree-${version}.dmg`
- `happy-worktree.dmg`
- `happy-worktree-${version}-setup.exe`
- `happy-worktree-setup.exe`
- 供 [electron-updater](https://www.electron.build/docs/features/auto-update/) 使用的 zip、blockmap、`latest-mac.yml` 和 `latest.yml`

当前 macOS 包是 ad-hoc 签名，没有公证。自动更新可以检查到新版本，macOS 安装更新需要已签名的包。

changeset PR 和版本 PR 使用和参考 Changesets 流程相同的 GitHub App。仓库需要配置：

- Actions 变量 `CHANGESET_ROBOT_APP_CLIENT_ID`
- Actions 密钥 `CHANGESET_ROBOT_APP_PRIVATE_KEY`
- Settings → Actions → General → Allow GitHub Actions to create and approve pull requests

## 总结

本地用 `pnpm install` 和 `pnpm dev` 开发。用 Conventional Commits 提交，通过 pull request 合并到 `main`。合并 Actions 打开的 changeset PR 和版本 PR 后，Actions 发布带版本号和固定文件名的安装包，固定链接始终指向最新正式版。
