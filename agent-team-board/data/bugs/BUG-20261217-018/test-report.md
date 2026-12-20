# 测试报告 — BUG-20261217-018 任务设置「测试运行器」保存按钮报错 saveTaskSettingsFlow is not a function

- 时间：2026-12-18T18:35:26.867Z
- 执行者：dev-loop-1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-018
- 上报时工作区 HEAD：07ce4170b6012d1454bb8cea534614d9af67bb06

修复任务设置「测试运行器」保存按钮调用对象写错：app.js 改用 window.ATBActions.settings.saveTaskSettingsFlow，与同页其它保存入口一致（引入来源 REQ-20261203-001，提交 e0ba8f16b）。SC-01 修复前红灯复现、修复后绿灯，单跑 5 轮与同族并行复核全过；设置模块关联用例 18 条全过；npm run lint 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

- 修复前红灯复现：`node --test scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs` 退出码 1，SC-01 在状态断言处失败，提示「保存失败：f_applicationActions(...).settings.saveTaskSettingsFlow is not a function」，与条目描述一致。
- 修复后本单用例：同一命令退出码 0，SC-01 通过（1 pass / 0 fail）。
- 界面用例稳定性复核（v2 口径）：SC-01 单跑循环 5 轮全部通过；与相邻同族文件（scheduled-release-req-20261210-013、concurrency-settings-req-20261216-003、settings-release-target-npm-req-20261210-009）并行跑 18 条全部通过。两种跑法均绿，无稳定性问题。
- 设置模块关联用例：`node --test scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs scripts/tests/ui/setting/settings.test.mjs` 退出码 0（18 pass / 0 fail），既有 SC-TR-03 接口保存契约不受影响。
- lint：`npm run lint`（eslint . --max-warnings 0）退出码 0，无诊断。
- 改动范围：仅 `scripts/web/app.js`（「测试运行器」保存按钮处理器一处调用改为 `window.ATBActions.settings.saveTaskSettingsFlow`，附原因注释），无其他文件改动。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T19:52:25.877Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-018 · 07ce4170b6012d1454bb8cea534614d9af67bb06 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T19:53:52.772Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-018 · 07ce4170b6012d1454bb8cea534614d9af67bb06 · `node --test --test-name-pattern ^(?:SC-01 测试运行器设置通过按钮保存并读回)$ scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 测试运行器设置通过按钮保存并读回
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T19:53:54.319Z · /Users/adichou/Documents/src/agent-team-board · c6027f38ff8afa4895a9ab08eb9eac7e4e83c7b2 · `node --test --test-name-pattern ^(?:SC-01 测试运行器设置通过按钮保存并读回)$ scripts/tests/ui/setting/test-runner-save-bug-20261217-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 测试运行器设置通过按钮保存并读回
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-018/1797623545827-c1f83d95`。
