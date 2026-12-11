# 测试报告 — BUG-20261210-005 发布到 npm 失败后人工在外部发布了同一版本，看板无法收口（重试不查仓库、无查询版本入口）

- 时间：2026-12-11T00:44:30.679Z
- 执行者：dev-loop
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-005
- 上报时工作区 HEAD：b62ca6610039d064efaa95f48327c8cc882b9ee4

修复 npm 一步确定失败后无法收口：发布页签失败区与「重试」并列提供「查询版本」入口（查到即收口不重复上传）；前端查询动作可解析确定失败的运行；重试上传前先向同一仓库查询同一精确版本——查到即收口不再上传、确认不存在才恰好上传一次、查询失败转待核对不提交；首次发布行为不变。引入来源 REQ-20261201-010（atb list 已核验）：该单只给待核对形态保留查询入口，REQ-20261210-005 使人工外部补发成为高发场景。验证：本单 5 例实现前 5/5 红灯、实现后 5/5 绿；相邻既有用例 SC-NPM 9 例与发布五步 62 例全绿；npm run lint 通过。本单无新增用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T00:45:00.428Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-005 · b62ca6610039d064efaa95f48327c8cc882b9ee4 · `npm run lint` · 通过（退出码 0）
- 2026-12-11T00:46:31.176Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-005 · b62ca6610039d064efaa95f48327c8cc882b9ee4 · `node --test --test-name-pattern ^(?:SC-01 确定失败后提供查询版本入口且查到即收口不重复上传|SC-02 确定失败后查询失败转待核对并保留再次查询入口|SC-03 仓库已有该版本时重试先查询并直接收口不再上传|SC-04 仓库没有该版本时重试先查询再恰好上传一次|SC-05 重试时仓库查询失败转待核对且不重复上传)$ scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 确定失败后提供查询版本入口且查到即收口不重复上传
ok 2 - SC-02 确定失败后查询失败转待核对并保留再次查询入口
ok 3 - SC-03 仓库已有该版本时重试先查询并直接收口不再上传
ok 4 - SC-04 仓库没有该版本时重试先查询再恰好上传一次
ok 5 - SC-05 重试时仓库查询失败转待核对且不重复上传
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T00:46:35.081Z · /Users/adichou/Documents/src/agent-team-board · 0f0420e2d1555687f99f02c72df2fbd9170872b6 · `node --test --test-name-pattern ^(?:SC-01 确定失败后提供查询版本入口且查到即收口不重复上传|SC-02 确定失败后查询失败转待核对并保留再次查询入口|SC-03 仓库已有该版本时重试先查询并直接收口不再上传|SC-04 仓库没有该版本时重试先查询再恰好上传一次|SC-05 重试时仓库查询失败转待核对且不重复上传)$ scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 确定失败后提供查询版本入口且查到即收口不重复上传
ok 2 - SC-02 确定失败后查询失败转待核对并保留再次查询入口
ok 3 - SC-03 仓库已有该版本时重试先查询并直接收口不再上传
ok 4 - SC-04 仓库没有该版本时重试先查询再恰好上传一次
ok 5 - SC-05 重试时仓库查询失败转待核对且不重复上传
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261210-005/1796949900360-513e3edf`。
