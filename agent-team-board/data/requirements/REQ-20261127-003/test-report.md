# 测试报告 — REQ-20261127-003 发布模块支持 node 项目发布到 npm 的流程

- 时间：2026-11-28T08:25:22.556Z
- 执行者：zcode-batch-137-17
- 测试框架：playwright(litenvi-lite浏览器)+node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261127-003
- 上报时工作区 HEAD：84c1ea59e4a2f2be08dc8bd804296275a8901a51

发布模块支持 node 项目发布到 npm：已配置 publishConfig.registry 的 Node 项目按钮显示「发布到 npm」，预检新增「npm 发布」项（npm pack 产物校验，快照落发布运行目录）；二次确认后经 lite-child_process 恰好一次 npm publish 提交检查过的产物，仓库确认成功才落账已发布；明确失败（E403 等）保持未发布、弹窗展示原因可返回重试；超时等结果不明自动向同一仓库查询精确版本（npm view），查到即对账落盘已发布，查询失败保留待核对（查询版本入口可再次查询，确认前拒绝重复提交，服务中断同样转待核对）。验证：关联用例 15/15 绿（既有 10 + 新增 SC-NPM-01~05，先红后绿），lint 零诊断；i18n 相关测试 8/9 过，W1c 为 dev 既有失败（app.js 注释含 i18n 字样，REQ-20261127-001 引入，与本单无关，已登记 BUG-20261128-002）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T08:26:24.607Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261127-003 · 84c1ea59e4a2f2be08dc8bd804296275a8901a51 · `npm run lint` · 通过（退出码 0）
- 2026-11-28T08:26:30.802Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261127-003 · 84c1ea59e4a2f2be08dc8bd804296275a8901a51 · `node --test --test-name-pattern ^(?:SC-NPM-01 二次确认才提交到仓库|SC-NPM-02 取消确认不提交|SC-NPM-03 仓库拒绝后保持未发布|SC-NPM-04 响应超时后查询已提交版本|SC-NPM-05 查询失败时维持待核对)$ scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-NPM-01 二次确认才提交到仓库
ok 2 - SC-NPM-02 取消确认不提交
ok 3 - SC-NPM-03 仓库拒绝后保持未发布
ok 4 - SC-NPM-04 响应超时后查询已提交版本
ok 5 - SC-NPM-05 查询失败时维持待核对
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-28T08:26:34.096Z · /Users/adichou/Documents/src/agent-team-board · 2d44f2de72d1fb73fa701351b2ffef41b570b3c7 · `node --test --test-name-pattern ^(?:SC-NPM-01 二次确认才提交到仓库|SC-NPM-02 取消确认不提交|SC-NPM-03 仓库拒绝后保持未发布|SC-NPM-04 响应超时后查询已提交版本|SC-NPM-05 查询失败时维持待核对)$ scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-NPM-01 二次确认才提交到仓库
ok 2 - SC-NPM-02 取消确认不提交
ok 3 - SC-NPM-03 仓库拒绝后保持未发布
ok 4 - SC-NPM-04 响应超时后查询已提交版本
ok 5 - SC-NPM-05 查询失败时维持待核对
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261127-003/1795854384538-264bf504`。
