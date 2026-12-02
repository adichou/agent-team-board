## 概览

- 关联提交：6 条（其中纯报告留痕 3 条不计入本报告）
- 开发变更文件：3 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 30f65ac doc: 创建条目 BUG-20261202-031
  - `agent-team-board/data/bugs/BUG-20261202-031/README.md`（新增文件）：行 +26 −0
    - + # BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500
    - + 
    - + - 状态：submitted（待人工接受）
    - + - 归属：独立 Bug（引入来源见 design.md）
    - + - 创建：2026-12-02T04:54:13.971Z
    - + 
    - + ## 现象
    - + 
    - + ## 现象
    - + 2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 scripts/tests/ui/build/ 下：版本条目的校验拒绝应返回 400 却返回 500，页面提示「文档合并失败：i_ReleaseConflictError is not defined」，合并与内测流程停在 draft / failed。
    - + 
    - + ## 原因
    - + 提交 3d417870（REQ-20261201-005）删除了 scripts/lib/release-store.mjs 和它在 scripts/server.mjs 的 import，但 server.mjs 第 1059 行的 runPost 仍写着 e instanceof i_ReleaseConflictError。这个 catch 是所有版本类 POST 接口共用的：只要接口抛出的不是 BuildConflictError，就会求值第二个操作数并抛 ReferenceError。
    - + 
    - + ## 复现
    - + node --test scripts/tests/ui/build/build-service-contract.test.mjs
    - + 当前结果：4 条失败，均为 500 !== 400。
    - + 
    - + ## 期望
    - + 业务校验失败按原设计返回 400（AtbError）或 409（BuildConflictError），页面显示真实原因；build 目录下受本问题影响的用例恢复通过。
    - + 
    - + ## 复现步骤
    - + 
    - + 1.
    - + 
    - + ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261202-031/design.md`（新增文件）：行 +25 −0
    - + # 设计 — BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500
    - + 
    - + > 由 Agent 在 /dev 开发前补充，人可随时批注。
    - + 
    - + ## 引入来源（源单）
    - + 
    - + 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - + 
    - + - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - + - 引入来源：未定位（排查过程：…）
    - + - （登记时暂空：尚未排查）
    - + 
    - + ## 根因分析
    - + 
    - + ## 方案
    - + 
    - + **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - + （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - + 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - + MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - + 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - + 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - + 未使用开源库的条目不创建该文件。
    - + 
    - + ## 风险与边界
- 415721b doc: 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500 BUG-20261202-031
  - `agent-team-board/data/bugs/BUG-20261202-031/README.md`（修改文件）：行 +16 −9
    - + - 引入来源：REQ-20261201-005（删除发布模块时，在 scripts/server.mjs 留下了对已删除代码的两处引用）
    - + 2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 `scripts/tests/ui/build/` 下。修复前直接跑 `node --test scripts/tests/ui/build/build-service-contract.test.mjs`，4 条用例都是「应返回 400，实际返回 500」。页面上点文档合并，提示是「文档合并失败：i_ReleaseConflictError is not defined」，版本一直停在草稿（draft）。
    - + 提交 `3d417870`（REQ-20261201-005）删除了发布模块的 `scripts/lib/release-store.mjs` 以及它在 `scripts/server.mjs` 里的 import，但 `server.mjs` 里还有两处用到这次一起删掉的代码：
    - + 1. `runPost` 的错误处理里写着 `e instanceof i_ReleaseConflictError`。`runPost` 是所有版本类 POST 接口共用的入口，只要接口抛出的不是 `BuildConflictError`，就会去求值这个已经不存在的名字，抛 `ReferenceError`，于是本来该返回 400 的业务报错全部变成 500。
    - + 2. 「挑选合并入 main」和「文档合并」两个接口在执行前各调用一次 `i_assertTargetFree(board, 'git', {})`，用来和发布模块互斥。这个名字同样来自被删除的文件。
    - + 1. 在修复前的代码上执行 `node --test scripts/tests/ui/build/build-service-contract.test.mjs`。
    - + 2. 看到 `SC-BUILD-STORE-01/02/06/07` 四条失败，报 `500 !== 400`。
    - + 
    - + 1. 业务校验失败按原设计返回 400（`AtbError`）或 409（`BuildConflictError`），页面显示真实原因。
    - + 2. 挑选合并入 main、文档合并两个接口不再引用已删除的发布模块代码；发布模块已不存在，互斥检查随之去掉。
    - + 
    - + ## 范围说明
    - + 
    - + 今天失败里新出现的一批符合这个问题：`SC-BUILD-STORE`、`SC-SKILL`、本地依赖合并、合并快照、`SC-BUILD-FLOW-10`。
    - + 
    - + 内测（`SC-BUILD-BETA-03` 至 `12`、ASC 轮询几条）和 ASC 测试说明（`SC-WN-01` 至 `06`）这 31 条不属于本单：它们在 12-01 的定时任务里就已经失败，早于引入提交，修复后仍然失败，根因待查。「长标题在 Agent 自动收口提交中完整保留」同样早于引入提交，不在本单范围。
    - − ## 现象
    - − 2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 scripts/tests/ui/build/ 下：版本条目的校验拒绝应返回 400 却返回 500，页面提示「文档合并失败：i_ReleaseConflictError is not defined」，合并与内测流程停在 draft / failed。
    - − 提交 3d417870（REQ-20261201-005）删除了 scripts/lib/release-store.mjs 和它在 scripts/server.mjs 的 import，但 server.mjs 第 1059 行的 runPost 仍写着 e instanceof i_ReleaseConflictError。这个 catch 是所有版本类 POST 接口共用的：只要接口抛出的不是 BuildConflictError，就会求值第二个操作数并抛 ReferenceError。
    - − ## 复现
    - − node --test scripts/tests/ui/build/build-service-contract.test.mjs
    - − 当前结果：4 条失败，均为 500 !== 400。
    - − ## 期望
    - − 业务校验失败按原设计返回 400（AtbError）或 409（BuildConflictError），页面显示真实原因；build 目录下受本问题影响的用例恢复通过。
    - − 1.
  - `agent-team-board/data/bugs/BUG-20261202-031/design.md`（修改文件）：行 +26 −12
    - + - 引入来源：REQ-20261201-005（删除已隐藏的各模块代码）。它的提交 `3d417870` 删除了 `scripts/lib/release-store.mjs` 和 `scripts/server.mjs` 中对应的 import，但 `server.mjs` 里还有两处用到这个文件导出的名字（`i_ReleaseConflictError`、`i_assertTargetFree`），没有一并清掉。编号已经用 `atb show REQ-20261201-005` 核验存在。
    - + - 排查过程：从失败信息「i_ReleaseConflictError is not defined」定位到 `scripts/server.mjs` 的 `runPost`；用 `git grep ReleaseConflictError 3d417870~1` 与 `3d417870` 对比，确认定义和 import 在这次提交里被删、引用还在；再对 `server.mjs` 做一次「用到但没有 import 或声明」的标识符扫描，找到同一提交留下的 `i_assertTargetFree`。
    - + `runPost` 是所有版本类 POST 接口共用的入口，它的错误处理原来同时识别两种冲突错误：版本模块的 `BuildConflictError` 和发布模块的 `ReleaseConflictError`。发布模块删除后第二个名字未定义。JavaScript 的 `||` 只在左边为假时才求值右边，所以接口正常返回时不出错，一旦抛出任何非 `BuildConflictError` 的错误（包括预期的业务校验失败 `AtbError`），就会在错误处理里再抛一个 `ReferenceError`，最终返回 500，页面提示变成「… is not defined」。
    - + 
    - + `i_assertTargetFree` 是「与发布模块互斥」的检查，发布模块删除后这个检查没有对象，两处调用同样会抛 `ReferenceError`。
    - + 
    - + 只改 `scripts/server.mjs`，共三处：
    - + 1. `runPost` 的错误处理去掉 `|| e instanceof i_ReleaseConflictError`，只保留 `BuildConflictError` → 409 的分支；其余错误照原样抛给外层（`AtbError` → 400）。
    - + 2. 「挑选合并入 main」接口删掉 `i_assertTargetFree(board, 'git', {})` 及其说明注释。
    - + 3. 「文档合并」接口同样删掉 `i_assertTargetFree(board, 'git', {})` 及其说明注释。
    - + 
    - + 没有新增测试：`scripts/tests/ui/build/` 下既有用例已经覆盖这三条路径（`SC-BUILD-STORE-01/02/06/07` 校验拒绝应返回 400，`SC-BUILD-SNAPSHOT` 三个合并快照用例与 `SC-BUILD-FLOW-10` 走真实的合并入 main，`SC-SKILL-06/07` 走文档合并），修复前红、修复后绿。
    - + 
    - + **开源选型（REQ-20260909-015）**：本次只删除三行对已删代码的引用，不引入任何开源库，不创建 licenses.md。
    - + 
    - + ## 验证
    - + 
    - + 在条目工作区里执行：
    - + 
    - + - `npm run lint`：通过（退出码 0）。
    - + - `node --test "scripts/tests/ui/build/*.test.mjs"`：210 条，179 通过，31 失败。失败的 31 条全部是内测（BETA）与 ASC 测试说明（WN）两组，修复前就失败，不属于本单（见 README「范围说明」）。
    - + - 修复前先跑了其中五个文件（`build-service-contract`、`build-skills-doc-req-20261201-007`、`build-local-deps-req-20261116-003`、`build-merge-snapshot`、`build-workflows`）：共 54 条，修复前失败（`build-service-contract` 4 条、`build-skills-doc-req-20261201-007` 4 条、`build-local-deps-req-20261116-003` 7 条均实测红），去掉第一处引用后仍剩 14 条（提示变成「i_assertTargetFree is not defined」），三处都去掉后 54 条全部通过。
    - + 
    - + 
    - + - 去掉「与发布模块互斥」不改变现有行为：发布模块及其数据已在 REQ-20261201-005 整体删除，不存在需要互斥的运行。
    - + - 内测与 ASC 测试说明两组失败需要另行登记 Bug 排查。
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
    - − 
    - − **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - − （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - − 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - − MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - − 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - − 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - − 未使用开源库的条目不创建该文件。

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261202-031","commits":3,"excluded":3,"unreadable":[],"timeline":[{"short":"30f65ac","subject":"doc: 创建条目 BUG-20261202-031","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-031/README.md","status":"A","lines":{"added":["# BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500","","- 状态：submitted（待人工接受）","- 归属：独立 Bug（引入来源见 design.md）","- 创建：2026-12-02T04:54:13.971Z","","## 现象","","## 现象","2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 scripts/tests/ui/build/ 下：版本条目的校验拒绝应返回 400 却返回 500，页面提示「文档合并失败：i_ReleaseConflictError is not defined」，合并与内测流程停在 draft / failed。","","## 原因","提交 3d417870（REQ-20261201-005）删除了 scripts/lib/release-store.mjs 和它在 scripts/server.mjs 的 import，但 server.mjs 第 1059 行的 runPost 仍写着 e instanceof i_ReleaseConflictError。这个 catch 是所有版本类 POST 接口共用的：只要接口抛出的不是 BuildConflictError，就会求值第二个操作数并抛 ReferenceError。","","## 复现","node --test scripts/tests/ui/build/build-service-contract.test.mjs","当前结果：4 条失败，均为 500 !== 400。","","## 期望","业务校验失败按原设计返回 400（AtbError）或 409（BuildConflictError），页面显示真实原因；build 目录下受本问题影响的用例恢复通过。","","## 复现步骤","","1.","","## 期望行为"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500"},{"k":"add","t":""},{"k":"add","t":"- 状态：submitted（待人工接受）"},{"k":"add","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"add","t":"- 创建：2026-12-02T04:54:13.971Z"},{"k":"add","t":""},{"k":"add","t":"## 现象"},{"k":"add","t":""},{"k":"add","t":"## 现象"},{"k":"add","t":"2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 scripts/tests/ui/build/ 下：版本条目的校验拒绝应返回 400 却返回 500，页面提示「文档合并失败：i_ReleaseConflictError is not defined」，合并与内测流程停在 draft / failed。"},{"k":"add","t":""},{"k":"add","t":"## 原因"},{"k":"add","t":"提交 3d417870（REQ-20261201-005）删除了 scripts/lib/release-store.mjs 和它在 scripts/server.mjs 的 import，但 server.mjs 第 1059 行的 runPost 仍写着 e instanceof i_ReleaseConflictError。这个 catch 是所有版本类 POST 接口共用的：只要接口抛出的不是 BuildConflictError，就会求值第二个操作数并抛 ReferenceError。"},{"k":"add","t":""},{"k":"add","t":"## 复现"},{"k":"add","t":"node --test scripts/tests/ui/build/build-service-contract.test.mjs"},{"k":"add","t":"当前结果：4 条失败，均为 500 !== 400。"},{"k":"add","t":""},{"k":"add","t":"## 期望"},{"k":"add","t":"业务校验失败按原设计返回 400（AtbError）或 409（BuildConflictError），页面显示真实原因；build 目录下受本问题影响的用例恢复通过。"},{"k":"add","t":""},{"k":"add","t":"## 复现步骤"},{"k":"add","t":""},{"k":"add","t":"1."},{"k":"add","t":""},{"k":"add","t":"## 期望行为"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261202-031/design.md","status":"A","lines":{"added":["# 设计 — BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500","","> 由 Agent 在 /dev 开发前补充，人可随时批注。","","## 引入来源（源单）","","本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","## 根因分析","","## 方案","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。","","## 风险与边界"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# 设计 — BUG-20261202-031 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500"},{"k":"add","t":""},{"k":"add","t":"> 由 Agent 在 /dev 开发前补充，人可随时批注。"},{"k":"add","t":""},{"k":"add","t":"## 引入来源（源单）"},{"k":"add","t":""},{"k":"add","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":""},{"k":"add","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"add","t":"- 引入来源：未定位（排查过程：…）"},{"k":"add","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":""},{"k":"add","t":"## 根因分析"},{"k":"add","t":""},{"k":"add","t":"## 方案"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"add","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"add","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"add","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"add","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"add","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"add","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":""},{"k":"add","t":"## 风险与边界"}]}]}}],"entryFields":[]},{"short":"415721b","subject":"doc: 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500 BUG-20261202-031","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-031/README.md","status":"M","lines":{"added":["- 引入来源：REQ-20261201-005（删除发布模块时，在 scripts/server.mjs 留下了对已删除代码的两处引用）","2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 \u0060scripts/tests/ui/build/\u0060 下。修复前直接跑 \u0060node --test scripts/tests/ui/build/build-service-contract.test.mjs\u0060，4 条用例都是「应返回 400，实际返回 500」。页面上点文档合并，提示是「文档合并失败：i_ReleaseConflictError is not defined」，版本一直停在草稿（draft）。","提交 \u00603d417870\u0060（REQ-20261201-005）删除了发布模块的 \u0060scripts/lib/release-store.mjs\u0060 以及它在 \u0060scripts/server.mjs\u0060 里的 import，但 \u0060server.mjs\u0060 里还有两处用到这次一起删掉的代码：","1. \u0060runPost\u0060 的错误处理里写着 \u0060e instanceof i_ReleaseConflictError\u0060。\u0060runPost\u0060 是所有版本类 POST 接口共用的入口，只要接口抛出的不是 \u0060BuildConflictError\u0060，就会去求值这个已经不存在的名字，抛 \u0060ReferenceError\u0060，于是本来该返回 400 的业务报错全部变成 500。","2. 「挑选合并入 main」和「文档合并」两个接口在执行前各调用一次 \u0060i_assertTargetFree(board, 'git', {})\u0060，用来和发布模块互斥。这个名字同样来自被删除的文件。","1. 在修复前的代码上执行 \u0060node --test scripts/tests/ui/build/build-service-contract.test.mjs\u0060。","2. 看到 \u0060SC-BUILD-STORE-01/02/06/07\u0060 四条失败，报 \u0060500 !== 400\u0060。","","1. 业务校验失败按原设计返回 400（\u0060AtbError\u0060）或 409（\u0060BuildConflictError\u0060），页面显示真实原因。","2. 挑选合并入 main、文档合并两个接口不再引用已删除的发布模块代码；发布模块已不存在，互斥检查随之去掉。","","## 范围说明","","今天失败里新出现的一批符合这个问题：\u0060SC-BUILD-STORE\u0060、\u0060SC-SKILL\u0060、本地依赖合并、合并快照、\u0060SC-BUILD-FLOW-10\u0060。","","内测（\u0060SC-BUILD-BETA-03\u0060 至 \u006012\u0060、ASC 轮询几条）和 ASC 测试说明（\u0060SC-WN-01\u0060 至 \u006006\u0060）这 31 条不属于本单：它们在 12-01 的定时任务里就已经失败，早于引入提交，修复后仍然失败，根因待查。「长标题在 Agent 自动收口提交中完整保留」同样早于引入提交，不在本单范围。"],"removed":["## 现象","2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 scripts/tests/ui/build/ 下：版本条目的校验拒绝应返回 400 却返回 500，页面提示「文档合并失败：i_ReleaseConflictError is not defined」，合并与内测流程停在 draft / failed。","提交 3d417870（REQ-20261201-005）删除了 scripts/lib/release-store.mjs 和它在 scripts/server.mjs 的 import，但 server.mjs 第 1059 行的 runPost 仍写着 e instanceof i_ReleaseConflictError。这个 catch 是所有版本类 POST 接口共用的：只要接口抛出的不是 BuildConflictError，就会求值第二个操作数并抛 ReferenceError。","## 复现","node --test scripts/tests/ui/build/build-service-contract.test.mjs","当前结果：4 条失败，均为 500 !== 400。","## 期望","业务校验失败按原设计返回 400（AtbError）或 409（BuildConflictError），页面显示真实原因；build 目录下受本问题影响的用例恢复通过。","1."],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":2,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"- 状态：submitted（待人工接受）"},{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"add","t":"- 引入来源：REQ-20261201-005（删除发布模块时，在 scripts/server.mjs 留下了对已删除代码的两处引用）"},{"k":"ctx","t":"- 创建：2026-12-02T04:54:13.971Z"},{"k":"ctx","t":""},{"k":"ctx","t":"## 现象"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"del","t":"2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 scripts/tests/ui/build/ 下：版本条目的校验拒绝应返回 400 却返回 500，页面提示「文档合并失败：i_ReleaseConflictError is not defined」，合并与内测流程停在 draft / failed。"},{"k":"add","t":"2026-12-02 12:30 的每日自动化测试失败 53 条，其中 51 条在 \u0060scripts/tests/ui/build/\u0060 下。修复前直接跑 \u0060node --test scripts/tests/ui/build/build-service-contract.test.mjs\u0060，4 条用例都是「应返回 400，实际返回 500」。页面上点文档合并，提示是「文档合并失败：i_ReleaseConflictError is not defined」，版本一直停在草稿（draft）。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 原因"},{"k":"del","t":"提交 3d417870（REQ-20261201-005）删除了 scripts/lib/release-store.mjs 和它在 scripts/server.mjs 的 import，但 server.mjs 第 1059 行的 runPost 仍写着 e instanceof i_ReleaseConflictError。这个 catch 是所有版本类 POST 接口共用的：只要接口抛出的不是 BuildConflictError，就会求值第二个操作数并抛 ReferenceError。"},{"k":"ctx","t":""},{"k":"del","t":"## 复现"},{"k":"del","t":"node --test scripts/tests/ui/build/build-service-contract.test.mjs"},{"k":"del","t":"当前结果：4 条失败，均为 500 !== 400。"},{"k":"add","t":"提交 \u00603d417870\u0060（REQ-20261201-005）删除了发布模块的 \u0060scripts/lib/release-store.mjs\u0060 以及它在 \u0060scripts/server.mjs\u0060 里的 import，但 \u0060server.mjs\u0060 里还有两处用到这次一起删掉的代码："},{"k":"ctx","t":""},{"k":"del","t":"## 期望"},{"k":"del","t":"业务校验失败按原设计返回 400（AtbError）或 409（BuildConflictError），页面显示真实原因；build 目录下受本问题影响的用例恢复通过。"},{"k":"add","t":"1. \u0060runPost\u0060 的错误处理里写着 \u0060e instanceof i_ReleaseConflictError\u0060。\u0060runPost\u0060 是所有版本类 POST 接口共用的入口，只要接口抛出的不是 \u0060BuildConflictError\u0060，就会去求值这个已经不存在的名字，抛 \u0060ReferenceError\u0060，于是本来该返回 400 的业务报错全部变成 500。"},{"k":"add","t":"2. 「挑选合并入 main」和「文档合并」两个接口在执行前各调用一次 \u0060i_assertTargetFree(board, 'git', {})\u0060，用来和发布模块互斥。这个名字同样来自被删除的文件。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 在修复前的代码上执行 \u0060node --test scripts/tests/ui/build/build-service-contract.test.mjs\u0060。"},{"k":"add","t":"2. 看到 \u0060SC-BUILD-STORE-01/02/06/07\u0060 四条失败，报 \u0060500 !== 400\u0060。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 期望行为"},{"k":"add","t":""},{"k":"add","t":"1. 业务校验失败按原设计返回 400（\u0060AtbError\u0060）或 409（\u0060BuildConflictError\u0060），页面显示真实原因。"},{"k":"add","t":"2. 挑选合并入 main、文档合并两个接口不再引用已删除的发布模块代码；发布模块已不存在，互斥检查随之去掉。"},{"k":"add","t":""},{"k":"add","t":"## 范围说明"},{"k":"add","t":""},{"k":"add","t":"今天失败里新出现的一批符合这个问题：\u0060SC-BUILD-STORE\u0060、\u0060SC-SKILL\u0060、本地依赖合并、合并快照、\u0060SC-BUILD-FLOW-10\u0060。"},{"k":"add","t":""},{"k":"add","t":"内测（\u0060SC-BUILD-BETA-03\u0060 至 \u006012\u0060、ASC 轮询几条）和 ASC 测试说明（\u0060SC-WN-01\u0060 至 \u006006\u0060）这 31 条不属于本单：它们在 12-01 的定时任务里就已经失败，早于引入提交，修复后仍然失败，根因待查。「长标题在 Agent 自动收口提交中完整保留」同样早于引入提交，不在本单范围。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261202-031/design.md","status":"M","lines":{"added":["- 引入来源：REQ-20261201-005（删除已隐藏的各模块代码）。它的提交 \u00603d417870\u0060 删除了 \u0060scripts/lib/release-store.mjs\u0060 和 \u0060scripts/server.mjs\u0060 中对应的 import，但 \u0060server.mjs\u0060 里还有两处用到这个文件导出的名字（\u0060i_ReleaseConflictError\u0060、\u0060i_assertTargetFree\u0060），没有一并清掉。编号已经用 \u0060atb show REQ-20261201-005\u0060 核验存在。","- 排查过程：从失败信息「i_ReleaseConflictError is not defined」定位到 \u0060scripts/server.mjs\u0060 的 \u0060runPost\u0060；用 \u0060git grep ReleaseConflictError 3d417870~1\u0060 与 \u00603d417870\u0060 对比，确认定义和 import 在这次提交里被删、引用还在；再对 \u0060server.mjs\u0060 做一次「用到但没有 import 或声明」的标识符扫描，找到同一提交留下的 \u0060i_assertTargetFree\u0060。","\u0060runPost\u0060 是所有版本类 POST 接口共用的入口，它的错误处理原来同时识别两种冲突错误：版本模块的 \u0060BuildConflictError\u0060 和发布模块的 \u0060ReleaseConflictError\u0060。发布模块删除后第二个名字未定义。JavaScript 的 \u0060||\u0060 只在左边为假时才求值右边，所以接口正常返回时不出错，一旦抛出任何非 \u0060BuildConflictError\u0060 的错误（包括预期的业务校验失败 \u0060AtbError\u0060），就会在错误处理里再抛一个 \u0060ReferenceError\u0060，最终返回 500，页面提示变成「… is not defined」。","","\u0060i_assertTargetFree\u0060 是「与发布模块互斥」的检查，发布模块删除后这个检查没有对象，两处调用同样会抛 \u0060ReferenceError\u0060。","","只改 \u0060scripts/server.mjs\u0060，共三处：","1. \u0060runPost\u0060 的错误处理去掉 \u0060|| e instanceof i_ReleaseConflictError\u0060，只保留 \u0060BuildConflictError\u0060 → 409 的分支；其余错误照原样抛给外层（\u0060AtbError\u0060 → 400）。","2. 「挑选合并入 main」接口删掉 \u0060i_assertTargetFree(board, 'git', {})\u0060 及其说明注释。","3. 「文档合并」接口同样删掉 \u0060i_assertTargetFree(board, 'git', {})\u0060 及其说明注释。","","没有新增测试：\u0060scripts/tests/ui/build/\u0060 下既有用例已经覆盖这三条路径（\u0060SC-BUILD-STORE-01/02/06/07\u0060 校验拒绝应返回 400，\u0060SC-BUILD-SNAPSHOT\u0060 三个合并快照用例与 \u0060SC-BUILD-FLOW-10\u0060 走真实的合并入 main，\u0060SC-SKILL-06/07\u0060 走文档合并），修复前红、修复后绿。","","**开源选型（REQ-20260909-015）**：本次只删除三行对已删代码的引用，不引入任何开源库，不创建 licenses.md。","","## 验证","","在条目工作区里执行：","","- \u0060npm run lint\u0060：通过（退出码 0）。","- \u0060node --test \"scripts/tests/ui/build/*.test.mjs\"\u0060：210 条，179 通过，31 失败。失败的 31 条全部是内测（BETA）与 ASC 测试说明（WN）两组，修复前就失败，不属于本单（见 README「范围说明」）。","- 修复前先跑了其中五个文件（\u0060build-service-contract\u0060、\u0060build-skills-doc-req-20261201-007\u0060、\u0060build-local-deps-req-20261116-003\u0060、\u0060build-merge-snapshot\u0060、\u0060build-workflows\u0060）：共 54 条，修复前失败（\u0060build-service-contract\u0060 4 条、\u0060build-skills-doc-req-20261201-007\u0060 4 条、\u0060build-local-deps-req-20261116-003\u0060 7 条均实测红），去掉第一处引用后仍剩 14 条（提示变成「i_assertTargetFree is not defined」），三处都去掉后 54 条全部通过。","","","- 去掉「与发布模块互斥」不改变现有行为：发布模块及其数据已在 REQ-20261201-005 整体删除，不存在需要互斥的运行。","- 内测与 ASC 测试说明两组失败需要另行登记 Bug 排查。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"- 引入来源：REQ-20261201-005（删除已隐藏的各模块代码）。它的提交 \u00603d417870\u0060 删除了 \u0060scripts/lib/release-store.mjs\u0060 和 \u0060scripts/server.mjs\u0060 中对应的 import，但 \u0060server.mjs\u0060 里还有两处用到这个文件导出的名字（\u0060i_ReleaseConflictError\u0060、\u0060i_assertTargetFree\u0060），没有一并清掉。编号已经用 \u0060atb show REQ-20261201-005\u0060 核验存在。"},{"k":"add","t":"- 排查过程：从失败信息「i_ReleaseConflictError is not defined」定位到 \u0060scripts/server.mjs\u0060 的 \u0060runPost\u0060；用 \u0060git grep ReleaseConflictError 3d417870~1\u0060 与 \u00603d417870\u0060 对比，确认定义和 import 在这次提交里被删、引用还在；再对 \u0060server.mjs\u0060 做一次「用到但没有 import 或声明」的标识符扫描，找到同一提交留下的 \u0060i_assertTargetFree\u0060。"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"del","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"\u0060runPost\u0060 是所有版本类 POST 接口共用的入口，它的错误处理原来同时识别两种冲突错误：版本模块的 \u0060BuildConflictError\u0060 和发布模块的 \u0060ReleaseConflictError\u0060。发布模块删除后第二个名字未定义。JavaScript 的 \u0060||\u0060 只在左边为假时才求值右边，所以接口正常返回时不出错，一旦抛出任何非 \u0060BuildConflictError\u0060 的错误（包括预期的业务校验失败 \u0060AtbError\u0060），就会在错误处理里再抛一个 \u0060ReferenceError\u0060，最终返回 500，页面提示变成「… is not defined」。"},{"k":"add","t":""},{"k":"add","t":"\u0060i_assertTargetFree\u0060 是「与发布模块互斥」的检查，发布模块删除后这个检查没有对象，两处调用同样会抛 \u0060ReferenceError\u0060。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"只改 \u0060scripts/server.mjs\u0060，共三处："},{"k":"ctx","t":""},{"k":"add","t":"1. \u0060runPost\u0060 的错误处理去掉 \u0060|| e instanceof i_ReleaseConflictError\u0060，只保留 \u0060BuildConflictError\u0060 → 409 的分支；其余错误照原样抛给外层（\u0060AtbError\u0060 → 400）。"},{"k":"add","t":"2. 「挑选合并入 main」接口删掉 \u0060i_assertTargetFree(board, 'git', {})\u0060 及其说明注释。"},{"k":"add","t":"3. 「文档合并」接口同样删掉 \u0060i_assertTargetFree(board, 'git', {})\u0060 及其说明注释。"},{"k":"add","t":""},{"k":"add","t":"没有新增测试：\u0060scripts/tests/ui/build/\u0060 下既有用例已经覆盖这三条路径（\u0060SC-BUILD-STORE-01/02/06/07\u0060 校验拒绝应返回 400，\u0060SC-BUILD-SNAPSHOT\u0060 三个合并快照用例与 \u0060SC-BUILD-FLOW-10\u0060 走真实的合并入 main，\u0060SC-SKILL-06/07\u0060 走文档合并），修复前红、修复后绿。"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：本次只删除三行对已删代码的引用，不引入任何开源库，不创建 licenses.md。"},{"k":"add","t":""},{"k":"add","t":"## 验证"},{"k":"add","t":""},{"k":"add","t":"在条目工作区里执行："},{"k":"add","t":""},{"k":"add","t":"- \u0060npm run lint\u0060：通过（退出码 0）。"},{"k":"add","t":"- \u0060node --test \"scripts/tests/ui/build/*.test.mjs\"\u0060：210 条，179 通过，31 失败。失败的 31 条全部是内测（BETA）与 ASC 测试说明（WN）两组，修复前就失败，不属于本单（见 README「范围说明」）。"},{"k":"add","t":"- 修复前先跑了其中五个文件（\u0060build-service-contract\u0060、\u0060build-skills-doc-req-20261201-007\u0060、\u0060build-local-deps-req-20261116-003\u0060、\u0060build-merge-snapshot\u0060、\u0060build-workflows\u0060）：共 54 条，修复前失败（\u0060build-service-contract\u0060 4 条、\u0060build-skills-doc-req-20261201-007\u0060 4 条、\u0060build-local-deps-req-20261116-003\u0060 7 条均实测红），去掉第一处引用后仍剩 14 条（提示变成「i_assertTargetFree is not defined」），三处都去掉后 54 条全部通过。"},{"k":"add","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 去掉「与发布模块互斥」不改变现有行为：发布模块及其数据已在 REQ-20261201-005 整体删除，不存在需要互斥的运行。"},{"k":"add","t":"- 内测与 ASC 测试说明两组失败需要另行登记 Bug 排查。"}]}]}}],"entryFields":[]},{"short":"a0fdb24","subject":"fix: 删除发布模块后服务端遗留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500 BUG-20261202-031","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-031/README.md","status":"A"},{"path":"agent-team-board/data/bugs/BUG-20261202-031/design.md","status":"A"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":null,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
