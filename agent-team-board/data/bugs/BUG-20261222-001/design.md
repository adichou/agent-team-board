# 设计 — BUG-20261222-001 合回后全量测试守卫宿主拦截测试群失败：mock-agent apply_patch 报找不到补丁上下文（约 26 条）

> 由 Agent 在分析阶段补全（refine-8，2026-12-22），人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261221-011（经 `atb show BUG-20261221-011` 核验真实存在，状态 merged，2026-12-21T16:29:55Z 合回落账）。

该单为修复「ATB 收口复验漏选 Swift Testing suite 内用例」，在 `scripts/lib/stack-support/swift/lintest-info.mjs` 新增了相对导入（提交 0c8399909）：

```js
import { i_maskStructure, i_matchPair, i_scanDeclarations } from '../../code-scan.mjs';
```

守卫的钩子夹具装配事实源 `scripts/tests/lib/mock-agent.mjs` 的 `MODULE_COPIES` 清单要求「跟守卫的传递 import 链同步维护」（清单注释里就写着 BUG-20261204-001 的同类事故记录），本次没有同步——swift/lintest-info.mjs 的副本被拷进夹具，它新引用的 code-scan.mjs 没拷，副本链在夹具世界加载即断。登记时怀疑的「litenvi-node 补丁解析行为变化」已排除：litenvi-node@1.2.0 与 1.3.0 的 `scripts/lib/i-ai-agent-patch.mjs` 逐字节一致（npm 包 diff 实测）。

## 根因分析（调用链）

故障链（自上而下四步，每步都有实据）：

1. **夹具装配缺模块**：`f_ensureHookFixture()` 按 `MODULE_COPIES` 把守卫模块及依赖拷进临时插件根（真实盘），并符号链主仓 `node_modules`。副本清单 8 项里没有 `scripts/lib/code-scan.mjs`。
2. **守卫副本加载失败**：钩子进程以 `node <插件根>/scripts/state-guard.mjs <mode>` 启动，模块链 state-guard → lib/commit-store → lib/stack-support/swift/lintest-info.mjs → `../../code-scan.mjs`（缺失）——直接探针复现报错 `Cannot find module '…/plugin/scripts/lib/code-scan.mjs'`。守卫的静态相对导入闭包共 9 个文件（含 code-scan.mjs），与清单差 1（静态展开实测）。
3. **宿主对钩子失败按放行处理（fail-open）**：litenvi-node `lite-ai-agent.mjs` 的钩子派发只在「退出码 2 / 结构化 deny」时拦截，钩子进程启动失败按「钩子运行失败」放行——这是 litenvi-node 的既有语义（mock-agent.mjs 注释与 BUG-20261204-001 修复记录一致）。于是拦截类用例的工具调用绕过守卫直达工具层。
4. **短路表象浮出**：
   - ZCode Write：litenvi 宿主文件工具要求「先读后写」（`fileState` 检查），直写未经 Read 即抛 `File has not been read yet. Read it first before writing to it.`；
   - Codex apply_patch：`i_applyAgentPatch` 严格按行匹配补丁上下文（`f_find`，不做模糊匹配），拦截类用例的补丁把多行 JSON 状态文件整段塞进单个 `-` 行——这种形态只在「拦截成功、补丁不落地」的前提下可用，真实应用时两空格缩进行被剥一层前缀后与源行不匹配，抛 `apply_patch：找不到补丁上下文`。

**为什么全量测试才暴露**：v2 模式开发只跑 lint 与本单关联用例；BUG-20261221-011 的关联用例不含 mock-agent 夹具族，BUG-20261204-005 家族两条夹具防线用例（清单对账、导入解析对账）只有全量测试才跑到——防线红灯在合回后的全量里如期点亮，机制按设计工作，但「防线只在全量跑」是这次 26 条集中失败的流程背景（本单不改流程，只恢复夹具正确性；流程是否补「夹具防线纳入关联面」交人工判断，见「待人工确认」）。

**其他使用点核查（步骤四）**：`MODULE_COPIES` 的唯一消费方是 `f_ensureHookFixture`（grep 全仓实测）；夹具未建或世界声明排除临时根的测试退回真实仓库根运行守卫，仓库源码闭包完整，不受影响——控制组用例与全部非拦截类用例在两轮全量日志中均为绿。除 mock-agent 夹具外，没有其他代码以「副本清单」方式搬运守卫模块。

## 方案

开发阶段按以下顺序实施（先最小修复，再用例与回归确认）：

1. **同步拷贝清单**：在 `scripts/tests/lib/mock-agent.mjs` 的 `MODULE_COPIES` 中补 `'scripts/lib/code-scan.mjs'`（code-scan.mjs 自身无任何导入，是叶子模块，补一项即闭合闭包；同时把清单注释里的闭包说明补一句 code-scan 的引入来源，供下次同步排查）。
2. **本单红灯用例转绿**：`node --test scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs` 两条用例（副本真实加载 + Write/apply_patch 拦截恢复）应全绿。
3. **回归**：按 README 验收标准跑 6 个受影响测试文件（26 条既有用例）与 `npm run lint`（0 错 0 警）。
4. 不改守卫规则、不改 litenvi-node、不改既有用例的补丁形态（拦截成功时补丁不落地，「形态经不起真实应用」不是缺陷）。

**开源选型（REQ-20260909-015）**：本单是测试夹具清单同步，不引入任何开源库，不创建 licenses.md。

## 用例影响与既有用例反查

按被改入口（夹具装配）反查全部调用方：

- 受影响须转绿（拦截语义恢复后自然通过，**均不修改**，回归确认即可）：26 条既有用例，分布 6 文件——codex.test.mjs（1）、hooks.test.mjs（9：S1/S2/S3/S6/S7/S8/S10、ZCode 宿主、Codex 宿主两工具）、lite-ai-agent-req-20261126-004.test.mjs（2：ZCode/Codex 宿主调起守卫）、mock-agent-init-adapter-req-20261130-002.test.mjs（6：SC-05/06/07/10/11/13）、merged-state-guard-req-20261215-003.test.mjs（2：SPEC-17-01/02）、guard-fixture-closure 两文件（6：BUG-20261204-005 家族防线）。以 19:23Z 全量日志的失败清单为准逐条核对。
- 核查后不受影响：夹具未建退回仓库根的世界（守卫走仓库源码，闭包完整）；控制组 `无 apply_patch 守卫条目时补丁不受拦截`（两轮日志均为绿）；其余非 agent 目录用例与本单改动无交集（改动只落在 tests/lib/mock-agent.mjs 的清单数组）。
- 新增：本单 2 条红灯用例（test-cases.md 登记，code-ref-js 引用）。

## 风险与边界

- **风险（低）**：夹具清单是手工维护的事实源，闭包再扩大仍可能漏同步——已有三层防线（清单对账、导入解析对账、本单新增的真实加载 + 拦截恢复），防线覆盖本单已补齐；「防线只在全量跑到」的流程缺口本单不处理。
- **待人工确认（不阻塞本单修复）**：钩子进程失败被宿主按放行处理是 litenvi-node 的 fail-open 语义。本次事故里它把「夹具装配错误」放大成「拦截整体静默短路」。若要收紧（如钩子进程非 2 的非零退出在测试世界显式报错、或宿主提供 fail-closed 开关），属 litenvi-node 侧能力，需在 litenvi-node 项目另行登记需求；本单不改该语义，仅在用例注释与本文留痕。
- **范围边界**：全量日志尾部另有 13 条失败与本单根因不同（root-doc-delete-reverify-bug-20261221-006 的 SC-01～04 断言主仓未提交改动；另有 AGENTS 文案、no-undef 接线、打包 skills 无单号、提交索引轮询、显式 ts 发布栈解析 5 条），由各自条目排查，不在本单修复与验收范围。

## 实施记录（开发阶段，dev-atb-9，2026-12-22）

按上述方案第 1～4 步实施完成，改动只有两处：

1. `scripts/tests/lib/mock-agent.mjs`：`MODULE_COPIES` 补 `'scripts/lib/code-scan.mjs'`（清单第 9 项），并在清单注释里写明该模块由 BUG-20261221-011 的 swift/lintest-info 相对导入引入、自身是叶子模块——下次同步排查可直接定位引入来源。code-scan.mjs 实测无任何导入（grep 全文只有导出函数），补一项即闭合守卫副本的静态导入闭包。
2. 分析阶段新增的用例文件 `scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs` 原样保留（SC-01、SC-02），未做任何修改。

验证结果（均真实执行）：

- 本单 2 例红转绿：`node --test scripts/tests/bin/agent/guard-fixture-load-bug-20261222-001.test.mjs` 修复前 2 fail（`apply_patch：找不到补丁上下文`、副本加载缺 code-scan.mjs），修复后 2 pass。
- 受影响回归：验收标准点名的 7 个测试文件（codex、hooks、lite-ai-agent、mock-agent-init-adapter、merged-state-guard、guard-fixture-closure 两文件）共 49 例全部通过，其中含 README 点名的 26 条既有拦截类用例与 BUG-20261204-005 家族防线用例。
- 直接探针复验（复现步骤第 3 步）：临时目录按 MODULE_COPIES 装配守卫副本后子进程 import `state-guard.mjs`，修复后 exit 0、无报错；对照探针（清单去掉 code-scan 一项）精确复现原始报错 `Cannot find module '…/plugin/scripts/lib/code-scan.mjs' imported from '…/swift/lintest-info.mjs'`，证明探针对缺口敏感、修复前后对照成立。
- `npm run lint`（eslint . --max-warnings 0）退出码 0，0 错误 0 警告；未改任何规则、配置或忽略项。
- 稳定性复核口径：本单新增 2 例为工具边界用例（非界面用例），界面用例稳定性复核（单跑循环 + 同族并行）不适用；两例在修复前后共三轮执行中结果确定一致（修复前稳定红、修复后稳定绿）。
- 未触碰守卫拦截规则、litenvi-node、既有用例与生产源码；fail-open 语义是否收紧仍按 design「风险与边界」交人工在 litenvi-node 项目另行决策。
