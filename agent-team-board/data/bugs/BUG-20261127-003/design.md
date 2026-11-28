# 设计 — BUG-20261127-003 复制按钮要向右对齐

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

引入来源：REQ-20261124-006（检视报告「测试用例覆盖率」块新增「查看代码」入口——`f_mountUncoveredViewer` 在报告解析出未覆盖行时，用 `appendChild` 把按钮直接追加进既有块头；块头原为「标题 + 复制按钮」两子项布局，追加第三个子项后复制按钮被挤离右缘。「复制」按钮本身来自 REQ-20261107-001 测试覆盖率页签，块头的 `space-between` 版式来自 REQ-20261031-001 检视报告两块布局。三个单号均经条目清单核验真实存在。）

## 根因分析

块头选择器 `.report-block > .block-head` 的样式是 `display: flex; align-items: center; justify-content: space-between;`（scripts/web/style.css 约 4384 行）。这个规则只适合「标题 + 单个按钮」两个子项：两项被推向两端，复制按钮自然贴右。

REQ-20261124-006 的 `f_mountUncoveredViewer`（scripts/web/app.js）在报告含未覆盖行时向块头追加「查看代码」按钮，子项变成三个。`space-between` 对三个子项的行为是两端贴边、中间项均匀居中——于是「复制」按钮（DOM 顺序第二）被留在水平中部，与右缘的「查看代码」之间出现大段空白。截图（1778px 宽窗口）证实：标题 x≈103、「复制」x≈940、「查看代码」x≈1612。

## 方案

把块头的操作按钮收进一个右侧按钮组容器，块头回到「标题 + 按钮组」两子项布局：

- `f_renderCoveragePane` 生成的块头改为 `<div class="block-head"><h1>…</h1><div class="block-actions">复制按钮</div></div>`；`f_mountUncoveredViewer` 把「查看代码」按钮追加进组容器而不是块头本体（`head.querySelector('.block-actions') ?? head` 兜底）。
- 新增样式 `.report-block > .block-head .block-actions { display: flex; align-items: center; flex-wrap: nowrap; gap: 8px; min-width: 0; }`（间距与既有块头 gap 一致）；`.block-head` 的 `space-between` 保留，标题靠左、按钮组整体靠右。
- 无未覆盖行时组内只剩「复制」，仍贴右缘，与 README EXPECT-02 一致。

**实现落地（2026-11-28，停放提交 2ab9471e）**：上述方案已在本工作区实现（`scripts/web/app.js` 与 `scripts/web/style.css`），类名采用项目已有的 `block-actions` 命名（本方案初稿写作 `block-head-actions`，实现时统一为 `block-actions`）。同日开发按此实现两次交回分析：SC-01 原断言「两按钮右缘差 ≤ 2px」与并排成组几何不相容（右缘差 = 右侧按钮宽 + 组内间距 ≈ 78px，仅垂直堆叠或重叠可为 0），分析轮已把判据改为「组内间距均匀（8px，容差 20px）+ 组整体贴块头右缘 + 同行等高」，见 README EXPECT-01 判定口径说明与 test-cases.md 修订记录。

**开源选型（REQ-20260909-015）**：本单为既有界面的 CSS 布局修正，无成熟开源库可解决「自家块头 DOM 结构排布」问题，引入第三方布局库成本高于两行样式与挂载点调整，故自研；不引入开源库，不创建 licenses.md。

## 风险与边界

- 改动只涉及检视报告页签「测试用例覆盖率」块头的 DOM 结构与样式；第一块「关键代码变更」块头没有按钮，不受影响。
- `f_mountUncoveredViewer` 现以 `[data-report-block="runs"] .block-head` 定位挂载点，结构调整后须改挂到组容器，并保留「重复装载跳过」「无未覆盖行不挂载」的现有口径。
- 既有断言不得破坏：`item-report.test.mjs` 检查 `.block-head h1` 文案与 `[data-copy-uncovered]` 按钮文案，`uncovered-source-req-20261124-006.test.mjs` 按可访问名称定位「查看代码」；组容器方案下按钮仍在块头子树内且文案不变。
- 外置翻译层按按钮文本匹配词条，DOM 包一层不改变按钮文本节点，中英文案不受影响；按钮可访问名称（title / 文本）保持原值。
- 块头当前无 `flex-wrap`，标题过长时被压缩的是标题自身，两个短文案按钮不受影响；本单不新增换行行为。
