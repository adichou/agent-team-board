# BUG-20261127-001 切换分支后全局 atb 命令报 Permission denied

- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261116-001（改用 npm 的命令入口并移除旧 Shell 启动器）
- 创建：2026-11-26T23:42:59.562Z

## 问题现象

在 macOS 按 README 通过 npm 从本地源码目录全局安装后，`atb` 通过符号链接指向源码目录中的 `scripts/atb.mjs`。切换到含不同脚本内容的分支后，全局命令报 `bash: /usr/local/bin/atb: Permission denied`，Bash 退出码为 126。

## 复现步骤

环境（本机，2026-11-27 记录）：macOS 27.0.1、Node v22.12.0、npm 10.9.0、git 2.49.0，仓库 `core.fileMode` 为 true。前提是修复前的版本：`package.json` 的 `bin.atb` 指向 `scripts/atb.mjs`，例如本单创建时的 dev 提交 `bbd84738`。

1. 按 README 完成本地目录全局安装（`npm install -g <本地源码目录>`），确认全局 `atb --help` 可运行。npm 建立的命令链接经包目录指向 `scripts/atb.mjs`，并给这个文件加上执行位。
2. 切到脚本内容不同的分支，使 Git 按提交重新写出该文件。两个分支均将该文件记录为 100644。如果 Git 提示「本地改动会被覆盖」而拒绝切换，是因为它把只改了执行位当作本地改动；丢弃该改动或忽略文件模式后 Git 才会重写文件，重写后执行位消失。
3. 再次直接执行 `atb --help`，报 `Permission denied`，Bash 退出码为 126。本机曾在 worktree-support 切回 dev 后复现该报错。

补充验证（2026-11-27）：在临时克隆里用真实 npm 安装到临时前缀、用真实 Git 切换提交，按上述步骤复现了退出码 126。同一克隆里按修复后的入口方式安装，切换提交后 `bin/atb` 仍是 `100755` 且可执行，原安装链接的 `atb --help` 与 `atb list --json` 都返回 0。

## 预期行为

### EXPECT-01 安装后从任意目录运行 atb

npm 创建的全局 `atb` 链接指向带执行位的 `bin/atb`，由 Node 加载普通文件 `scripts/atb.mjs`。从另一个目录运行帮助或查询项目时，参数、输出和退出码与直接用 Node 调用相同。现有的 `node scripts/atb.mjs …` 调用方式继续可用。

### EXPECT-02 切换分支后原命令仍可用

先在修复版按 npm 流程安装。在包含修复的分支之间切换，Git 即使重新写出 CLI 实现或启动文件，此次安装生成的全局链接仍能运行 `atb --help` 和 `atb list --json`，无需重装。旧版安装留下的链接和未包含修复的分支不在验收范围内。

### EXPECT-03 安装失败与卸载沿用 npm 的行为

缺少依赖或安装目录不可写时，安装失败并保留 npm 的诊断，目标位置不留下残缺入口。卸载只清理本包的全局入口，已有源码、项目数据和其他全局命令保持可用。
