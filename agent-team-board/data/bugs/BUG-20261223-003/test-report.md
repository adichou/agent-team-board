# 测试报告 — BUG-20261223-003 合回前验证把 package.json 暂换成 dev 版，新增 npm 依赖的条目必报未声明依赖而无法自动合回

- 时间：2026-12-23T09:45:28.664Z
- 执行者：dev-atb-41
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261223-003
- 上报时工作区 HEAD：3c7b4f311dcdb32f31b221bbb8753c470b5e5c82

修复合回前验证守卫暂换：根目录 package.json 暂换版改为「dev 版整体 + 工作区四个依赖段整段覆盖」合成（f_stagedManifestContentOf，单点修改同步/异步两体共用），清单损坏退回整文件暂换、目标分支无清单维持暂移口径，scripts 等守卫字段仍按 dev 版生效（EXPECT-02 对照断言覆盖）。引入来源：REQ-20261220-004 SPEC-06。验证：SC-01 用例通过（修复前红灯）、npm run lint 0 错误 0 警告

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T10:59:31.242Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261223-003 · 286735050c96990c98127eae18dbea976fb04ec2 · `npm run lint` · 通过（退出码 0）
- 2026-12-23T11:02:43.379Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261223-003 · 286735050c96990c98127eae18dbea976fb04ec2 · `node --test --test-name-pattern ^(?:SC-01 新增 npm 依赖的条目自动合回成功，暂换不得抹掉依赖声明)$ scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 新增 npm 依赖的条目自动合回成功，暂换不得抹掉依赖声明
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T11:02:44.738Z · /Users/adichou/Documents/src/agent-team-board · 0b91deece7417b062dd77216b52f80ed629f3f51 · `node --test --test-name-pattern ^(?:SC-01 新增 npm 依赖的条目自动合回成功，暂换不得抹掉依赖声明)$ scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 新增 npm 依赖的条目自动合回成功，暂换不得抹掉依赖声明
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261223-003/1798023570921-a1cdccb0`。
