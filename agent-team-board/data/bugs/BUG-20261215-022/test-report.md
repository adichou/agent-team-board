# 测试报告 — BUG-20261215-022 .codex-plugin/plugin.json 版本 2.0.0 落后于 package.json 2.0.1，SC-NPM-02 版本一致性用例红灯

- 时间：2026-12-16T12:18:32.443Z
- 执行者：dev-28
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-022
- 上报时工作区 HEAD：fb05f8fafdfe1d0fc3ffcd65e7e674499381dd5b

重复单核实，无需代码改动：登记现象（三份插件清单停在 2.0.0 致 SC-NPM-02 红灯）已由已合入提交 36357b973（BUG-20261215-013）修复。引入来源 REQ-20261212-005（2.0.1 写回只覆盖 npm 两清单、漏三份插件清单）。本单核验：工作区四份清单均为 2.0.1；护栏用例 plugin-publish-req-20261126-001.test.mjs 12/12 全绿（含 SC-NPM-02）；npm run lint 0 错 0 警。EXPECT-03 相邻缺口（发布核对与检视对比漏 .codex-plugin/plugin.json）已留档 README/design，待人工裁决（建议另行登记），本单未擅改。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T13:02:06.712Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-022 · dc06e293e0e8b38df21d04933232a6776f4dcf8e · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-022/1797426126503-4957d550`。
