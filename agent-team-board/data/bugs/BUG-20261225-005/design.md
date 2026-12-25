# 设计 — BUG-20261225-005 守卫夹具拷贝清单缺 project-dirs-store 与 config-scope，全量测试 29 例守卫拦截用例红灯

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261221-004（设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取；状态 merged，经 `atb list` 核验存在）。

引入提交：`4a31c4a9b`（feat: 设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取 REQ-20261221-004，2026-12-25 12:28 +0800）。该提交给 `scripts/lib/commit-store.mjs` 第 20 行新增 `import { i_readProjectDirs } from './project-dirs-store.mjs'`，新建 `scripts/lib/project-dirs-store.mjs`（内部再 `import { i_isSharedConfigPath } from './config-scope.mjs'`，另导入已在清单内的 core-base.mjs、stack-support/js/lintest-info.mjs）；而 `scripts/tests/lib/mock-agent.mjs` 的 MODULE_COPIES（该文件最后一次改动是 2cb0c94ba，BUG-20261224-005 登记）没有随闭包更新。

### 机制

mock-agent 钩子夹具把 MODULE_COPIES 列出的模块拷进临时插件根，守卫从副本运行。commit-store 副本启动即因解析不到 `./project-dirs-store.mjs` 抛错 → 守卫进程启动失败 → 宿主按「钩子运行失败放行」的既有口径（SC-14）继续执行工具 → 拦截类用例两种失真形态：工具层前置检查先失败（`File has not been read yet`）或 `blocked:false`。mock-agent.mjs 注释自述「副本清单须跟守卫的传递 import 链同步维护：副本缺失时钩子进程启动即失败，宿主按『钩子运行失败』放行，拦截类用例会整体失真」，并留有 BUG-20261204-001 / BUG-20261222-011 / BUG-20261222-006 / BUG-20261219-007 同类复发记录。

### 证据链

1. **直接点名**：全量日志失败 87 的断言消息即「夹具拷贝清单缺少守卫依赖：scripts/lib/project-dirs-store.mjs、scripts/lib/config-scope.mjs——请同步 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES」；失败 82/89 分别报副本内相对导入解析不到、Cannot find module project-dirs-store.mjs（临时根 `/tmp/atb-mock-agent-hooks-*/plugin/scripts/lib/commit-store.mjs`）。
2. **时间线**：上一轮全量（fulltest-2026-12-25T03-09-38-348Z.log，03:09Z）与中间轮（fulltest-2026-12-25T04-25-32-634Z.log，04:25Z，4a31c4a9b 合回前 3 分钟落盘）均恰 4 例红灯；4a31c4a9b 合回（12:28）后的本轮（05:06Z）34 例。排除 BUG-20261225-001/002/003 三个合回（12:51–12:55）：全部只动 worktree-verification / swift 筛选 / 设置页存量用例与文档，不触及 scripts/tests/lib/mock-agent.mjs 与 bin/agent 夹具（`git show --stat` 核对）。
3. **因果实证（git worktree 只读比对，未动主仓）**：在 8e28b8acb 上建临时 worktree（分支 atb-diag/guard-fixture-verify，用后已删），符号链接主仓 node_modules，仅给 MODULE_COPIES 补 `'scripts/lib/project-dirs-store.mjs'`、`'scripts/lib/config-scope.mjs'` 两行：
   - `node --test scripts/tests/bin/agent/hooks.test.mjs` 两遍：14 pass / 0 fail（主仓同命令两遍均 7 fail）；
   - 其余 8 个受影响文件一次跑：38 pass / 0 fail（覆盖 codex、guard-fixture-closure[-branches]、guard-fixture-dep-root、guard-fixture-load、lite-ai-agent-req-20261126-004、merged-state-guard-req-20261215-003、mock-agent-init-adapter-req-20261130-002 的全部 29 例红灯）。
   即 29 例红灯全部由这两行缺口解释，无第二根因。
4. **闭包核对**：`grep '^import' scripts/lib/project-dirs-store.mjs` → litenvi（经依赖根符号链解析）、node:path、core-base.mjs（清单内）、config-scope.mjs（缺）、stack-support/js/lintest-info.mjs（清单内）；config-scope.mjs 无导入（叶子）。补两项后闭包闭合。
5. 失败日志：`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log` 行 294–1214（29 条 not ok）；主仓单跑 2 遍结果一致，非时序问题。

### 修复落点

`scripts/tests/lib/mock-agent.mjs` f_ensureHookFixture 的 MODULE_COPIES 数组补两项并按文件内惯例补注释（记录 REQ-20261221-004 复发）。可顺带评估：guard-fixture-closure 系列用例的「清单完整性」断言依赖副本先齐才能跑到位，考虑加「源码 import 闭包 vs MODULE_COPIES」的静态比对守护，把这类失真从「拦截用例大面积假红」提前到「单一用例点名缺项」。
