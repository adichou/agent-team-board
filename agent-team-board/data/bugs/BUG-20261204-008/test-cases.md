# 测试用例 — BUG-20261204-008 待确认分析弹窗按钮区布局与字号

## 用例统计

- **总用例数**：9 = 分析轮登记的 3 例（SC-01～03，全部为本单新行为的红灯用例，登记给开发，修复前预期红灯，修复后应全部转绿）+ AI 测试（QA）补充的 6 例（SC-04～09，只新增、不改原 3 例）。QA 6 例 2026-12-06 实跑：4 绿（SC-04 / 05 / 07 / 09）、2 红（SC-06 / 08，红灯是找到的问题，见文末「AI 测试补充结果」）。
- **分组**（按预期行为）：
  - EXPECT-01 桌面宽度下按钮区规整：文字单行、字号小于通用基线（正常流程）→ SC-01，1 例。
  - EXPECT-02 窄窗口下同样成立，宽度不足时整颗按钮换行（边界流程）→ SC-02，1 例。
  - EXPECT-03 英文界面下同样成立（相关行为，中英文同步）→ SC-03，1 例。
  - 【QA 补充】EXPECT-01 桌面宽度不变量在三种状态下逐项核对（默认态细节 / 可确认态 / 已确认态）→ SC-06、SC-07、SC-08，3 例。
  - 【QA 补充】EXPECT-02 与 EXPECT-03 交叉、极窄视口边界 → SC-04、SC-05，2 例。
  - 【QA 补充】EXPECT-03 重复操作（语言来回切换、反复开关面板）→ SC-09，1 例。
- **测试文件与方法**：SC-01～03 在 `scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs`；QA 补充的 SC-04～09 在本单专属文件 `scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs`（独立文件，避免与其他条目同时追加同一文件造成合并冲突），均为具名测试回调（见具体用例内的 code-ref-js 引用）。
- **用例影响**：3 例全部为**新增**；无修改、无删除的既有用例。核查范围与结论：
  - `scripts/tests/ui/tasks/confirms.test.mjs`（SC-CONFIRM-01～28/32～34）守护六按钮的行为语义（保持挂起 / 保存草稿 / 确认并继续 / 关闭 / busy 态 / 归属拦截等），本单 README 的 EXPECT-01 明确「点击行为不变」，这些用例与修复目标兼容，**不受影响、不修订**。
  - `scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs` 守护「复制问题与背景」「加载答案」按钮的行为（含英文文案键 SC-AF-04），本单不改任何文案，**不受影响、不修订**。
  - `scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs`、`confirm-closeout-reason-bug-20261128-005.test.mjs` 等只涉及开发确认形态与解除挂起，不触及分析形态按钮区布局，无影响。
  - 现有测试没有任何针对确认面板按钮区布局或字号的断言，本单落点无重叠。
- **测试入口与装配（ui/ 分区）**：文件在 `scripts/tests/ui/tasks/`；入口链 `i_openConfirmation`（`scripts/tests/lib/confirms-util.mjs`）→ `i_openBoard`（`scripts/tests/lib/lite-board.mjs`，litenvi lite 装配：spawn `scripts/atb.mjs serve` 子命令 + lite-browser 真实浏览器）→ 导航业务首页 `/`（看板首页）→ 点「任务」页签 → 点确认挂起卡片 → 面板 `#confirmForm` 可见。种子数据 `i_seedAnalysisConfirm`（`scripts/tests/lib/confirm-data.mjs`，内存卷播种一条分析挂起，两个问题、Q1 必答未答）。未调用其他 helper 链。
- **环境边界说明**：页面为真实浏览器渲染，布局与字号均为页面实测（Range 行盒数、scrollWidth/clientWidth、getComputedStyle 字号），与站点通用 `.btn` 基线（顶栏语言按钮 `#btnLang` 实测字号）同页对比；不检查源码字符串、不 Mock 业务函数、无故障注入。
- **实际运行命令**：`node --test scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs`（在分析工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-008` 执行）。
- **预期红灯与实际结果**：3 例全部红灯（`ERR_ASSERTION`，2026-12-04 实跑）：
  - SC-01：`1440px 桌面宽度：每个按钮文字都应单行显示，不出现按钮内折行（「复制问题与背景」2 行、「加载答案」2 行、「关闭」2 行、「保持挂起」2 行、「保存草稿」2 行、「确认并继续」2 行）`。
  - SC-02：`480px 窄窗口：每个按钮文字都应单行显示，不出现按钮内折行（六按钮全部 2 行）`。
  - SC-03：`英文界面 1440px：每个按钮文字都应单行显示，不出现按钮内折行（「Copy questions and background」4 行、「Load answers」2 行、「Keep suspended」2 行、「Save draft」2 行、「Confirm & continue」3 行）`。
  - 说明：断言链先判「文字单行」，字号断言（按钮计算字号 < 通用基线 13px）在其后——开发只修折行不改字号时用例仍红，两项都达标才转绿。
- **lint**：`npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告（2026-12-04 实跑）。
- **未覆盖范围**：开发确认形态（提交补交面板）与面板错误态按钮行不设验收约束（README 界面设计「范围外」已注明）；480px 以下更窄视口、已确认态（「已确认续跑」按钮文案）的布局为同一规则的自然覆盖，未单独立例；按钮点击行为与禁用态由既有用例守护，不在本单重复登记。
  - 【QA 补充说明】AI 测试已把「更窄视口（320px）」「已确认态」补成立例（SC-05、SC-08）；按钮点击行为仍由既有用例守护，QA 只测量点击前后的布局事实。开发确认形态与错误态按钮行仍不设验收、未补用例。
- **QA 补充用例的装配口径**：与 SC-01～03 相同——经 `i_openConfirmation` 的 lite 装配打开真实页面测量，不 Mock 业务函数、不预置结果、无故障注入（本单是纯布局规则，没有文件 / 网络 / 子进程 / 时钟 / Git 等外部环境异常分支可注入；已确认态经真实入口「填写必答答复 → 点确认并继续」到达）。
- **AI 测试补充结果（2026-12-06 实跑）**：
  - 命令：`node --test scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs`；`npx eslint scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs --max-warnings 0` 0 错误 0 警告。
  - 绿灯 4 例：SC-04（英文 + 480px 整颗换行、行内不重叠、行末贴齐右缘）、SC-05（320px 英文仍单行无裁切）、SC-07（可确认态布局不变）、SC-09（语言来回切换与反复开关后位置完全一致）。
  - 红灯 2 例（断言红灯，不是超时）：
    - SC-06：必答未答时「确认并继续」实际**没有禁用**（六个按钮都可点），与 README EXPECT-01「禁用态（必答未答时「确认并继续」禁用）」及本文件 SC-01 前置数据的「呈禁用态」不一致；既有用例 SC-CONFIRM-04 也是「可点击、点击后被前端拦截提示」。即页面实现一直是「可点 + 点击拦截」，规格文字写成了「禁用」，待人工确认以哪边为准。
    - SC-08：确认成功、面板已显示「已确认，答案续跑中」后，主按钮文字仍是「确认并继续」且可再点，没有变成「已确认续跑」。原因位置：`scripts/web/app.js` 的 `f_endConfirmContinue`（第 140 行）在确认流程结束时把按钮文字恢复成点击前的「确认并继续」并把禁用态设为 false，覆盖了面板重绘出的已确认态。此问题在本次修复前就存在（该行不属本单改动），已确认态的布局测量本身（单行、无溢出、字号、id）通过。
  - 【开发轮核验（2026-12-06，zcode-loop-1206i）】SC-06 / SC-08 两条红灯与本单之前已合入的既有已确认用例**互相矛盾、不可能同时通过**（完整证据见 design.md「实施记录（2026-12-06，第二轮开发）」）：SC-06 的「必答未答时禁用」与 SC-CONFIRM-04 / SC-CONFIRM-20（真实点击主按钮断言拦截提示，禁用则必超时红灯）互斥；SC-08 的「确认成功后禁用」与 SC-CONFIRM-34 明确断言的「确认成功后按钮保持可用」互斥——同工作区 A/B 实测：基线 SC-CONFIRM-34 绿，试验改成「确认成功后不复位按钮」则 SC-08 转绿但 SC-CONFIRM-34 转红并连带 SC-CONFIRM-13 / 14 假时钟污染红灯。试验改动已回退（工作区恢复基线，confirms 31/31、answer-file 8/8、SC-01～03 全绿、lint 0 错 0 警）。已按 REQ-20261125-005 交回分析调和。

## 具体用例

### EXPECT-01 桌面宽度下按钮区规整：文字单行、字号小于通用基线（正常流程）

#### 正常流程

##### SC-01 桌面宽度（1440px）下六个按钮文字单行、无溢出、字号小于通用基线

- **对应预期行为**：EXPECT-01（按钮齐全语义不变 + 文字单行 + 无横向溢出 + 字号小于基线）。
- **前置数据**：内存卷播种一条分析挂起（REQ-20261008-001 种子，两个问题、Q1 必答未答——「确认并继续」呈禁用态）。
- **真实入口操作**：lite 装配打开看板首页 → 「任务」页签 → 点击待确认分析挂起卡片打开侧拉面板 → 测量尾区按钮区（`#confirmFormFoot .modal-foot`）：按钮数与文案顺序、每颗按钮文字行盒数、按钮区与面板内容区溢出、各按钮计算字号并与顶栏通用按钮 `#btnLang` 字号对比。
- **预期**：六按钮齐全且顺序为「复制问题与背景 / 加载答案 / 关闭 / 保持挂起 / 保存草稿 / 确认并继续」、主按钮居末位 primary；每颗按钮文字行盒数为 1；按钮区与面板无横向溢出；按钮字号全部小于通用基线（当前 13px）。修复前实际红灯：六按钮文字全部折成 2 行。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs", "method": "testAnalysisFootButtonsSingleLineAndSmallerAtDesktop"}
```

#### 状态覆盖（【QA 补充】界面设计「状态覆盖」：默认态 / 可确认态 / 已确认态适用同一布局规则）

##### SC-06 默认态（未作答）下六按钮等高、禁用态与悬停说明保留、主按钮保持实心强调

- **对应预期行为**：EXPECT-01 的「按钮高度一致」「字号适当变小」「主按钮保持 primary 强调」「禁用态与悬停说明保持既有」。
- **前置数据**：同 SC-01 的分析挂起种子（Q1 必答未答）。
- **真实入口操作**：默认桌面宽度打开分析确认面板，测量按钮区：六按钮高度、禁用态、title 悬停说明、主按钮与次级按钮的背景色和计算字重。
- **预期**：六按钮高度差不超过 1px；必答未答时只有「确认并继续」禁用、其余五个可点；六按钮 title 均非空；主按钮背景色不同于次级描边按钮、字重不低于 600 且大于次级按钮；基础不变量同时成立。
- **实际结果**：红灯（2026-12-06）——必答未答时「确认并继续」实际未禁用（页面一直是「可点 + 点击后前端拦截提示」），与 README 文字不一致，待人工确认规格口径。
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

##### SC-08 已确认态（已确认续跑）下按钮区布局与按钮状态不变

- **对应预期行为**：界面设计「状态覆盖」的已确认态（按钮文字「已确认续跑」）；EXPECT-01 全部不变量。
- **前置数据**：分析挂起种子 + 运行记录去掉批次编号（与既有 SC-CONFIRM-05 相同口径，使续跑提示词可生成）。
- **真实入口操作**：打开面板，填写 Q1 答复后点「确认并继续」，等确认记录变为已确认续跑，再测量按钮区。
- **预期**：主按钮文字变为「已确认续跑」、仍居末位 primary、不可再点；六个按钮文字单行、无横向溢出、字号小于通用基线、高度一致、id 不变（续跑卡出现不影响尾区按钮区）。
- **实际结果**：红灯（2026-12-06）——确认成功后面板已显示「已确认，答案续跑中」，但主按钮仍是「确认并继续」且可点；`f_endConfirmContinue`（`scripts/web/app.js` 第 140 行）把按钮文字与禁用态恢复成点击前的样子，覆盖了已确认态。布局测量（单行、无溢出、字号、id、等高）通过。该问题在本单修复前已存在。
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
