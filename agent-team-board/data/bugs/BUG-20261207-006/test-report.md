# 测试报告 — BUG-20261207-006 命令行接口文档初稿把 bin 命令文件内容当 JS 执行，shell 包装脚本（bin/atb）取不到 --help

- 时间：2026-12-07T16:23:24.112Z
- 执行者：sess_f9c8cb96-3d47-4b54-838c-c28b5118f2fd
- 测试框架：命令行黑盒（litenvi 虚拟 OS/Node 命令集 + 人工终端 atb apidocs）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-006
- 上报时工作区 HEAD：984688495b2decfdb30b6ace907308719a59e192

f_binHelp 按 bin 命令文件首行声明行选择解释器：shell 声明行（含 /usr/bin/env 形态）把命令文件当程序启动（sh <文件> --help，虚拟 sh 启动脚本子集真实执行 bin/atb 全文），node 声明行或无声明行 JS 沿用 node -e既有口径；执行器拆 f_runHelp，不传 timeout 的虚拟世界约束与「未获取到 help（原因）」标注分支（SPEC-03-1）保留。SC-B6-01/02 红灯转绿（sh 命令收录真实用法与参数/报错说明、混合清单互不影响），REQ-20261201-006 既有 api-docs 回归 17/17 绿，lint 过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T16:23:27.328Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-006 · 984688495b2decfdb30b6ace907308719a59e192 · `npm run lint` · 通过（退出码 0）
- 2026-12-07T16:25:11.958Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-006 · 984688495b2decfdb30b6ace907308719a59e192 · `node --test --test-name-pattern ^(?:SC-B6-01 shell 声明命令初稿收录真实 help|SC-B6-02 JS 与 shell 声明命令并存互不影响)$ scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-B6-01 shell 声明命令初稿收录真实 help
ok 2 - SC-B6-02 JS 与 shell 声明命令并存互不影响
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T16:25:12.865Z · /Users/adichou/Documents/src/agent-team-board · fc363661ac71aa5a4732316843e6268e2a5462e5 · `node --test --test-name-pattern ^(?:SC-B6-01 shell 声明命令初稿收录真实 help|SC-B6-02 JS 与 shell 声明命令并存互不影响)$ scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-B6-01 shell 声明命令初稿收录真实 help
ok 2 - SC-B6-02 JS 与 shell 声明命令并存互不影响
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261207-006/1796660607240-6b5c69d7`。
