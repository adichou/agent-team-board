# 测试用例 — REQ-20261127-001

## 用例统计

新增 6 项。既有 REQ-20261030-001 的 `cron-run-failure-req-20261030-001.test.mjs` 与 `cron-run-trigger-req-20261030-001.test.mjs` 保留原输入及断言，继续验证全量、排除、重跑、去重与定时触发。新增组从同一入口验证变异阶段。

运行 `node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`，结果为 6 个有效断言红灯，均由变异流程尚未实现触发。既有全量失败与触发测试 17 项通过，命令为 `node --test scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs`。`npm run lint` 通过。

## 具体用例

### 合入范围 · SC-MUT-01 按分支推进时间选基线

旧时刻写成功能提交，昨日快进进入 dev，今日另有提交。应读取昨日开始前的基线。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs","method":"testIntegrationWindow"}
```

### 合入范围 · SC-MUT-02 无合入时只跳过变异阶段

昨日无条目提交，全量仍通过，记录变异跳过。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs","method":"testSkipMutation"}
```

### 稳定跑绿 · SC-MUT-03 三次绿并复用同一 Bug

同一条用例三次通过，运行应失败且提单。再次运行时应复用 Bug。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs","method":"testStableGreen"}
```

### 未核验 · SC-MUT-04 工作区建立失败

模拟 Git 创建工作区失败，运行记失败且不创建用例 Bug。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs","method":"testUnavailableBaseline"}
```

### 稳定跑绿 · SC-MUT-05 红绿混合

首轮绿，复跑断言失败，记录不稳定且不提用例 Bug。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs","method":"testMixedMutation"}
```

### 未核验 · SC-MUT-06 加载失败

用例未加载，运行失败且不提用例 Bug。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs","method":"testLoadingFailure"}
```
