# BUG-20261008-001 非 dev/main 分支运行全量测试时旧源码守卫断言与分支豁免规则冲突

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-07T17:49:00.437Z

## 现象

在 codex/tdd-mock 分支执行 npm test，401 个文件中 7 个既有文件失败：bug-20260927-001.test.mjs、code-guard.test.mjs、codex-hooks.test.mjs、data-layout-20260916-007.test.mjs、lock-lifecycle.test.mjs、req-20260918-002.test.mjs、req-20260923-001.test.mjs。共同现象：对真实插件工作区的无锁源码写入仍断言 exit 2，但 REQ-20261008-001 已规定明确非 dev/main 分支豁免，实际 exit 0。需要使保护测试的目标工作区与分支条件显式受控，保留 dev/main 无锁拦截及特性分支放行的真实断言，不改弱产品门禁来迁就旧期望。复现日志 /tmp/atb-req-20261007-001-full-test.log；本轮未修改上述既有测试或 state-guard，新增 /api/new Mock 创建用例通过。

## 复现步骤

1.

## 期望行为
