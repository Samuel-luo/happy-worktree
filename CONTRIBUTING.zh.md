[English](./CONTRIBUTING.md) | 中文

- [如何参与](#如何参与)
- [Discussion、Issue 和 Pull request](#discussionissue-和-pull-request)
- [提交改动](#提交改动)
- [提交规范](#提交规范)
- [打开 Pull request](#打开-pull-request)

```mermaid
flowchart TD
  A[提问或想法] --> B{是否已经可以动手}
  B -->|还在讨论| C[Discussion]
  B -->|缺陷或明确需求| D[Issue]
  B -->|改动已经写好| E[Pull request]
  C --> D
  D --> E
  F[维护者自己的修改] --> E
  E --> G[PR CI alls-green]
  G --> H[Merge commit 合并到 main]
```

这个仓库接受贡献和意见。代码改动走 pull request。Issue 可选。

## 如何参与

- 提问或分享想法：到 [Discussions](https://github.com/Samuel-luo/happy-worktree/discussions)。
- 报告缺陷或提出功能：开 [Issue](https://github.com/Samuel-luo/happy-worktree/issues/new/choose)。
- 提交代码或文档改动：开 pull request。
- 针对某次改动提意见：在对应 pull request 下评论。

请遵守 [行为准则](./CODE_OF_CONDUCT.md)。安全问题按 [安全策略](./SECURITY.md) 报告。

## Discussion、Issue 和 Pull request

还没形成任务的问题、方向和想法，用 Discussions。

缺陷或已经可以跟踪的功能，用 Issue。较大改动先开 Issue，确认方案后再写代码。

所有代码改动都走 pull request，包括维护者自己的修改。有对应 Issue 时写 `Closes #12`。没有 Issue 也可以提 pull request，但要在描述里说明改动原因。

## 提交改动

外部贡献者先 Fork 仓库，再从最新的 `main` 开分支。

1. Fork 并 clone 仓库。
2. 创建分支，例如 `feat/short-name`、`fix/short-name` 或 `docs/short-name`。
3. 按 [DEVELOPMENT.zh.md](./DEVELOPMENT.zh.md) 完成本地准备。
4. 一次改动只做一件事。

## 提交规范

提交说明使用 [Conventional Commits](https://www.conventionalcommits.org/)。`feat` 升 minor，`fix`、`perf`、`revert` 升 patch。带 `!` 或脚注中有 `BREAKING CHANGE:` 升 major。`chore`、`docs` 等其他类型不升版本。

本地开发不生成 changeset。`main` 更新后，GitHub Actions 会按上次发版 tag 打开 changeset PR。详见 [DEVELOPMENT.zh.md](./DEVELOPMENT.zh.md)。

## 打开 Pull request

Pull request 的目标分支是 `main`。按模板填写：改了什么、为什么改、如何验证；有对应 Issue 就写上。

等待 PR CI。必须通过的检查是 `alls-green`。所有 PR 都需要 `@Samuel-luo` 批准。评审意见继续在同一分支上修改。合并后删除该分支。

这个项目用 merge commit 合并，Issue 可选，所有改动都走 pull request。
