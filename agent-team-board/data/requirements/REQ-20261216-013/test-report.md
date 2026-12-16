# 测试报告 — REQ-20261216-013 支持强制删除有条目工作区的条目

- 时间：2026-12-16T11:18:57.236Z
- 执行者：dev-10
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-013
- 上报时工作区 HEAD：626957bd5380a3e5ee56c88721d18449d9dab31d

强制删除已实现并全绿：终端 atb delete --force 与看板删除接口 force 参数走同一实现（worktree 核对/清理加 force 豁免三类内容级核对，目录无效时直接删目录并清登记元数据；状态/下属Bug/测试文件预检/Git 硬故障守卫照旧）；「无法删除」对话框新增危险按钮与二次确认框（data-delete-force / data-delete-force-confirm），确认后带 force:true 重试，取消现场原样；i18n 双语同步。验证：lint 0 错误 0 警告；本单 bin 用例 8/8（4 登记+4 护栏）、ui 用例 3/3（单跑 5 轮全过）；与 REQ-20261126-005、BUG-20261124-002 同族并行 bin 28/28、ui 17/17，默认路径零改动。未新增用例，无开源库引入。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T12:32:15.660Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-013 · 59c344e7cc7bdd0f22aa60bfbc39975ec4e3b522 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T12:34:50.531Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-013 · 59c344e7cc7bdd0f22aa60bfbc39975ec4e3b522 · `node --test --test-name-pattern ^(?:SC-01 未提交改动的条目 --force 一次删净|SC-02 有未合入独有提交的条目 --force 一次删净|SC-03 目录无效的条目 --force 连残留一起删净|SC-04 Bug 条目 --force 一次删净)$ scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未提交改动的条目 --force 一次删净
ok 2 - SC-02 有未合入独有提交的条目 --force 一次删净
ok 3 - SC-03 目录无效的条目 --force 连残留一起删净
ok 4 - SC-04 Bug 条目 --force 一次删净
````

- 2026-12-16T12:34:51.187Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-013 · 59c344e7cc7bdd0f22aa60bfbc39975ec4e3b522 · `node --test --test-name-pattern ^(?:SC-05 强制删除二次确认后带 force 一次删净|SC-06 取消强制删除后现场原样|SC-07 英文界面显示强制删除英文文案)$ scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 强制删除二次确认后带 force 一次删净
ok 2 - SC-06 取消强制删除后现场原样
ok 3 - SC-07 英文界面显示强制删除英文文案
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T12:34:58.157Z · /Users/adichou/Documents/src/agent-team-board · a47b0cbf49857cbf7caecaaeafb741e6e340c0fa · `node --test --test-name-pattern ^(?:SC-01 未提交改动的条目 --force 一次删净|SC-02 有未合入独有提交的条目 --force 一次删净|SC-03 目录无效的条目 --force 连残留一起删净|SC-04 Bug 条目 --force 一次删净)$ scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 未提交改动的条目 --force 一次删净
ok 2 - SC-02 有未合入独有提交的条目 --force 一次删净
ok 3 - SC-03 目录无效的条目 --force 连残留一起删净
ok 4 - SC-04 Bug 条目 --force 一次删净
````

- 2026-12-16T12:34:58.811Z · /Users/adichou/Documents/src/agent-team-board · a47b0cbf49857cbf7caecaaeafb741e6e340c0fa · `node --test --test-name-pattern ^(?:SC-05 强制删除二次确认后带 force 一次删净|SC-06 取消强制删除后现场原样|SC-07 英文界面显示强制删除英文文案)$ scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-05 强制删除二次确认后带 force 一次删净
ok 2 - SC-06 取消强制删除后现场原样
ok 3 - SC-07 英文界面显示强制删除英文文案
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-013/1797424335496-e5611135`。
