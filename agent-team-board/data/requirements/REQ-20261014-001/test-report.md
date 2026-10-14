# 测试报告 — REQ-20261014-001 守卫测试栈迁移 litenvi-node（guard-core 决策内核 + cli-actions 用例集）

- 时间：2026-10-14T06:44:52.169Z
- 执行者：atb-1014-b1f5
- 测试框架：node:test + istanbul-lib-instrument（分支覆盖实测）
- 覆盖率：100%

## 总结

守卫迁移 litenvi-node 完成：state-guard.mjs 拆为进程薄壳 + cli/actions/guard-core.mjs 决策内核（结构化裁决）；测试从子进程 spawn 迁移到 scripts/tests/cli-actions/ 用例集（6 文件，经 action.test.mjs dirs 聚合，web-actions+cli-actions 共 92 文件全绿），协议烟测经虚拟子进程 stdin/退出码映射保住真入口保真；litenvi-node 新增 spawnNodeSource stdin 通道与 5 个分支边界用例；分支覆盖率 100%（651/651，istanbul-lib-instrument 实测，报告见本目录 coverage-guard-core.json）；连带更新 5 个指向 state-guard 源码的静态断言测试（default-port/commit-rollback/confirm-analyze/copy-rename/refine-auto-plan）；全量 npm test 426 文件，本单范围 0 失败（余 5 失败为并行会话 testing-*/init-git-resilience 的 node:test 在 Node 17.8 缺失，非本单范围）

## 明细

（可粘贴命令输出、失败用例说明等）
