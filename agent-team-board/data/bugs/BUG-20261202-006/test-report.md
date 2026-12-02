# 测试报告 — BUG-20261202-006 独立工作区收口漏掉重命名的旧路径：git mv 改名只提交新路径，旧文件留在 dev 导致 lint 失败，工作区卡在清理待处理

- 时间：2026-12-02T03:28:25.036Z
- 执行者：zcode-exec-loop-1202
- 测试框架：node:test（litenvi lite 链，git 命令边界改写为真实格式）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-006
- 上报时工作区 HEAD：b725c9945b73255e93c6a8f886dc707235300aff

收口合回不再漏掉改名的旧路径。引入来源 REQ-20261125-005（882e8bd6 写入的两处取路径代码与一处冲突检查都只认改名的新路径）。查实两条触发路径：合回整理用 git log 的 name-only 列提交文件时真实 git 对改名只列新路径，是本次事故实际走的路；工作区仍有已暂存改名时读 git status，带箭头的改名行也只留新路径。修复共四处：列提交文件的两条 git log 加 no-renames；新增状态行解析函数，改名行返回新旧两个路径；取工作区改动路径与合回前冲突检查都改用它。验证：本单 3 例红转绿（正常上报、现场保存失败改名留在暂存区、主仓对旧路径有未提交改动时合回失败并点名）；回归 bin 下 agent 目录 180 例全部通过；全量 lint 零诊断。未单独覆盖：主仓已暂存改名的冲突判定、真实 git 仓库端到端复现（事故现场提交已用真实 git 命令人工核对）。未跑全量，未测覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-02T03:28:25.247Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-006 · b725c9945b73255e93c6a8f886dc707235300aff · `npm run lint` · 通过（退出码 0）
- 2026-12-02T03:29:21.189Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261202-006 · b725c9945b73255e93c6a8f886dc707235300aff · `node --test --test-name-pattern ^(?:SC-BUG-20261202-006-01 改名随保存现场提交后收口同时提交新旧两个路径|SC-BUG-20261202-006-02 现场保存失败改名留在暂存区时收口仍提交新旧两个路径|SC-BUG-20261202-006-03 主仓对被改名的旧路径有未提交改动时合回失败并点名旧路径)$ scripts/tests/bin/agent/worktree-rename-closeout-bug-20261202-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261202-006-01 改名随保存现场提交后收口同时提交新旧两个路径
ok 2 - SC-BUG-20261202-006-02 现场保存失败改名留在暂存区时收口仍提交新旧两个路径
ok 3 - SC-BUG-20261202-006-03 主仓对被改名的旧路径有未提交改动时合回失败并点名旧路径
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-02T03:29:21.895Z · /Users/adichou/Documents/src/agent-team-board · d979627f9848e9019efc275a6cb86ae2573f3656 · `node --test --test-name-pattern ^(?:SC-BUG-20261202-006-01 改名随保存现场提交后收口同时提交新旧两个路径|SC-BUG-20261202-006-02 现场保存失败改名留在暂存区时收口仍提交新旧两个路径|SC-BUG-20261202-006-03 主仓对被改名的旧路径有未提交改动时合回失败并点名旧路径)$ scripts/tests/bin/agent/worktree-rename-closeout-bug-20261202-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261202-006-01 改名随保存现场提交后收口同时提交新旧两个路径
ok 2 - SC-BUG-20261202-006-02 现场保存失败改名留在暂存区时收口仍提交新旧两个路径
ok 3 - SC-BUG-20261202-006-03 主仓对被改名的旧路径有未提交改动时合回失败并点名旧路径
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261202-006/1796182105181-3c45f0aa`。
