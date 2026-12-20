# 测试报告 — BUG-20261220-018 BUG-20261220-016 新文案含「未检测到 ASC 凭据」字样，使已配置凭据场景的既有用例 SC-SETTING-18 转红

- 时间：2026-12-20T14:20:23.940Z
- 执行者：worker-2
- 测试框架：Node.js（node:test + Playwright，litenvi v2）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-018
- 上报时工作区 HEAD：796bbbd04f59573245d7f9bf68d424d15660b197

改写折叠区 App Store 行句末文案消除「未检测到 ASC 凭据」字样泄漏并同步 i18n 词条

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T14:34:08.339Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-018 · 505248d4be3f62d9ef1c94e890cfdac5484137ff · `npm run lint` · 通过（退出码 0）
- 2026-12-20T14:35:59.671Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261220-018 · 505248d4be3f62d9ef1c94e890cfdac5484137ff · `node --test --test-name-pattern ^(?:SC-01 已配置 ASC 凭据时上架目标区域不含凭据缺失字样)$ scripts/tests/ui/setting/release-target-asc-copy-bug-20261220-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已配置 ASC 凭据时上架目标区域不含凭据缺失字样
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T14:36:01.714Z · /Users/adichou/Documents/src/agent-team-board · bc316a6d19339a82a577cf3019d41252d7b0a291 · `node --test --test-name-pattern ^(?:SC-01 已配置 ASC 凭据时上架目标区域不含凭据缺失字样)$ scripts/tests/ui/setting/release-target-asc-copy-bug-20261220-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已配置 ASC 凭据时上架目标区域不含凭据缺失字样
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261220-018/1797777248192-e3aa9991`。
