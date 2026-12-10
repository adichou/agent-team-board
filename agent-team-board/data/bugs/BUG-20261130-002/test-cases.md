# 测试用例

## 用例统计

新增 3 个红灯用例。既有 SC-CR-02 验证等待人工决策的延后与解除，仍按原预期执行，无需修订。本单在同一文件复用假时钟和 npm 命令替身。另验证真实开发和手工归因共存时，延后原因准确指向真实运行。

运行命令为 `node --test --test-name-pattern=SC-MANUAL scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs`。修复前预期因手工归因仍挡住启动而在运行条数断言失败（2026-11-30 在修复前的代码上复核：3 例均为 node:assert 断言失败）。

测试文件在 ui 分区：真实执行 `scripts/atb.mjs serve` 并经浏览器进入首页，调用 helper 链 `i_openBoard` / `i_boardData` / `i_item`（scripts/tests/lib/lite-board.mjs）。时钟、文件、命令和 HTTP 均经 litenvi 门面控制；npm 是命令替身，只记录调用次数。

开发交回后的修订（第二次分析）：SC-MANUAL-02 原先只读取任务列表再推进时钟，但产品约定「读取列表不启动到期检查」，用例里没有任何操作拉起检查，所以永远等不到结果。这是用例搭建问题，产品口径不变；现改为先编辑一次任务名（PUT）再推进时钟。核查过的既有用例：本文件 SC-CR-02（等待人工决策时的延后与解除）与本单口径一致，未修改。

## EXPECT-01 手工归因不挡住首次执行

### SC-MANUAL-01 到点正常启动

准备一条已完成条目的手工归因记录，通过定时任务公开接口创建启用任务并推进到点。预期一次运行、一次 npm test，且无延后记录。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"testManualAttributionAllowsCron"}
```

## EXPECT-03 已延后的任务自动恢复

### SC-MANUAL-02 已延后的任务自动恢复

准备旧版已因手工归因而延后的任务与历史账本，经编辑接口（PUT /api/cron-tasks/<ID>，只改任务名）拉起到期检查，再推进到下一次尝试时间。预期原任务执行一次，旧延后留痕保留，待重试标记清除。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"testCronRetriesPastManualAttribution"}
```

## EXPECT-02 真实开发仍会延后

### SC-MANUAL-03 延后原因指向真实开发运行

同时预置手工归因与未回执的批次执行。任务到点应延后一小时，延后原因给出真实运行号，且不调用 npm。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs","method":"testCronPointsToRealDispatch"}
```
