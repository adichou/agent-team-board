# 设计 — BUG-20261210-005 发布到 npm 失败后人工在外部发布了同一版本，看板无法收口（重试不查仓库、无查询版本入口）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261201-010（编号已经 `atb list` 核验真实存在）。该需求的 SPEC-05-1 把「仓库明确拒绝」定为最终失败形态（npmPending=false、版本保持已发布），实现（scripts/lib/build-publish.mjs f_publishNpm）与界面（scripts/web/build.js renderReleasePane）都只给「结果待核对」（npmPending=true）形态保留了查询收口入口，确定失败形态从此没有收口路径；REQ-20261210-005（npm 两步验证）让「看板内上传必被拒、人工外部补发」成为真实高发场景，缺陷随之显性化。

## 根因分析

分析阶段已核对的三个缺口（均以当前工作区源码为准）：

1. **界面入口缺失**（scripts/web/build.js `renderReleasePane` 约 1531 行）：失败区只在 `failedRun.npmPending` 为真时渲染「查询版本」；npm 一步确定失败（npmPending=false，npmOutcome 为真）的分支只有「重试」（约 1545–1549 行）。
2. **前端查询动作解析不到运行**（scripts/web/actions/build.mjs `doNpmQuery` 约 1284 行）：运行编号只在 runs 里找 `npmPending` 为真的运行（或取当前弹窗的 runId），确定失败的运行取不到编号——即使渲染了查询入口，点击也不会发起查询请求。
3. **重试不查仓库**（scripts/lib/build-publish.mjs）：`i_start`（约 543 行）只在 `npmPending` 为真时阻止重试并要求先查询；确定失败的重试直接重跑到 npm 一步再次执行 publish（`f_publishNpm`，约 222–238 行），上传前不查仓库。对账函数 `f_npmReconcile`（约 194 行，查到即标「仓库已有该版本」并置 succeeded）只在 npmPending 路径被调用。

可复用的既有能力：后端对账出口 `i_npmReconcile`（同文件约 213 行）只要求运行空闲、配置了 npm 仓库且尚未成功，不检查 npmPending——对确定失败的运行本就可用，缺口集中在前端入口 / 运行解析与重试预查，不需要新增对账协议。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

## 实施记录（开发阶段补记）

三处缺口的实际修改（2026-12-11，工作区 atb/BUG-20261210-005）：

1. **发布页签失败区补查询入口**（scripts/web/build.js `renderReleasePane` 确定失败分支）：npm 一步确定失败（npmPending=false）的失败说明下方，与「重试」并列渲染「查询版本」按钮（`data-rel-query`，复用既有按钮样式），各自带说明文字区分「重试会先查再传」「查询只查不传」；确认弹窗开着时查询入口由弹窗独占、不在面板重复渲染（与待核对形态同口径）。
2. **前端查询动作认得确定失败的运行**（scripts/web/actions/build.mjs `doNpmQuery`）：取不到待核对运行时，退而取「版本已置为已发布（released 步成功）且以失败收尾」的运行解析运行编号，口径与 build.js `npmStepOutcome` 一致；入口只在 npm 一步失败的形态渲染，不会对其他失败误发查询。
3. **重试上传前先查仓库**（scripts/lib/build-publish.mjs）：`i_start` 进入时记住「npm 一步此前已失败」的运行（`retryNpm`，只在重试续跑时为真），`f_publishNpm` 带 `precheck` 时先走既有对账主体 `f_npmReconcile`——查到即按「仓库已有该版本」收口（不再上传）、查询失败转待核对（不提交）、确认不存在（E404）才继续执行恰好一次上传。**首次发布不预查**：规格只要求重试预查，首查失败不应把首次发布卡在待核对（首轮实现曾对首次发布也预查，SC-02 / SC-05 基线红灯暴露后收敛为只对重试预查）。

后端对账出口 `i_npmReconcile` 未改（对确定失败的运行本就可用，缺口只在前端入口 / 运行解析与重试预查，与根因分析一致）。未引入开源库（无新的外部依赖，复用既有对账与界面组件）。验证：本单 5 例用例全绿（实现前 5/5 红灯）、相邻既有用例（SC-NPM 9 例 + 发布五步动作 62 例）全绿、`npm run lint`（eslint . --max-warnings 0）通过，详见 test-report.md。
