[English](README.md) | 中文

- [安装](#安装)
- [首次打开](#首次打开)
- [使用](#使用)
- [更新](#更新)
- [开发](#开发)
- [贡献](#贡献)
- [总结](#总结)

```mermaid
flowchart TD
  A[下载安装包] --> B[安装应用]
  B --> C[在隐私与安全性中放行]
  C --> D[打开 Happy Worktree]
  D --> E[添加基础仓库]
  E --> F[新建 worktree]
  F --> G[打开 IDE 或终端]
```

# Happy Worktree

桌面应用，把一个或多个基础 Git 仓库做成一条 worktree 工作目录，再打开到 IDE 或终端。

## 安装

从 [GitHub Releases](https://github.com/Samuel-luo/happy-worktree/releases/latest) 下载安装包。

macOS 固定下载地址：

```text
https://github.com/Samuel-luo/happy-worktree/releases/latest/download/happy-worktree.dmg
```

Windows 固定下载地址：

```text
https://github.com/Samuel-luo/happy-worktree/releases/latest/download/happy-worktree-setup.exe
```

macOS 打开 dmg 后，把 `Happy Worktree.app` 拖进「应用程序」。Windows 运行 setup 安装包。

## 首次打开

当前 macOS 包使用 ad-hoc 签名，没有公证。浏览器下载后第一次打开会被拦截。先打开一次应用，再到 **系统设置 → 隐私与安全性** 选择 **仍要打开**。每次重新下载后都要再放行一次。

Windows 若出现 SmartScreen 提示，选择仍要运行即可。

先安装 [Git](https://git-scm.com/)，并保证终端里能运行 `git`。

## 使用

1. 点击「添加仓库」，添加本地 Git 仓库，或从远程地址克隆。
2. 点击「新建 worktree」，填写名称和目录，并选择一个或多个基础仓库和分支。
3. 在左侧选中这条 worktree，打开 IDE 或终端。

单个仓库会直接生成到目标目录。多个仓库会放进同一个目录，每个仓库一个子目录。也可以导入已有的 worktree 目录。

可在「设置」里指定默认 IDE 和终端，并选择 worktree 放在仓库同级目录，或放到统一父目录。

## 更新

已安装的正式包启动时会检查 GitHub Releases 里的新版本。下载完成后通知用户，退出应用时安装。

## 开发

见 [DEVELOPMENT.zh.md](DEVELOPMENT.zh.md)。

## 贡献

见 [CONTRIBUTING.zh.md](CONTRIBUTING.zh.md)。提问和想法走 Discussions。缺陷和功能需求走 Issue。代码改动走 pull request。Issue 可选。

## 总结

从固定链接下载安装包，完成首次打开后启动应用。添加基础仓库并创建 worktree，再把这个目录打开到 IDE 或终端。已安装的正式包会在启动时检查更新。
