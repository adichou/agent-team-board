# 测试报告 — BUG-20261222-016 依赖库调试未覆盖条目工作区：Agent 在 worktree 开发 JS/TS 条目时仍用已发布版本的三方库

- 时间：2026-12-22T15:10:38.379Z
- 执行者：dev-atb-14
- 测试框架：node --test（Node 内置测试运行器 + node:assert/strict）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-016
- 上报时工作区 HEAD：5e1ba9cd29222ec421d528a3f17c4983de8451c8

修复依赖库调试未覆盖条目工作区：新增统一对齐入口 i_alignWorktreeDepDebug（复用 i_applyDepDebug 通道，单条 npm install --no-save 带全部开发目录、清单与锁文件逐字节不变、回读校验失败点名库并附手动指引）；认领/复工复用已有工作区时自动对齐（成功静默、失败 ⚠ 点名不阻断认领）；新增 atb deps sync <条目ID> 手动补救命令；开发技能 skills/atb-dev/tech/node.md 增补装完依赖后对齐指引（SC-05）。引入来源：REQ-20261216-004（依赖库调试只应用到项目根，atb show 核验已合入）。验证：本单 5 用例红灯转绿（bin 文件 4/4 + config 过滤 1/1），npm run lint 0 错 0 警；相邻既有 dep-debug 用例文件在工作区布局下的装配失败系既有夹具缺口（缺 BUG-20261221-012 排除），与本单改动无关，已登记 BUG-20261222-018。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-22T23:47:21.885Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-016 · 0470002ed1d48d059a608ee63360233336b07526 · `npm run lint` · 通过（退出码 0）
- 2026-12-22T23:49:39.817Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-016 · 0470002ed1d48d059a608ee63360233336b07526 · `node --test --test-name-pattern ^(?:SC-01 复工认领自动把项目根调试链接装进已装依赖的工作区|SC-02 atb deps sync 把项目根调试库对齐进工作区（单条命令、清单不变）|SC-03 npm 报成功但链接未落时对齐失败并点名库|SC-04 无自有 node_modules 的新工作区对齐零命令跳过)$ scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 复工认领自动把项目根调试链接装进已装依赖的工作区
ok 2 - SC-02 atb deps sync 把项目根调试库对齐进工作区（单条命令、清单不变）
ok 3 - SC-03 npm 报成功但链接未落时对齐失败并点名库
ok 4 - SC-04 无自有 node_modules 的新工作区对齐零命令跳过
````

- 2026-12-22T23:49:40.424Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-016 · 0470002ed1d48d059a608ee63360233336b07526 · `node --test --test-name-pattern ^(?:开发技能要求工作区装完依赖后对齐依赖库调试)$ scripts/tests/config/atb-dev.test.mjs` · 通过（退出码 0）

````text
ok 1 - 开发技能要求工作区装完依赖后对齐依赖库调试
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-22T23:49:41.403Z · /Users/adichou/Documents/src/agent-team-board · 7bf5b9fbdc1aceeb6b1f14b8b5c58a4863186752 · `node --test --test-name-pattern ^(?:SC-01 复工认领自动把项目根调试链接装进已装依赖的工作区|SC-02 atb deps sync 把项目根调试库对齐进工作区（单条命令、清单不变）|SC-03 npm 报成功但链接未落时对齐失败并点名库|SC-04 无自有 node_modules 的新工作区对齐零命令跳过)$ scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 复工认领自动把项目根调试链接装进已装依赖的工作区
ok 2 - SC-02 atb deps sync 把项目根调试库对齐进工作区（单条命令、清单不变）
ok 3 - SC-03 npm 报成功但链接未落时对齐失败并点名库
ok 4 - SC-04 无自有 node_modules 的新工作区对齐零命令跳过
````

- 2026-12-22T23:49:42.783Z · /Users/adichou/Documents/src/agent-team-board · 7bf5b9fbdc1aceeb6b1f14b8b5c58a4863186752 · `node --test --test-name-pattern ^(?:开发技能要求工作区装完依赖后对齐依赖库调试)$ scripts/tests/config/atb-dev.test.mjs` · 通过（退出码 0）

````text
ok 1 - 开发技能要求工作区装完依赖后对齐依赖库调试
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-016/1797983241704-e3385527`。
