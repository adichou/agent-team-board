# 设计 — REQ-20261210-006 官网配置页面下线

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

设置页「官网配置」分区维护的官网仓库根目录与产品 id 映射在看板内已无任何功能消费（发布流程自
REQ-20260929-002 / REQ-20261201-010 / BUG-20261208-002 起逐步与官网解耦），本单把该分区入口与
页面前端接线整体下线，已配置数据与后端接口不动。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单是纯前端减法（移除分区与接线），不引入任何新依赖，无 licenses.md。

### 实施记录（run-20261211-915，2026-12-11）

按「只做减法、不触碰上架目标与其他分区逻辑」实施，改动全部在 `scripts/web/`：

1. `app.js`：删除 `homepageSettings` 全局态、`atb:publish-settings` 监听、`f_homepageSettingsHtml` /
   `f_bindHomepageSettings` / `f_renderHomepageSettingsStatus`；`f_paintSettingsView` 左栏收敛为
   任务流程 / 上架目标 / Git 工作流 / 数据布局四个入口，删除官网面板 section 与 homepage DOM 保留
   （replaceWith）分支；装配端口不再传 `homepageSettings`。
2. `actions/settings.mjs`：删除官网薄壳 Controller 的 import 与创建，删除 `homepagePresentation` /
   `receivePublishSettings` / `loadHomepageSettings` / `saveHomepageSettings` / `returnToRelease`；
   `renderSettingsView` 不再并行加载官网配置（对 `/api/build-publish/config` 只剩上架目标一次 GET）；
   装配契约相应收窄（不再需要 `setView` / `switchProject` / `openBuildRelease` 注入）。
3. `actions/application.mjs`：移除 `homepageSettings` 透传与 `loadHomepageSettings` 适配器。
4. `actions/app.mjs`：移除 `loadHomepageSettings` 注入；`retryConfiguration` 收敛为上架目标重读
   （官网「重新读取」按钮随面板删除，kind 参数保留调用点形态）。
5. `actions/homepageRepo.mjs`：整文件删除（唯一消费方是设置页官网面板）。
6. `i18n.js`：官网面板专属词条随界面移除清理（「官网配置」「官网仓库同步机制说明」「官网仓库」
   「官网仓库根目录」「完整绝对路径」「官网产品 id 映射（当前项目）」「留空＝默认取项目目录名」
   「站点为 Vite + Vue…」「正在读取官网配置…」「返回发布」「已保存。旧预检已失效…」
   「官网配置读取失败：◇」），中英文（zh→en 词典两侧）同步删除；「重新读取」「保存失败：◇」
   「保存中…」为上架目标分区共用词条，保留。i18n-wiring / i18n-toast 测试 6/6 通过。

### 交回分析（2026-12-11，run-20261211-915 returned）

修订用例 SC-SETTINGS-LAYOUT-01 的「预期 2」（勾选上架目标 app-store 单选后切回任务流程，`#tsAutoPlan`
草稿仍保留）与 dev 已合入行为冲突：上架目标单选 `change` 会 `updateReleaseTarget` + 整页重绘
（release-target 既有接线，SC-3 明确本单不触碰），任务流程草稿只存 DOM，重绘后按模型回 false。
实测对照：仅面板切换=true（保留），单选重绘=false（丢失）。预期 2 在红灯登记时未被执行到（红灯落在
预期 1 的入口数 5≠4）。完整证据见
`agent-team-board/runtime/dispatch/runs/run-20261211-915/return-analysis-layout01.md`。
其余 11 条登记用例全绿、lint 0 错误 0 警告；工作区按 returned 流程停放保留现场。

### 再分析修订（2026-12-11，run-20261211-090820-54bb）

按 SC-1「点按切换、面板内草稿保留与现状一致」口径修订 SC-SETTINGS-LAYOUT-01（实现不动）：自动计划草稿
（DOM 承载）的跨面板往返断言先于上架目标单选操作执行；单选草稿由模型承载（`updateReleaseTarget` 即时更新
本地模型），整页重绘与跨面板往返后按模型回显——草稿路径落在「重绘后仍可恢复」的承载上。无官网入口、
面板隐藏与零保存断言不变。修订依据与复跑结果见 test-cases.md 用例影响表。

## 风险与边界

- 后端官网残留（`/api/build-publish/config` 官网字段读写、`/api/build/release/site-scan`、版本详情
  `sitePrompt` / `siteRepoRoot`）按 README「待确认」第 1 条不在本单删除范围，后续另行立项。
- 用户已配置的 `homepageRepoRoot` / `productIds` 原样保留（SC-2）。
- `atb:publish-settings` 事件在仓库内已无派发方与监听方，通道自然消失；如后续发布页需要跳转设置，
  另行设计入口。

