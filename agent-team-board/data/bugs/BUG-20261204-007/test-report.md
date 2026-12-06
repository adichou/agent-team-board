# 测试报告 — BUG-20261204-007 定时测试耗时只算全量测试，不含失败用例重跑时间

- 时间：2026-12-06T08:01:19.602Z
- 执行者：zcode-loop-1206h
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-007
- 上报时工作区 HEAD：9d1152de6fcac306c50f7d2ebbf9b1c037159bec

修复 EXPECT-03 显示口径红灯 SC-QA-03：scripts/web/app.js 的 f_cronDuration 用 Number(null)=0 冒充「0ms」，先判空（ms==null）显示「—」，与同文件 f_cronStageDurationText 既有判空写法一致；已结束轮次真实数值 0 仍显示 0ms，六处显示点共用该函数同步生效。整轮落账口径（方案 1）上一轮已合入 dev（d8523593），本轮未改。验证：qa-branches 文件修复前 9 绿 1 红、修复后 10 条全绿；whole-round 三条全绿；npm run lint 0 错误 0 警告。引入来源：REQ-20261030-001。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T08:01:21.690Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-007 · f3f116cde018103dbeae957826ac8b1d0fc89027 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T08:02:44.188Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-007 · f3f116cde018103dbeae957826ac8b1d0fc89027 · `node --test --test-name-pattern ^(?:SC-01 重跑轮耗时覆盖整轮|SC-02 重跑转通过轮耗时覆盖整轮|SC-03 新口径落账不回写历史记录)$ scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重跑轮耗时覆盖整轮
ok 2 - SC-02 重跑转通过轮耗时覆盖整轮
ok 3 - SC-03 新口径落账不回写历史记录
````

- 2026-12-06T08:02:46.746Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-007 · f3f116cde018103dbeae957826ac8b1d0fc89027 · `node --test --test-name-pattern ^(?:SC-QA-01 全量直接通过的一轮耗时等于全量阶段|SC-QA-02 任务行历史行与复制文本显示整轮耗时|SC-QA-03 重跑挂起期间不显示偏小的固定耗时|SC-QA-04 重跑超时收口的一轮耗时覆盖整轮|SC-QA-05 lint失败自动提Bug的一轮耗时与账本一致|SC-QA-06 输出截断自动提Bug的一轮耗时与账本一致|SC-QA-07 npm启动失败的一轮耗时与账本一致|SC-QA-08 重跑期间人工终止后迟到结果不改写耗时|SC-QA-09 跨天的一轮耗时覆盖整轮|SC-QA-10 多文件分组重跑的一轮耗时覆盖整轮)$ scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-QA-01 全量直接通过的一轮耗时等于全量阶段
ok 2 - SC-QA-02 任务行历史行与复制文本显示整轮耗时
ok 3 - SC-QA-03 重跑挂起期间不显示偏小的固定耗时
ok 4 - SC-QA-04 重跑超时收口的一轮耗时覆盖整轮
ok 5 - SC-QA-05 lint失败自动提Bug的一轮耗时与账本一致
ok 6 - SC-QA-06 输出截断自动提Bug的一轮耗时与账本一致
ok 7 - SC-QA-07 npm启动失败的一轮耗时与账本一致
ok 8 - SC-QA-08 重跑期间人工终止后迟到结果不改写耗时
ok 9 - SC-QA-09 跨天的一轮耗时覆盖整轮
ok 10 - SC-QA-10 多文件分组重跑的一轮耗时覆盖整轮
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T08:02:55.088Z · /Users/adichou/Documents/src/agent-team-board · 37e4e4c54d3ef79ac3472a9baf7eaa534f273a8b · `node --test --test-name-pattern ^(?:SC-01 重跑轮耗时覆盖整轮|SC-02 重跑转通过轮耗时覆盖整轮|SC-03 新口径落账不回写历史记录)$ scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 重跑轮耗时覆盖整轮
ok 2 - SC-02 重跑转通过轮耗时覆盖整轮
ok 3 - SC-03 新口径落账不回写历史记录
````

- 2026-12-06T08:02:57.195Z · /Users/adichou/Documents/src/agent-team-board · 37e4e4c54d3ef79ac3472a9baf7eaa534f273a8b · `node --test --test-name-pattern ^(?:SC-QA-01 全量直接通过的一轮耗时等于全量阶段|SC-QA-02 任务行历史行与复制文本显示整轮耗时|SC-QA-03 重跑挂起期间不显示偏小的固定耗时|SC-QA-04 重跑超时收口的一轮耗时覆盖整轮|SC-QA-05 lint失败自动提Bug的一轮耗时与账本一致|SC-QA-06 输出截断自动提Bug的一轮耗时与账本一致|SC-QA-07 npm启动失败的一轮耗时与账本一致|SC-QA-08 重跑期间人工终止后迟到结果不改写耗时|SC-QA-09 跨天的一轮耗时覆盖整轮|SC-QA-10 多文件分组重跑的一轮耗时覆盖整轮)$ scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-QA-01 全量直接通过的一轮耗时等于全量阶段
ok 2 - SC-QA-02 任务行历史行与复制文本显示整轮耗时
ok 3 - SC-QA-03 重跑挂起期间不显示偏小的固定耗时
ok 4 - SC-QA-04 重跑超时收口的一轮耗时覆盖整轮
ok 5 - SC-QA-05 lint失败自动提Bug的一轮耗时与账本一致
ok 6 - SC-QA-06 输出截断自动提Bug的一轮耗时与账本一致
ok 7 - SC-QA-07 npm启动失败的一轮耗时与账本一致
ok 8 - SC-QA-08 重跑期间人工终止后迟到结果不改写耗时
ok 9 - SC-QA-09 跨天的一轮耗时覆盖整轮
ok 10 - SC-QA-10 多文件分组重跑的一轮耗时覆盖整轮
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-007/1796544081495-0a23aef6`。
