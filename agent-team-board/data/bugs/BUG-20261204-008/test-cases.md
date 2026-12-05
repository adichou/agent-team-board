# 测试用例 — BUG-20261204-008 待确认分析弹窗按钮区布局与字号

## 用例统计

- **总用例数**：3，全部为本单新行为的红灯用例（登记给开发，修复前预期红灯，修复后应全部转绿）。
- **分组**（按预期行为）：
  - EXPECT-01 桌面宽度下按钮区规整：文字单行、字号小于通用基线（正常流程）→ SC-01，1 例。
  - EXPECT-02 窄窗口下同样成立，宽度不足时整颗按钮换行（边界流程）→ SC-02，1 例。
  - EXPECT-03 英文界面下同样成立（相关行为，中英文同步）→ SC-03，1 例。
- **测试文件与方法**：均在 `scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs`，三个具名测试回调（见具体用例内的 code-ref-js 引用）。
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
