# BUG-20261215-007 litenvi-node 支持内存 Git commit --amend --no-edit 后，升级依赖并恢复混合提交恢复路径的直接用例

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-14T22:41:28.593Z

## 现象

问题现象：ATB 的挑选合并在重放「代码 + 托管文档」混合提交成功后，会把托管文档恢复为合并前 main 的版本，再执行 git commit --amend --no-edit（scripts/lib/build-git.mjs 的 i_mergeIsolatedIntoMain）。真实发布用系统真实 Git，这条路径正常。但测试环境用的是 litenvi-node 的内存 Git，它目前不支持 commit --amend --no-edit，于是：① 相关用例一律落入降级分支，输出「托管文档恢复提交失败……文档部分保留了重放版本：请手工核对」，这条恢复路径的结果在测试里观察不到；② BUG-20261215-005 的分析只能换一种形态（纯托管短路）间接守护「不残留被提交删除的托管文件」这条规则，已记在该单 test-cases.md 未覆盖范围 UC-07。

litenvi-node 侧已登记能力需求 REQ-20261215-001「内存 Git 支持 commit --amend --no-edit」（litenvi-node 仓库看板，状态 submitted）。

本单是 ATB 侧的承接单：现在没有可做的修复，等 litenvi-node 发布含该能力的版本后再做。

复现步骤：
1. 在 ATB 测试环境（内存 Git）里重放一个混合提交并启用文档托管。
2. 执行到 git commit --amend --no-edit。
3. 命令失败，走降级分支并产生「请手工核对」警告；重放提交里保留了本应恢复的托管文档。

预期行为（前置条件：litenvi-node 已发布支持 commit --amend --no-edit 的正式版本）：
- 前置条件不满足时本单不实施，不自行改用其他写法绕过内存 Git 的能力缺口。
- package.json、package-lock.json 与「//」键登记表里 litenvi-node 同步升级到该正式版本（精确版本写法，按登记的升级步骤执行）。
- 升级后混合提交恢复路径在测试环境可观察：恢复命令成功，重放提交只保留代码部分，托管文档为合并前 main 的版本，不再产生降级警告。
- 把 BUG-20261215-005 里改为间接守护的用例恢复为直接守护同一规则，并在该条目的用例文档里更新登记。
- npm run lint 通过，本单关联用例通过，BUG-20261209-007 的护栏用例不回退。

## 复现步骤

1.

## 期望行为
