# BUG-20261212-001 用例文档

本单是界面 Bug：卡片标注「已停放 · 交回分析：<原因>」在条目重新进入计划后不变。本文件说明用例怎么分组、每条验证什么、修复前后的红绿情况，以及哪些情况本轮没覆盖。断言以 README「预期行为」为依据。

## 用例统计

- 本单新增 1 个测试文件，共 10 条用例：`scripts/tests/ui/requirements/parked-return-flag-bug-20261212-001.test.mjs`。
- 登记 5 条修复前必红的新行为用例（SC-01、SC-02、SC-03、SC-05、SC-09），分属 3 项规格：EXPECT-01 三条、EXPECT-02 一条、EXPECT-03 一条。
- 另有 5 条守护用例（SC-04、SC-06、SC-07、SC-08、SC-10）验证「保持不变」的现状，修复前后都应通过；按「只登记新行为红灯、守护用例不登记」的口径，它们不写引用块，只在下方「守护用例」里说明。
- 全部用例都是真实行为用例：经模拟 Agent 和人工终端走真实 `atb` 命令制造现场，在真实看板页面上读标注；没有占位用例。只有 SC-04 的现场是播种的（原因见「未覆盖范围」第 1 条）。
- 2026-12-12 实测（修复前）：5 条登记用例红灯（均为断言失败，原因是标注仍带「交回分析：…」或抽屉里没有原因），5 条守护用例绿灯。执行命令与退出结果见文末。

### 用例影响（既有用例）

逐个读过涉及卡片工作区标注的既有用例，结论：本单不改任何既有用例的输入与预期，全部保留。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 |
| --- | --- | --- | --- | --- |
| REQ-20261125-005 SC-37 卡片按工作区状态标注 | `scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs` 的 `testCardAnnotationsByWorktreeState` | 保持不变（其他停放原因、合回失败） | 乙是受阻停放且仍在开发中，丙是合回失败，都不满足「交回分析且已重新进计划」 | 保留；本单 SC-07、SC-08 是它在「退回已计划」与「合回失败」上的补位 |
| REQ-20261125-005 SC-39 英文界面文案 | 同上文件的 `testEnglishUiTexts` | 保持不变（在途标注） | 只涉及在途的「独立工作区」标注 | 保留 |
| BUG-20261126-008 SC-01 / SC-02 长原因停放标注布局 | `scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs` 的 `testLongReasonParkedFlagKeepsCardTopIntactAtLaptopWidth`、`testLongReasonParkedFlagKeepsCardTopIntactAtNarrowestWidth` | 保持不变（受阻停放、仍在开发中） | 受阻原因停放且条目在开发中，标注照旧带原因 | 保留 |
| BUG-20261204-004 解除清理记录后标注更新 | `scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs` | 保持不变（清理记录已解除） | 原因不是交回分析 | 保留 |
| REQ-20261211-009 列表载荷不含状态历史 | `scripts/tests/ui/requirements/board-slim-payload-req-20261211-009.test.mjs` 的 `testBoardListPayloadExcludesHistoryAndLastReport` | 保持不变（列表不下发整段历史） | 开发若把 history 加回列表接口，这条会红 | 保留，作为开发的约束 |

## 具体用例

### EXPECT-01 交回分析后条目重新进过计划时卡片只显示「已停放」，之后被移出计划也保持，页面无需重载。

对应 README「预期行为 → 正常流程」前两条。现场都用真实命令制造：认领（带独立工作区）→ `atb return-analysis` 交回分析 → 人工终端 `atb status <ID> planned`。断言依据是卡片标注的可见文字和悬停提示；工作区记录的核对走 `atb show --json` 公开读路径。

#### 正常流程

##### SC-01 交回分析后重新进入计划，卡片只标注「已停放」

- 对应预期：EXPECT-01（README 复现步骤 1–4）。
- 前置数据：一条已计划的需求。
- 操作：认领 → 交回分析（原因是一句较长的真实形状文本）→ 人工移入计划 → 重载页面，已计划档读标注。
- 预期：`atb show` 显示条目已计划、工作区仍停放、原因仍是「交回分析：<原因>」；标注文字恰为「已停放」；悬停提示含完整原因与工作区路径。
- 修复前：红（标注仍为「已停放 · 交回分析：<原因>」）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/parked-return-flag-bug-20261212-001.test.mjs",
  "method": "testReplannedAfterReturnShowsPlainParkedFlag"
}
```

##### SC-02 条目移入计划后无需重载，轮询后卡片即显示「已停放」

- 对应预期：EXPECT-01（页面不用重载）。
- 前置数据：两条已计划的需求（第二条是同档对照卡片）。
- 操作：打开看板 → 认领并交回分析 → 切到已计划档，先确认这张卡片不在 → 人工移入计划 → 推进一轮轮询。
- 预期：卡片出现在已计划档，标注恰为「已停放」，悬停提示含完整原因。
- 修复前：红。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/parked-return-flag-bug-20261212-001.test.mjs",
  "method": "testReplannedFlagUpdatesOnNextPoll"
}
```

##### SC-03 重新进计划后被移出计划，卡片仍只标注「已停放」

- 对应预期：EXPECT-01（之后被移出计划也保持；README 复现步骤 5）。
- 前置数据：一条已计划的需求。
- 操作：交回分析 → 人工移入计划 → 人工退回已接受 → 重载页面，已接受档读标注。
- 预期：标注恰为「已停放」，悬停提示含完整原因。
- 修复前：红。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/parked-return-flag-bug-20261212-001.test.mjs",
  "method": "testMovedOutAfterReplannedStillShowsPlainParkedFlag"
}
```

### EXPECT-02 完整的交回原因不丢：悬停提示、工作区记录和详情抽屉三处都能看到完整原因，记录本身不改写。

对应 README「预期行为 → 正常流程」第三条。悬停提示与工作区记录的断言已在 SC-01 里，这里专测第三处：详情抽屉。分析时核实发现抽屉目前根本不显示停放原因，所以这条是本单要新补的显示，不是现成的。

#### 正常流程

##### SC-05 重新进计划后详情抽屉仍能看到完整交回原因

- 对应预期：EXPECT-02。
- 前置数据：一条已计划的需求。
- 操作：交回分析 → 人工移入计划 → 重载页面，已计划档点卡片标注。
- 预期：打开的是该条目的详情；抽屉可见文字含完整交回原因。
- 修复前：红（抽屉里没有任何位置显示停放原因）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/parked-return-flag-bug-20261212-001.test.mjs",
  "method": "testDrawerKeepsFullReturnReason"
}
```

### EXPECT-03 英文界面下重新进过计划的停放条目标注显示为「Parked」，悬停提示仍含完整原因。

对应 README「预期行为 → 正常流程」第四条。原因是数据，不翻译；只有状态词走中英文案表。

#### 正常流程

##### SC-09 英文界面下重新进计划的停放条目标注为 Parked

- 对应预期：EXPECT-03。
- 前置数据：一条已计划的需求。
- 操作：交回分析 → 人工移入计划 → 重载页面 → 点语言按钮切到英文 → 已计划档读标注。
- 预期：标注文字恰为「Parked」，悬停提示含完整原因。
- 修复前：红（仍是中文且带原因）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/parked-return-flag-bug-20261212-001.test.mjs",
  "method": "testEnglishParkedFlagAfterReplanned"
}
```

## 守护用例（保持不变的行为，不登记）

与上面 5 条在同一个文件里，验证 README「保持不变的行为」；修复前后都应通过，所以不写引用块、不参与红灯登记。

- **SC-04 重新进计划后再次交回分析，标注带本次原因**（`testSecondReturnShowsLatestReason`）：只看最近一次交回之后的历史。现场是播种的，形状照真实命令输出的状态历史逐字仿写（认领 → 交回分析 → 人工置为已计划 → 再认领 → 再交回分析），工作区记录为停放、原因「交回分析：<第二次原因>」。预期标注带第二次原因、不含第一次。
- **SC-06 刚交回分析尚未重新进计划，仍显示「已停放 · 交回分析：<原因>」**（`testJustReturnedKeepsReasonInFlag`）：真实命令制造，已接受档。
- **SC-07 受阻停放的条目退回已计划后标注仍带受阻原因**（`testBlockedParkedFlagUnchangedAfterBackToPlanned`）：经运行回执受阻停放，再人工退回已计划；预期「已停放 · 等待口径确认」。
- **SC-08 合回失败的标注保持现状**（`testMergeFailedFlagUnchanged`）：预期以「合回失败 · 」开头，悬停含完整原因。
- **SC-10 英文界面下尚未重新进计划的交回分析标注保持带原因**（`testEnglishJustReturnedFlagKeepsReason`）：只要求带完整原因，不限定状态词是否翻译——带原因的标注在英文下目前整段不翻译，是否处理待人工确认（README「待确认」第 1 条）。

## 未覆盖范围

1. **同一个条目第二次真实交回分析**：本仓库测试环境用的模拟 Git 不支持 `git branch -f`（把书签分支前移），第二次停放会失败、工作区保持「在途」，真实流程走不到「再次交回分析」的现场。因此 SC-04 用播种现场验证显示规则；「第二次交回分析后停放成功」本身在本环境无法验证，真实 Git 上是否有问题待确认。
2. **运行回执 `--result returned` 与待测试条目人工「退回已接受（交回分析）」两个通道后接重新进计划**：两者与 `atb return-analysis` 写入的工作区原因相同（都以「交回分析：」开头），本单登记的用例只走了 `atb return-analysis` 通道。待测试条目退回的现场搭建成本较高（要先走完上报合回），本轮未写；开发实现时状态历史的判断要对三个通道一致（历史备注文字不同），建议开发自测时补一条。
3. **状态历史缺失或读取失败的降级**（README「异常与边界」第一条）：没有构造出历史缺失且带停放工作区的真实现场，未写用例。
4. **详情抽屉停放提示条的加载中、原因读不到、目录失效三种状态**：只登记了「正常显示完整原因」一条（SC-05），其余三种状态在 ui-demo.html 里有演示，未写用例。
5. **英文界面下带原因标注的翻译**：不在本单范围（README「待确认」第 1 条），SC-10 只守护现状。

## 执行命令与当前结果

在条目工作区的仓库根目录（本机为 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-001`）执行：

- 本单用例：`node --test scripts/tests/ui/requirements/parked-return-flag-bug-20261212-001.test.mjs`
  - 2026-12-12 修复前：退出码 1，10 条里 5 红（SC-01、SC-02、SC-03、SC-05、SC-09）5 绿。
  - 2026-12-13 修复后（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-001`）：退出码 0，10 条全绿。
- 开发阶段补充核对：关联既有用例 4 文件 24 条 + i18n 与提示条相邻用例 5 文件 + `npm run lint` 均通过，明细见 test-report.md。
- 关联的既有用例（本单不修改，开发完成后一并跑）：
  - `node --test scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs`
  - `node --test scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs`
  - `node --test scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs`
  - `node --test scripts/tests/ui/requirements/board-slim-payload-req-20261211-009.test.mjs`
- 静态检查：`npm run lint`
