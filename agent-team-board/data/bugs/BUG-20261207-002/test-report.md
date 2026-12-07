# 测试报告 — BUG-20261207-002 看板守卫把只读命令误判为写主仓源码：命令含 2>&1 或 node -e 且带源码路径就被拦

- 时间：2026-12-07T11:50:42.937Z
- 执行者：dev-loop-1207b
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-002
- 上报时工作区 HEAD：c30892ead94ccf6a0d437b1e1a0318ca379aae9a

修复守卫把只读命令误判为写主仓源码：切段器放行文件描述符复制（2>&1、1>&2、>&2 不再被 & 切成悬空 2> 段），重定向判定把 &数字 操作数与 /dev/null 并列为不落盘，内联执行改为两步判定（内联执行识别口径不变，代码文本无落盘特征即只读放行，含写文件或进程执行调用仍保守拦）。SC-01～06 红转绿，护栏 3 例保持绿；关联守卫用例与配置用例共 55+ 条全部通过；ESLint 0 错 0 警。引入来源：REQ-20261129-003（引入有在途工作区条目时的主仓源码拦截，叠加既有写意图判定造成误拦，经 atb show 核验）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T11:50:45.434Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-002 · c30892ead94ccf6a0d437b1e1a0318ca379aae9a · `npm run lint` · 通过（退出码 0）
- 2026-12-07T11:52:07.580Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261207-002 · c30892ead94ccf6a0d437b1e1a0318ca379aae9a · `node --test --test-name-pattern ^(?:SC-01 带 2>&1 的只读测试命令在主仓会话下放行|SC-02 cd 进工作区后带 2>&1 的只读测试命令放行|SC-03 npm --prefix 工作区跑测试带 2>&1 放行|SC-04 绝对路径列运行目录带 2>&1 放行|SC-05 2>&1 与 1>&2 并存的只读测试命令放行|SC-06 只读内联脚本带源码路径放行)$ scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带 2>&1 的只读测试命令在主仓会话下放行
ok 2 - SC-02 cd 进工作区后带 2>&1 的只读测试命令放行
ok 3 - SC-03 npm --prefix 工作区跑测试带 2>&1 放行
ok 4 - SC-04 绝对路径列运行目录带 2>&1 放行
ok 5 - SC-05 2>&1 与 1>&2 并存的只读测试命令放行
ok 6 - SC-06 只读内联脚本带源码路径放行
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T11:52:08.183Z · /Users/adichou/Documents/src/agent-team-board · 545260fae36ff9f0097ba74e12384e30b8dc82f1 · `node --test --test-name-pattern ^(?:SC-01 带 2>&1 的只读测试命令在主仓会话下放行|SC-02 cd 进工作区后带 2>&1 的只读测试命令放行|SC-03 npm --prefix 工作区跑测试带 2>&1 放行|SC-04 绝对路径列运行目录带 2>&1 放行|SC-05 2>&1 与 1>&2 并存的只读测试命令放行|SC-06 只读内联脚本带源码路径放行)$ scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 带 2>&1 的只读测试命令在主仓会话下放行
ok 2 - SC-02 cd 进工作区后带 2>&1 的只读测试命令放行
ok 3 - SC-03 npm --prefix 工作区跑测试带 2>&1 放行
ok 4 - SC-04 绝对路径列运行目录带 2>&1 放行
ok 5 - SC-05 2>&1 与 1>&2 并存的只读测试命令放行
ok 6 - SC-06 只读内联脚本带源码路径放行
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261207-002/1796644245362-d841e4b4`。
