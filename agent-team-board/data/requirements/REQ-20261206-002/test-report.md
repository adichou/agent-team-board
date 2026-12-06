# 测试报告 — REQ-20261206-002 ATB 支持 beta模式，以隔离 ATB 项目开发过程中对其他项目的影响。

- 时间：2026-12-06T17:14:17.084Z
- 执行者：zcode-dev-beta
- 测试框架：node:test + Playwright

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261206-002
- 上报时工作区 HEAD：25f68ca426a15a7fcb3ade54b0ce5307b78d1dae

beta/默认双模式落地：新增 lib/launch-mode.mjs 按口径判定（入口真实路径含 node_modules 或经 bin/atb 包装器注入 --via-wrapper 标记判默认模式，其余源码启动判 beta，失败兜底默认）；serve 缺省端口按模式 beta 7777/default 8888，显式 --port/ATB_PORT 仍优先；/api/health 新增 mode 字段；beta 下 register/init/?project= 对非 agent-team-board 项目一律 400，默认模式拒绝导入 ATB 项目；品牌区新增 #betaBadge（mode=beta 才渲染，i18n 双语提示）。验证：本单 7/7 绿，定向 eslint 0 错 0 警，既有回归 serve 生命周期 17、cron/cli-bin 6、i18n 20、project 25、顶栏 9 全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T17:14:17.341Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261206-002 · 25f68ca426a15a7fcb3ade54b0ce5307b78d1dae · `npm run lint` · 通过（退出码 0）

````text
npm notice
npm notice New major version of npm available! 10.9.0 -> 12.2.3
npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.3
npm notice To update run: npm install -g npm@12.2.3
npm notice
````

- 2026-12-06T17:15:44.858Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261206-002 · 25f68ca426a15a7fcb3ade54b0ce5307b78d1dae · `node --test --test-name-pattern ^(?:SC-01 源码启动进入 beta 模式|SC-02 命令启动进入默认模式|SC-03 beta 模式缺省端口 7777|SC-04 beta 模式项目仅限 agent-team-board|SC-05 默认模式拒绝导入 agent-team-board 项目|SC-06 beta 看板显示 beta 徽标|SC-07 默认模式看板不显示 beta 徽标)$ scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 源码启动进入 beta 模式
ok 2 - SC-02 命令启动进入默认模式
ok 3 - SC-03 beta 模式缺省端口 7777
ok 4 - SC-04 beta 模式项目仅限 agent-team-board
ok 5 - SC-05 默认模式拒绝导入 agent-team-board 项目
ok 6 - SC-06 beta 看板显示 beta 徽标
ok 7 - SC-07 默认模式看板不显示 beta 徽标
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T17:15:57.660Z · /Users/adichou/Documents/src/agent-team-board · c593c764ebb5c2766fc69759e888dba7f3e1bc72 · `node --test --test-name-pattern ^(?:SC-01 源码启动进入 beta 模式|SC-02 命令启动进入默认模式|SC-03 beta 模式缺省端口 7777|SC-04 beta 模式项目仅限 agent-team-board|SC-05 默认模式拒绝导入 agent-team-board 项目|SC-06 beta 看板显示 beta 徽标|SC-07 默认模式看板不显示 beta 徽标)$ scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 源码启动进入 beta 模式
ok 2 - SC-02 命令启动进入默认模式
ok 3 - SC-03 beta 模式缺省端口 7777
ok 4 - SC-04 beta 模式项目仅限 agent-team-board
ok 5 - SC-05 默认模式拒绝导入 agent-team-board 项目
ok 6 - SC-06 beta 看板显示 beta 徽标
ok 7 - SC-07 默认模式看板不显示 beta 徽标
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261206-002/1796577257273-0edab792`。
