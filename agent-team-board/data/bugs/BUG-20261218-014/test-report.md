# 测试报告 — BUG-20261218-014 版本计划已发布的的稳定性描述不合理，请修改。

- 时间：2026-12-18T19:23:47.886Z
- 执行者：dev-loop-24
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-014
- 上报时工作区 HEAD：128ff9423b2cf3c33a3f823237c4df10ba38462b

已发布版本稳定性文案修正：build.js 已发布分支改「版本稳定」、判定说明仅未发布渲染；i18n 新增 Version is stable 词条。本单 4 例转绿，i18n 10/10，同族回归 14/14，lint 0 诊断。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:36:28.186Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-014 · d75f372dc2340019516b53ee9d814082a492ae36 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:39:29.708Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-014 · d75f372dc2340019516b53ee9d814082a492ae36 · `node --test --test-name-pattern ^(?:SC-01 已发布版本稳定性显示版本稳定|SC-02 已发布版本不再显示发布前判定说明|SC-03 英文界面已发布稳定性同步英文词条)$ scripts/tests/ui/build/release-stability-published-bug-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布版本稳定性显示版本稳定
ok 2 - SC-02 已发布版本不再显示发布前判定说明
ok 3 - SC-03 英文界面已发布稳定性同步英文词条
````

- 2026-12-18T20:39:32.330Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-014 · d75f372dc2340019516b53ee9d814082a492ae36 · `node --test --test-name-pattern ^(?:SC-04 已发布版本稳定性固定显示稳定)$ scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 已发布版本稳定性固定显示稳定
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:39:34.621Z · /Users/adichou/Documents/src/agent-team-board · 30e1b32803aebe457741f9eb2a491a8d7f111238 · `node --test --test-name-pattern ^(?:SC-01 已发布版本稳定性显示版本稳定|SC-02 已发布版本不再显示发布前判定说明|SC-03 英文界面已发布稳定性同步英文词条)$ scripts/tests/ui/build/release-stability-published-bug-20261218-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布版本稳定性显示版本稳定
ok 2 - SC-02 已发布版本不再显示发布前判定说明
ok 3 - SC-03 英文界面已发布稳定性同步英文词条
````

- 2026-12-18T20:39:38.014Z · /Users/adichou/Documents/src/agent-team-board · 30e1b32803aebe457741f9eb2a491a8d7f111238 · `node --test --test-name-pattern ^(?:SC-04 已发布版本稳定性固定显示稳定)$ scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-04 已发布版本稳定性固定显示稳定
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261218-014/1797626187944-daef861b`。
