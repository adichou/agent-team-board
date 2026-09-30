# 设计 — REQ-20260930-004 内测任务中要支持重新上传，因为会有可能解决 bug 而出新的构建号版本。

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

内测推送链路（REQ-20260929-004，`scripts/lib/beta-flow.mjs`）现状是单向链 +「重试不重复上传」
恢复语义：一旦产生 `uploadId`，`runBetaPush` 重试只查询既有上传的处理结果，不再构建上传。
而内测的现实迭代是「发现 bug → 修复 → 出新构建号 → 再测一轮」，testing 态无重新上传入口、
ASC 处理失败（INVALID）后旧构建不可用而重试只会反复查询失效上传，走不通。

## 方案

（技术选型、接口设计、影响面）

### 1. 状态机扩展（`scripts/lib/beta-flow.mjs`，全部在既有模块内实现，不引入新依赖）

- `runBetaPush` 新增入参 `rebuild: boolean`（缺省 `false`，既有调用零变化）：
  - `rebuild=true` 时**忽略既有 `uploadId` 的跳过语义**，走完整「构建 → 上传 → 等待 ASC 处理」
    流程；状态回 `pushing`（stage=build）→ `processing` → `testing`，阶段进度行自然回退重走
    （前端按 status/stage 求值，无需改动）；
  - **构建号必异于旧值**：导出纯函数 `nextBuildNoOf(prevBuild)`——沿用时间戳秒口径
    （`Math.floor(Date.now()/1000)`），与 `prevBuild` 相同（同秒内重传）则数字 +1 递增直至不同；
    `rebuild` 时服务端不接收外部 build 参数，构建号一律该函数自动生成（不提供手填）；
  - **失败不错位**：`rebuild` 开始时不改写 `b.build`，新构建号在新上传成功
    （`uploadId` 落账）时才写入——若重建的构建/上传失败，`b.build`/`b.uploadId` 仍指向旧构建，
    与「重试推送（查询既有上传）」语义保持自洽，不出现「界面展示一个未上 ASC 的构建号」；
  - **留痕落账**：新上传成功时把上一构建 `{ build, uploadId, replacedAt }` 追加进
    `v.beta.buildHistory`（数组，多轮累积），不静默丢弃。
- 新增导出 `assertBetaRebuildable(dataDir, verId)`（前置校验，服务端路由与 `runBetaPush`
  双重执行，防绕过界面直调）：
  - 内存 `active` 执行中 → 拒绝（并发防重复，与 `assertBetaIdle` 同口径）；
  - `completedAt` 已完成 → 拒绝（done 后不提供重新上传，按 README「待确认」默认口径）；
  - 从未推送过（无 `build` 且无 `uploadId`）→ 拒绝并指引直接「推送到 TestFlight」。
- 服务重启恢复语义不变（`recoverBeta` 不动）：pushing/processing 无活动执行 → 置 failed、
  `uploadId` 保留；rebuild 中断后「重试推送」查询既有上传（若新构建尚未上传成功，查询的
  就是旧上传，自洽）。

### 2. 视图口径（`betaView` 纯函数）

- 新增 `rebuildable`：`status ∈ {testing, failed}` 且未完成 且 推送过（有 build 或 uploadId）
  ——testing 态与「内测完成」并存、failed 态与「重试推送」并存，由前端渲染双入口；
- 新增 `buildHistory` 透出（留痕展示，界面展示当前有效构建号口径不变：`build` 字段）；
- 既有字段（button / nextStep / infoSync / links 等）口径不变：`nextStep.build`、上架自动化
  （`runStorefront` 用的 `beta.build`）、What's New 自动同步（`syncBetaInfo` 用实时 `cur.build`）
  随最新有效构建走——这些已按「读当前记录」实现，重新上传轮替后自动对新构建生效，无需改动。

### 3. 服务端（`scripts/server.mjs`）

新增路由 `POST /api/build/version/beta/rebuild`（对齐既有 `/beta/push` 范式）：
- 上架目标校验（仅 App Store）、版本号锁定版本计划（`planVersionOf` + `assertPlanVersion`，
  与 push 同口径，请求携带不同 version 一律拒绝）；不接收 `body.build`（构建号自动生成）；
- 先同步执行 `assertBetaRebuildable`（校验失败以 4xx 明确反馈，不静默吞掉），再
  fire-and-forget `runBetaPush({ ..., rebuild: true })`，进度经 publish-plan 轮询读取。

### 4. 前端（`scripts/web/build.js`，内测页签）

- testing 态：主按钮「内测完成」旁新增次按钮 `data-beta-rebuild`「重新上传新构建」；
- failed 态：主按钮「重试推送」旁新增 `data-beta-rebuild`「重新构建上传」，附两入口区分说明
  （重试=查询既有上传不重复上传；重新构建=出新构建号，适用 ASC 处理失败 INVALID 等旧构建
  已失效场景）；
- 二次确认弹窗（`renderBetaRebuildConfirm`）：新构建号预览（前端同口径纯函数
  `previewNextBuild`，时间戳秒、相同 +1，注明以实际执行时生成为准、必不同于当前）与影响说明
  （重新构建耗时数分钟、版本号保持版本计划值不变、旧构建在 ASC 后台保留）；
- 版本信息区新增「构建历史」展示：`1790731970（已轮替）→ 1790739052（当前）`（多轮全列）；
- 推送中 / 等待处理期间按钮禁用防重复触发（既有 `busy` 口径 + `rebuildable` 态控）；
- 新增词条按 i18n 机制入 EN / EN_DYNAMIC（中英同步）。

### 5. 不做的事（与 README 一致）

- 不修改 / 回收 ASC 上已存在的旧构建（buildHistory 仅看板侧留痕）；
- 不新增提审等 ASC 写操作；done 态不提供重新上传（默认口径，README「待确认」无人批注）。

## 开源选型（REQ-20260909-015）

无引入开源库：本条目为既有 Node 模块（beta-flow / server / 前端 build.js）内的状态机与界面
扩展，纯自研逻辑（构建号轮替 / 留痕 / 双入口），无合适的外部库可替代（无可复用的成熟包）；
不创建 licenses.md。

## 风险与边界

- **同秒重传构建号碰撞**：`nextBuildNoOf` 数字 +1 递增兜底，保证必异于上一构建号（测试覆盖）；
- **rebuild 中断与旧上传的一致性**：新构建号延迟到上传成功才写账，中断后 build/uploadId
  仍指向旧构建，「重试推送」语义不破坏（测试覆盖）；
- **绕过界面直调接口**：`assertBetaRebuildable` 在服务端路由与流程函数双重校验；
- **并发**：沿用模块级 `active` 集合（与既有推送同一把锁），rebuild 与 push 互斥；
- **零回归**：`rebuild` 缺省 false，既有 push / fix-capabilities 续跑 / 恢复语义调用链不变。
