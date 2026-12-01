# 测试报告 — BUG-20261201-002 UI 契约用例 W1c 失败：发布版 app.js 含 i18n 标识注释，违反翻译层与应用脚本解耦约束

- 时间：2026-12-01T02:42:47.183Z
- 执行者：zcode-i18n-comment
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-002
- 上报时工作区 HEAD：1d4d52533815defa07c3bef86878f178ac86b759

修复 app.js 注释含 i18n 标识导致 W1c 红灯：只改 scripts/web/app.js 第 4514 行注释措辞，不动代码和用例。引入来源 REQ-20261127-001（提交 6c37147a）。修复前 i18n-wiring 4 例通过 3 失败 1（W1c），修复后通过 4 失败 0；npm run lint 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T02:42:47.415Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-002 · 1d4d52533815defa07c3bef86878f178ac86b759 · `npm run lint` · 通过（退出码 0）
- 2026-12-01T02:44:09.395Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-002 · 1d4d52533815defa07c3bef86878f178ac86b759 · `node --test --test-name-pattern ^(?:W1c app\.js 不引用 i18n 机制)$ scripts/tests/ui/i18n/i18n-wiring.test.mjs` · 通过（退出码 0）

````text
ok 1 - W1c app.js 不引用 i18n 机制
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T02:44:11.215Z · /Users/adichou/Documents/src/agent-team-board · bce00b84d8aedb6cc01b02b2e9003c568a9634e3 · `node --test --test-name-pattern ^(?:W1c app\.js 不引用 i18n 机制)$ scripts/tests/ui/i18n/i18n-wiring.test.mjs` · 通过（退出码 0）

````text
ok 1 - W1c app.js 不引用 i18n 机制
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261201-002/1796092967351-8106c194`。
