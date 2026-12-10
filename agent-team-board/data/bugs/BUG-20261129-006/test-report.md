# 测试报告 — BUG-20261129-006 上报测试报告时不再要求 Agent 填写覆盖率，避免把未测量记成 0%

- 时间：2026-11-29T13:21:51.188Z
- 执行者：zcode-batch-150-5
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-006
- 上报时工作区 HEAD：cb3094ed554c858299c5a1b36893d64506fd6ff0

上报测试报告不再记录或展示 Agent 自报覆盖率：--coverage 参数被忽略且不写入状态、历史与报告；帮助、用法、派发/续接提示词与执行规范不再出现 --coverage；基本信息页最近报告只显示时间与框架名，通知不带百分比，中英文同步。lint 通过，本单 9 条及 3 条关联既有用例通过；未测量覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T13:21:54.813Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-006 · cb3094ed554c858299c5a1b36893d64506fd6ff0 · `npm run lint` · 通过（退出码 0）
- 2026-11-29T13:22:02.613Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-006 · cb3094ed554c858299c5a1b36893d64506fd6ff0 · `node --test --test-name-pattern ^(?:SC-01 带 --coverage 0 上报被忽略且不报错|SC-02 存量旧覆盖率数据不再输出|SC-03 帮助与用法说明不再列出 --coverage)$ scripts/tests/bin/agent/report-coverage-bug-20261129-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带 --coverage 0 上报被忽略且不报错
ok 2 - SC-02 存量旧覆盖率数据不再输出
ok 3 - SC-03 帮助与用法说明不再列出 --coverage
````

- 2026-11-29T13:22:03.618Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-006 · cb3094ed554c858299c5a1b36893d64506fd6ff0 · `node --test --test-name-pattern ^(?:SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage|SC-07 自动派发的执行者提示词不再要求填写覆盖率|SC-08 受阻续接提示词不再要求填写覆盖率)$ scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage
ok 2 - SC-07 自动派发的执行者提示词不再要求填写覆盖率
ok 3 - SC-08 受阻续接提示词不再要求填写覆盖率
````

- 2026-11-29T13:22:05.335Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-006 · cb3094ed554c858299c5a1b36893d64506fd6ff0 · `node --test --test-name-pattern ^(?:SC-04 存量旧覆盖率 0 不再显示且时间与框架名保留|SC-05 存量旧覆盖率 85 不再显示且无框架时只显示时间)$ scripts/tests/ui/requirements/report-coverage-bug-20261129-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 存量旧覆盖率 0 不再显示且时间与框架名保留
ok 2 - SC-05 存量旧覆盖率 85 不再显示且无框架时只显示时间
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T13:22:06.867Z · /Users/adichou/Documents/src/agent-team-board · 7e567c088f3ecf76e0106cfad99015a9bb1b8948 · `node --test --test-name-pattern ^(?:SC-01 带 --coverage 0 上报被忽略且不报错|SC-02 存量旧覆盖率数据不再输出|SC-03 帮助与用法说明不再列出 --coverage)$ scripts/tests/bin/agent/report-coverage-bug-20261129-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带 --coverage 0 上报被忽略且不报错
ok 2 - SC-02 存量旧覆盖率数据不再输出
ok 3 - SC-03 帮助与用法说明不再列出 --coverage
````

- 2026-11-29T13:22:07.971Z · /Users/adichou/Documents/src/agent-team-board · 7e567c088f3ecf76e0106cfad99015a9bb1b8948 · `node --test --test-name-pattern ^(?:SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage|SC-07 自动派发的执行者提示词不再要求填写覆盖率|SC-08 受阻续接提示词不再要求填写覆盖率)$ scripts/tests/ui/tasks/report-coverage-prompt-bug-20261129-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 手动批次的主调度提示词与执行规范不再出现 --coverage
ok 2 - SC-07 自动派发的执行者提示词不再要求填写覆盖率
ok 3 - SC-08 受阻续接提示词不再要求填写覆盖率
````

- 2026-11-29T13:22:09.665Z · /Users/adichou/Documents/src/agent-team-board · 7e567c088f3ecf76e0106cfad99015a9bb1b8948 · `node --test --test-name-pattern ^(?:SC-04 存量旧覆盖率 0 不再显示且时间与框架名保留|SC-05 存量旧覆盖率 85 不再显示且无框架时只显示时间)$ scripts/tests/ui/requirements/report-coverage-bug-20261129-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 存量旧覆盖率 0 不再显示且时间与框架名保留
ok 2 - SC-05 存量旧覆盖率 85 不再显示且无框架时只显示时间
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261129-006/1795958514735-2f4aa178`。
