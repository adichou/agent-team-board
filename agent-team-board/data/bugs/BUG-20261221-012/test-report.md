# 测试报告 — BUG-20261221-012 条目工作区布局下 mock-agent 测试依赖检查失败：存储根 node_modules 链接不在 fs mock 排除清单

- 时间：2026-12-21T18:31:35.333Z
- 执行者：dev-1
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-012
- 上报时工作区 HEAD：bca542c1bf919cd988e868f27dc3773ac17c63b0

修复条目工作区布局下 fs mock 遮蔽存放根依赖链接导致的 npm 依赖检查误报：共享装配（mock-agent/lite-board）排除清单与钩子夹具链接接共享依赖根助手，分析点名的合回回归 4 例夹具同步；lint 0 错，SC-01 与关联回归 5 例全绿；引入来源 REQ-20261125-005

## 明细

### 已验证（本单范围，工作区布局下执行）

- 静态检查：`npm run lint`（eslint . --max-warnings 0）退出码 0。
- 本单用例：`node --test scripts/tests/bin/agent/mock-agent-worktree-bug-20261221-012.test.mjs` — SC-01 通过（开发前同一用例在安装检查报「npm 依赖未准备：cron-parser」）。
- 分析点名受影响的既有回归：`node --test scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs` — 4 例全部通过（修复前同因在安装检查失败、未到业务断言）。
- 变更面回归核对：`node --test scripts/tests/bin/agent/*.test.mjs` 全目录复测，347 例中通过数从修复前 102 升到 159（+57），逐用例对照无任何「修复前通过、修复后失败」的回归；其中 14 个共享装配（i_resetHookWorld）文件的 75 例安装检查失败全部消除。lite-board 世界抽查 2 个文件（test-comments-skill、skill-ext）9 例全过。

### 未验证 / 受限项（如实记录，非本单确认范围）

- 同根因残余：约 45 个自建 fs mock 排除清单的测试文件（146 例）在工作区布局仍会误报依赖缺失（主仓布局全部通过）。规格 EXPECT-01 明确「调用方无需逐个测试文件添加该路径」，litenvi-node 未提供装配期追加排除的入口，本单不逐文件改清单——已登记 BUG-20261222-008 承接。
- 主仓 dev 现状即红的既有缺陷（与本单无关，开发期发现）：mock-agent 钩子夹具守卫副本清单缺 `code-scan.mjs`，守卫导入失败按放行处理，主仓与工作区同为 hooks.test.mjs 7 例、guard-fixture-closure-bug-20261204-005 1 例、guard-fixture-closure-branches-bug-20261204-005 6 例红灯——已登记 BUG-20261222-006。
- 自建守卫夹具链接悬空（工作区布局专属新问题）：worktree-main-guard-readonly-bug-20261207-002（9 例）、commit-guard-hint-no-item-ids-bug-20261212-009（1 例）在自己临时板上把 node_modules 链接指向仓库根，工作区布局下悬空致守卫 fail-open——已登记 BUG-20261222-007。

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T18:50:13.282Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-012 · d19012ee12d13102e1da1cca06d09bb8a7f06e13 · `npm run lint` · 通过（退出码 0）
- 2026-12-21T18:51:57.469Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-012 · d19012ee12d13102e1da1cca06d09bb8a7f06e13 · `node --test --test-name-pattern ^(?:SC-01 模拟 Agent 在条目工作区可启动 ATB 并读取空看板)$ scripts/tests/bin/agent/mock-agent-worktree-bug-20261221-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 模拟 Agent 在条目工作区可启动 ATB 并读取空看板
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T18:51:58.235Z · /Users/adichou/Documents/src/agent-team-board · 6ac916c125c933c745eee9e71b17eba602ec6445 · `node --test --test-name-pattern ^(?:SC-01 模拟 Agent 在条目工作区可启动 ATB 并读取空看板)$ scripts/tests/bin/agent/mock-agent-worktree-bug-20261221-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 模拟 Agent 在条目工作区可启动 ATB 并读取空看板
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-012/1797879013157-6805e303`。
