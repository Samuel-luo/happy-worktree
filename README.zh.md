[English](README.md) | 中文

- [安装](#安装)
- [首次打开](#首次打开)
- [使用](#使用)
- [开发](#开发)
- [贡献](#贡献)
- [总结](#总结)

```mermaid
flowchart TD
  A[下载安装包] --> B[安装应用]
  B --> C[macOS 去掉隔离标记]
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

当前 macOS 包使用 ad-hoc 签名，没有公证。浏览器下载会带上隔离标记，直接打开时系统可能提示已损坏并要求移到废纸篓。先在终端去掉隔离：

```bash
xattr -dr com.apple.quarantine "/Applications/Happy Worktree.app"
```

然后再打开应用。每次重新下载后都要再执行一次。

Windows 若出现 SmartScreen 提示，选择仍要运行即可。

先安装 [Git](https://git-scm.com/)，并保证终端里能运行 `git`。

## 使用

1. 点击「添加仓库」，添加本地 Git 仓库，或从远程地址克隆。
2. 点击「新建 worktree」，填写名称和目录，并选择一个或多个基础仓库和分支。
3. 在左侧选中这条 worktree，打开 IDE 或终端。

单个仓库会直接生成到目标目录。多个仓库会放进同一个目录，每个仓库一个子目录。也可以导入已有的 worktree 目录。

可在「设置」里指定默认 IDE 和终端，并选择 worktree 放在仓库同级目录，或放到统一父目录。

## 开发

见 [DEVELOPMENT.zh.md](DEVELOPMENT.zh.md)。

## 贡献

见 [CONTRIBUTING.zh.md](CONTRIBUTING.zh.md)。提问和想法走 Discussions。缺陷和功能需求走 Issue。代码改动走 pull request。Issue 可选。

## 总结

从固定链接下载安装包，完成首次打开后启动应用。添加基础仓库并创建 worktree，再把这个目录打开到 IDE 或终端。
