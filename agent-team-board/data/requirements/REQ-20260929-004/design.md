# 设计 — REQ-20260929-004 针对 Apple 系应用，在发布模块中支持内测和上架流程

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

版本计划五步（publish-flow.PUBLISH_STEPS）+ 发布直线流程（build-publish：检查 → 二次确认 → 置已发布）均不感知 Apple 渠道；既有 Apple 八阶段流水线（release-apple.mjs，独立运行列表）已具备 ASC 凭据 / 适配器 / TestFlight 上传与处理轮询 / 审核状态跟踪的成熟能力，但与版本计划互不关联。本条目把两者接起来：设置「上架目标」→ 六步页签（内测）→ 发布页上架区域 + 上架检测项。

## 方案

### 开源选型（REQ-20260909-015）

不引入新依赖：ASC JWT 签名（ES256）与 HTTPS 调用沿用 release-apple.mjs 的 node:crypto / node:https 零依赖实现（本条目将其中 makeAscJwt / ascGet 导出复用，并补一个通用 ascRequest 写助手），不复制任何第三方库。无合适库的原因：现有流水线已零依赖实现同口径 ASC API 调用，引入 SDK（如 unofficial 的 appstore-connect-api 系）反增依赖面且 License / 维护参差。未使用开源库，不创建 licenses.md。

### 待确认三条的落定口径（README「待确认」默认值）

1. 最终 Submit for Review 仍由用户在 ASC 手动操作，模块绝不调用提审接口（沿用独立流水线边界；「上架成功」检测只跟踪结果）。
2. 上架目标切换即时生效：版本计划页签 / 发布检查随设置动态显隐；版本记录中已有的内测（v.beta）与上架（v.storefront）数据原样保留。
3. 内测推送构建来源沿用独立流水线 locate/build 口径（适配器按 projectRoot 定位工程、build 号默认取推送时点时间戳，可显式传入）；不做本地源码树外的构建配置。

### 数据与模块

1. **上架目标设置**：复用全局共享配置文件（`~/.agent-team-board/build-publish.json`，build-publish-store），新增 `releaseTargets: { <项目目录名>: 'app-store' | 'none' }` 按项目映射（与 productIds 同模式）；缺省 / 未配置 = `'none'`（零回归）。API 沿用 `GET/POST /api/build-publish/config`：GET 返回 `projectReleaseTarget` 与 `ascConfigured`（仅检测 `~/.appstoreconnect/config.json` 存在性，不读内容）；POST 接受 `releaseTarget` 字段，非法值整体拒绝。
2. **六步门禁**（publish-flow.mjs 纯函数）：`publishStepsState(v, docsEval, releasedOverride, opts)` 新增第四参 `opts = { releaseTarget = 'none', betaDone = false }`；新导出 `PUBLISH_STEPS_BETA`（六步，beta 位于 docmerge 与 release 之间，label「内测」）与 `publishStepsFor(target)`。门禁：beta 锁定 = merging / 已发布 / docmerge 未完成（reason：发布文档合并入 main 完成后才能内测）；release 追加锁定 = beta 未完成（reason：先完成「内测」步）。`releaseTarget='none'`（缺省）时输出与现状逐字节一致（既有三参调用零回归）。
3. **内测任务**（新模块 scripts/lib/beta-flow.mjs + 版本记录 v.beta）：状态机
   `idle → pushing(build → upload) → processing(等待 ASC 处理) → testing(VALID) → done(用户点击「内测完成」)`；任一阶段失败 → `failed`（原因保留，uploadId 保留——重试先查询已有上传不重复上传）。落盘在版本记录 `v.beta`（runtime/builds/versions/<BLD>/version.json，服务重启后可恢复；恢复口径：pushing/processing 且无内存活动 → recover 置 failed「服务中断，可重试」，与 build-publish.recover 同语义）。`betaView(v)` 纯函数求值徽标 / 主按钮 / 阶段进度 / 链接。`completeBeta` 仅 testing 可完成（幂等），`syncBetaInfo` 同步版本号 / What's New 到 ASC（成功 / 失败反馈）。
4. **上架自动化**（beta-flow.mjs + 版本记录 v.storefront）：自动化配置项清单固定四项（依 app-store-release skill 流程划分）：`version-create`（创建 ASC 版本并填写元信息）、`encryption`（加密合规声明）、`privacy`（App 隐私信息）、`build-link`（构建关联）。`runStorefront` 逐项执行、逐项落 done/failed；重试只执行未完成项（不重复已成功操作）；全项完成后经 `fetchReleaseStatus` 刷新上架状态（已上线 / 审核中 / 待提审…）；模拟适配器运行在 v.storefront.simulated 显式标注。
5. **发布检测**（build-publish.mjs）：`precheck/plan` 接受可选 opts（adapter / releaseTarget 注入，生产缺省读全局配置 + 真实适配器）；target='app-store' 时 checks 追加「ASC 上架状态」——`fetchReleaseStatus` 为 released（READY_FOR_SALE）才通过，未通过列失败项并附当前 ASC 状态与处理指引（阻塞发布，不进入二次确认）；`plan` 的 steps 追加上架状态说明行。target='none' 时 checks / plan 与现状完全一致。
6. **适配器**：beta-flow 适配器接口 = `{ real, checkCredentials, locateApp, pushBetaBuild, queryBetaProcessing, updateBetaInfo, runStorefrontItem, fetchReleaseStatus }`；真实适配器 `createBetaAdapter()` 包装 release-apple.createRealAdapter（build+upload+queryProcessing 等复用）+ 自带 ASC 写操作（版本创建 / whatsNew / 加密声明 / 构建关联，经 ascRequest）；外部系统全部经适配器隔离，凭据内容不落盘不进日志（scrubSecrets 同口径）。
7. **server 路由**：
   - `GET /api/build/publish-plan` 响应追加 `releaseTarget` / `beta`（betaView，读取时惰性 recover）/ `storefront`；steps 传第四参。
   - `POST /api/build/version/beta/push { id, version, build?, whatsNew? }`：校验（已发布锁定 / 目标须 App Store / 版本号非空）后 fire-and-forget 启动推送（内存 active 防重复触发），立即返回当前 betaView。
   - `POST /api/build/version/beta/info { id, version, whatsNew }`：同步版本信息到 ASC。
   - `POST /api/build/version/beta/complete { id }`：内测完成落账。
   - `POST /api/build/version/storefront/run { id }`：自动配置上架（重试只跑未完成项）。
8. **前端**：
   - app.js 设置页新增「上架目标」分区（单选 App Store / 不涉及 + 说明 + 保存 / 状态反馈；ASC 凭据未配置时一次性引导提示，不阻塞保存「不涉及」）。
   - build.js：`STEP_LABEL.beta = '内测'`；renderStepNav / setStep / snapshot / restore 合法步键加入 beta（页签键列表优先取服务端 steps，未加载回退五步）；`renderBetaPane`（内测任务卡 + 版本信息表单 + 链接区，推送 / 等待期间 5s 轮询 publish-plan 静默刷新）；renderReleasePane 顶部「上架（App Store Connect）」卡片（仅 App Store 目标，清单逐项 ✓/✕/执行中 + 自动配置 / 重试失败项 + ASC 链接 + simulated 标注）；发布检查弹窗与二次确认的检查项 / 计划行由服务端 precheck / plan 返回，前端无需特判。
   - i18n.js：新增词条接入 EN / EN_DYNAMIC（中英文同步）。

## 风险与边界

- 「不涉及」零回归是硬口径：publishStepsState 缺省 opts、precheck 缺省 target 的输出与现状逐字节一致（测试锁定）。
- ASC 写操作（版本元信息 / 加密声明 / 构建关联）为最小实现并如实报错：API 不可达 / 字段不可写时逐项 failed + 指引 ASC 人工处理，绝不表述为成功；最终提审仍由用户在 ASC 手动操作。
- 凭据脱敏：凭据只引用 `~/.appstoreconnect/config.json`；界面与日志只出现路径引用，密钥内容经 scrubSecrets 兜底。
- 版本记录（version.json）属 runtime 应用数据，本地留存不进 git——内测 / 上架状态随版本记录恢复，不重复执行已开始的阶段（重试先查已有上传）。
