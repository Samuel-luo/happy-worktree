[English](DEVELOPMENT.md) | 中文

- [总体](#总体)
- [本地开发](#本地开发)
- [生成 changeset](#生成-changeset)
- [Pull request](#pull-request)
- [发布](#发布)
- [总结](#总结)

```mermaid
flowchart TD
  A[Conventional Commits 提交] --> B["pnpm changeset:gen"]
  B --> C[用不带类型前缀的说明提交 markdown]
  C --> D[打开 pull request]
  D --> E[PR CI alls-green]
  E --> F[Squash 合并到 main]
  F --> G[Actions 开版本 PR]
  G --> H[合并版本 PR]
  H --> I[Actions 打 macOS 和 Windows 包]
  I --> J[固定下载地址指向新的安装包]
```

# 开发

用 [Conventional Commits](https://www.conventionalcommits.org/) 提交，生成 changeset 后通过 pull request 合并到 `main`。GitHub Actions 会开一个版本 PR。合并该 PR 后，Actions 打 macOS 和 Windows 包并创建 Release。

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

## 生成 changeset

```bash
pnpm changeset:gen
```

这条命令使用 [`@samuelluo/changeset-conventional-commits-root`](https://www.npmjs.com/package/@samuelluo/changeset-conventional-commits-root)，根据上次发版之后的 Conventional Commits，在 `.changeset/` 写入 markdown。

`feat` 升 minor，`fix`、`perf`、`revert` 升 patch。带 `!` 或脚注中有 `BREAKING CHANGE:` 升 major。`chore`、`docs` 等其他类型不升版本。

把生成的 `.changeset/*.md` 和代码一起提交。这次提交不要写 `feat:`、`fix:` 这类前缀，否则下次生成会再写出一份。不要在本机执行 `pnpm changeset version`。

## Pull request

打开 pull request 后，[`.github/workflows/pr-ci.yml`](.github/workflows/pr-ci.yml) 会跑格式检查、lint、类型检查和构建，由 `alls-green` 汇总。必须通过的检查是 `alls-green`。

## 发布

合并到 `main` 后，[`.github/workflows/release.yml`](.github/workflows/release.yml) 负责发版。[Changesets](https://changesets.dev/) 的 `commit` 为 `false`，版本提交由这个工作流完成。

`main` 上还有未消费的 `.changeset/*.md` 时，工作流开一个标题为 `chore: version package` 的 PR，更新 `package.json` 和 `CHANGELOG.md`，并删掉这些 markdown。版本 PR 未合并时再推新的 markdown，同一个 PR 会把新旧 changeset 合在一起重算版本。

合并该 PR 后，`package.json` 的 `version` 和上一次 `main` 不同。Actions 用 pnpm 12 在 macOS 上执行 `pnpm build:mac`，在 Windows 上执行 `pnpm build:win`，然后创建 Release `v${version}`。附件包括：

- `happy-worktree-${version}.dmg`
- `happy-worktree.dmg`
- `happy-worktree-${version}-setup.exe`
- `happy-worktree-setup.exe`
- 供 [electron-updater](https://www.electron.build/docs/features/auto-update/) 使用的 zip、blockmap、`latest-mac.yml` 和 `latest.yml`

当前 macOS 包是 ad-hoc 签名，没有公证。自动更新可以检查到新版本，macOS 安装更新需要已签名的包。

版本 PR 使用和参考 Changesets 流程相同的 GitHub App。仓库需要配置：

- Actions 变量 `CHANGESET_ROBOT_APP_CLIENT_ID`
- Actions 密钥 `CHANGESET_ROBOT_APP_PRIVATE_KEY`
- Settings → Actions → General → Allow GitHub Actions to create and approve pull requests

## 总结

本地用 `pnpm install` 和 `pnpm dev` 开发。用 Conventional Commits 提交，执行 `pnpm changeset:gen`，通过 pull request 把 markdown 合并到 `main`。合并 Actions 打开的版本 PR 后，Actions 发布带版本号和固定文件名的安装包，固定链接始终指向最新正式版。
