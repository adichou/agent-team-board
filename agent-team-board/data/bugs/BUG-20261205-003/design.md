# 设计 — BUG-20261205-003 条目详情抽屉重建后滚动位置未恢复到原位（摘要区异步装载后内容变高，页面跳动）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261124-004（检视报告摘要区移入基本信息页签）+ BUG-20261202-005（取消「代码检视」页签、摘要区改为异步装载空壳）。
- 核验：两个单号均真实存在（`atb list` 可查）。
- 说明：重建保位机制本身是 REQ-20261107-001 引入的，当时异步内容只有覆盖率页签，装载函数已接入位置回填（`f_renderCoveragePane(restoreScroll)`）；REQ-20261124-004 / BUG-20261202-005 把摘要区改到基本信息并改为「空壳 + 异步装载」后，这条装载链没有把重建前位置传进去，保位对摘要区场景失效。位置丢失的表现由 BUG-20261204-001 开发轮用例 SC-CASES-TAB-06 实测暴露（923 → 253），另单登记为本 Bug。

## 根因分析

全部位置在 `scripts/web/app.js`（行号为 2026-12-05 分析时工作区快照）：

1. **同步回写发生在内容长高之前**。`f_renderDrawer`（2601–2603）在重建前记录 `prevBody.scrollTop`（如同条目重建则取旧正文位置，否则 0）；重画抽屉后在 2721–2722 同步回写 `body.scrollTop = restoreScroll`。此刻摘要区 `#reportSummary` 还是 `hidden` 空壳（`f_reportSummaryHtml` 输出 `<section … hidden></section>`），正文高度没长出来，浏览器把回写值钳制到当时的最大可滚动位置——实测 923 被钳到 253（本单复现 1491 → 153）。2722 行注释「异步页签由装载函数补齐」已声明异步内容的恢复职责在装载函数。
2. **摘要区装载链没有把位置传下去**。装载链 `f_bindReportSummary`（5434）→ `f_renderReportSummary`（5407–5432）调用 `f_renderReportBlocks(host, f_SUMMARY_MARKS, 0, …)`（5426）——`restoreScroll` 硬编码为 `0`。对比覆盖率页签：`f_renderDrawer` 2720 行 `f_renderCoveragePane(restoreScroll)` 把真实位置传进同一条渲染管线。
3. **三个装载完成回填点全部因 0 失效**（它们都是「传了位置才回填」的口径）：
   - `f_renderCoverageMarkdown` 末尾（6193–6194）：`if (scroller && restoreScroll) scroller.scrollTop = restoreScroll;`
   - `f_loadDevChangesPane` 末尾（变更块装载完成后）：同口径回填；
   - case-ref.js `f_renderCoverageReport`（354–378）：`restoreScroll == null` 时「保持当前位置不动」，摘要区传 0 后经 `Number(0) || null` 归 null，等于放弃恢复。

结论：保位机制对「重建后高度会变化的异步内容」只做了一次过早的同步回写，缺少「装载完成后再回填一次」的半环；覆盖率页签有这半环，摘要区没有。

## 方案

修复方向（供开发参考，黑盒验收以 README 预期行为为准）：

- 把 `f_renderDrawer` 记录的 `restoreScroll` 传入摘要区装载链：`f_bindReportSummary(it, restoreScroll)` → `f_renderReportSummary(it, restoreScroll)` → `f_renderReportBlocks(…, restoreScroll, …)`。三个既有回填点随即生效，与覆盖率页签同口径，不需要新增恢复机制。
- 摘要区就地重读路径（`f_generateItemReport` 生成完成后 `f_renderReportSummary(it)`，5466）不传重建位置，保持「保持当前位置不动」的口径——那是用户主动操作后的就地刷新，不是重建保位场景。
- 用户在装载窗口内主动滚动的情况见 README EXPECT-02「待确认建议」：实现可采用「仅当装载落定时位置仍等于同步回写值（用户未再滚动）才回填」或直接无条件回填，两法都满足本单验收主路径；开发选定后在 dev-changes.md 记录实际口径。

**实际实现（开发返工轮 2026-12-06，含 QA 红灯 SC-05 的返修）**：首轮开发已把重建待恢复值接进摘要区装载链并在装载落定回填；QA 补充用例 SC-05 暴露了剩余缺口——装载被挂起期间又发生一次同条目重建时，`f_renderDrawer` 会拿「上次重建后被短内容钳低的 scrollTop」当作用户位置覆盖待恢复值，原阅读位置丢失。返修在既有机制上补了「在途登记」：`f_renderReportSummary` 入口取走待恢复值时，把它连同条目 ID 挂到 `f_renderDrawer.flightScroll`；装载落定、无报告早退或被新渲染接替时按对象身份解除登记。`f_renderDrawer` 遇同条目重建时，若在途值仍登记着且大于当前读到的 scrollTop，就沿用原值而不是被钳低的现值；换条目、新开条目仍归零，就地重读（入口取到 0）顺带清掉在途值，三条既有口径都不变。竞态窗口回填口径沿用首轮选定并已落地的「仅当落定时位置仍低于待恢复值（用户未再下滚）才回填」。

**开源选型（REQ-20260909-015）**：不引入开源库。理由：本单是页面既有渲染管线内的参数传递修正，无可复用的成熟库，引入成本高于自研；无 licenses.md（未使用开源库）。

## 风险与边界

- 回填时机在摘要区装载完成的异步回调里，若用户在这段窗口内已滚动，无条件回填会覆盖用户的最新位置（README 已列为待确认建议，不阻塞验收主路径）。
- 摘要区「就地重读」（生成报告后）不传重建位置，若误传会把用户主动刷新后的位置拽回旧值——方案里已明确区分两条调用路径。
- 既有守护用例 SC-CASES-TAB-06 的预期 3.5（重建后恢复滚动位置）当前因本 Bug 红灯，修复后应转绿；其断言口径与本单 EXPECT-01 一致，不需要修订。
- 窄屏（≤1020px）抽屉为覆盖层布局，滚动容器仍是 `.drawer-body`，恢复逻辑与宽屏一致，无额外分支。
