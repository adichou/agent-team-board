# 设计 — BUG-20261216-002 i18n 同族界面用例并行跑偶发失败：build-i18n-bug-20261208-001 SC-07 提交门禁缺口行英文断言 1/6 次红灯

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261208-001 的 SC-07 用例本身——经 `atb show BUG-20261208-001` 核验该条目真实存在（状态 done）。SC-07 在该单登记时把绿锚点选在「④ AI 翻译」按钮（loading 态即渲染的常驻操作条节点）、并在锚点后用一次性读取断言门禁行，竞态窗口随这个写法引入。
- 并行复核机制（上报前自查清单「界面用例稳定性复核」）只是让既有窗口以可观测的方式暴露，不是引入源；BUG-20261215-006 的改动与失败无机制关联（登记轮排查结论，已由本轮根因分析证实）。

## 根因分析（已定位并演示证实）

按「四道固定检查」步骤四把调用链看清（文件行号为本单工作区分支的当前代码）：

1. 用例点 `[data-step="docs"]` 进入文档步 → `ensurePublishPlan()`（`scripts/web/actions/build.mjs:1737`）置 `pf.phase='loading'` 并 `render()` → 文档步面板走 loading 分支（`scripts/web/build.js:2450`）：主体只有「正在加载发布流程数据…」，但顶部操作条 `stepsBarHtml`（`build.js:2432-2440`）**恒渲染**，其中 `translateBtnHtml(pf)`（`build.js:2943`）在数据未就绪时输出「④ AI 翻译」按钮。
2. i18n 管线是异步的：静态文本与切语言走同步整树翻译（`f_paintLang` → `f_translateTree`，`scripts/web/i18n.js:3690`），动态渲染由 MutationObserver 接住，但重翻经 `setTimeout(0)` 调度（`f_scheduleTranslate`，`i18n.js:3702-3711`）。「④ AI 翻译」有词典词条（`i18n.js:2179`）——loading 态渲染后一拍，按钮即被翻成英文。
3. 于是 SC-07 的绿锚点（原写法 `expect([data-pf-translate]).toHaveText(无中文正则)`，测试文件原 259 行）在 **loading 态就会通过**，并没有证明 pf 数据已就绪。
4. 随后 `/api/build/publish-plan` 返回 → `pf.phase='ready'` → 再次 `render()` 整树重建：门禁行等节点以中文模板出现，MutationObserver 又排一拍 `setTimeout(0)` 重翻——「重建」与「重翻落地」之间存在一个**中文窗口**。
5. 用例紧接着 `f_assertNoCjk(.bld-docs-gate)`（测试文件 109-112 行）：一次性 `textContent` 读取 + 静态 `assert.doesNotMatch`，落在窗口内就读到中文 → `ERR_ASSERTION`，实际值与失败日志逐字一致。
6. 为什么并行才偶发、单跑不犯：并行时同族三文件各自 spawn `atb serve` + 真实浏览器，CPU 争用推迟事件循环与重翻定时器，窗口变宽，一次性读取（CDP 往返）更容易插进窗口；单跑通常重翻先落地。同文件其他 9 例不犯的原因（反查确认）：它们的锚点都在 ready 态才渲染的节点上（SC-06/SC-08 的 loading 面板没有按钮；SC-09 锚 `p.muted.small`；SC-01/02/03/04/05 的后续渲染发生在切语言之前或由 expect 自动等待断言兜住）——只有 SC-07 同时满足「锚点 loading 态可过 + 锚点后紧跟一次性读取」。

**确定性演示证据**（分析轮实测，脚本留 `/tmp/bug-20261216-002-demo/`，过程证据不入库）：按真实装配走完 SC-07 前置到基线绿（门禁行已译），`page.clock.pauseAt` 冻结定时器后点「刷新」触发同路径整树重建——门禁行一次性读取返回整行中文，与 run-20261216-1083 失败日志的 `actual` 值**逐字一致**；同一时刻「④ AI 翻译」按钮文本也回到中文「④ AI 翻译」，证明原锚点的「已翻译」结论不跨重渲染。产品在窗口结束后仍会把界面翻成英文（异步重翻最终落地），所以这是用例时序问题而非产品缺陷。

上下文调用链反查（步骤四的三选一）：同仓库其余英文模式 i18n 用例（如 `scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs`）抽查均为 expect 自动等待断言形态、锚点后无一次性中文扫描暴露面，无需同款修订；未逐文件全量排查的范围说明记入 test-cases.md「未覆盖范围」。

## 方案

只修订测试文件 `scripts/tests/ui/build/build-i18n-bug-20261208-001.test.mjs` 的 SC-07（分析轮直接修订，验证见 test-cases.md）：

- 锚点（预期 1）从「④ AI 翻译」按钮改为**提交门禁缺口行 `.bld-docs-gate` 自身**的自动等待断言 `expect(...).toHaveText(f_NO_CJK)`。该节点只在 ready 态渲染，锚点通过即「本渲染已就绪且整树重翻已落地」（翻译管线单趟同步整树翻译，任一 ready 节点已译即整树已译），其后预期 2～6 的一次性读取不再竞态。
- 预期 2～6 五项断言与原诊断消息逐字保留；文件头修订注释按该文件既有的轮次登记格式写明本轮修订依据（为什么改、窗口机理、语义等价），无 skip、无断言删减。
- 被否决的备选：产品侧消除窗口（渲染后同步翻译整个面板）——i18n 批量异步翻译是既有性能设计，为用例稳定性改产品行为不成比例，且 `atb:overlay-open` 先例只针对弹层单点同步，不宜扩大；测试侧加真实睡眠等窗口——违反 `atb/no-fixed-sleep-in-test` 与等待设计原则。均不采用。
- 开源选型（REQ-20260909-015 三选一）：不引入——本单是测试断言形式修订，Playwright expect 自动等待（既有依赖 @playwright/test）已覆盖所需能力，无新增第三方依赖，不建 licenses.md。

## 风险与边界

- **不改变产品行为**：`scripts/web/`、`scripts/lib/`、i18n 词典零改动；英文模式界面最终呈现与修订前一致（已由单跑与并行全绿验证）。
- **回归防线**：若未来把锚点改回 loading 态节点、或在锚点后新增一次性读取而不选 ready 态锚点，竞态会回归。SC-07 的锚点注释已写明机理；同族复核（单跑循环 + 并行）是发现此类问题的既有口径。
- **红灯申报口径**：本单无「新行为红灯用例」可登记——交付物是修订既有用例使其确定性通过（修订后必须为绿），红灯证据是登记轮的生产失败日志（run-20261216-1083/parallel-run.log）与本轮的机理演示；按 v2 以 `--no-red-tests` 申报，reason 与依据见 test-cases.md。
- 本轮未逐文件排查全仓库其他英文模式用例的锚点形态（抽查未见同款暴露面），如需全面体检建议另行登记，不在本单扩大。

## 开发轮实施记录（2026-12-16，owner dev-main）

修订本身已由分析轮在工作区分支完成（停放提交 `8d10ada0`，随后合入最新 dev，提交 `51ad693a`），开发轮独立复核后确认照此上报：

- **改动范围**：`git diff dev...HEAD --numstat` 仅 `scripts/tests/ui/build/build-i18n-bug-20261208-001.test.mjs`（+15/-2），与 test-cases.md 执行记录一致；SC-07 六项断言对象全部保留，预期 2～6 逐字未动，无 skip/todo/only。
- **静态检查**：`npm run lint`（`eslint . --max-warnings 0`）退出码 0、0 错误 0 警告。
- **单跑循环**：`node --test scripts/tests/ui/build/build-i18n-bug-20261208-001.test.mjs` 连跑 10 轮，每轮 10/10 通过、0 失败（日志 `runtime/dispatch/runs/run-20261216-1105/dev-single-loop.log`）。
- **同族并行**：三文件并行连跑 8 轮，每轮 21/21 通过、0 失败，SC-07 每轮均为 ok（日志 `runtime/dispatch/runs/run-20261216-1105/dev-parallel-loop.log`）。
- **无新增用例**：本单交付物是修订既有用例（登记与影响清单见 test-cases.md），开发轮零新增用例、零业务源码改动，不涉及用例登记增量。
- **引入来源**：已核验 `atb show BUG-20261208-001`（状态 done），来源写入 README 头部与上方「引入来源（源单）」节。
