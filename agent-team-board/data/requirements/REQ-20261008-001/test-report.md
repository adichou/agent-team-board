# 测试报告 — REQ-20261008-001 插件自身源码写入门禁支持非 dev/main 分支豁免

- 时间：2026-10-07T17:19:47.963Z
- 执行者：zcode-batch-102-1
- 测试框架：node 子进程实测（自研断言脚本）
- 覆盖率：20%

## 总结

state-guard 落地非 dev/main 分支豁免：pluginRootNormOf 归一 + pluginSourceHitAbsOf 命中判定 + gitBranchOfPluginWorkspace 纯 fs 读 HEAD（worktree/.git 文件、refname 校验、fail-closed），file 与 Bash 逐写目标同一口径；dev/main/非 Git/detached/判定失败仍拦，status/人工状态/提交门禁不变；同步 AGENTS 中英、SKILL.md、REQ-20260924-005 关联；B01–B20 先红后绿，npm test 400 文件 0 失败

## 明细

（可粘贴命令输出、失败用例说明等）
