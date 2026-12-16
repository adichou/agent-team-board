# 测试报告 — BUG-20261216-013 全量测试偶发红灯：SC-08 登录等待中取消后即时断言「登录 npm」按钮数为 0，重跑第 1 轮转通过

- 时间：2026-12-16T17:56:12.548Z
- 执行者：dev-f
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-013
- 上报时工作区 HEAD：46ec6fa82d4f694f9a660ec6bebcb86d5e6bb89d

处置型收尾，无代码改动：登记的失败对象已随 REQ-20261215-004 重构删除（引入来源 BUG-20261215-009）。EXPECT-01 验收条件逐项复核成立（旧测试文件已删、删除提交 1d977638e 核实、登录链路标识全源码无残留）；npm run lint 通过（退出码 0）；实跑关联用例 release-publish-auth-req-20261215-004.test.mjs 2/2 通过（退出码 0）。未新增用例，不删改用例与 lint 规则。

## 明细

（过程证据口径：本仓为已引入 litenvi 的 v2 模式，lint 退出码与本单关联用例退出码即交付
证据，不跑全量；覆盖率不在此自报，统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告与「代码检视」页的实测报告为准，
仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 已验证（2026-12-17 开发轮，工作区分支 atb/BUG-20261216-013，已合并 dev）

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| EXPECT-01 验收条件一：旧测试文件已删 | `ls scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs` | 文件不存在（预期） |
| EXPECT-01 验收条件一：删除提交核实 | `git show --stat 1d977638e` | 1d977638e（2026-12-16 14:28:58 +0800，REQ-20261215-004）整体删除 463 行 |
| EXPECT-01 验收条件二：登录链路无残留 | 在 `scripts/web/` 与 `scripts/lib/build-publish.mjs`、`build-publish-api.mjs` 检索 `loginOpen` / `doNpmLoginCancel` / `login-cancel` / `npmLogin` | 零命中 |
| 静态检查 | `npm run lint`（--max-warnings 0） | 退出码 0，无告警 |
| EXPECT-02 关联用例 | `node --test scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs` | 2/2 通过（SC-AUTH-01、SC-WEB-01），fail 0，退出码 0，总耗时约 1.8 秒 |

关联用例原始 TAP 输出留存于执行账本：`agent-team-board/runtime/dispatch/runs/run-20261217-1149/assoc-test-output.log`（本地留存）。

### 未验证 / 阻塞项

- 无阻塞。旧 UI「登录等待中取消后入口稳定重新可用」行为不在本单验证范围（覆盖对象已随上游重构删除，见 README「未覆盖范围」与 test-cases.md「场景登记」）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:27:30.808Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-013 · b446b80ac0dbf8f9015deb022d39630b9c03f12d · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-013/1797445650700-b8e36194`。
