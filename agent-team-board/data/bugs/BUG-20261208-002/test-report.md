# 测试报告 — BUG-20261208-002 版本计划发布阶段描述优化

- 时间：2026-12-07T18:38:14.814Z
- 执行者：zcode-dev-w7
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-002
- 上报时工作区 HEAD：e54b5aefa8bc745ea8074369597c717606de6271

发布页签未发布说明删除「不构建产品源码、不构建官网仓库」，其余文字逐字保留；「尚未发布。」与未合并提示拆为独立节点使词典键精确匹配，i18n 键值随新文案同步，英文界面该段翻译首次生效。发布行为零变化。SC-01/SC-02 全绿，eslint 0 告警。引入来源 REQ-20261201-010（atb list 与 git log -S 核验）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T18:38:17.631Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-002 · e54b5aefa8bc745ea8074369597c717606de6271 · `npm run lint` · 通过（退出码 0）
- 2026-12-07T18:39:39.250Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-002 · e54b5aefa8bc745ea8074369597c717606de6271 · `node --test --test-name-pattern ^(?:SC-01 中文发布说明删除不构建字样且其余保留|SC-02 英文发布说明同步删除不构建句且其余保留)$ scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 中文发布说明删除不构建字样且其余保留
ok 2 - SC-02 英文发布说明同步删除不构建句且其余保留
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T18:39:41.254Z · /Users/adichou/Documents/src/agent-team-board · 93be80c025332ac6f27fbe70a1514a09a5bb92e1 · `node --test --test-name-pattern ^(?:SC-01 中文发布说明删除不构建字样且其余保留|SC-02 英文发布说明同步删除不构建句且其余保留)$ scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 中文发布说明删除不构建字样且其余保留
ok 2 - SC-02 英文发布说明同步删除不构建句且其余保留
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261208-002/1796668697575-31b95139`。
