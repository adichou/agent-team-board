# 测试报告 — BUG-20261210-006 条目置为完成后，看板目录里仍留有该条目未提交的文档（收口提交与复验报告没带走）

- 时间：2026-12-11T01:39:44.228Z
- 执行者：dev-loop
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-006
- 上报时工作区 HEAD：8d816d727e34f2d1381322810347bc6877df4b6c

完成入口残留防呆：i_setStatus 人工确认完成与 i_completeItemOnRelease 发布自动完成在置 done 前核对看板目录本条目条目目录未提交文档（复用 i_strayBoardChangesOf 口径，含未跟踪；非 Git 跳过），有残留人工入口抛错拒绝、发布入口按保守口径跳过并留痕 autoDone.skipped。交回分析轮修订 REQ-20261210-003 四例共用发布夹具（条目文档入基线+.gitignore 忽略 runtime），断言未改。引入来源：未定位（排查过程）。lint 0 错 0 警；本单 5 例全绿，REQ-20261210-003 7/7、相邻回归 89/89 绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T01:39:53.020Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-006 · 8d816d727e34f2d1381322810347bc6877df4b6c · `npm run lint` · 通过（退出码 0）
- 2026-12-11T01:41:26.157Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-006 · 8d816d727e34f2d1381322810347bc6877df4b6c · `node --test --test-name-pattern ^(?:SC-01 看板目录有本单残留时人工确认完成被拒绝并点名残留文件)$ scripts/tests/bin/agent/board-residue-on-done-bug-20261210-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 看板目录有本单残留时人工确认完成被拒绝并点名残留文件
````

- 2026-12-11T01:41:26.359Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-006 · 8d816d727e34f2d1381322810347bc6877df4b6c · `node --test --test-name-pattern ^(?:SC-02 看板目录有本单残留时发布成功自动完成跳过条目并留痕)$ scripts/tests/ui/build/board-residue-release-autodone-bug-20261210-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 看板目录有本单残留时发布成功自动完成跳过条目并留痕
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T01:41:28.120Z · /Users/adichou/Documents/src/agent-team-board · a218c90ea442c9fda4c5bac194980ada2cbdf96e · `node --test --test-name-pattern ^(?:SC-01 看板目录有本单残留时人工确认完成被拒绝并点名残留文件)$ scripts/tests/bin/agent/board-residue-on-done-bug-20261210-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 看板目录有本单残留时人工确认完成被拒绝并点名残留文件
````

- 2026-12-11T01:41:28.315Z · /Users/adichou/Documents/src/agent-team-board · a218c90ea442c9fda4c5bac194980ada2cbdf96e · `node --test --test-name-pattern ^(?:SC-02 看板目录有本单残留时发布成功自动完成跳过条目并留痕)$ scripts/tests/ui/build/board-residue-release-autodone-bug-20261210-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 看板目录有本单残留时发布成功自动完成跳过条目并留痕
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261210-006/1796953192941-ae92da24`。
