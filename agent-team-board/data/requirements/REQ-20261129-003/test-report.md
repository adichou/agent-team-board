# 测试报告 — REQ-20261129-003 带独立工作区的条目：执行者以工作区为工作目录，误写进主仓的源码被拦下，遗留文件在上报时提醒

- 时间：2026-11-29T13:16:37.143Z
- 执行者：zcode-batch-150-3
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261129-003
- 上报时工作区 HEAD：51782cd9ba3a3f4f255b44d745d7240250e1e096

开发收口：实现已在工作区分支（调度器/分析领取先认领并提示以工作区为工作目录，codex 以 workDir 启动；守卫在有在途工作区条目时拦截主仓源码写入并列出工作区；report 回执列出主仓遗留源码改动）。本轮未改实现，按第 4 轮修订后的用例复验：lint（eslint --max-warnings 0，本单 12 个相关文件）退出码 0；关联 5 个测试文件 12/12 通过（main-guard 4、stray-reminder 3、subagent-workdir 3、codex-workdir 1、dispatch-timeout 1）。未测覆盖率。分析修订的 SC-08 与 SC-DISPATCH-20 两个测试文件及条目文档在工作区未提交，随本次收口提交。引入来源：无（需求）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T13:16:39.701Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261129-003 · 51782cd9ba3a3f4f255b44d745d7240250e1e096 · `npm run lint` · 通过（退出码 0）
- 2026-11-29T13:16:47.546Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261129-003 · 51782cd9ba3a3f4f255b44d745d7240250e1e096 · `node --test --test-name-pattern ^(?:SC-06 开发派发提示词开头写明以条目工作区为工作目录|SC-07 开发领取回执给出工作区绝对路径与进入工作目录的要求|SC-08 分析派发提示词开头与领取回执写明工作目录规则)$ scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 开发派发提示词开头写明以条目工作区为工作目录
ok 2 - SC-07 开发领取回执给出工作区绝对路径与进入工作目录的要求
ok 3 - SC-08 分析派发提示词开头与领取回执写明工作目录规则
````

- 2026-11-29T13:16:47.764Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261129-003 · 51782cd9ba3a3f4f255b44d745d7240250e1e096 · `node --test --test-name-pattern ^(?:SC-09 Codex 模式先认领并以条目工作区为工作目录启动执行者)$ scripts/tests/ui/tasks/codex-workdir-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 Codex 模式先认领并以条目工作区为工作目录启动执行者
````

- 2026-11-29T13:16:49.020Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261129-003 · 51782cd9ba3a3f4f255b44d745d7240250e1e096 · `node --test --test-name-pattern ^(?:SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径|SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径|SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下)$ scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径
ok 2 - SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径
ok 3 - SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下
````

- 2026-11-29T13:16:49.315Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261129-003 · 51782cd9ba3a3f4f255b44d745d7240250e1e096 · `node --test --test-name-pattern ^(?:SC-04 上报时主仓里的遗留改动与未跟踪文件被逐个列进提醒|SC-05 遗留文件超过 5 个时提醒给出总数)$ scripts/tests/bin/agent/worktree-stray-reminder-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 上报时主仓里的遗留改动与未跟踪文件被逐个列进提醒
ok 2 - SC-05 遗留文件超过 5 个时提醒给出总数
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T13:16:49.876Z · /Users/adichou/Documents/src/agent-team-board · 42ab0ee27f55fea9c490fa6bcf1fb8919adb359c · `node --test --test-name-pattern ^(?:SC-06 开发派发提示词开头写明以条目工作区为工作目录|SC-07 开发领取回执给出工作区绝对路径与进入工作目录的要求|SC-08 分析派发提示词开头与领取回执写明工作目录规则)$ scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 开发派发提示词开头写明以条目工作区为工作目录
ok 2 - SC-07 开发领取回执给出工作区绝对路径与进入工作目录的要求
ok 3 - SC-08 分析派发提示词开头与领取回执写明工作目录规则
````

- 2026-11-29T13:16:50.092Z · /Users/adichou/Documents/src/agent-team-board · 42ab0ee27f55fea9c490fa6bcf1fb8919adb359c · `node --test --test-name-pattern ^(?:SC-09 Codex 模式先认领并以条目工作区为工作目录启动执行者)$ scripts/tests/ui/tasks/codex-workdir-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 Codex 模式先认领并以条目工作区为工作目录启动执行者
````

- 2026-11-29T13:16:51.390Z · /Users/adichou/Documents/src/agent-team-board · 42ab0ee27f55fea9c490fa6bcf1fb8919adb359c · `node --test --test-name-pattern ^(?:SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径|SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径|SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下)$ scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径
ok 2 - SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径
ok 3 - SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下
````

- 2026-11-29T13:16:51.673Z · /Users/adichou/Documents/src/agent-team-board · 42ab0ee27f55fea9c490fa6bcf1fb8919adb359c · `node --test --test-name-pattern ^(?:SC-04 上报时主仓里的遗留改动与未跟踪文件被逐个列进提醒|SC-05 遗留文件超过 5 个时提醒给出总数)$ scripts/tests/bin/agent/worktree-stray-reminder-req-20261129-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 上报时主仓里的遗留改动与未跟踪文件被逐个列进提醒
ok 2 - SC-05 遗留文件超过 5 个时提醒给出总数
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261129-003/1795958199617-09e04236`。
