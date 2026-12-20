# 测试报告 — REQ-20261216-014 发布版本中的变更记录要支持 markdown 渲染

- 时间：2026-12-16T11:38:16.931Z
- 执行者：dev-15
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-014
- 上报时工作区 HEAD：fa41bb880cda07d5c1f75001d41c52e7f27a4136

基本信息页签变更记录引用块按 markdown 渲染：build.js 新增与 app.js 逐字同口径的 f_sanitizeHtml/f_renderMd（剥 script 与 on* 属性、解析异常回退转义纯文本），容器改为 <div class="bld-changelog-quote md"> 沿用既有类名并加挂 .md 样式，标题字号按引用上下文收一档；复用页面已引入 marked v12.0.2（MIT，不新增依赖）。验证：npm run lint 0 错 0 警；本单 2 用例通过（SC-01 渲染元素与源码记号消失、SC-02 净化脚本与事件属性）；受影响既有用例 release-info-tabs/release-plan-create（REQ-20261215-004）8 例通过；稳定性复核单跑循环 3 遍全过、3 路并行 10/10 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T12:39:30.978Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-014 · 96f20ee55f7b1dd763c78889b981f9a3cc661f68 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T12:41:36.199Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-014 · 96f20ee55f7b1dd763c78889b981f9a3cc661f68 · `node --test --test-name-pattern ^(?:SC-01 变更记录引用块按 markdown 渲染|SC-02 变更记录渲染净化脚本与事件属性)$ scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 变更记录引用块按 markdown 渲染
ok 2 - SC-02 变更记录渲染净化脚本与事件属性
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T12:41:38.315Z · /Users/adichou/Documents/src/agent-team-board · ec0f93ecac7f5e217f9e2e372bf4f5d9e7ff50f2 · `node --test --test-name-pattern ^(?:SC-01 变更记录引用块按 markdown 渲染|SC-02 变更记录渲染净化脚本与事件属性)$ scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 变更记录引用块按 markdown 渲染
ok 2 - SC-02 变更记录渲染净化脚本与事件属性
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-014/1797424770766-f3ada971`。
