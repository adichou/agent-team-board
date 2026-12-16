# 设计 — REQ-20261216-016 清单对比改为左文件列表、右差异详情布局，并去掉行内冗余文字

> 由 Agent 在 /dev 开发前补充，人可随时批注。实施要点见「方案（实施记录）」节。

## 背景

版本计划「清单对比」页签此前是「点一行在下方展开行内差异」的形态：文件名整体用灰色等宽字体不易读，状态图标后还跟着「修改 / 新增 / 删除」行内文字（与图标语义重复），差异正文是 `git diff` 原文。本单把它改为左文件列表 + 右差异详情的分栏布局，差异正文接入既有的语义渲染层。

## 方案（实施记录）

界面形态以条目目录 `ui-demo.html` 为准（已确认口径 4）；「添加文件」按钮与面板属 REQ-20261216-018，本单不做。

**开源选型（REQ-20260909-015）**：不引入新开源库——差异语义渲染复用仓库既有的 `scripts/web/diff-view.js`（REQ-20260916-006 的挂起确认差异渲染层，已提供 unified diff 解析、行号、增删行着色、字符级高亮、长上下文折叠能力，确认口径 1 明确要求接入它），布局用项目现有 CSS 手写（与看板既有风格一致，无合适独立布局库，引入成本高于自研）。未引入新依赖，不创建 licenses.md。

**改动面（三处源码 + 词条）**：

1. `scripts/web/actions/build.mjs`（actions 层）
   - 清单对比缓存（`state.diff`）新增两个纯界面状态字段：`collapsed`（左栏分组折叠表）与 `expanded`（右栏语义差异里已就地展开的折叠段 id 集合，Set）；均随版本切换重建缓存时重置。
   - `toggleDiffFile`（点开 / 再点收起）改为 `selectDiffFile`（点选文件 → 右栏加载该文件差异；已选中文件再点不收起、不重复请求），抽出内部 `loadDiffFile` 供选中与重试共用；新增 `retryDiffFile`（右栏「重试」重读当前选中文件）与 `toggleDiffGroup`（分组折叠 / 展开）、`expandDiffSegment`（diff-view 折叠段就地展开，不重置其余折叠段）。版本或选中已变化的迟回包沿用原有的归属校验丢弃。
2. `scripts/web/build.js`（视图层）
   - `renderDiffPane` 改为上下两段：说明句 + `.bld-diff-split` 分栏（左 `.bld-diff-list` 分组文件列表、右 `.bld-diff-detail` 差异详情）。整页加载中 / 失败态（含 `data-diff-retry` 重试）保持原样。
   - 文件行只渲染 A / M / D 徽标（`aria-label` 承载「新增 / 修改 / 删除」，供读屏与 title 使用），去掉行内重复文字；路径拆两段渲染：目录部分（含末尾斜杠）`.bld-diff-dir` 淡色、文件名正常前景色（确认口径 2）。
   - 右栏四态：未选中显示图标 + 「选择左侧文件查看差异」提示；读取中显示骨架（`role="status"`）；读取失败显示「差异读取失败：<原因>」与 `data-diff-retry-file`「重试」按钮；成功显示头部（徽标 + 路径 + `+N −N` 统计，N 按 `parseDiff` 行模型数增删行）与 `ATBDiffView.parseDiff + renderUnified` 渲染的语义差异正文（带行号、增删行着色、字符级高亮，确认口径 1）。diff-view 缺失时降级纯文本 pre（沿用渲染层缺失优雅降级的既有口径）；差异文本为空显示「（无内容差异）」（沿用原文案，不用 diff-view 面向工作区对比的「与 HEAD 一致」措辞）。
   - 事件绑定：`data-diff-file`（点选）、`data-diff-grp`（分组折叠）、`data-diff-retry-file`（单文件重试）、`data-dv-unfold`（语义差异折叠段展开）接入对应 action；已发布版本的只读锁清单（`VERSION_WRITE_CONTROLS` 含 `data-diff-file` / `data-diff-retry`）不变。
3. `scripts/web/style.css`：新增「REQ-20261216-016 清单对比」样式节——分栏 `grid-template-columns: minmax(0, clamp(200px, 24%, 320px)) minmax(0, 1fr)`（确认口径 3），分组头 / 文件行 / 徽标（复用 `--dv-add-bg` / `--dv-del-bg`、`--done` / `--inprogress` / `--warn` 变量，深浅色跟随主题）/ 选中态（左侧竖条 + 淡底）/ 右栏头部与统计 / 空态 / 骨架（`prefers-reduced-motion` 降级）/ 错误条样式；差异正文行级样式复用 diff-view 既有 `dv-*` 一组；窄屏（≤760px）上下堆叠。
4. `scripts/web/i18n.js`：新增 / 更新的界面文案中英同步——顶部说明句（末句改为「点左侧文件在右侧看具体内容差异」）、右栏空态两句、文件行悬停说明（带变更类型的插值句）、分组头折叠说明、「（无内容差异）」、左栏 `aria-label`「发布文件清单」、整页「清单对比读取失败：◇」插值词条；「差异读取失败：◇」「正在读取差异…」「无变更」「重试」与三个分组标题沿用既有词条。

**不变的行为**：清单对比的服务端契约（`GET /api/build/release-diff`，三类分组、单文件差异文本）零改动；`scripts/web/diff-view.js` 本体零改动（只消费其公开导出 `parseDiff` / `renderUnified`）；确认弹窗「查看差异」等其他使用 diff-view 的界面不受影响。

## 用例

开发阶段新增 4 例界面用例（登记见 test-cases.md，`scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs`）。lite 虚拟 git 的单文件差异按整文件改写返回，与真实 git 的最小行级 diff 粒度不同，SC-02 的统计与高亮按实际渲染行自洽断言。

## 风险与边界

- `expanded` 是 Set：只存在于前端内存状态，不经 snapshot / restore 持久化（`snapshot()` 不含 `state.diff`），无序列化风险。
- 已发布版本仍为只读：文件点选与整页重试被既有锁禁用，分组折叠属纯视图状态、不写任何数据，保持可点。
- 真实 git 环境里长段上下文折叠（diff-view 内建 ≥8 行折叠）与统一视图渲染沿用既有能力，未新增开关；ui-demo 中未出现统一 / 并排切换，本单按演示只出统一视图。
