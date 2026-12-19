# 设计 — BUG-20261219-009 版本计划同步检查 Git 阻塞看板，条目详情持续加载

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261210-003（经 `atb list` 核验真实存在；该单提交 7f9bc6861 于 12 月 11 日引入逐提交同步合入检查。其后的 REQ-20261215-004（b1336ad30，12 月 16 日）把检查接入版本稳定性与动态范围、BUG-20261219-001（8cf0a1088）起读取时逐版本重算稳定性，均为放大因素，非首次引入点。）

## 根因分析

（分析阶段已定位，细节与代码线索见 README「代码线索」「耗时基线」两节；开发阶段已确认最终归因如下。）

- 直接原因：`scripts/lib/git-flow.mjs` 的 `i_itemMergedIntoDev` 对每条关联提交各同步执行一次 `git merge-base --is-ancestor`（`f_commitReachableFromDev`），无批量、无缓存；调用链上端 `scripts/lib/release-stability.mjs` 的 `f_unstableReasons` 每次从头重算，且五个入口（版本状态读取、新建条目、条目状态流转、服务启动、定时发布到期）都同步等它跑完。
- 放大原因：12 月 16 日 b1336ad30 把该检查接入版本稳定性与动态范围后，版本状态读取按版本重复整段判定；12 月 19 日 BUG-20261219-001（8cf0a1088）起读取时逐版本重算稳定性，进一步放大。
- 引入来源：逐提交同步检查由 7f9bc6861（12 月 11 日）引入，归属 REQ-20261210-003（经 `atb list` 核验）。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

本条未引入开源库（理由：修复是同仓库内既有关卡 git 调用模式的调整，一次 `git rev-list` 取可达集合加内存比对即可，
属项目自身 lib 的数行改动，无对应 npm 库可复用，引入第三方依赖反而增大供应链面），未创建 licenses.md。

**实施记录（开发阶段确认）**：

1. 批量判定（README 修复方向 1）：`i_itemMergedIntoDev` 改为一次 `git rev-list refs/heads/dev` 取可达提交集合后内存比对，
   Git 查询从逐提交一次收敛为常数 1 次；rev-list 失败按全部未合入处理（安全侧口径不变）。
2. 一次请求内共享结果（修复方向 2）：新增 `i_mergedContext`（关联索引 + 合入判定各算一份），`/api/build/state`
   整次读取共用（兜底判定与逐版本范围装配不再按版本重复查询）；`i_sweepVersionStability` 多版本清扫共用同一份上下文。
3. 不阻塞响应（修复方向 3）：新建条目与条目状态流转接口的稳定性清扫经 `f_sweepStabilityAfterResponse` 挪到响应返回
   之后的下一轮事件循环执行（setImmediate），判定不被取消、结果照常落盘，失败留日志由读取兜底自愈。
4. 修复方向 4（合回后刷新钩子仍能拿到结果）：钩子链路（`i_registerMergeStabilityRefreshOnMerged` →
   `i_sweepVersionStability`）保持同步调用、批量后查询为常数次，钩子语义与结果落盘口径不变，
   BUG-20261219-001 既有用例全部回归通过。

**分析复核（BUG-20261219-009 再分析轮 run-20261219-130219-685c，交回开发前必读）**：

复核确认护栏用例的 Git 失败注入改动（命中 rev-list / merge-base，断言语义不变）与 test-cases.md、
design.md 说明一致；在临时副本中把 server.mjs 第 23 行 import 修正后，本单 4 例全绿、
BUG-20261219-001 回归 7/7 绿。但当前工作区实现存在**一处模块加载期即失败的缺陷，需开发修正**：
`scripts/server.mjs` 第 23 行 `import { setTimeout, clearTimeout, setImmediate } from 'litenvi-node/lite-timer.mjs'`
——litenvi-node 的 lite-timer.mjs **不导出 setImmediate**（实测导出仅 Date / now / setInterval /
setTimeout / clearInterval / clearTimeout / t_mock 等），该行在模块加载期抛
`SyntaxError: does not provide an export named 'setImmediate'`，守护进程起不来，serve 探活 25 次耗尽
报「服务启动失败」，本单与相关用例全部在装配阶段失败。开发自测报告的「4/4 绿」跑在改为该 import
之前，改完后只复验了 lint、未复跑用例。修正方向由开发定（注意 `atb/no-blacklist-module-imports`
禁止直接调用全局定时器，而 lite-timer 又无 setImmediate 可导——需在遵守 lint 规则与真实语义间取一，
如经 node:timers 导入并确认规则放行口径，或与 litenvi-node 侧补导出），修正后必须复跑本单 4 例与
BUG-20261219-001 全部用例再上报。

## 风险与边界
