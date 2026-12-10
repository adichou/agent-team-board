# 用例 — BUG-20261202-035

## 用例统计

- 本单新增用例：2 条（可执行黑盒，经内存 Git 装配驱动真实 cron-tasks 变异阶段），当前均为红灯（验证 EXPECT-01/02 缺口）；护栏用例 SC-W03 不登记（护栏不进条目用例）。
- 修订既有用例：0 条；受影响既有用例：0 条。
- 红灯声明：见下方 code-ref-js 引用，修复实施后两条应转绿。
- 测试入口与装配：与 cron-mutation-bug-20261201-020 同一装配（litenvi-node lite-timer 时钟遮蔽注入 cron-tasks.mjs、lite-cmd-mgr 打桩 npm/node --test、lite-board i_openBoard 真实看板服务、内存 Git）；不 Mock 自研业务函数。

## 按预期行为分组

### EXPECT-01 窗口内任何触及该文件的 feat/fix 提交都触发复验

##### SC-W01 窗口内其它单的实现提交修订本单用例文件时仍复验

前置：基线后 test: 提交合入 REQ-20261031-001 专属用例文件，随后 REQ-20261101-003 单号的 feat 提交合入 scripts/lib 源码。输入：推进 24 小时触发「昨日集成核验」。预期：被点名文件无 skippedNoImpl 留痕、进入逐文件复验，mutation.status 不为 skipped。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-window-bug-20261202-035.test.mjs","method":"testCrossItemImplCommitStillVerifies"}
```

### EXPECT-02 实现提交不限 scripts/ 路径

##### SC-W02 实现只改 scripts 之外时也计入窗口实现提交

前置：同 SC-W01，但 feat 提交只改 hooks/ 文件。输入：触发核验。预期：hooks/ 实现计入窗口实现提交，被点名文件进入复验，不整份跳过。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-window-bug-20261202-035.test.mjs","method":"testOutsideScriptsImplStillCounts"}
```

### EXPECT-03 / EXPECT-04

- EXPECT-03 为护栏（SC-W03 `testTestOnlyCommitsStillSkip`，同文件）：窗口内只有 test: 提交时维持按单号核查跳过——护栏用例不登记、不要求红灯，现行绿。
- EXPECT-04 为边界说明，由 SC-W03 保持绿与既有变异用例（cron-mutation-req-20261127-001、cron-mutation-bug-20261201-020）不受影响共同验证，不单独立用例。

## 实际运行记录

- `node --test scripts/tests/ui/tasks/cron-mutation-window-bug-20261202-035.test.mjs` → 3 tests / 1 pass / 2 fail（2026-12-03，条目工作区；SC-W01、SC-W02 红 = 缺口确认，SC-W03 绿 = 护栏）
