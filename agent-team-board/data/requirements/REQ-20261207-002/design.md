# 设计 — REQ-20261207-002 搜索结果面板改为全局任务的右侧弹窗面板

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

现状：左下角搜索（`#searchDock`）搜到结果后走两条呈现——内容区顶部 `#searchFeedback` 反馈条 + 模块列表就地收窄（`f_searchVisibleItems` / `pkg_ATBBuild.setQuery` / 任务抽屉 q 过滤）。本单把呈现收敛为一个右侧通高结果面板（形态对齐全局面板 `#globalPanel`），并移除反馈条与就地过滤。人工作答已确认范围（q1=A 入口、q2=A 右侧面板、q3=A 移除反馈条与就地过滤、q4 分组+命中数+点击开详情+覆盖三模块）。

## 方案

**开源选型（REQ-20260909-015）**：本单为既有界面行为改造，全部复用仓库内现有实现（全局面板弹层结构、反馈条状态样式、`/api/search` 端点、各模块过滤模型），不引入新开源库，不创建 licenses.md。

### 1. 结构与样式（scripts/web/index.html + style.css）

- 移除 `index.html` 中 `#searchFeedback` 区块（80-83 行附近）。
- 在 `#globalPanel`（index.html 244-259 行）旁新增 `<aside id="searchPanel" class="global-panel search-panel hidden" role="region" aria-label="搜索结果">`，内部三段：
  - `header.search-panel-head`：`h2`「搜索结果」+ 关键词回显 `<span id="searchPanelQuery">`（含范围标签）+ `<button id="searchPanelClose" class="icon-btn" aria-label="关闭搜索结果面板">✕</button>`；
  - `div#searchPanelBody.global-panel-body`：状态行 + 汇总行（「共 N 条命中」）+ 分组内容，全部动态渲染。
- 样式：直接挂 `global-panel` 类复用既有弹层规则（style.css 2321 起：固定右侧、通高、`min(560px,92vw)`、头部/工具行/滚动体）；`.search-panel` 只补差异（如头部关键词回显样式）。`hits-*` 状态样式（style.css 反馈条段）保留供面板复用，仅去掉 `.hits-strip` 布局类。

### 2. 状态与动作（scripts/web/actions/）

- `state.search`（q/res/resQ/loading/error/seq/timer）结构不变；**面板可见性由「q 非空」推导**，不新增持久化字段（快照 `searchQ` 既有口径继续生效，恢复后 boot 重搜自动开面板——actions/app.mjs 1199 行）。
- `actions/app.mjs`：
  - `searchFeedbackModel()`（2091 行）改名为 `searchPanelModel()`，输出扩展为分组模型：需求 `{ items, docs }`（res.items/res.docs，文件桶照旧不展示）、发布 `{ versions }`、任务 `{ queue, records }`、状态（loading/stale/error/truncated/total）。防抖常量 `SEARCH_DEBOUNCE_MS = 250`（1 行）不变。
  - 新增 `closeSearchPanel()` = `board.clearSearch()` 的语义入口（面板 ✕ 用）；`retrySearch()`（1560 行）保留。
  - `openGlobalPanel()` / `closeGlobalPanel()`（1588/1600 行）补互斥：打开其一时关另一个。
- `actions/board.mjs`：
  - `runSearch()`（300-353 行）：保留归一化、seq 竞态防护、错误分支与快照写入；删除 build 分支的 `pkg_ATBBuild.setQuery(q)` 就地过滤、runs 分支的 `renderBatchDrawer()` q 重绘；改为「结果就绪 → 渲染面板」，不再调 `renderBoard()`（列表不受搜索影响）。
  - `clearSearch()`（274-298 行）：去掉 `renderBatchDrawer`/`setQuery('')` 的恢复分支（列表从未被收窄），保留在途作废、输入框清理与快照保存。
- `actions/items.mjs`：`f_searchVisibleItems`（575-581 行）退役——删除该收窄逻辑及其消费（actions/app.mjs 321 行、actions/application.mjs 356 行；`submittedItems`/`planCandidates` 等勾选池随之自然全量化）。
- `actions/build.mjs`：`searchStats()`（358 行）升级为 `searchHits()`，返回 `{ hits: [{ id, name, status }], matched, total }`（匹配口径沿用 `filteredVersions()` 2407 行：版本号/版本名/关联单号）；`setQuery()` 不再被搜索链调用，`filteredVersions` 保留供版本列表自身可能的独立筛选（当前无其他调用方则一并退役）。

### 3. 渲染与事件（scripts/web/app.js）

- 删除 `f_renderSearchHits` / `f_renderSearchFeedback`（1298-1344 行）与 `f_renderDocHits`（1359-1376 行）；新增 `f_renderSearchPanel()`：读 `app.searchPanelModel()` 渲染 `#searchPanelBody`（组头复用「条目 N / 文档 N」文案样式，新增「版本 N / 队列 N / 记录 N」同构），状态行沿用 `hits-loading / hits-stale / hits-error / hits-note / hits-trunc` 类与文案。原渲染调用点（board.mjs 7 处 `renderSearchHits`、app.js 8123 行切模块重解释）改为渲染面板。
- 新增 `f_bindSearchPanelOnce()`：`#searchPanelClose` → 清词关面板；命中行点击沿用既有动作——`.hit-row.item/.doc` → `openDrawer` / `openDocumentHit`（actions/app.mjs 2045 行），`.hit-row.version` → `openBuildRelease`（openReleaseTab 语义），`.hit-row.task` → `openDrawer(data-hit-id)`；点击后面板保持打开。
- `f_bindSearchOnce()`（1276-1295 行）不变：input 事件防抖搜索、Enter 立即、Esc 有词清词（= 关面板）空词收工具条。
- Esc 关闭链（app.js 1810-1868 行）：在全局面板档位前插入「搜索结果面板可见 → 清词关闭」，保持一次只关一层。
- `f_syncSearchDock` / 工具条展开规则（1190 行、6624 行段）不变。

### 4. 服务端（scripts/server.mjs）

`/api/search`（`f_handleSearchApi`，901 行附近）协议不变：`{ q, items, docs, files, truncated }`，每类 50 条上限（`SEARCH_MAX_HITS`）。文件桶继续只保留在后端响应中、页面不展示。

### 5. 文案（scripts/web/i18n.js）

沿用现反馈条中文原文键（「正在搜索……」「搜索失败：…」「未找到匹配结果：…」「仅显示部分结果（每类前 50 条），请缩小关键词」「旧结果（「…」）」「关键词已保留：…」「重试」「清除搜索」）；新增键：「搜索结果」「关闭搜索结果面板」「共 N 条命中」「条目 N / 文档 N / 版本 N / 队列 N / 记录 N」（动态插值走 EN_DYNAMIC），中英同步并跑 i18n 相关测试。

## 风险与边界

- **既有用例影响面大**（搜索呈现语义整体更换）：受影响用例清单与修订见 test-cases.md「用例影响」；`scripts/tests/lib/req-selectors.mjs` 的 `i_SEL` 补面板选择器、`i_searchDocHit` 改指面板。
- **竞态防护是底线**：seq 作废、stale 标注、清词作废逻辑不得弱化——面板只是呈现层更换（SC-07 有专门用例）。
- **发布/任务为前端数据源**：面板数据取自当前已加载的模块状态；模块数据未就绪时面板显示加载/空态，不发搜索请求（保持「发布/任务搜索不发 API」口径）。
- **文件桶仍不展示**：维持 REQ-20261031-004 已确认范围，不因面板化扩范围。
- **范围外（待确认扩展，不在本单实施）**：一次关键词跨需求/发布/任务三模块同时搜索（需要新的聚合端点与跨模块数据加载，属新能力）；搜索历史、面板内二次筛选。
