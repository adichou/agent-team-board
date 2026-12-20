# 测试报告 — BUG-20261217-027 依赖库调试开关只反映保存的设置，不检测磁盘：npm install 把链接换回后页面仍显示打开

- 时间：2026-12-17T16:39:25.246Z
- 执行者：zcode-depdebug-disk-truth
- 测试框架：node:test + @playwright/test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-027
- 上报时工作区 HEAD：1b6e0a5e61516e380d85fdd9778ad39d22d6efee

依赖库调试开关改为以磁盘为准：Node 栈显示只看目录是否本地链接、每次拉清单现算，应用时未表态的库跟随磁盘；新用例 8/8（原 8 红）、既有 21 例与相邻 10 例全绿，lint 0 错

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T16:55:10.804Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-027 · e02ea024b3bdc39c48e47c18440e4d4a2e1347d1 · `npm run lint` · 通过（退出码 0）
- 2026-12-17T16:56:44.840Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-027 · e02ea024b3bdc39c48e47c18440e4d4a2e1347d1 · `node --test --test-name-pattern ^(?:SC-01 设置残留打开而磁盘是普通目录时清单报为关闭|SC-02 链接换回后下一次识别立即反映|SC-03 残留记录下的关闭动作零命令直接成功|SC-04 打开其他库时磁盘已有链接的库被同一条命令带上)$ scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置残留打开而磁盘是普通目录时清单报为关闭
ok 2 - SC-02 链接换回后下一次识别立即反映
ok 3 - SC-03 残留记录下的关闭动作零命令直接成功
ok 4 - SC-04 打开其他库时磁盘已有链接的库被同一条命令带上
````

- 2026-12-17T16:56:45.214Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-027 · e02ea024b3bdc39c48e47c18440e4d4a2e1347d1 · `node --test --test-name-pattern ^(?:SC-05 残留打开而磁盘是普通目录时页面开关显示未勾选|SC-06 链接换回后点刷新开关立即显示未勾选|SC-07 显示关闭后勾选保存重新打开调试模式|SC-08 只改父目录保存不执行 npm 命令)$ scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 残留打开而磁盘是普通目录时页面开关显示未勾选
ok 2 - SC-06 链接换回后点刷新开关立即显示未勾选
ok 3 - SC-07 显示关闭后勾选保存重新打开调试模式
ok 4 - SC-08 只改父目录保存不执行 npm 命令
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-17T16:56:48.535Z · /Users/adichou/Documents/src/agent-team-board · daceb3f01fa28aa3a23424d6518e0340299a657a · `node --test --test-name-pattern ^(?:SC-01 设置残留打开而磁盘是普通目录时清单报为关闭|SC-02 链接换回后下一次识别立即反映|SC-03 残留记录下的关闭动作零命令直接成功|SC-04 打开其他库时磁盘已有链接的库被同一条命令带上)$ scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置残留打开而磁盘是普通目录时清单报为关闭
ok 2 - SC-02 链接换回后下一次识别立即反映
ok 3 - SC-03 残留记录下的关闭动作零命令直接成功
ok 4 - SC-04 打开其他库时磁盘已有链接的库被同一条命令带上
````

- 2026-12-17T16:56:50.280Z · /Users/adichou/Documents/src/agent-team-board · daceb3f01fa28aa3a23424d6518e0340299a657a · `node --test --test-name-pattern ^(?:SC-05 残留打开而磁盘是普通目录时页面开关显示未勾选|SC-06 链接换回后点刷新开关立即显示未勾选|SC-07 显示关闭后勾选保存重新打开调试模式|SC-08 只改父目录保存不执行 npm 命令)$ scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 残留打开而磁盘是普通目录时页面开关显示未勾选
ok 2 - SC-06 链接换回后点刷新开关立即显示未勾选
ok 3 - SC-07 显示关闭后勾选保存重新打开调试模式
ok 4 - SC-08 只改父目录保存不执行 npm 命令
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-027/1797526510708-a6b8e411`。
