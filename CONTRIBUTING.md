English | [中文](./CONTRIBUTING.zh.md)

- [How to participate](#how-to-participate)
- [Discussions, issues, and pull requests](#discussions-issues-and-pull-requests)
- [Make a change](#make-a-change)
- [Commit rules](#commit-rules)
- [Open a pull request](#open-a-pull-request)

```mermaid
flowchart TD
  A[Question or idea] --> B{Ready to implement?}
  B -->|Still discussing| C[Discussion]
  B -->|Bug or clear request| D[Issue]
  B -->|Change already written| E[Pull request]
  C --> D
  D --> E
  F[Maintainer change] --> E
  E --> G[PR CI alls-green]
  G --> H[Merge commit to main]
```

This repository accepts contributions and feedback. Code changes go through a pull request. An issue is optional.

## How to participate

- Ask a question or share an idea in [Discussions](https://github.com/Samuel-luo/happy-worktree/discussions).
- Report a bug or request a feature with an [issue](https://github.com/Samuel-luo/happy-worktree/issues/new/choose).
- Propose a code or documentation change with a pull request.
- Comment on an open pull request to review a specific change.

Follow the [Code of Conduct](./CODE_OF_CONDUCT.md). Report a vulnerability with the [security policy](./SECURITY.md).

## Discussions, issues, and pull requests

Use Discussions for questions, direction, and ideas that are not yet a task.

Use an issue for a bug or a feature that is ready to track. Larger changes should start with an issue so the approach can be agreed first.

Use a pull request for every code change, including maintainer changes. Link an issue with `Closes #12` when one exists. A pull request without an issue is fine if the description explains the change.

## Make a change

External contributors fork the repository, then create a branch from the latest `main`.

1. Fork and clone the repository.
2. Create a branch such as `feat/short-name`, `fix/short-name`, or `docs/short-name`.
3. Run the local setup in [DEVELOPMENT.md](./DEVELOPMENT.md).
4. Keep the change focused on one topic.

## Commit rules

Use [Conventional Commits](https://www.conventionalcommits.org/). `feat` is a minor bump. `fix`, `perf`, and `revert` are patch bumps. A `!` or a `BREAKING CHANGE:` footer is a major bump. Other types such as `chore` and `docs` do not bump the version.

Local development does not generate a changeset. After `main` updates, GitHub Actions opens a changeset PR from the last release tag. See [DEVELOPMENT.md](./DEVELOPMENT.md).

## Open a pull request

Open the pull request against `main`. Fill in the template: what changed, why, how to verify, and the related issue if there is one.

Wait for PR CI. The required check is `alls-green`. Every PR needs approval from `@Samuel-luo`. Address review comments on the same branch. After merge, the branch is deleted.

This project uses merge commits, optional issues, and pull requests for every change.
