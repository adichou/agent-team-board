# 测试用例 — BUG-20261126-008 已停放文本过长遮盖单号、挤占按钮

## 用例统计

- **总用例数**：3，全部为本单新行为的红灯用例（登记给开发，修复前预期红灯，修复后应全部转绿）。
- **分组**（按预期行为）：
  - EXPECT-01 原因较长时停放标注不破坏卡片首行布局（正常流程）→ SC-01，1 例。
  - EXPECT-02 宽屏布局最窄档窗口下同样成立（边界流程）→ SC-02，1 例。
  - EXPECT-03 同一渲染路径的「合回失败」标注不复发同类问题（相关行为）→ SC-03，1 例。
- **测试文件与方法**：均在 `scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs`，三个具名测试回调（见具体用例内的 code-ref-js 引用）。
- **用例影响**：3 例全部为**新增**；无修改、无删除的既有用例。核查范围与结论：REQ-20261125-005 的 SC-37（`scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` · `testCardAnnotationsByWorktreeState`）断言短原因「已停放 · 等待口径确认」行内可见与点击标注打开工作区视图——本单 README 的界面设计明确保留短原因展示与点击行为，SC-37 与修复目标兼容，**不受影响、不修订**；该文件其余用例（SC-30～SC-36、SC-38～SC-48）只涉及详情抽屉与运行记录，不触及卡片首行布局，无影响。
- **环境边界说明**：条目停放与合回失败均经真实 CLI 产生（`atb batch create/next/claim` + `atb run receipt --result blocked`；`atb claim` + 看板目录切离 dev 后 `atb report`），页面只读测量布局，未 Mock 业务函数；git merge 等环境面未注入故障。
- **实际运行命令**：`node --test scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs`（在分析工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261126-008` 执行）。
- **预期红灯与实际结果**：3 例全部红灯（`ERR_ASSERTION`，2026-11-27 实跑）：
  - SC-01：`单号应单行完整显示（实际折成 2 行）`（1280px 视口）。
  - SC-02：`单号容器应容得下完整单号文本（容器 0.0px < 文本 106.0px，单号被压缩遮盖）`（1024px 视口）。
  - SC-03：`单号容器应容得下完整单号文本（容器 0.0px < 文本 106.0px，单号被压缩遮盖）`（1280px 视口，合回失败标注）。
- **lint**：`npx eslint .`（等价 `npm run lint` 口径，`--max-warnings 0`）0 错误 0 警告。
- **未覆盖范围**：无原因停放（显示「已停放」无摘要段）与英文界面文案为既有行为且不受本单影响，未单独立例；480px 以下窄屏单列布局不在本单范围（README EXPECT-02 已注明）。

## 具体用例

### EXPECT-01 原因较长时停放标注不破坏卡片首行布局（正常流程）

#### 正常流程

##### SC-01 常规笔记本宽度（1280px）下长原因停放卡片首行完整

- **对应预期行为**：EXPECT-01（全部布局不变量 + 信息不丢失）。
- **前置数据**：种子一个「已计划」需求条目；经真实 CLI 批量开发领取到独立工作区，工作区留一处在途改动后交 `atb run receipt --result blocked`，原因为达 18 字截断上限的长文案；经 `atb show --json` 独立核对工作区已停放且原因完整。
- **真实入口操作**：看板页重载后切「开发中」档，定位该条目卡片，读取首行布局测量（Range 行盒数、容器与文本宽度、滚动宽度差、按钮越界计数）与标注悬停提示。
- **预期**：单号单行完整显示（不折行、容器容得下完整单号文本）、首行无横向溢出、操作按钮区无内部滚动且全部落在卡片内；标注以「已停放」开头、悬停提示含完整原因与工作区路径（基线，修复前后都应成立）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs", "method": "testLongReasonParkedFlagKeepsCardTopIntactAtLaptopWidth"}
```

### EXPECT-02 宽屏布局最窄档窗口下同样成立（边界流程）

#### 正常流程

##### SC-02 最窄档窗口（1024px 视口，列表栏约 324px）下同样完整

- **对应预期行为**：EXPECT-02（窄窗口下同样的布局不变量 + 悬停信息不丢失）。
- **前置数据**：同 SC-01 的长原因停放流程（本用例独立播种，视口设为 1024×1000）。
- **真实入口操作**：同 SC-01，在 1024px 视口的「开发中」档读取卡片首行布局。
- **预期**：与 SC-01 相同的布局不变量全部成立；标注按可用空间截断，不向卡片外溢出；悬停提示仍含完整原因与工作区路径。修复前实际红灯：单号容器被压到 0px（单号完全不可见），即用户截图所示现象的最严重形态。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs", "method": "testLongReasonParkedFlagKeepsCardTopIntactAtNarrowestWidth"}
```

### EXPECT-03 同一渲染路径的「合回失败」标注不复发同类问题（相关行为）

#### 正常流程

##### SC-03 长原因合回失败卡片首行完整（1280px）

- **对应预期行为**：EXPECT-03（合回失败标注适用与 EXPECT-01 相同的布局不变量）。
- **前置数据**：种子一个「已计划」需求条目；手工 `atb claim` 领取到独立工作区并留一处改动，把看板目录切到新分支（脱离 dev）后 `atb report`（自然产生合回失败，上报退出码 0，条目进「待测试」），随后切回 dev；经 `atb show --json` 独立核对工作区记录 `merge-failed` 且原因长度达到本单长文本场景（≥15 字）。
- **真实入口操作**：看板页重载后切「待测试」档，定位该条目卡片，读取首行布局测量与标注悬停提示。
- **预期**：单号单行完整显示、首行无横向溢出、按钮完整在卡片内；标注以「合回失败」开头、悬停提示含完整原因与工作区路径。修复前实际红灯：单号容器被压到 0px。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs", "method": "testMergeFailedLongReasonFlagKeepsCardTopIntact"}
```
