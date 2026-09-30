# 设计 — BUG-20260930-009 内测 What's New 同步 ASC 失败后无重试且界面无提示，ASC 测试内容留空

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260929-004（经 `atb show` 与 `git log -S betaBuildDetails` 核验，引入提交 23ef3d1）——`updateBetaInfo` 初版即按 Build 的 `relationships.betaBuildDetails` 取 id 后 PATCH `/v1/betaBuildDetails/{id}` 写 What's New，而 ASC Build 资源上并无该 relationship，写入必然失败（**主因**）。
- 引入来源：REQ-20260930-003（经 `atb show` 核验存在）——将同步收敛为构建 VALID 后 `syncWhatsNewFromChangelog` fire-and-forget 一次性执行，失败仅落账 `infoSync.state=failed`、无重试。
- 引入来源：BUG-20260930-008（经 `atb show` 核验存在）——删除内测页 What's New 展示区与手动「同步到 ASC」按钮后，失败状态在前端无任何展示、无人工重试入口（服务端 `POST /api/build/version/beta/info` 重试通路仍在）。

## 根因分析

**主因（确定性缺陷，非时序；2026-09-30 13:1x 经真实 ASC API 实测更正，推翻早先「时序窗口」假设）**：`updateBetaInfo` 按 `bd.relationships?.betaBuildDetails?.data` 取明细资源 id。对真实构建（cam-media-man 1.1.0 / 构建 1790731970，id `0d9cff1b-…`，processingState VALID）实测，ASC 返回的 Build relationships 为 `preReleaseVersion, individualTesters, betaGroups, betaBuildLocalizations, appEncryptionDeclaration, betaAppReviewSubmission, app, buildBetaDetail, appStoreVersion, icons, perfPowerMetrics, diagnosticSignatures`——**不存在 `betaBuildDetails`**，判定分支恒命中「构建无 TestFlight 明细资源（稍后重试）」。08:36（自动同步）与 13:07（接口手动重试）两次同错、间隔 4.5 小时，进一步排除时序因素。

**正确通路（实测确认）**：What to Test 存于 `betaBuildLocalizations`（attributes: `locale` / `whatsNew`）：构建下该集合为空时 POST `/v1/betaBuildLocalizations`（locale + whatsNew + build 关系）创建，已有则 PATCH `/v1/betaBuildLocalizations/{id}`；`buildBetaDetail`（internalBuildState / externalBuildState / autoNotifyEnabled）与 What's New 无关，勿混淆。

**加重因素**（仍成立）：同步 VALID 后仅执行一次、失败不重试（REQ-20260930-003）；失败状态界面不可见、无手动入口（BUG-20260930-008）——即使修正资源名，瞬时失败仍会静默留空。

**实况补充**：2026-09-30 13:1x 已人工经 ASC API 直接 POST betaBuildLocalizations（zh-Hans，483 字）补写当前构建成功并回读验证；看板 `infoSync` 仍为 failed（旁路补写不经看板落账），修复合入后重跑同步成功即可转 synced。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

本修复为仓库自有 beta-flow 同步链路与内测页渲染的小步修补，**不引入开源库**（无合适库：重试点深度耦合
build-store 状态机落账与 infoSync 语义，通用重试库如 p-retry 仅能省十余行循环，反而新增依赖与许可维护成本）。
不创建 licenses.md。

> **⚠ 根因更正（2026-09-30 13:1x，实施中插入；实测证据见上「根因分析」，实施方必须先读）**：
> 下述方案把「构建无 TestFlight 明细资源」当作**瞬时**失败做延迟重试——该前提已被实测推翻：
> ASC Build 资源上**根本不存在 `betaBuildDetails` relationship**（正确资源为 `betaBuildLocalizations`，
> locale + whatsNew），现网代码（beta-flow.mjs updateBetaInfo 的 PATCH /v1/betaBuildDetails）必然失败，
> 重试 6 次只会 6 次撞同一堵墙，What's New 永远写不进去。因此：
> 1. **必须新增 step 0（治主因）**：`updateBetaInfo` 改走 `betaBuildLocalizations`——GET
>    `/v1/builds/{id}/betaBuildLocalizations`，命中既有 localization 则 PATCH whatsNew，未命中则
>    POST 创建（locale 取值待定：内容来自中文 CHANGELOG，倾向 zh-Hans，/dev 阶段定）。
> 2. `transientWhatsNewFailure` 的瞬时集合相应改写：修正端点后「构建无 TestFlight 明细资源」错误
>    不复存在；瞬时型应指「未在 ASC 查到构建」（构建刚上传索引延迟）与网络 / 5xx 类。
> 3. **测试建模同步更正**：模拟适配器不得按现行错误形态（Build 带 betaBuildDetails）建模——否则
>    测试全绿而现网必败；模拟 Build 应如真实 API 一样**不含** betaBuildDetails、只含
>    betaBuildLocalizations，并补一条「真实 Build relationship 清单不含 betaBuildDetails」的防回归
>    断言（证据见根因分析）。
> 下方重试 / 界面可见性各项仍有效（治加重因素），在 step 0 之上实施。

1. **服务端延迟自动重试（治根因 1/2，scripts/lib/beta-flow.mjs）**：
   - 新增导出 `transientWhatsNewFailure(info)`：infoSync.state==='failed' 且错误命中瞬时型
     （「构建无 TestFlight 明细资源」/「未在 ASC 查到构建」——ASC 侧资源延迟就绪的两类时序窗口）→ true。
   - 新增导出 `autoSyncWhatsNew({ dataDir, verId, projectRoot, version, adapter, attempts = 6,
     intervalMs = 30000, sleep })`：先执行一次 `syncWhatsNewFromChangelog`；仅当结果为瞬时型失败时
     自动重试（默认再试 5 次、间隔 30s）。瞬时失败经 syncBetaInfo 新增的 `retryMark(error)` 参数
     直接落 `syncing + retry: { attempt, maxAttempts, lastError, at }`——中间失败不落终态 failed
    （实施中发现：先落 failed 再改写 syncing 存在微任务间隙，前端轮询会读到 failed 提前停摆），
     前端据 state==='syncing' 持续轮询；重试耗尽仍瞬时失败 → 收口落 failed；成功 → synced；
     非瞬时失败 / missing 不重试（如实终态）。sleep 可注入，测试用小间隔。
   - `runBetaPush` VALID 后的 fire-and-forget 调用点改为 `autoSyncWhatsNew`（新增可选 `syncRetry`
     参数透传重试配置，服务端路由不传走默认值）；手动 `POST /api/build/version/beta/info` 直通
     `syncWhatsNewFromChangelog` 不自动重试（用户主动触发即时反馈），服务端路由零改动。
2. **界面失败可见 + 手动重试入口（治根因 3，scripts/web/build.js）**：
   - `renderBetaPane` 内测任务卡新增同步状态行（新函数 `renderBetaWnSync`）：`infoSync.state==='failed'`
     → 红色提示「What's New 自动同步未完成：<错误>」+「重试同步」按钮（`data-beta-wn-retry`）；
     `syncing` 且带 `retry` → 灰色进度「What's New 自动同步重试中（第 X/Y 次）：上次失败：<原因>」。
   - 新前端动作 `doBetaWnSync`：POST `/api/build/version/beta/info`（服务端路由本就在，仅恢复界面入口），
     按 infoSync.state 反馈 toast（synced / missing / failed 三态如实），完成后刷新 publish-plan。
   - 标识全新（`data-beta-wn-retry` / `doBetaWnSync` / `bld-beta-sync`），不与 BUG-20260930-008
     删除断言冲突（data-beta-info / doBetaInfoSync / bld-beta-wn / 旧文案子串均不回归出现）。
3. **i18n 中英同步（scripts/web/i18n.js）**：新增静态 EN 词条与 EN_DYNAMIC 动态词条（◇ 插值）：
   状态行两句、重试 toast 四句；「重试同步」按钮复用既有词条（文档后台横幅共用，BUG-20260930-008
   G4b 明确保留）。不复活任何 BUG-20260930-008 已清理词条。

## 风险与边界

- 重试仅针对瞬时型失败（明细资源未就绪 / 构建暂不可查），鉴权失败、HTTP 写入失败等不空转；
  重试上限（默认 6 次约 2.5 分钟）防无限循环；服务进程重启后未完的重试自然终止（infoSync 留
  failed / syncing+retry，界面仍可手动重试补救）。
- 手动重试与后台自动重试并发：两次同步写同一 CHANGELOG 文本、ASC PATCH 幂等，最坏互覆 infoSync
  中间态，无数据损坏；不为此加锁（保持改动最小）。
- 重新上传（REQ-20260930-004）的新构建走同一 VALID → autoSyncWhatsNew 链路，What to Test 按
  构建补写同样覆盖。
- 界面仅新增失败 / 重试中状态行与手动重试按钮，不改 BUG-20260930-008 的「自动同步不上界面常态」
  口径：synced / missing 常态不展示。
