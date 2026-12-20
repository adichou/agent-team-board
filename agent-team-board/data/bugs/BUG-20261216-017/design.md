# 设计 — BUG-20261216-017 发布模块的版本计划基本信息页面布局优化

> 由 Agent 在分析阶段补全，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（发布模块整体流程优化：版本计划按版本号组织，稳定性驱动发布检查，清单对比后一键发布；编号经 `atb show REQ-20261215-004` 核验真实存在，状态已合入）

引入机制：REQ-20261215-004 的实现提交 b1336ad30（2026-12-16 合回 dev）重写了发布模块版本计划详情，新增「基本信息」页签（`scripts/web/build.js` 的 `renderInfoPane`）。该页签四处呈现缺陷随这次改造引入：

1. 页签正文写了 `<h4>基本信息</h4>`，与页签导航的「基本信息」页签名（`STEP_LABEL.info`）同名叠加；
2. 字段区用了 `bld-info-fields / bld-info-field / bld-info-label` 等类名，但这些类名在 `scripts/web/style.css` 里没有任何样式定义（grep 0 条命中），浏览器按默认行为渲染，三个字段挤在一起，也没有对齐条目详情页既有的 meta-grid 布局；
3. 创建时间经 `i_fmtTime` 按浏览器本地时区换算（数值正确），但输出为裸「YYYY-MM-DD HH:mm」——改造前发布页的「发布时间：…（本地时间）」标注（含 i18n 静态条目「（本地时间）」）没有带到新页签；
4. 已发布版本的稳定性：稳定性判定链路（`scripts/lib/release-stability.mjs`）对已发布版本直接跳过（`i_evaluateVersionStability` / `i_backfillVersionStability` 对 `i_isReleased` 的版本原样返回、不写 `stability`），而存量已发布版本（如 BLD-20261211-001 创建于该改造之前）的 version.json 里没有 `stability` 字段，前端 `stabilityChip` 对没有 boolean `stable` 的版本显示「—」。

## 根因分析

按「定位根因时把上下文调用链分析清楚」的要求逐层核查。

1. **重复标题（现象 1）**：`renderInfoPane`（`scripts/web/build.js` 约 498-515 行）第一行输出 `<h4>基本信息</h4>`；页签导航 `renderStepNav` 已渲染同名页签按钮。两层同名标题中，页签是导航必需，正文 h4 属冗余。
2. **字段挤在一起（现象 2）**：`bld-info-pane / bld-info-block / bld-info-fields / bld-info-field / bld-info-label` 全部类名在 `style.css` 零定义（`grep -c "bld-info"` 全文件 0 命中），容器退化为默认块级行为，字段呈流式堆叠。条目详情页基本信息用的是 `.meta-grid`（三列 grid、label 在上、span 在下，`style.css` 803-822 行），本页签未对齐该惯例——这就是「堆在一起不好看，要参考条目详情页面」的直接原因。
3. **时区无标注（现象 3）**：创建时间链路为「服务端 `f_nowIso()` 存 ISO UTC（如 `2026-12-11T04:49:05.030Z`）→ 前端 `i_fmtTime` 用 `Date` 本地时区 getter 渲染」。实测核对：截图显示「2026-12-11 12:49」，与东八区换算一致，**数值早已是本地时间**；缺的是可读性——界面无任何时区标识，无法确认是本地时间（报 Bug 时的原话「创建时间要用本地时区表示」即源于此误读空间）。仓库既有惯例是加「（本地时间）」后缀（i18n.js 已有静态条目 `'（本地时间）': ' (local time)'`，REQ-20261215-004 之前的发布页在用），本次把该标注带到创建时间即可。
4. **已发布版本稳定性「—」（现象 4）**：`stabilityChip` 只认 `v.stability.stable` 为 boolean；服务端两处入口（创建判定、读取兜底）对已发布版本都跳过落盘（设计意图：已发布状态固化、不再判定），存量已发布版本因此永远没有该字段，显示兜底「—」。语义上「已发布」蕴含稳定，展示层应固定为稳定，而不是暴露无数据形态。
5. **调用链与影响面（不扩大）**：稳定性展示点唯一（`renderInfoPane` → `stabilityChip`），详情头部的状态徽标（`statusChipFor`）已按已发布显示「已发布」不受影响；服务端 `stability` 的其他消费方（发布检查需求创建、`i_assertDevClean`）只服务未发布版本，本单只改展示层、不改服务端判定与落盘行为，不触碰发布检查逻辑。创建时间标注只加在「创建时间」字段上；详情头部的「更新 / 发布于」保持现有格式（不在本单抱怨范围，避免同页字段格式发散过度扩大——如需统一另行登记）。

## 方案

改动集中在 `scripts/web/build.js` 的基本信息页签渲染（展示层），不动业务逻辑：

1. `renderInfoPane` 删除 `<h4>基本信息</h4>` 标题行，字段区与稳定性说明保留（EXPECT-01）。
2. 字段区改用条目详情页同款 meta-grid 布局：三列网格、每字段一格、标签（`label`）在上值在下；可直接复用 `.meta-grid` 类或按同一形态补齐样式，颜色、圆角、间距沿用既有主题（EXPECT-02）。
3. 创建时间渲染为「`i_fmtTime(v.createdAt)`（本地时间）」——文案「（本地时间）」走 i18n 既有静态条目，英文环境自动显示「 (local time)」（EXPECT-03）。
4. `stabilityChip` 先判已发布（`releasedOf(v)` 为真即 `v.released || v.release?.published`）→ 直接返回稳定绿色徽标（文案沿用 `STABILITY_TEXT.stable`「版本稳定，可以准备发布」）；未发布版本维持现有落盘判定展示（EXPECT-04）。服务端零改动。

**开源选型（REQ-20260909-015）**：本单为纯界面布局与文案调整，不引入任何新依赖；无 licenses.md。

## 风险与边界

- **文案锚定**：EXPECT-03 / EXPECT-04 的断言锚定具体文案（「（本地时间）」「版本稳定，可以准备发布」）。若人工希望改用别的标注形态（如「GMT+8」或「稳定」短文案），应在开发实现前修订本 README 的预期行为与用例断言，不 silent 偏离。
- **不动服务端**：已发布版本稳定性固定是展示层语义，不往 version.json 回写 `stability` 字段，不影响「已发布版本不再判定稳定性」的既有设计，也不触发发布检查需求创建。
- **既有用例兼容性反查**：基本信息页签的既有用例集中在 `scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs`（SC-02 断言「创建时间 / 版本计划状态 / 版本稳定性」文案存在、SC-03/04 断言稳定性红绿文案、SC-05 断言变更记录）。删除 h4、改网格布局、加时区标注都不触碰这些断言的文案锚点（标题「基本信息」在页签按钮上仍在，`text.includes('基本信息')` 类断言不受影响——逐条核对见 test-cases.md 用例统计）；SC-04 的用例（播种 submitted 条目 → 未发布稳定）不播种已发布版本，不受「已发布固定稳定」影响。
- **i18n 双语同步**：新增标注「（本地时间）」复用既有 i18n 条目，无新增文案；若开发实现改成插值句形态，须同步 EN_DYNAMIC 并跑 i18n 相关测试（BUG-20260912-001 口径）。

## 实施记录（2026-12-17 开发轮）

四处修复全部落在 `scripts/web/build.js` 展示层（`stabilityChip` 与 `renderInfoPane`），服务端零改动、`style.css` 零改动（直接复用既有 `.meta-grid` 样式）：

1. **EXPECT-01**：删除基本信息区块的 `<h4>基本信息</h4>` 标题行，字段区与稳定性说明保留，变更记录区块不动。
2. **EXPECT-02**：字段区改用条目详情页同款形态——`<section class="meta-grid">` 三列网格，每字段一格（`<div><label>标签</label><span>值</span></div>`），标签在上、值在下。原无样式定义的 `bld-info-fields / bld-info-field / bld-info-label` 类名随之移除；`bld-info-pane / bld-info-block` 作为结构标识保留。
3. **EXPECT-03**：创建时间渲染为「时间值 + 独立 `<span>（本地时间）</span>`」——标注独立成文本节点才能被 i18n 静态词条按「文本节点整段命中」翻译（英文界面显示「 (local time)」，词条 `'（本地时间）'` 在 i18n.js 既有），与时间值连排无间隔。
4. **EXPECT-04**：`stabilityChip` 先判已发布（`v?.released || v?.release?.published`，与 `statusChipFor` 同口径；服务端列表 API 按 `release.confirmedAt` 兜底注入 `released`）→ 固定返回稳定绿色徽标；未发布版本维持落盘判定展示。

验证结果（工作区内实测，2026-12-17）：

- `npm run lint`（`eslint . --max-warnings 0`）：退出码 0，0 错误 0 警告。
- 本单 4 例 `node --test scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs`：3 轮单跑全部 4/4 通过（红灯已转绿，稳定性复核）。
- 与相邻同族并行（`release-info-tabs-req-20261215-004.test.mjs` 同跑）：合计 10/10 通过，无相互干扰（SC-03/SC-04 未发布路径回归通过）。
- 无新增用例、无用例改动：四条用例均为分析轮已登记的红灯用例，本单只改实现使其转绿，test-cases.md 无需修订。
