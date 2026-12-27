# 设计 — BUG-20261222-016 依赖库调试未覆盖条目工作区：Agent 在 worktree 开发 JS/TS 条目时仍用已发布版本的三方库

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-004（设置模块支持配置依赖库本地调试模式；状态 merged，已 `atb show` 核验存在）

该单引入了依赖库调试机制：设置页配置三方库父目录与各库开关，开启时在**项目根**执行 `npm install --no-save <开发目录…>`（`scripts/lib/dep-debug.mjs`）。机制的适用范围只到项目根的 `node_modules`，没有考虑 Agent 开发用的条目工作区——git worktree 的 `node_modules` 独立且不入库，认领时也不会把项目根的调试链接带过去。

后续条目补过相邻位置：收口验证的检出目录在安装依赖后会恢复调试链接（BUG-20261218-005）。缺口只剩条目工作区本身。发布前主测试与打包用的隔离目录（`build-main-test.mjs`）按锁文件安装、不带入调试链接，是其设计目标（只按已提交内容复现发布形态）所要求的正确行为，不属于本 Bug。

## 根因分析

（开发阶段补充实施细节。）登记与分析定位（2026-12-22 分析轮核实）：

- 依赖库调试的应用入口只有项目根：`i_applyDepDebug(projectRoot, dataDir, desired)` 以项目根为安装目标，没有工作区参数。`i_applyDepDebug` 本身是按「目标根」参数化的（清单识别、npm cwd、回读校验都取入参根），把工作区路径传进去即可复用——缺的是调用方，不是机制。
- 条目工作区的创建与同步（`scripts/lib/worktree.mjs` 的认领 / 同步 dev 流程）不安装依赖，也不读任务设置的 `depDebug`（`{ parentDir, deps }`，见 `scripts/lib/task-settings.mjs`）。
- **遮蔽链**（现象的直接成因）：认领时会在「工作区存放根」建共享 `node_modules` 链接指向项目根那份（`i_ensureWorktreeForClaim`，项目根有 node_modules 才建），新认领的工作区在没装依赖前经父目录解析仍能看到根上调试链接；一旦 Agent 在工作区内 `npm install` / `npm ci`，npm 在工作区根生成自己的实体 `node_modules`，解析命中实体目录，共享链接被遮蔽，调试链接就此丢失。
- Agent 侧的开发技能（`atb-dev` 及其 worker 规范）没有「工作区内对齐依赖库调试」的指引，Agent 只能自行判断，结果因执行者而异。
- 「设置里已开启」的取信源按 Node 栈既有口径取项目根磁盘链接形态（BUG-20261217-027：显示与应用都以磁盘为准，保存记录不参与），避免用可能漂移的保存开关复活已关闭的库。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 实施记录（开发阶段，2026-12-22）

按分析确认的 5 个红灯用例实现，全部转绿；未新增用例（护栏场景按分析口径不登记）。开源选型：无新增依赖（复用既有机制与 Node 内置能力），不涉及 licenses.md。

- **统一对齐入口 `i_alignWorktreeDepDebug`（scripts/lib/dep-debug.mjs）**：对齐对象 =「项目根处于调试中（node_modules 磁盘链接为准，BUG-20261217-027）且有开发目录 ∩ 工作区清单声明」的 Node 库。安装目标为工作区，走 `i_applyDepDebug` 统一应用通道（单条 `npm install --no-save` 带全部开发目录、清单与锁文件逐字节不变、机制回读失败点名），机制回读之上加一道工作区口径的「可解析」回读（`f_isResolvableLinkedPackage`：符号链接且能穿过链接读到其内 package.json，残链按失败点名并附手动指引）。工作区没有自己的 `node_modules` 实体目录（不存在或仍是链接）时零命令跳过；根上无调试库 / 父目录未配置 / 交集为空时零命令成功。
- **机制的两点小扩展（均可选参数，既有调用方默认行为不变）**：`i_depDebugView` / `i_applyDepDebug` 新增 `relativeBase`（父目录相对路径按项目根解析，工作区目标的开发目录识别与项目根同口径）与 `targetLabel`（手动恢复 / 手动执行指引点名的安装目标，缺省「项目根」，工作区对齐点名工作区）。合回后恢复（BUG-20261218-005）等既有调用方不传参数，行为与文案不变。
- **触发点一（自动，scripts/lib/worktree.mjs）**：`i_ensureWorktreeForClaim` 复用路径（复工 / 续认同 owner 复用已有工作区）在同步 dev 之后自动对齐；成功静默（认领回执既有内容不变），失败不阻断认领，`console.warn` 输出 ⚠ 行点名库与原因。新建 / 重建路径不调用（新工作区没有自己的 node_modules，语义上就是零命令跳过）。
- **触发点二（手动，scripts/atb.mjs）**：新增 `atb deps sync <条目ID>` 子命令（主仓根执行，与既有 deps 子命令同一数据目录解析口径）：按工作区记录找条目工作区（无工作区 / 目录不存在时说明原因非 0 退出），对齐成功回显库名与工作区路径；无需对齐时输出一句说明（工作区没有自己的 node_modules / 无调试库 / 无交集），零命令成功。
- **开发技能指引（SC-05，skills/atb-dev/tech/node.md）**：执行要点新增一条——在条目工作区内安装或重装依赖（npm install / npm ci）后执行 `atb deps sync <条目ID>`，写明对齐对象是依赖库调试的本地链接与遮蔽成因。
- **验证记录**（命令与退出码，工作区根执行）：
  - `node --test scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs` → 4/4 通过（SC-01～SC-04）。
  - `node --test --test-name-pattern "^开发技能要求工作区装完依赖后对齐依赖库调试$" scripts/tests/config/atb-dev.test.mjs` → 1/1 通过（SC-05）。
  - `npm run lint` → 0 错 0 警（eslint . --max-warnings 0 退出码 0）。
  - 全量 `npm test` 按 v2 口径不在本单执行，随收口复验与发布前主测试覆盖。

### 实施中发现的其他问题（不在本单，已另行登记）

相邻的 5 个既有依赖库调试用例文件（`dep-debug-*` 与 `mergeback-depdebug-restore`，登记于 BUG-20261217-020 / 022 / 027 与 REQ-20261216-004 / BUG-20261218-005）在条目工作区布局下无法装配测试环境：它们的 `fs.t_mock` 排除清单没带 BUG-20261221-012 的工作区依赖排除（`i_dependencyExcludeRoots()`），mock agent 经内置 npm 安装 atb 时依赖就绪检查沿内存卷找不到 `cron-parser`（依赖实际在存放根共享链接里）而在用例代码执行前抛错。这是既有用例夹具的工作区适配缺口，与本单改动无关（失败发生在测试环境装配阶段），本单的用例文件带了该排除所以不受影响；已按新 Bug 登记待另行修复（BUG-20261222-018）。

## 风险与边界
