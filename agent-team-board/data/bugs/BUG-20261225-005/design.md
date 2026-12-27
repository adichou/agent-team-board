# 设计 — BUG-20261225-005 守卫夹具拷贝清单缺 project-dirs-store 与 config-scope，全量测试 29 例守卫拦截用例红灯

> 由 Agent 在 /dev 开发前补充，人可随时批注。2026-12-25 分析（refine）阶段已对照真实代码逐项复核并补红灯用例，复核结论见文末「分析复核与测试影响」。

## 引入来源（源单）

- 引入来源：REQ-20261221-004（设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取；状态 merged，经 `atb list` 核验存在；分析阶段 2026-12-25 再次核验）。

引入提交：`4a31c4a9b`（feat: 设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取 REQ-20261221-004，2026-12-25 12:28 +0800；`git show` 复核：新建 scripts/lib/project-dirs-store.mjs、改 commit-store.mjs 等）。该提交给 `scripts/lib/commit-store.mjs` 第 20 行新增 `import { i_readProjectDirs } from './project-dirs-store.mjs'`，新建 `scripts/lib/project-dirs-store.mjs`（内部再 `import { i_isSharedConfigPath } from './config-scope.mjs'`，另导入已在清单内的 core-base.mjs、stack-support/js/lintest-info.mjs）；而 `scripts/tests/lib/mock-agent.mjs` 的 MODULE_COPIES（该文件最后一次改动是 2cb0c94ba，BUG-20261224-005 登记）没有随闭包更新。

### 机制

mock-agent 钩子夹具把 MODULE_COPIES 列出的模块拷进临时插件根，守卫从副本运行。commit-store 副本启动即因解析不到 `./project-dirs-store.mjs` 抛错 → 守卫进程启动失败 → 宿主按「钩子运行失败放行」的既有口径（mock-agent.mjs 夹具注释自述；原诊断标注的「SC-14 既有口径」指向有误——SC-14 是其他条目的用例编号，钩子失败放行口径的实际留痕在 mock-agent.mjs 第 57–59 行注释与 guard-fixture-dep-root-bug-20261224-005.test.mjs 文件头，BUG-20261204-001 修复记录 / BUG-20261222-011 复发记录）继续执行工具 → 拦截类用例两种失真形态：工具层前置检查先失败（`File has not been read yet`）或 `blocked:false`。mock-agent.mjs 注释自述「副本清单须跟守卫的传递 import 链同步维护：副本缺失时钩子进程启动即失败，宿主按『钩子运行失败』放行，拦截类用例会整体失真」，并留有 BUG-20261204-001 / BUG-20261222-011 / BUG-20261222-006 / BUG-20261219-007 同类复发记录。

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

`scripts/tests/lib/mock-agent.mjs` f_ensureHookFixture 的 MODULE_COPIES 数组补两项并按文件内惯例补注释（记录 REQ-20261221-004 复发）。

原诊断「可顺带评估加源码 import 闭包 vs MODULE_COPIES 的静态比对守护」经分析核实**无需再做**：该静态对账已由 guard-fixture-closure-bug-20261204-005.test.mjs 预期 1 承担（f_relativeClosure 从 state-guard 入口收集全部传递相对导入与 f_moduleCopies 对账），本轮全量失败 87 的点名消息就是它的断言输出——防线已按设计生效（大面积假红前先由单一用例点名缺项），把失真提前点名的目标已经达到。

## 分析复核与测试影响（refine 2026-12-25，本工作区）

### 代码事实复核（逐项对照真实代码成立）

- commit-store.mjs 第 20 行导入 `./project-dirs-store.mjs`；project-dirs-store.mjs 导入 core-base.mjs（清单内）、config-scope.mjs（缺）、stack-support/js/lintest-info.mjs（清单内）、litenvi（裸说明符经依赖根符号链）；config-scope.mjs 无任何导入（叶子）。
- MODULE_COPIES 现状：无 `scripts/lib/project-dirs-store.mjs` 与 `scripts/lib/config-scope.mjs`。
- 调用链排查（步骤四）：project-dirs-store.mjs 全部使用点为 server.mjs、commit-store.mjs、release-inspect.mjs、case-dev-changes.mjs；config-scope.mjs 使用点为 case-dev-changes.mjs、release-inspect.mjs、project-dirs-store.mjs。其中**只有 commit-store.mjs 在守卫 import 闭包内**（state-guard → commit-store → project-dirs-store → config-scope）；server / release-inspect / case-dev-changes 不经守卫副本加载，不受夹具影响，无需扩大改动范围。

### 本单新增回归防线用例（分析阶段产出，红灯已实证）

`scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs`，2 例（SC-01 直写边界 / SC-02 补丁边界），按家族惯例（closure 20261204 / load 20261222 / dep-root 20261224 各钉各的复发缺口）钉住本次缺口：MODULE_COPIES 含两项、副本存在、commit-store 副本真实 ESM 加载、夹具世界 Write 直写与 Codex apply_patch 两类边界恢复「拦截 + 已拦截文案 + 写入不生效」。分析阶段实测 2 例红灯（断言消息点名缺项与两类短路表象），lint 0 错误 0 警告；开发补齐后应转绿。

### 既有用例影响清单（受影响 9 文件 29 例，全部无需修订）

MODULE_COPIES 是钩子夹具唯一装配事实源（改动入口 f_ensureHookFixture）；经 grep `i_createMockAgent` / `i_resetHookWorld` 反查，调用该夹具的测试文件与红灯清单一致，无遗漏：

| 文件（bin/agent/） | 受影响用例数 | 修订动作 |
| --- | --- | --- |
| codex.test.mjs | 1 | 不修订，修复后随夹具转绿 |
| guard-fixture-closure-branches-bug-20261204-005.test.mjs | 6 | 同上 |
| guard-fixture-closure-bug-20261204-005.test.mjs | 1 | 同上（其预期 1 即静态对账防线，本轮已正确点名缺项） |
| guard-fixture-dep-root-bug-20261224-005.test.mjs | 1 | 同上 |
| guard-fixture-load-bug-20261222-001.test.mjs | 2 | 同上 |
| hooks.test.mjs | 7 | 同上 |
| lite-ai-agent-req-20261126-004.test.mjs | 3 | 同上 |
| merged-state-guard-req-20261215-003.test.mjs | 2 | 同上 |
| mock-agent-init-adapter-req-20261130-002.test.mjs | 6 | 同上 |

这些用例断言的「守卫拦截 + 拦截文案 + 写入不生效」语义不变、输入不变——夹具补两项后守卫副本恢复加载即全部转绿，因此一律不改断言；不受影响的其他测试域（ui/export/config 等）不调用钩子夹具世界，核查依据为 mock-agent.mjs 的消费面 grep（上表 9 文件即全量）。

## 开发实施记录（dev 2026-12-25，本工作区）

按分析确认的修复落点实施，未新增用例、未改任何已确认用例与 lint 配置：

- **改动**：`scripts/tests/lib/mock-agent.mjs` 的 MODULE_COPIES 末尾补两项 `scripts/lib/project-dirs-store.mjs`、`scripts/lib/config-scope.mjs`，并按文件内既有注释惯例补三条复发说明（REQ-20261221-004 提交 4a31c4a9b 引入 commit-store 新依赖链；config-scope 为叶子，清单内已有 core-base 与 js/lintest-info，补两项即闭合闭包；BUG-20261225-005 复发致 bin/agent 29 例拦截类用例失真）。夹具其余装配逻辑（依赖根符号链、排除清单等）未动。
- **验证（v2 口径：lint + 本单关联用例）**：
  - 修复前基线：`npm run lint` 退出码 0（0 错误 0 警告）；`node --test scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs` 2 fail / 0 pass（与分析阶段红灯记录一致）。
  - 修复后：同一 lint 命令退出码 0；本单关联用例 2 pass / 0 fail（SC-01 / SC-02 转绿）；EXPECT-03 按验收口径单跑九个受影响文件合计 52 例全过 0 fail（含恢复的 29 例拦截用例，命令为 `node --test scripts/tests/bin/agent/<九文件>`）。
  - 现场说明：本工作区为交回分析后的停放现场，停放提交只含分析阶段新增的红灯用例文件；实现修复本轮首次落笔，认领时系统同步 dev 的合并无冲突。
- **引入来源核验**：REQ-20261221-004（merged）经 `atb list` 核验存在；引入提交 4a31c4a9b 见上文证据链。
