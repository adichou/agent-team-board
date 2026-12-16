# 测试报告 — BUG-20261215-004 已安装依赖与清单版本不一致时没有任何提示，带着错版本跑测试与合回会大片失败且看不出原因

- 时间：2026-12-15T23:23:13.553Z
- 执行者：dev-e1
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-004
- 上报时工作区 HEAD：a4cfbaef1424bbd4ab532c48326d33ba3817bb1c

复工复验（原实现保留，未改代码）：项目根实装依赖与 package-lock.json 声明不一致或未安装时，全量测试发起（batch f_runRoundFullTest、cron lint 段前）与收口合回（worktree f_mergeBack/f_mergeBackAsync）动手前拦下，提示点名包名、实装版本、声明版本与修复命令 npm install/npm ci；一致或无清单/无锁文件静默放行；核对置于合回清理续做分支之后避免安装重试死锁。lint 通过；本单 3 用例全绿；关联既有用例 22 文件 155 例复核全绿（dev 同步仅 doc 提交，代码基线与上轮一致）。引入来源：BUG-20261215-001（触发缺陷经 REQ-20261106-003 引入的 litenvi-node 1.1.0 带入，1.2.0 已修，装错版本无提示的环境缺口由本单补上）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:02:59.571Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-004 · 5962a36abe7252de20459d221d3274e7fa7c38e7 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:04:40.782Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-004 · 5962a36abe7252de20459d221d3274e7fa7c38e7 · `node --test --test-name-pattern ^(?:SC-01 实装版本漂移后复测入口拦下并点名四要素|SC-02 实装版本不一致时串行合回被拦下并点名四要素|SC-03 依赖目录缺失时提示先安装并拦下合回)$ scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 实装版本漂移后复测入口拦下并点名四要素
ok 2 - SC-02 实装版本不一致时串行合回被拦下并点名四要素
ok 3 - SC-03 依赖目录缺失时提示先安装并拦下合回
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:04:41.575Z · /Users/adichou/Documents/src/agent-team-board · ce3b4449baa4d5e6cff72744dad2b7ee6bd4d3f7 · `node --test --test-name-pattern ^(?:SC-01 实装版本漂移后复测入口拦下并点名四要素|SC-02 实装版本不一致时串行合回被拦下并点名四要素|SC-03 依赖目录缺失时提示先安装并拦下合回)$ scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 实装版本漂移后复测入口拦下并点名四要素
ok 2 - SC-02 实装版本不一致时串行合回被拦下并点名四要素
ok 3 - SC-03 依赖目录缺失时提示先安装并拦下合回
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-004/1797379379457-f9f7732d`。
