# 测试报告 — BUG-20261201-008 定时测试失败：长标题在 Agent 自动收口提交中完整保留 等 16 条用例

- 时间：2026-12-03T00:45:21.605Z
- 执行者：zcode-exec-1203
- 测试框架：node:test 黑盒（浏览器+CLI 账本断言）+ 四套件回归 + eslint --max-warnings 0

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-008
- 上报时工作区 HEAD：51171b787a4143a59e6832bccfcc625d275c3b72

定时测试失败登记机制修复（根因5）：失败用例解析与 TAP 汇总计数改为基于完整输出（先解析再按 120000 上限截断落盘），截断点后的失败块照常进明细、归属与自动提 Bug，SC-B8-11 转绿；根因4 经核实解析器已兼容 location:/at: 字段，SC-B8-10 归属命中。分析裁决两处用例矛盾：SC-B8-10 终态沿用已确认 SC-CR-12 口径（全是预期红灯记 ok，补文件路径断言）；analysis SC-01 对齐 SPEC-05 只执行新登记用例。实测：本单 6/6 绿，cron-run-failure 10/10、cron-mutation 10/10、batch-agent 12/12、test-change-details 6/6 回归全绿，lint 0/0。引入来源见 design.md（REQ-20261201-001/003、BUG-20261127-006/20261201-006、REQ-20261030-001）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T00:45:21.984Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-008 · 51171b787a4143a59e6832bccfcc625d275c3b72 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T00:46:53.493Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-008 · 51171b787a4143a59e6832bccfcc625d275c3b72 · `node --test --test-name-pattern ^(?:长标题在 Agent 自动收口提交中完整保留)$ scripts/tests/ui/batch/batch-agent.test.mjs` · 通过（退出码 0）

````text
ok 1 - 长标题在 Agent 自动收口提交中完整保留
````

- 2026-12-03T00:46:55.774Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-008 · 51171b787a4143a59e6832bccfcc625d275c3b72 · `node --test --test-name-pattern ^(?:SC-01 最近一次成功上报覆盖旧摘要且重读不重跑|SC-02 未完成核验保留上轮结果)$ scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 最近一次成功上报覆盖旧摘要且重读不重跑
ok 2 - SC-02 未完成核验保留上轮结果
````

- 2026-12-03T00:46:59.316Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-008 · 51171b787a4143a59e6832bccfcc625d275c3b72 · `node --test --test-name-pattern ^(?:用例外代码判定护栏保留文件归类和计数|SC-01 右栏直接显示代码差异|SC-02 测试差异把同处旧行和新行放在一起|SC-03 配置差异沿用同一种文件内顺序|SC-04 复制结果保留区域标题提示和差异顺序|SC-05 新增删除和长差异在独立代码区展示)$ scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - 用例外代码判定护栏保留文件归类和计数
ok 2 - SC-01 右栏直接显示代码差异
ok 3 - SC-02 测试差异把同处旧行和新行放在一起
ok 4 - SC-03 配置差异沿用同一种文件内顺序
ok 5 - SC-04 复制结果保留区域标题提示和差异顺序
ok 6 - SC-05 新增删除和长差异在独立代码区展示
````

- 2026-12-03T00:47:16.920Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-008 · 51171b787a4143a59e6832bccfcc625d275c3b72 · `node --test --test-name-pattern ^(?:SC-B8-10 新版TAP字段归属排除预期红灯|SC-B8-11 截断点后失败用例仍登记提单)$ scripts/tests/ui/tasks/cron-failure-attribution-bug-20261201-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-B8-10 新版TAP字段归属排除预期红灯
ok 2 - SC-B8-11 截断点后失败用例仍登记提单
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T00:47:18.811Z · /Users/adichou/Documents/src/agent-team-board · e24a255064a56fbb28dafbdeff9616abd9e3d0d3 · `node --test --test-name-pattern ^(?:长标题在 Agent 自动收口提交中完整保留)$ scripts/tests/ui/batch/batch-agent.test.mjs` · 通过（退出码 0）

````text
ok 1 - 长标题在 Agent 自动收口提交中完整保留
````

- 2026-12-03T00:47:20.116Z · /Users/adichou/Documents/src/agent-team-board · e24a255064a56fbb28dafbdeff9616abd9e3d0d3 · `node --test --test-name-pattern ^(?:SC-01 最近一次成功上报覆盖旧摘要且重读不重跑|SC-02 未完成核验保留上轮结果)$ scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 最近一次成功上报覆盖旧摘要且重读不重跑
ok 2 - SC-02 未完成核验保留上轮结果
````

- 2026-12-03T00:47:22.693Z · /Users/adichou/Documents/src/agent-team-board · e24a255064a56fbb28dafbdeff9616abd9e3d0d3 · `node --test --test-name-pattern ^(?:用例外代码判定护栏保留文件归类和计数|SC-01 右栏直接显示代码差异|SC-02 测试差异把同处旧行和新行放在一起|SC-03 配置差异沿用同一种文件内顺序|SC-04 复制结果保留区域标题提示和差异顺序|SC-05 新增删除和长差异在独立代码区展示)$ scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - 用例外代码判定护栏保留文件归类和计数
ok 2 - SC-01 右栏直接显示代码差异
ok 3 - SC-02 测试差异把同处旧行和新行放在一起
ok 4 - SC-03 配置差异沿用同一种文件内顺序
ok 5 - SC-04 复制结果保留区域标题提示和差异顺序
ok 6 - SC-05 新增删除和长差异在独立代码区展示
````

- 2026-12-03T00:47:40.470Z · /Users/adichou/Documents/src/agent-team-board · e24a255064a56fbb28dafbdeff9616abd9e3d0d3 · `node --test --test-name-pattern ^(?:SC-B8-10 新版TAP字段归属排除预期红灯|SC-B8-11 截断点后失败用例仍登记提单)$ scripts/tests/ui/tasks/cron-failure-attribution-bug-20261201-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-B8-10 新版TAP字段归属排除预期红灯
ok 2 - SC-B8-11 截断点后失败用例仍登记提单
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-008/1796258721870-7c141936`。
