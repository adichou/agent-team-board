# 测试用例 — REQ-20261218-012 条目的黄色字体的状态详细说明需要在基本信息面板呈现

> 分析阶段（atb-refine v2）登记本单新行为的红灯用例：详情抽屉「基本信息」页签在警示工作区状态（停放 / 合回失败 / 清理待处理）下新增「工作区状态」整行。实现前登记用例全部应为红灯，实现后跑绿。

## 用例统计

- 总数：登记红灯用例 7 条（SC-01～SC-07，全部本轮新登记，实现前已确认红灯 `ERR_ASSERTION`）；另有护栏用例 2 条（G1 / G2，**不登记**，当前即绿，随用例文件交付用于锁定「在途 / 无工作区不出现状态行」的边界）。
- 规格维度与用例编号：
  - SPEC-01（警示状态呈现）：SC-01、SC-02、SC-03、SC-04，共 4 条；
  - SPEC-02（完整原因）：SC-05，共 1 条（SC-02 同时断言卡片缩写摘要与状态行全文的差别，SC-06 断言无原因分支）；
  - SPEC-03（路径与复制）：SC-06，共 1 条（SC-03 同时断言目录已失效仍显示路径）；
  - SPEC-05（中英文同步）：SC-07，共 1 条；
  - SPEC-04（取代「工作区」字段）与 SPEC-06（既有展示不回退）：无专用用例，在各自条目内写豁免行，复用 SC-01 / SC-04 的断言（见对应条目）。
- 涉及测试文件与方法：`scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs`——SC-01 `testBlockedParkedShowsWorkspaceStatusRow`、SC-02 `testMergeFailedShowsFullReasonRow`、SC-03 `testCleanupPendingShowsPathRow`、SC-04 `testReturnedForAnalysisRowKeepsNotice`、SC-05 `testReplannedRowOmitsReason`、SC-06 `testNoReasonSeededRowShowsCopyablePath`、SC-07 `testEnglishWorkspaceStatusLabel`；护栏 G1 `testActiveWorktreeHasNoStatusRow`、G2 `testNoWorktreeHasNoStatusRow`。
- 执行命令：`node --test scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs`；静态检查：`npm run lint`。红绿结果：实现前 7 红（SC-01～SC-07，红在「工作区状态」行缺失的断言）+ 2 绿（G1 / G2）；实现后（2026-12-19 复工实测）9/9 通过，静态检查 `npm run lint` 通过，反查清单同族文件 7 个共 41 条全部通过（worktree-drawer 12、merged-status-drawer 3、worktree-cleanup-release 8、parked-return-flag 10、parked-flag-layout 3、worktree-records-refresh 1、worktree-records 4），修订后的 REQ-20261125-005 SC-33 随其文件 12/12 通过。界面用例稳定性复核（litenvi v2）：本单文件单跑循环 20 轮全部通过（0 失败），与同族 `worktree-drawer-req-20261125-005.test.mjs` 两路并行跑一次 21/21 通过。测试数据来源：受阻、交回分析、合回失败场景经模拟 Agent 在虚拟世界完整执行真实 CLI 制造，清理待处理与无原因场景按工作区记录真实形状播种。
- 用例影响：本单新增 7 条红灯用例（新增用例文件），不删除既有用例；另按规格影响修订 1 条既有用例——REQ-20261125-005 SC-33（`worktree-drawer-req-20261125-005.test.mjs` · `testWorktreeMergedWhileViewingSwitchesBack`）。该用例原有两条断言与本单确认规格冲突：①对同词文本「已合回，清理待处理」取 last() 断言可见——本单状态行徽标落在隐藏的基本信息页签后成为 last() 匹配；②断言清理待处理时基本信息 `data-wt-path`/`data-copy-wt` 计数为 0（BUG-20261126-004 的旧口径：目录已删除不显示路径）。本单 SPEC-01/03 经人工作答确认（覆盖所有黄色工作区状态、详情含工作区路径、目录失效仍显示），正是要补上清理待处理路径在详情里完全缺失的缺口，两份已确认用例不可同时满足，裁决修订 SC-33 适配新口径：提示条断言改按 `#drawer .wt-notice` 定位，基本信息改断「工作区状态」行按记录显示完整路径与复制入口。修订明细与执行记录留档在 REQ-20261125-005 `test-cases.md` 文末「用例修订记录（2026-12-19）」。
- 反查清单（按被改动入口——详情抽屉基本信息对警示工作区状态的渲染——反查全部相关测试文件，2026-12-19 实测）：`worktree-drawer-req-20261125-005.test.mjs` 12/12（含修订后的 SC-33，SC-30 顶部已展示路径不重复显示、SC-35 失效目录隐藏路径两条计数断言覆盖的是在途 active 工作区，不属于警示状态，不受影响）；`merged-status-drawer-req-20261215-003.test.mjs` 3/3；`worktree-cleanup-release-bug-20261204-004.test.mjs` 8/8（清理待处理提示条断言本就按提示条元素定位）；`parked-return-flag-bug-20261212-001.test.mjs` 10/10；`parked-flag-layout-bug-20261126-008.test.mjs` 3/3；`worktree-records-refresh-bug-20261203-010.test.mjs` 1/1；`worktree-records-req-20261125-005.test.mjs` 4/4；本单 `wt-status-info-req-20261218-012.test.mjs` 9/9。卡片标注与顶部提示条的行为不变，由 BUG-20261212-001、REQ-20261125-005 既有用例守护。

## 场景登记

- SCEN-01 受阻停放的条目打开详情基本信息查看状态详情（对应：SPEC-01 SC-01）
- SCEN-02 合回失败的条目打开详情基本信息查看状态详情（对应：SPEC-01 SC-02）
- SCEN-03 清理待处理的条目打开详情基本信息查看状态详情（对应：SPEC-01 SC-03）
- SCEN-04 交回分析停放的条目打开详情基本信息查看状态详情（对应：SPEC-01 SC-04）
- SCEN-05 重新进计划的交回停放条目查看状态行是否与卡片口径一致（对应：SPEC-02 SC-05）
- SCEN-06 无原因且目录已失效的停放条目查看状态行并复制路径（对应：SPEC-03 SC-06）
- SCEN-07 英文界面查看工作区状态行（对应：SPEC-05 SC-07）

## 具体用例

### SPEC-01 警示工作区状态在基本信息呈现

警示工作区状态在基本信息呈现：条目的工作区处于停放、合回失败、已合回清理待处理任一状态时，详情抽屉「基本信息」页签呈现「工作区状态」整行，状态词与卡片标注一致——停放显示「已停放」、合回失败显示「合回失败」、清理待处理显示「已合回，清理待处理」。

#### 正常流程

##### SC-01 受阻停放的条目在基本信息显示「已停放」状态行

- 对应规格：SPEC-01（状态词一致）、SPEC-04（状态行取代「工作区」字段）。
- 输入与操作：经真实 CLI 制造受阻停放（loop 领取 → 认领 → blocked 回执 → 人工移入计划），已计划档打开详情基本信息，再点「切回看板目录」重建抽屉。
- 预期：出现「工作区状态」行，带「已停放」状态词、完整受阻原因全文、完整路径与复制入口；「工作区」字段不再渲染，切回看板目录后仍成立。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs",
  "method": "testBlockedParkedShowsWorkspaceStatusRow"
}
```

##### SC-02 合回失败的条目在基本信息显示「合回失败」状态行与完整原因

- 对应规格：SPEC-01（状态词一致）、SPEC-02（完整原因全文）。
- 输入与操作：真实 CLI 认领后把看板目录切离 dev 再上报（合回失败），开发中档打开详情基本信息。
- 预期：状态行显示「合回失败」、完整失败原因全文与路径；卡片标注仍是缩写摘要。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs",
  "method": "testMergeFailedShowsFullReasonRow"
}
```

##### SC-03 清理待处理的条目在基本信息显示「已合回，清理待处理」状态行

- 对应规格：SPEC-01（状态词一致）、SPEC-03（目录失效仍显示路径）、SPEC-06（清理提示条照旧）。
- 输入与操作：播种带清理记录与原因的工作区记录（目录不存在），已计划档打开详情基本信息。
- 预期：状态行显示「已合回，清理待处理」、原因全文与工作区路径——路径此前在详情里任何位置都没有；顶部清理提示条照旧。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs",
  "method": "testCleanupPendingShowsPathRow"
}
```

##### SC-04 交回分析停放的条目在基本信息显示带原因的状态行

- 对应规格：SPEC-01（状态词一致）、SPEC-06（顶部提示条照旧的基线断言在本例内）。
- 输入与操作：真实 CLI 认领后交回分析，已接受档打开详情基本信息。
- 预期：顶部停放提示条照旧显示原因与路径；状态行同样自包含「已停放」+ 完整交回原因 + 完整路径。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs",
  "method": "testReturnedForAnalysisRowKeepsNotice"
}
```

### SPEC-02 状态行显示完整原因

状态行显示完整原因：状态行显示工作区记录里的完整原因全文，不缩写、不截断（卡片标注上的摘要与视觉截断不带入基本信息）；这次交回分析已被重新进计划处理过的停放按卡片口径不显示原因；记录没有原因时只显示状态词。

#### 正常流程

完整原因全文的断言由 SPEC-01 的 SC-02 承载（同例内对照卡片缩写摘要）；「记录没有原因时只显示状态词」由 SPEC-03 的 SC-06 承载（无原因栏元素断言）。

#### 异常流程

##### SC-05 重新进计划的交回停放状态行不带原因

- 对应规格：SPEC-02（重新进计划处理的停放按卡片口径不显示原因）。
- 输入与操作：真实 CLI 交回分析后由人工移入计划，已计划档先读卡片标注再打开详情基本信息。
- 预期：卡片标注只剩「已停放」（基线，证明这轮交回已被处理）；状态行同样只显示状态词、不含这次已处理完的交回原因，路径照常显示。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs",
  "method": "testReplannedRowOmitsReason"
}
```

### SPEC-03 状态行显示完整工作区路径

状态行显示完整工作区路径：状态行带完整工作区路径，等宽字体可选中，旁有「复制完整路径」入口，点击后剪贴板内容为完整路径；路径展示来自工作区记录，工作区目录已失效仍显示。

#### 正常流程

##### SC-06 无原因且目录已失效的停放条目只显示状态词，路径可复制

- 对应规格：SPEC-03（路径显示与复制交互）、SPEC-02（无原因只显示状态词）。
- 输入与操作：播种无原因字段的停放工作区记录（路径指向不存在的目录），已计划档打开详情基本信息并点状态行里的复制按钮。
- 预期：不渲染原因栏、只显示「已停放」；显示记录里的工作区路径，点复制后剪贴板是完整路径。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs",
  "method": "testNoReasonSeededRowShowsCopyablePath"
}
```

#### 异常流程

目录已失效仍显示路径的断言同时由 SPEC-01 的 SC-03 承载（清理待处理场景目录不存在，路径仍显示）。

### SPEC-04 状态行取代「工作区」字段

状态行取代「工作区」字段：基本信息呈现「工作区状态」行时不再单独渲染「工作区」字段，路径只在状态行一处；非警示状态（在途独立工作区）的基本信息呈现保持现状。

豁免专用用例：本规格的断言并入 SPEC-01 的 SC-01（同一用例内断言「工作区」字段不渲染、切回看板目录重建后仍不渲染），并在用例文件的护栏用例 G1 / G2 中锁定「在途 / 无工作区不出现状态行」的边界，复用其登记引用。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs",
  "method": "testBlockedParkedShowsWorkspaceStatusRow"
}
```

### SPEC-05 界面文案中英文同步

界面文案中英文同步：「工作区状态」标签与状态词登记进 scripts/web/i18n.js，中文界面显示中文、英文界面显示英文（原因与路径是用户数据，两种界面下都按原文显示）。

#### 正常流程

##### SC-07 英文界面下「工作区状态」标签与状态词显示英文

- 对应规格：SPEC-05。
- 输入与操作：播种带原因的停放工作区记录，已计划档打开详情后切到英文界面读基本信息。
- 预期：标签显示「Workspace status」、状态词显示「Parked」，原因与路径按原文显示。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs",
  "method": "testEnglishWorkspaceStatusLabel"
}
```

### SPEC-06 既有展示不回退

既有展示不回退：详情顶部提示条（在途内容提示、交回分析停放提示、清理待处理提示）与看板卡片标注的现有展示保持不变，工作区记录数据与看板接口不改动；原因或路径读不到时状态行不留空白行。

豁免专用用例：顶部提示条照旧的断言并入 SPEC-01 的 SC-03 与 SC-04（同一用例内的基线断言）；卡片标注与提示条的其余既有行为由 BUG-20261212-001、REQ-20261125-005 既有用例守护，本单不改这些入口，「原因或路径读不到时不留空白行」由 SC-06 的原因栏元素缺省断言覆盖，复用其登记引用。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/wt-status-info-req-20261218-012.test.mjs",
  "method": "testReturnedForAnalysisRowKeepsNotice"
}
```
