# 设计 — BUG-20261204-008 待人工确认分析弹窗的按钮布局需要优化，按钮文字可以适当小一点

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261203-004（该单给分析确认面板新增「加载答案」按钮后，尾区一行达到六个通用尺寸按钮，合计约 556px，超出面板内容区净宽约 528px，一行放不下引发按钮内文字折行；此前五个按钮约 466px 尚可容纳，问题随该单上线显现。单号已经 `atb list`/数据目录核验真实存在。相关沿革：面板与按钮区自 REQ-20260914-001 建立，「复制问题与背景」按钮由 REQ-20261128-002 加入——两者是按钮数量递增的背景，非溢出触发点）

## 根因分析

三个因素叠加，缺一不炸：

1. **按钮数量涨到六个**：分析确认尾区按钮是分批加上来的（关闭 / 保持挂起 / 保存草稿 / 确认并继续 → +复制问题与背景 → +加载答案），没有随按钮数量重新审视布局。
2. **按钮用了通用尺寸**：`.btn` 按站点通用规格渲染（字号 13px、内距 7px 14px），六按钮加 10px 间距合计约 556px，超过面板内容区净宽（`min(560px, 92vw)` 减左右内距约 528px）。
3. **容器不许换行、按钮文字没锁单行**：`.modal-foot` 是 `display: flex; justify-content: flex-end; gap: 10px`，没有 `flex-wrap`；`.btn` 也没有 `white-space: nowrap`。空间不足时 flex 把每颗按钮压缩到内容宽以下，中文按字断行、英文按词断行，文字在按钮内折成两行以上（实测中文六按钮全部 2 行，英文「Copy questions and background」4 行）。

行为语义无任何问题（点击、禁用、悬停说明、i18n 文案均正常，既有用例已守护）——这是纯布局/字号缺陷。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

纯 CSS 布局修正，**无合适开源库**（站点内部样式约定问题，引入第三方 CSS 框架成本远高于自研三行规则），不创建 licenses.md。要点：

1. **按钮区允许整颗换行**：给分析确认尾区按钮区（`#confirmFormFoot .modal-foot`，如按实现顺手统一到开发形态与错误态按钮行则同口径）加 `flex-wrap: wrap`——一行放不下时整颗按钮落到下一行，行距沿用既有节奏。
2. **按钮文字锁单行**：该作用域内 `.btn` 加 `white-space: nowrap`，从根上杜绝按钮内折行（断言口径：文字行盒数恒为 1）。
3. **字号适当变小**：按钮区按钮改用站点既有小号规范 `.btn.small`（字号 12px、内距 4px 10px）或等效尺寸——验收标准是计算字号严格小于通用 `.btn` 的 13px 基线；主按钮「确认并继续」保持 primary 实心强调不变。优先复用 `.btn.small`，不新造尺寸体系。
4. **文案零改动**：不新增、不修改任何按钮文案，中英文 i18n 键不动，不触发 i18n 同步义务；六按钮的顺序、id、点击行为、禁用态全部保持既有。

## 风险与边界

- **共用样式波及面**：`.modal-foot` 同时用于开发确认形态（五个按钮）与面板错误态按钮行。若改动落在全局 `.modal-foot`，两个形态同批受益也同批受检——开发确认用例（confirms.test.mjs SC-CONFIRM-07/08/13 等）与错误态用例守护行为不回退；若只在分析形态作用域改，则范围更窄。实现自选，验收只约束分析形态（README EXPECT-01～03）。
- **禁用态视觉**：`.btn.small` 的 `font-weight: 400` 会让主按钮字重变细；若主按钮沿用 `.btn.small primary` 组合，注意 primary 的强调感仍需成立（可按需保留 600 字重）。禁用态半透明规则 `.btn:disabled` 不受影响。
- **窄窗口极端宽度**：320px 以下视口面板已是全屏单列，按钮换行行数会增多；EXPECT-02 以 480px 为验收宽度，更窄不单设门槛，但不得出现文字折行或裁切。
- **演示与用例**：条目 ui-demo.html 为静态对照演示（缺陷/修复、宽窄、中英切换），不代替真实页面测量；三条红灯用例经 lite 装配真实页面测量行盒数、溢出与计算字号，修复后应全部转绿。

## 实施记录（2026-12-05，zcode-loop-w8）

按分析方案落地，改动两个文件：

1. **`scripts/web/app.js`（renderConfirmForm）**：分析形态尾区六按钮（复制问题与背景 / 加载答案 / 关闭 / 保持挂起 / 保存草稿 / 确认并继续）复用站点既有小号规范，`class="btn"` 改 `class="btn small"`、主按钮 `btn primary` 改 `btn small primary`；开发确认形态（关闭 / 解除挂起 / 保持挂起 / 重新核验 / 确认并继续）同壳 `#confirmFormFoot` 同批统一（README「范围外」，不设验收约束）。文案、顺序、id、点击行为、禁用态零改动。
2. **`scripts/web/style.css`（REQ-20260914-001 确认区节）**：新增三条作用域限定在 `#confirmFormFoot .modal-foot` 的规则——按钮区 `flex-wrap: wrap`（宽度不足时整颗按钮换行，行距沿用既有 gap 10px 节奏）、按钮 `white-space: nowrap`（文字锁单行，杜绝按钮内折行）、主按钮 `font-weight: 600`（抵消 `.btn.small` 的 400 字重，按设计预案维持 primary 实心强调）。字号（12px）与内距（4px 10px）直接来自既有 `.btn.small`，未新造尺寸体系；错误态按钮行（#confirmPanelError）与其他弹窗 `.modal-foot` 不在改动范围。

无新增用例（三条红灯用例为分析轮登记，转绿即可）；未引入开源库（纯内部样式修正，不创建 licenses.md）。

**验证结果**（均在认领工作区执行）：

- 红灯确认：`node --test scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs` 修复前 3 例全红（ERR_ASSERTION，按钮内文字 2～4 行，与分析记录一致）。
- 修复后同命令 3 例全绿（tests 3 / pass 3 / fail 0，退出码 0）。
- 关联既有用例同批转绿：`confirms.test.mjs` 31/31 通过（按钮行为语义不回退）、`confirm-answer-file-req-20261203-004.test.mjs` 8/8 通过（复制与加载答案按钮行为不回退）。
- lint：`npm run lint`（`eslint . --max-warnings 0`）退出码 0，0 错误 0 警告。

## 新增明细

（无——实施中未发现不属本单的稳定失败。）

## 实施记录（2026-12-06，zcode-loop-1206i，第二轮开发）

本轮背景：AI 测试补充用例 SC-06、SC-08 红灯，条目退回开发。逐项排查后确认：两条红灯**不是布局缺陷，而是新增用例与本单第一轮之前就已合入的既有已确认用例互相矛盾**，改实现只能满足其中一边，无法同时全绿。

### 冲突一：SC-08（已确认态主按钮「已确认续跑」且禁用）对 SC-CONFIRM-34（确认成功后按钮保持可用）

- SC-CONFIRM-34（`scripts/tests/ui/tasks/confirms.test.mjs`，REQ-20261102-001 起）在确认成功后明确断言 `#confirmContinueBtn` **toBeEnabled**（「成功结论不被迟到的超时计时器改写，按钮保持可用」）。现行实现确认成功后在收尾里把主按钮恢复成点击前的「确认并继续」并重新启用，正是该用例确认过的行为。
- 同工作区 A/B 实测（只换 `scripts/web/actions/confirms.mjs` 一处）：
  - 基线（保留复位行为）：SC-CONFIRM-34 通过；
  - 试验修复（确认成功后不再复位按钮，保留重绘的已确认禁用态）：SC-08 转绿，但 SC-CONFIRM-34 立即红灯；且该用例中止后未执行 `page.clock.resume()`，共享浏览器上下文（`scripts/tests/lib/lite-board.mjs` 注释「沿用共享上下文」）的假时钟停摆，把 SC-CONFIRM-13、SC-CONFIRM-14 连锁拖红——属连带污染，非独立失败。
  - 试验修复已整体回退，回退后 `confirms.test.mjs` 31/31 全绿，证实 13/14 红灯只在 34 先红时出现。
- 结论：确认成功后主按钮禁不禁用，新旧用例各执一词，实现无法两边同时满足。

### 冲突二：SC-06（必答未答时主按钮禁用）对 SC-CONFIRM-04 / SC-CONFIRM-20（真实点击断言拦截提示）

- SC-CONFIRM-04 必答未答时**真实点击**主按钮，断言出现「必答/未答」拦截提示且零请求——Playwright 不能点击禁用按钮，一旦实现成禁用态该用例必然超时红灯；SC-CONFIRM-20、SC-07 同口径（可点 + 点击拦截、可确认态六按钮全部可点）。实现自 REQ-20261025-001 起一直是「可点 + 点击拦截」，SC-06 按 README EXPECT-01 括注「必答未答时『确认并继续』禁用」书写，与既有行为用例互斥。

### 本轮处理与验证

- 试验修复已回退，工作区恢复为第一轮合入后的 dev 基线（`git status` 干净，无残留改动）。本轮零源码改动。
- 验证结果（均在认领工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-008` 执行）：
  - `node --test scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs`：SC-01～03 全绿（第一轮布局修复无回退）。
  - `node --test scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs`：4 绿（SC-04/05/07/09）、2 红（SC-06/08，红灯原因为上述用例冲突，非可实现缺陷）。
  - `node --test scripts/tests/ui/tasks/confirms.test.mjs`：31/31 绿；`node --test scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs`：8/8 绿。
  - `npm run lint`（`eslint . --max-warnings 0`）退出码 0，0 错误 0 警告。

### 移交分析

按 REQ-20261125-005 交回分析（receipt returned）：SC-06 / SC-08 两条补充用例按 README 字面书写，与既有已确认行为用例互斥。分析需二选一 reconcil：要么修订这两条用例与 README 的两处措辞（EXPECT-01 括注、界面设计「状态覆盖」对已确认态的描述），对齐既有确认行为（必答未答可点 + 点击拦截；确认成功后按钮保持可用）；要么经人工决策确认交互本身应改为「禁用 / 已确认态禁用」，再修订 SC-CONFIRM-04、SC-CONFIRM-34 的相应断言后由开发实施。开发无权修改任何已确认用例，故原样交回。

## 用例互斥调和记录（2026-12-06，交回分析轮 refine-bug008，run-20261206-161608-b36d）

### 交回原因（开发侧已查明，直接采信）

开发第一轮布局修复后，AI 测试（QA）补充的 6 例中 SC-06 / SC-08 与既有已确认用例**逻辑互斥**（A/B 实测坐实是用例层互斥，不是实现缺陷——改一边另一边即红）：

- SC-06（新增）要求「必答未答时主按钮禁用」↔ 既有已确认用例 SC-CONFIRM-04 / SC-CONFIRM-20 要求「真实点击主按钮后断言拦截提示」——按钮禁用后无法真实点击，两条不可能同时通过。
- SC-08（新增）要求「确认成功后按钮禁用、文字变『已确认续跑』」↔ 既有已确认用例 SC-CONFIRM-34 明确断言「确认成功后按钮保持可用（`toBeEnabled`）」——同样互斥。

### 调和方向与依据（两个方向并用，分别对应两处互斥）

本单规格意图是**只优化按钮区布局与字号，不改变既有确认 / 拦截行为**（用户报告只提布局与字号；README 问题现象明确「六个按钮的点击行为、文案语义均正常（既有用例已守护）」；EXPECT-01 明确「点击行为不变」）。既有已确认用例代表已确认行为，因此修订只发生在本单 QA 轮新增的用例上，按既有行为统一口径：

1. **方向①（SC-06）**：必答未答时主按钮**不禁用**、保持可点，点击后由前端拦截提示、确认操作不生效——保住 SC-CONFIRM-04 / SC-CONFIRM-20 的真实点击断言。渲染层事实核对：分析形态主按钮的禁用条件是 `actionDisabled = busy || resolved`（`scripts/web/actions/app.mjs` confirmationControls），必答未答从不触发禁用；拦截由 `confirmContinueAction` 的必答校验就地提示实现。顺带实测核实：悬停说明「六按钮 title 均非空」也是误写——「关闭」按钮既有实现就没有 title，断言修正为五个动作按钮。
2. **方向②（SC-08）**：确认成功后的面板内即时状态按 SC-CONFIRM-34 现状为准——主按钮**保持可用**、文字维持「确认并继续」（确认流程收尾 `endConfirmContinue` 恢复点击前文字与可用态）。原文「已确认续跑」文字与动作按钮禁用只出现在**重新打开**已确认记录时的重开渲染（resolved 分支），属既有行为、本单不改也不断言。

不需要人工拍板：两个「禁用」表述都不是用户要求，是上一轮分析文字对既有行为的误写；调和后用例与既有已确认用例同口径，无覆盖删减、无既有断言放宽（SC-06 的拦截断言比原文更具体：提示可见 + 记录保持待确认 + 零确认请求）。

### 修订内容

- `scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs`：修订 SC-06 / SC-08 断言体与用例标题（code-ref-js 引用块沿用领取时登记、方法名不变，属领取时已有登记；本轮无新登记红灯用例——布局修复已在停放工作区、行为按既有保持，无剩余待实现行为）。
- `test-cases.md`：统计与用例影响表、SC-06 / SC-08 小节按调和后口径重写，实跑结果如实更新。
- `README.md`：EXPECT-01「点击行为不变」、EXPECT-02「既有行为不变」、界面设计「状态覆盖」三处规格文字按既有行为修正。
- `ui-demo.html`：默认态「确认并继续」禁用示意改为「可点 + 点击拦截提示」，与真实页面一致。

### 调和后验证（停放工作区实跑，HEAD d77802af 已含第一轮修复提交 66a8154）

- `confirm-foot-layout-bug-20261204-008.test.mjs`：SC-01～03 全绿（3/3）。
- `confirm-foot-layout-branch-bug-20261204-008.test.mjs`：SC-04～09 全绿（6/6，含修订后的 SC-06 / SC-08）。
- `confirms.test.mjs`：31/31 绿（既有确认行为无回退）；`confirm-answer-file-req-20261203-004.test.mjs`：8/8 绿。
- 修订文件 ESLint 0 错误 0 警告。零源码改动（本轮只动条目文档与本单测试文件）。

## 实施记录（2026-12-06，zcode-loop-1206m，复工轮）

背景：分析轮调和完成后条目转已计划，本轮复工复用停放工作区实施剩余缺口。

- **现场核对与同步冲突解决**：复工认领时系统把 dev 同步进停放工作区，与本单条目文档产生两处内容冲突（design.md、test-cases.md——dev 侧带第二轮开发的实施记录，工作区分支带分析轮调和后的文档）。已解决：design.md 按时间顺序保留两轮记录（「实施记录（2026-12-06，第二轮开发）」在前、「用例互斥调和记录」在后）；test-cases.md 以调和版为准（dev 侧旧红灯记录已被调和版取代，历史证据由 design.md 两轮记录承载）。分析轮修订后的测试文件（`confirm-foot-layout-branch-bug-20261204-008.test.mjs` 的 SC-06 / SC-08 新口径断言）原样留在停放工作区，核对无误、原样复用。同步合并（`Merge branch 'dev' into atb/BUG-20261204-008`）已干净收场，dev 侧非冲突改动（app.js 的 BUG-20261204-009 上下文菜单修复、test-store、items 等）原样并入。
- **实现核对（零源码改动）**：第一轮布局修复已在新基线里（`scripts/web/style.css` `#confirmFormFoot` 三条规则——flex-wrap / nowrap / 主按钮 600 字重、`scripts/web/app.js` 六按钮 `btn small`）；必答未答主按钮不禁用（`scripts/web/actions/app.mjs` confirmationControls 的 `actionDisabled = busy || resolved`）、点击由必答校验就地拦截提示、确认成功后 `f_endConfirmContinue` 恢复「确认并继续」文字与可用态——实现与调和后用例口径完全一致，本轮无需再改源码。
- **验证结果**（合并 dev 后基线实跑，均在认领工作区执行）：`confirm-foot-layout-bug-20261204-008.test.mjs` 3/3、`confirm-foot-layout-branch-bug-20261204-008.test.mjs` 6/6（含调和后的 SC-06 / SC-08）、`confirms.test.mjs` 31/31、`confirm-answer-file-req-20261203-004.test.mjs` 8/8，全绿；`npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告。无新增用例（无新登记）、未引入开源库。
