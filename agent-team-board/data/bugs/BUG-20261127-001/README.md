# BUG-20261127-001 切换分支后全局 atb 命令报 Permission denied

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-26T23:42:59.562Z

## 现象

## 问题现象

在 macOS 按 README 通过 npm 从本地源码目录全局安装后，atb 通过符号链接指向源码目录中的 scripts/atb.mjs。切换到含不同脚本内容的分支后，全局命令报 bash: /usr/local/bin/atb: Permission denied，Bash 退出码为 126。

## 复现步骤

1. 按 README 完成本地目录全局安装，确认全局 atb --help 可运行。
2. 切到脚本内容不同的分支，使 Git 按提交重新写出该文件。两个分支均将该文件记录为 100644。
3. 再次直接执行 atb --help。本机曾在 worktree-support 切回 dev 后复现该报错。

## 预期行为

在包含修复的分支上检出或切换分支后，Git 写出的命令入口可执行。使用 npm 建立的全局 atb 符号链接直接运行 atb --help 和只读业务命令均成功，日常切换分支无需重装。

## 复现步骤

1.

## 期望行为
