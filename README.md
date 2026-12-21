English | [中文](README.zh.md)

- [Install](#install)
- [First launch](#first-launch)
- [Usage](#usage)
- [Updates](#updates)
- [Development](#development)
- [Contributing](#contributing)
- [Summary](#summary)

```mermaid
flowchart TD
  A[Download installer] --> B[Install the app]
  B --> C[Allow the app in Privacy and Security]
  C --> D[Open Happy Worktree]
  D --> E[Add base repos]
  E --> F[Create a worktree]
  F --> G[Open IDE or terminal]
```

# Happy Worktree

A desktop app that turns one or more base Git repos into a worktree workspace, then opens that folder in an IDE or terminal.

## Install

Download the installer from [GitHub Releases](https://github.com/Samuel-luo/happy-worktree/releases/latest).

macOS fixed download URL:

```text
https://github.com/Samuel-luo/happy-worktree/releases/latest/download/happy-worktree.dmg
```

Windows fixed download URL:

```text
https://github.com/Samuel-luo/happy-worktree/releases/latest/download/happy-worktree-setup.exe
```

On macOS, open the dmg and drag `Happy Worktree.app` into Applications. On Windows, run the setup installer.

## First launch

The macOS build is ad-hoc signed and not notarized. After a browser download, the first launch is blocked. Open the app once, then go to **System Settings → Privacy & Security** and choose **Open Anyway**. Repeat this after every new download.

On Windows, if SmartScreen appears, choose to run the app anyway.

Install [Git](https://git-scm.com/) and make sure `git` runs in the terminal.

## Usage

1. Click 「添加仓库」 and add a local Git repo, or clone one from a remote URL.
2. Click 「新建 worktree」, fill in the name and folder, then pick one or more base repos and branches.
3. Select the worktree in the sidebar, then open it in an IDE or terminal.

A single repo is created directly in the target folder. Multiple repos go into one folder, with one subdirectory per repo. You can also import an existing worktree folder.

In 「设置」, set the default IDE and terminal, and choose whether worktrees sit next to the repo or under one parent folder.

## Updates

An installed release checks GitHub Releases for a newer version on launch. After the download finishes, the app notifies you and installs the update when you quit.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Questions and ideas go to Discussions. Bugs and feature requests go to Issues. Code changes go to pull requests. An issue is optional.

## Summary

Download the installer from the fixed link, finish first launch, and open the app. Add base repos, create a worktree, then open that folder in an IDE or terminal. Installed releases check GitHub Releases for updates on launch.
