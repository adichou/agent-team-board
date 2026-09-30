# 设计 — BUG-20260930-009 内测 What's New 同步 ASC 失败后无重试且界面无提示，ASC 测试内容留空

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260930-003（经 `atb show` 核验存在）——引入「What's New 自动取 CHANGELOG 同步」：构建 VALID 后 `syncWhatsNewFromChangelog` 以 fire-and-forget 方式执行且仅执行一次，失败只落账 `infoSync.state=failed`，无重试（scripts/lib/beta-flow.mjs runBetaPush / syncWhatsNewFromChangelog）。
- 引入来源：BUG-20260930-008（经 `atb show` 核验存在）——删除内测页 What's New 展示区与手动「同步到 ASC」按钮后，`infoSync` 失败状态在前端无任何展示，原先的失败可见性与手动重试入口一并消失（scripts/web/build.js 展示区整体删除；服务端 `POST /api/build/version/beta/info` 重试通路仍在，scripts/server.mjs）。

## 根因分析

1. **时序窗口**：`runBetaPush` 在 `queryBetaProcessing` 首次返回 VALID 时立刻触发 `syncWhatsNewFromChangelog`（beta-flow.mjs:412，void fire-and-forget）。此刻 ASC 侧构建的 `betaBuildDetails` 明细资源可能尚未创建（实测 cam-media-man BLD-20260930-001：构建 1790731970 于 2026-09-30T08:36 同步，报「构建无 TestFlight 明细资源（稍后重试）」，即 updateBetaInfo 中 `bd.relationships?.betaBuildDetails?.data` 为空，beta-flow.mjs:871）。
2. **一次性执行无重试**：同步失败后没有任何后续重试机制（无定时重试、无下次轮询兜底），失败即终态。
3. **失败不可见、无人工补救入口**：BUG-20260930-008 删除展示区与手动同步按钮后，前端仅在 `betaPollActive` 里用 `infoSync.state === 'syncing'` 决定是否续轮询（build.js:3030），failed/missing 状态无任何展示；用户无从得知失败，只能直接在 ASC 手工填写。

三条叠加：写入落在时序窗口内失败 → 不重试 → 无人看见也无法触发补写，ASC「测试内容」最终留空。另注意 What to Test 为按构建字段，重新上传（REQ-20260930-004）的新构建初始为空，同样依赖该同步。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
