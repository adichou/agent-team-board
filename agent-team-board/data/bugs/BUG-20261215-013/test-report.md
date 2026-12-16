# 测试报告 — BUG-20261215-013 定时测试失败：SC-NPM-02 包入口存在且各清单版本一致

- 时间：2026-12-15T23:38:41.541Z
- 执行者：dev-l1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-013
- 上报时工作区 HEAD：e185f0b65a4a905f7480cba522357487466b7d20

复工复核：三份插件清单(.zcode/.claude/.codex-plugin)version 2.0.0→2.0.1与package.json对齐，修复已在停放现场保存；引入来源 REQ-20261212-005（发布写回只升包版本不更新插件清单）；npm run lint 0错误0警告，关联用例SC-NPM-02转绿 pass 1/fail 0；未新增用例，改动仅三份清单与条目文档

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:14:06.812Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-013 · d78ccd3cedf4eafcd7e674826100509932882685 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:15:49.588Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-013 · d78ccd3cedf4eafcd7e674826100509932882685 · `node --test --test-name-pattern ^(?:SC-NPM-02 包入口存在且各清单版本一致)$ scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-NPM-02 包入口存在且各清单版本一致
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:15:50.243Z · /Users/adichou/Documents/src/agent-team-board · 36357b973d43042409f4b9f0c391fe99c9d5058f · `node --test --test-name-pattern ^(?:SC-NPM-02 包入口存在且各清单版本一致)$ scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-NPM-02 包入口存在且各清单版本一致
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-013/1797380046683-2ce1acdb`。
