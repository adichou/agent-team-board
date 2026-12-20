# BUG-20261220-007 定时任务覆盖率段规格冲突：BUG-20261219-016 EXPECT-04 与 REQ-20261218-014 SC-14 对多栈且 TS 栈缺 tsx 的场景要求相反

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-20T05:49:39.357Z

## 现象

REQ-20261218-014 合回 dev 后，全量测试 scripts/tests/ui/tasks/cron-lint-npm-run-bug-20261219-016.test.mjs 的 SC-LN-02 失败。根因：014 改了 scripts/lib/cron-tasks.mjs 的覆盖率段——以前逐栈边规划边执行，JS 栈先跑一次，TS 栈缺 tsx 时才中止；现在先给所有栈规划，任一栈构成不出命令就一个都不跑。冲突点：BUG-20261219-016 的 EXPECT-04 要求多栈项目覆盖率段照常执行一次；014 的 SC-14 要求 TS 栈构成不出命令时不发起 node 调用、不拿 JS 栈顶替。需人工决定：改 BUG-20261219-016 的断言或规格，还是收窄 014 的实现（例如只在显式声明 ts 时才整体不跑）。证据：agent-team-board/runtime/dispatch/fulltest-2026-12-20T05-48-47-813Z.log、fulltest-disposition-req-20261218-014.md

## 复现步骤

1.

## 期望行为
