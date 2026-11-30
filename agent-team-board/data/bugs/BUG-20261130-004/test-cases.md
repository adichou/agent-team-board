# BUG-20261130-004 测试用例

## 用例统计

新增 5 例。EXPECT-01 三例，EXPECT-02 与 EXPECT-03 各一例。现有 SC-CR-02 检查人工决策引起的延后，SC-MANUAL-01 至 03 检查手工归因及真实在途，各自预期仍成立。复用现有定时时钟、内存账本与模拟 npm 装配。

运行 `node --test --test-name-pattern=SC-004 scripts/tests/ui/tasks/cron-dispatch-history-bug-20261130-004.test.mjs`。预期红灯为到期或重试未启动，或延后原因误指历史运行。

## 具体用例

### EXPECT-01

#### SC-004-01 仅有批次出局记录时按时启动

仅播种 skipped，任务到期应启动且无延后。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-dispatch-history-bug-20261130-004.test.mjs","method":"testCronAllowsSkipped"}
```

#### SC-004-02 仅有交回分析记录时按时启动

仅播种 returned，任务到期应启动且无延后。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-dispatch-history-bug-20261130-004.test.mjs","method":"testCronAllowsReturned"}
```

#### SC-004-03 两类历史共存时按时启动

同时播种 skipped 与 returned，任务到期应只启动一次且无延后。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-dispatch-history-bug-20261130-004.test.mjs","method":"testCronAllowsBothHistories"}
```

### EXPECT-02

#### SC-004-04 延后原因只指向真实在途运行

历史记录和真实预留共存，应延后一小时，原因须指向真实预留。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-dispatch-history-bug-20261130-004.test.mjs","method":"testCronIdentifiesActiveDispatch"}
```

### EXPECT-03

#### SC-004-05 历史记录不阻挡已延后任务重试

历史记录造成过一次延后，到重试点应启动原任务，保留历史且清除待重试标记。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-dispatch-history-bug-20261130-004.test.mjs","method":"testCronRetriesPastDispatchHistories"}
```
