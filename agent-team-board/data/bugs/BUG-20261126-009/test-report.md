# 测试报告 — BUG-20261126-009 覆盖率报告中的复制按钮要把条目的信息也一起复制，以及说清楚这是未覆盖行

- 时间：2026-11-28T13:36:02.813Z
- 执行者：zcode-batch-139-2
- 测试框架：node:test + playwright
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-009
- 上报时工作区 HEAD：d71cc9917d527f3cf9a14d5bc03f87e8121d399e

修复覆盖率块「复制」只写清单：点击时读当前条目编号与标题，与未覆盖行说明、原清单拼成一份文本经一次 f_copyPlain 写入；清单解析与文案不变。关联用例 18 条通过，npm run lint 通过；引入来源 REQ-20261031-001

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T13:36:04.954Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-009 · 211da5593050126d127b0952fc831ec18774d749 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T13:36:12.368Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-009 · 211da5593050126d127b0952fc831ec18774d749 · `node --test --test-name-pattern ^(?:SC-01 复制内容包含条目信息、未覆盖行说明与清单|SC-02 切换条目后复制带当前条目的信息与清单|SC-03 复制失败保留原剪贴板且重试后复制完整内容)$ scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 复制内容包含条目信息、未覆盖行说明与清单
ok 2 - SC-02 切换条目后复制带当前条目的信息与清单
ok 3 - SC-03 复制失败保留原剪贴板且重试后复制完整内容
````

- 2026-11-28T13:36:14.321Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-009 · 211da5593050126d127b0952fc831ec18774d749 · `node --test --test-name-pattern ^(?:SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过)$ scripts/tests/ui/requirements/req-detail-testcase.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261126-009/1795872964836-d6d578c2`。
