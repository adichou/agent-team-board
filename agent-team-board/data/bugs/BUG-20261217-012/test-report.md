# 测试报告 — BUG-20261217-012 收口提交遇到中文名路径失败：git status 的八进制转义未被还原，pathspec 匹配不到文件

- 时间：2026-12-16T23:22:13.492Z
- 执行者：dev-3
- 测试框架：node --test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-012
- 上报时工作区 HEAD：fa7a096ba7d765df7eaec89c55952b4e9932acec

修复收口提交遇中文名路径失败。引入来源 REQ-20260916-007（引入收口分组提交与逐路径 git add/commit）：真实 git 默认 core.quotepath 把非 ASCII 路径输出为引号+八进制转义假路径，解析只去引号不还原，pathspec 匹配不到文件。按设计首选方案在 worktree.mjs 与 git-flow.mjs 的 f_gitRaw 对列路径读取命令（status --porcelain / diff --name-only / log --name-only）统一注入 -c core.quotepath=false：覆盖根因三处（f_porcelainPathsOf、f_branchDiffPathsOf、i_workingTreeSnapshot，快照内容哈希基线随之按真实路径读取，UC-02 关闭）与清单内随同统一各点（冲突核对沿用 f_porcelainLinePaths、清理核对与提示层列举行解析统一到 f_porcelainLinePaths、保留优化 log 解析随注入修复）；范围外非收口链路的 name-only 解析（worktree-verification、i_itemTouchedPaths、case-coverage 等）按设计清单不修并已在 design.md 留档。验证：红灯 SC-01/SC-02/SC-03 修复前 3 红（失败与事故同类）、修复后 3 绿且连跑三轮稳定；收口链路同族既有用例 15 文件 49 例全绿；npm run lint 0 错误 0 警告。开发阶段未新增用例，登记维持分析阶段三条不变。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T23:55:23.181Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-012 · 321bb100de7900ec676addcf9a6d38b8b832ecf4 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T23:56:50.791Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-012 · 321bb100de7900ec676addcf9a6d38b8b832ecf4 · `node --test --test-name-pattern ^(?:SC-01 已提交草稿的中文名路径收口提交成功|SC-02 上报时未提交的中文名现场文件收口提交成功|SC-03 批量回执通道收口中文名路径提交成功)$ scripts/tests/bin/agent/mergeback-nonascii-pathspec-bug-20261217-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已提交草稿的中文名路径收口提交成功
ok 2 - SC-02 上报时未提交的中文名现场文件收口提交成功
ok 3 - SC-03 批量回执通道收口中文名路径提交成功
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T23:56:51.626Z · /Users/adichou/Documents/src/agent-team-board · fc947701591095fbc7d47028fe2c5922b53040a0 · `node --test --test-name-pattern ^(?:SC-01 已提交草稿的中文名路径收口提交成功|SC-02 上报时未提交的中文名现场文件收口提交成功|SC-03 批量回执通道收口中文名路径提交成功)$ scripts/tests/bin/agent/mergeback-nonascii-pathspec-bug-20261217-012.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已提交草稿的中文名路径收口提交成功
ok 2 - SC-02 上报时未提交的中文名现场文件收口提交成功
ok 3 - SC-03 批量回执通道收口中文名路径提交成功
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261217-012/1797465323082-87bbeb20`。
