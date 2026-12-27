# 测试报告 — BUG-20261225-006 eslint 镜像基线清单仍引用 6 个已删除测试文件，REQ-20261215-007 SC-03 用 ENOENT 崩溃

- 时间：2026-12-25T05:45:21.524Z
- 执行者：worker-k7x2
- 测试框架：Node.js (node:test + ESLint)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-006
- 上报时工作区 HEAD：36e50471b0d060a9b7536a9eb9ed2477ad275e65

删除 f_AFFECTED_FILES 镜像基线清单 7 条陈旧条目（201→194，引入来源 REQ-20261221-004 测试提交 8b662d95e 删除的文件）；Node 解析复核 194 条全部唯一且真实存在。工作区验证：npm run lint 退出码 0；单跑 scripts/tests/config/eslint.config.test.mjs 42 例全过（认领时依赖同步后 SC-01/SC-02 环境差异已消除），本单守护用例与 REQ-20261215-007 SC-03 均绿。未新增用例、未改任何断言与 lint 规则；可选加固项按 design 取舍省略。无同步冲突。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T06:07:27.296Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-006 · 36e50471b0d060a9b7536a9eb9ed2477ad275e65 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T06:09:12.842Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-006 · 36e50471b0d060a9b7536a9eb9ed2477ad275e65 · `node --test --test-name-pattern ^(?:BUG-20261225-006 受影响文件清单条目全部真实存在)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261225-006 受影响文件清单条目全部真实存在
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T06:09:13.931Z · /Users/adichou/Documents/src/agent-team-board · 9c8203edcce09ed4f6234916bdc316a353291528 · `node --test --test-name-pattern ^(?:BUG-20261225-006 受影响文件清单条目全部真实存在)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261225-006 受影响文件清单条目全部真实存在
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261225-006/1798178847209-ad96b887`。
