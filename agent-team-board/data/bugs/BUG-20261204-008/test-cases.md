# 测试用例 — BUG-20261204-008 待确认分析弹窗按钮区布局与字号

## 用例统计

- **总用例数**：9 = 分析轮登记的 3 例（SC-01～03，第一轮分析登记的新行为红灯用例，随开发修复已转绿）+ AI 测试（QA）补充的 6 例（SC-04～09，只新增、不改原 3 例）。2026-12-06 交回分析调和：SC-06 / SC-08 原把「必答未答时主按钮禁用」「确认成功后按钮禁用并显示『已确认续跑』」写进断言，与既有已确认用例**逻辑互斥**（依据见下方「用例影响」），已按既有行为修订；修订后 9 例在停放工作区实跑**全部绿灯**（见「实际运行命令与结果」）。
- **分组**（按预期行为）：
  - EXPECT-01 桌面宽度下按钮区规整：文字单行、字号小于通用基线（正常流程）→ SC-01，1 例。
  - EXPECT-02 窄窗口下同样成立，宽度不足时整颗按钮换行（边界流程）→ SC-02，1 例。
  - EXPECT-03 英文界面下同样成立（相关行为，中英文同步）→ SC-03，1 例。
  - 【QA 补充】EXPECT-01 桌面宽度不变量在三种状态下逐项核对（默认态含未答点击拦截 / 可确认态 / 确认成功后）→ SC-06、SC-07、SC-08，3 例。
  - 【QA 补充】EXPECT-02 与 EXPECT-03 交叉、极窄视口边界 → SC-04、SC-05，2 例。
  - 【QA 补充】EXPECT-03 重复操作（语言来回切换、反复开关面板）→ SC-09，1 例。
- **测试文件与方法**：SC-01～03 在 `scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs`；QA 补充的 SC-04～09 在本单专属文件 `scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs`（独立文件，避免与其他条目同时追加同一文件造成合并冲突），均为具名测试回调（见具体用例内的 code-ref-js 引用）。
- **用例影响**（2026-12-06 交回分析调和轮，只修订本单自己的 QA 用例，不动既有已确认用例）：

  | 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
  | --- | --- | --- | --- | --- | --- |
  | SC-06 默认态下六按钮可点等高、未答点击被拦截、主按钮保持实心强调 | `scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs`（方法沿用领取时登记的 `testAnalysisFootButtonsHeightDisabledAndPrimaryEmphasis`） | EXPECT-01「点击行为不变」的既有事实是：必答未答时主按钮**可点**，点击后前端拦截提示、确认不生效（SC-CONFIRM-04 / SC-CONFIRM-20 已确认守护）；原文案「必答未答时『确认并继续』禁用」是分析轮对既有行为的误写 | 断言从「只有主按钮禁用」改为「六按钮全部可点 + 真实点击主按钮后出现必答拦截提示、记录保持待确认、不发确认请求」；悬停说明断言修正为「五个动作按钮有 title」——「关闭」按钮既有实现即无 title（实测核实）；布局与字号断言不变 | **修改**（调和互斥，方向①：保住既有真实点击拦截断言，不放松任何既有断言） | `node --test scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs` |
  | SC-08 确认成功后按钮保持可用且按钮区布局不变 | 同上文件（方法沿用领取时登记的 `testAnalysisFootButtonsStayTidyWhenConfirmed`） | EXPECT-01 / 界面设计「状态覆盖」的既有事实是：确认成功后面板内主按钮**保持可用**、文字维持「确认并继续」（SC-CONFIRM-34 已确认断言 `toBeEnabled`）；原文案「已确认态（按钮文字『已确认续跑』、不可再点）」是分析轮对既有行为的误写——「已确认续跑」文字与动作禁用只出现在**重新打开**已确认记录时的重开渲染，不在确认成功的面板内即时状态 | 断言从「文字变『已确认续跑』且不可再点」改为「按钮保持可用、文字维持『确认并继续』、六按钮全部可点」；布局与字号断言不变 | **修改**（调和互斥，方向②：确认成功后状态按 SC-CONFIRM-34 现状为准，布局优化不改变该行为） | 同上 |

  - 调和依据：本单规格意图是「只优化按钮区布局与字号，不改变既有确认 / 拦截行为」（README 问题现象「六个按钮的点击行为、文案语义均正常」、EXPECT-01「点击行为不变」）；开发侧 A/B 实测坐实互斥出在**用例层**（改一边另一边即红），不是实现缺陷；既有已确认用例代表已确认行为，修订只发生在本单 QA 轮新增的用例上，未删减覆盖范围、未放宽既有断言（SC-06 的拦截断言比原文更具体：提示可见 + 记录保持待确认 + 零请求）。无需人工拍板——两个「禁用」表述都不是用户要求（用户报告只提布局与字号），只是分析文字与既有实现不符。
  - 其余用例**不受影响**：`scripts/tests/ui/tasks/confirms.test.mjs`（SC-CONFIRM-01～28/32～34）守护六按钮行为语义（保持挂起 / 保存草稿 / 确认并继续 / 关闭 / busy 态 / 归属拦截等），调和后与本单口径一致，**不修订**；`confirm-answer-file-req-20261203-004.test.mjs`（8 例）守护「复制问题与背景」「加载答案」行为，本单不改文案，**不修订**；`confirm-cancel-entry-bug-20261128-006.test.mjs`、`confirm-closeout-reason-bug-20261128-005.test.mjs` 等只涉及开发确认形态与解除挂起，无影响。
- **测试入口与装配（ui/ 分区）**：文件在 `scripts/tests/ui/tasks/`；入口链 `i_openConfirmation`（`scripts/tests/lib/confirms-util.mjs`）→ `i_openBoard`（`scripts/tests/lib/lite-board.mjs`，litenvi lite 装配：spawn `scripts/atb.mjs serve` 子命令 + lite-browser 真实浏览器）→ 导航业务首页 `/`（看板首页）→ 点「任务」页签 → 点确认挂起卡片 → 面板 `#confirmForm` 可见。种子数据 `i_seedAnalysisConfirm`（`scripts/tests/lib/confirm-data.mjs`，内存卷播种一条分析挂起，两个问题、Q1 必答未答）。未调用其他 helper 链。
- **环境边界说明**：页面为真实浏览器渲染，布局与字号均为页面实测（Range 行盒数、scrollWidth/clientWidth、getComputedStyle 字号），与站点通用 `.btn` 基线（顶栏语言按钮 `#btnLang` 实测字号）同页对比；不检查源码字符串、不 Mock 业务函数、无故障注入。
- **实际运行命令与结果**（2026-12-06 调和轮实跑，分析工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-008`，工作区含第一轮布局修复——停放保留现场，HEAD d77802af 已含修复提交 66a8154）：
  - `node --test scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs` → SC-01～03 **3/3 绿**（第一轮登记的红灯用例已随修复转绿；2026-12-04 修复前实跑为 3 红，红灯消息：六按钮文字全部折成 2～4 行）。
  - `node --test scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs` → SC-04～09 **6/6 绿**（含调和修订后的 SC-06、SC-08）。
  - `node --test scripts/tests/ui/tasks/confirms.test.mjs` → 既有确认行为 **31/31 绿**（SC-CONFIRM-04/20 未答点击拦截、SC-CONFIRM-34 确认成功后按钮可用等无回退）。
  - `node --test scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs` → **8/8 绿**。
- **lint**：`npx eslint scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs --max-warnings 0` 0 错误 0 警告（2026-12-06 实跑）；`npm run lint`（`eslint . --max-warnings 0`）第一轮 0 错误 0 警告（2026-12-04 实跑）。
- **复工轮复跑（2026-12-06，zcode-loop-1206m）**：复工认领时系统把 dev 同步进停放工作区，本单 design.md / test-cases.md 两处文档与 dev 侧（第二轮开发的实施记录）发生内容冲突，已按「保留两轮记录、以调和版为准」解决（design.md 按时间顺序先第二轮开发记录、后调和记录；test-cases.md 沿用调和版，dev 侧旧红灯记录已被调和版取代、历史证据由 design.md 两轮记录承载）；复用分析轮修订后的测试文件、零源码改动。合并 dev 后基线复跑本单全部关联用例，结果与调和轮一致——SC-01～03 **3/3**、SC-04～09 **6/6**（含调和后的 SC-06 / SC-08）、`confirms.test.mjs` **31/31**、`confirm-answer-file-req-20261203-004.test.mjs` **8/8**，全绿；`npm run lint` 0 错误 0 警告。
- **未覆盖范围**：开发确认形态（提交补交面板）与面板错误态按钮行不设验收约束（README 界面设计「范围外」已注明）；480px 以下更窄视口为同一规则的自然覆盖（SC-05 已补 320px）；「重新打开已确认记录」的重开渲染态（按钮文字「已确认续跑」、动作按钮禁用）属既有 resolved 渲染分支，本单只调布局与字号、不改其行为，未单独立例；按钮点击行为与 busy 在途禁用由既有用例（SC-CONFIRM-04/14/20/34 等）守护，不在本单重复登记。
- **QA 补充用例的装配口径**：与 SC-01～03 相同——经 `i_openConfirmation` 的 lite 装配打开真实页面测量，不 Mock 业务函数、不预置结果、无故障注入（本单是纯布局规则，没有文件 / 网络 / 子进程 / 时钟 / Git 等外部环境异常分支可注入；确认成功态经真实入口「填写必答答复 → 点确认并继续」到达）。

## 具体用例

### EXPECT-01 桌面宽度下按钮区规整：文字单行、字号小于通用基线（正常流程）

#### 正常流程

##### SC-01 桌面宽度（1440px）下六个按钮文字单行、无溢出、字号小于通用基线

- **对应预期行为**：EXPECT-01（按钮齐全语义不变 + 文字单行 + 无横向溢出 + 字号小于基线）。
- **前置数据**：内存卷播种一条分析挂起（REQ-20261008-001 种子，两个问题、Q1 必答未答——主按钮可点，点击时前端拦截，见 SC-06 调和口径）。
- **真实入口操作**：lite 装配打开看板首页 → 「任务」页签 → 点击待确认分析挂起卡片打开侧拉面板 → 测量尾区按钮区（`#confirmFormFoot .modal-foot`）：按钮数与文案顺序、每颗按钮文字行盒数、按钮区与面板内容区溢出、各按钮计算字号并与顶栏通用按钮 `#btnLang` 字号对比。
- **预期**：六按钮齐全且顺序为「复制问题与背景 / 加载答案 / 关闭 / 保持挂起 / 保存草稿 / 确认并继续」、主按钮居末位 primary；每颗按钮文字行盒数为 1；按钮区与面板无横向溢出；按钮字号全部小于通用基线（当前 13px）。修复前实际红灯：六按钮文字全部折成 2 行。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsSingleLineAndSmallerAtDesktop"}
```

#### 状态覆盖（【QA 补充】界面设计「状态覆盖」：默认态 / 可确认态 / 确认成功后适用同一布局规则）

##### SC-06 默认态下六按钮可点等高、未答点击被拦截、主按钮保持实心强调

- **对应预期行为**：EXPECT-01 的「按钮高度一致」「字号适当变小」「主按钮保持 primary 强调」「点击行为不变（必答未答可点、点击时前端拦截）」。
- **前置数据**：同 SC-01 的分析挂起种子（Q1 必答未答）。
- **真实入口操作**：默认桌面宽度打开分析确认面板 → 未作答直接点「确认并继续」→ 断言面板出现必答拦截提示、确认记录保持待确认、未发出确认请求（与既有 SC-CONFIRM-04 / SC-CONFIRM-20 同口径）→ 再测量按钮区：六按钮高度与可点态、五个动作按钮的 title 悬停说明、主按钮与次级按钮的背景色和计算字重、布局与字号不变量。
- **预期**：未答点击后主按钮不禁用——拦截提示可见、操作不生效；六按钮高度差不超过 1px 且全部可点；五个动作按钮 title 非空（「关闭」按钮既有实现即无悬停说明，不在断言范围）；主按钮背景色不同于次级描边按钮、字重不低于 600 且大于次级按钮；基础不变量（单行、无溢出、字号小于基线）同时成立。
- **实际结果**：绿灯（2026-12-06 调和修订后实跑）。修订前原断言要求「必答未答时只有『确认并继续』禁用」，实为红灯——页面既有行为一直是「可点 + 点击后前端拦截提示」（SC-CONFIRM-04 / SC-CONFIRM-20 已确认守护），属用例层互斥，见统计「用例影响」。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsHeightDisabledAndPrimaryEmphasis"}
```

##### SC-07 必答已答的可确认态下按钮区布局不变

- **对应预期行为**：界面设计「状态覆盖」的可确认态（必答已答）；EXPECT-01 全部不变量。
- **前置数据**：同 SC-01 的分析挂起种子。
- **真实入口操作**：打开面板，在 Q1 答复框输入「采用方案 A」，等「确认并继续」可点后测量按钮区。
- **预期**：六个按钮仍齐全、文字单行、无横向溢出、字号小于通用基线、高度一致、id 与文案不变；六个按钮都可点；只输入不点确认时不发确认请求、确认记录仍为待确认。
- **实际结果**：绿灯（2026-12-06）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsStayTidyWhenConfirmEnabled"}
```

##### SC-08 确认成功后按钮保持可用且按钮区布局不变

- **对应预期行为**：界面设计「状态覆盖」的确认成功后即时状态（主按钮保持可用，与既有 SC-CONFIRM-34 同口径）；EXPECT-01 全部不变量。
- **前置数据**：分析挂起种子 + 运行记录去掉批次编号（与既有 SC-CONFIRM-05 相同口径，使续跑提示词可生成）。
- **真实入口操作**：打开面板，填写 Q1 答复后点「确认并继续」，等确认记录变为已确认续跑、面板内容区重绘出已确认结论，断言主按钮状态后测量按钮区。
- **预期**：确认成功后主按钮**保持可用**、文字维持「确认并继续」（「已确认续跑」文字与动作按钮禁用只出现在重新打开已确认记录时的重开渲染，不在确认成功的面板内即时状态）；六个按钮文字单行、无横向溢出、字号小于通用基线、高度一致、全部可点、id 与文案不变（续跑卡出现不影响尾区按钮区）。
- **实际结果**：绿灯（2026-12-06 调和修订后实跑）。修订前原断言要求「确认成功后主按钮变『已确认续跑』且不可再点」，实为红灯——确认成功后面板内主按钮保持可用是既有已确认行为（SC-CONFIRM-34 断言按钮可用），属用例层互斥，见统计「用例影响」。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsStayTidyWhenConfirmed"}
```

### EXPECT-02 窄窗口下同样成立，宽度不足时整颗按钮换行（边界流程）

#### 正常流程

##### SC-02 窄窗口（480px，面板 100vw）下按钮文字仍单行且无横向溢出

- **对应预期行为**：EXPECT-02（窄窗口下同样的不变量 + 允许整颗换行、禁止按钮内折行）。
- **前置数据**：同 SC-01 的分析挂起种子（本用例独立装配，视口设为 480×900）。
- **真实入口操作**：480px 视口打开看板 → 任务页 → 打开分析确认面板 → 同 SC-01 口径测量按钮区。
- **预期**：与 SC-01 相同的不变量全部成立（文字单行、无溢出、字号小于基线）；按钮区允许整颗按钮换行成多行，但不得出现按钮内文字折行或裁切。修复前实际红灯：六按钮文字在 460px 内容区里全部折成 2 行。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsSingleLineAndSmallerAtNarrowViewport"}
```

#### 边界流程（【QA 补充】交叉与极窄）

##### SC-04 英文界面 + 480px 窄窗口下按钮文字单行且整颗换行排布整齐

- **对应预期行为**：EXPECT-02（整颗换行、行内对齐整齐）与 EXPECT-03（英文文案更长）同时成立。
- **前置数据**：同 SC-01 的分析挂起种子（视口 480×900）。
- **真实入口操作**：窄窗口打开面板 → 关闭 → 顶栏切英文 → 重新打开，测量按钮区并按行检查排布。
- **预期**：英文六按钮文字单行、无横向溢出、字号小于通用基线、id 与中文一致；一行放不下时换行成不少于 2 行，每行按钮不重叠、行内等高、行末按钮贴齐按钮区右缘（右对齐形态）。
- **实际结果**：绿灯（2026-12-06）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsWrapTidilyInEnglishNarrowViewport"}
```

##### SC-05 极窄视口（320px）英文界面下按钮文字仍单行且无裁切

- **对应预期行为**：EXPECT-02 的边界延伸（design.md「窄窗口极端宽度：320px 以下不设门槛，但不得出现文字折行或裁切」）。
- **前置数据**：同 SC-01 的分析挂起种子（视口 320×700）。
- **真实入口操作**：320px 视口打开面板 → 切英文 → 重新打开，测量按钮区。
- **预期**：行数不限；每个按钮文字单行、最宽按钮不宽于按钮区（不被裁切）、按钮区与面板无横向溢出、字号小于通用基线；每行按钮不重叠、行末贴齐右缘。
- **实际结果**：绿灯（2026-12-06）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsSingleLineAtExtremeNarrowViewport"}
```

### EXPECT-03 英文界面下同样成立（相关行为，中英文同步）

#### 正常流程

##### SC-03 英文界面（1440px）下按钮文字仍单行、字号小于通用基线、文案顺序对应既有键

- **对应预期行为**：EXPECT-03（英文文案更长时同样满足 EXPECT-01 全部不变量，文案不改）。
- **前置数据**：同 SC-01 的分析挂起种子。
- **真实入口操作**：打开分析确认面板 → 关闭 → 顶栏「EN」切英文（等 `<html lang="en">` 落定）→ 重新打开面板 → 按**英文文案**断言六按钮齐全与顺序（「Copy questions and background / Load answers / Close / Keep suspended / Save draft / Confirm & continue」），并同口径测量行盒数、溢出与字号。
- **预期**：英文界面下每颗按钮文字行盒数为 1、无横向溢出、字号小于通用基线；文案与既有 i18n 键一致、id 不随语言变化。修复前实际红灯：「Copy questions and background」折 4 行、「Confirm & continue」折 3 行、「Load answers / Keep suspended / Save draft」各折 2 行。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsSingleLineAndSmallerInEnglish"}
```

#### 重复操作（【QA 补充】语言来回切换与反复开关面板）

##### SC-09 语言来回切换与反复开关面板后按钮区布局不回退不叠加

- **对应预期行为**：EXPECT-03「id 不随语言变化、文案与既有 i18n 键一致」；EXPECT-01 不变量在重复渲染后不回退。
- **前置数据**：同 SC-01 的分析挂起种子。
- **真实入口操作**：桌面宽度打开面板测量 → 关闭后重开测量 → 切英文重开测量 → 切回中文重开测量。
- **预期**：每一步都是六个按钮（重复渲染不叠加）、文字单行、无横向溢出、字号小于通用基线；切回中文后文案恢复中文、id 全程一致；同为中文桌面宽度下，关闭重开与切回中文后的行数、各按钮左缘位置与首次打开完全一致。
- **实际结果**：绿灯（2026-12-06）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsStableAcrossRepeatedLanguageToggles"}
```
