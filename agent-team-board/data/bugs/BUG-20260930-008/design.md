# 设计 — BUG-20260930-008 内测页面的What's New区域和下面的同步到 ASC 按钮 删除不显示。

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20260930-003（经 `atb list` 核验存在）——该需求「What's New 自动取 CHANGELOG
  同步」部分在内测页签新增了 What's New 展示区（标题行 / 同步状态 / 小节摘要）与
  「同步 What's New 到 ASC / 重试同步」手动按钮（见该单 design「What's New 展示区」一节）。

## 根因分析

REQ-20260930-003 将 What's New 同步改为 CHANGELOG 驱动后，在内测页签「版本信息」区新增了
What's New 展示区（同步状态 + 小节文本摘要）和其下方的手动同步 / 重试按钮，用于呈现与补偿
自动同步结果。人工反馈不希望在界面上看到这两处：同步本身按既有设计在服务端自动进行即可，
界面不需要 What's New 区域与手动同步入口。属需求侧界面冗余（非逻辑错误），修复即按标题要求
删除这两处展示。

## 方案

**范围界定**：按标题「删除不显示」执行——只删界面展示与手动入口，不动服务端行为：

1. `scripts/web/build.js` `renderBetaPane`：
   - 删除 `.bld-beta-wn` 展示区整块（标题行「What's New（自动取 CHANGELOG 同步到 TestFlight）」、
     同步状态 infoNote、小节摘要 `bld-beta-wn-text`、工具栏内按钮与「将在构建处理完成后自动同步」提示）
     及其装配变量（info / infoNote / wnFirstLine / wnBrief / wnSummary）；
   - 版本信息区保留版本号 / 构建号只读事实行（`bld-beta-facts`），下一步指引保留。
2. 前端动作与接线清理：删除 `doBetaInfoSync`（手动同步 / 重试的 fetch 动作）、
   `[data-beta-info]` 事件绑定、已发布只读控件清单（VERSION_WRITE_CONTROLS）中的对应项，
   无悬空入口。
3. `scripts/web/i18n.js`：随界面删除词条（EN 5 条 + EN_DYNAMIC 3 条）：
   标题行 / 按钮文案 / 自动同步提示 / 同步结果 toast（含版本信息同步失败）；仍被其他界面
   使用的「重试同步」「同步中…」词条保留。
4. `scripts/web/style.css`：删除死样式 `.bld-beta-wn-text`。
5. **服务端不动**：`/api/build/version/beta/info` 路由与 `syncWhatsNewFromChangelog`
   CHANGELOG 自动同步链路保持（REQ-20260930-003 行为不受影响；推送后自动写入 ASC 仍进行，
   只是界面不再展示状态、也不再有手动触发入口）。
6. 测试：新增 `scripts/tests/bug-20260930-008.test.mjs`（G1 展示区移除 / G2 入口移除 /
   G3 范围锚定保留项 / G4 i18n 清理与保留 / G5 服务端不变）；REQ-20260930-003 的 G4b / G4c
   界面装配与 i18n 断言同步翻转为「已删除」口径（本单对源单界面部分的既有裁决）。

**开源选型（REQ-20260909-015）**：本单为纯界面删除，无新功能引入，未引入开源库，
不创建 licenses.md（自研理由：无合适库——改动是删自有 UI 代码）。

## 风险与边界

- 自动同步失败后界面不再有任何状态呈现与重试入口（服务端 infoSync 数据仍落账，可经
  `/beta/info` 接口手动触发）；这是「删除不显示」的直接后果，按标题要求接受。
- 若后续人工希望连自动同步行为一并移除，属新范围（影响 REQ-20260930-003 验收口径与其
  G3 系列测试），需另行登记条目处理。
