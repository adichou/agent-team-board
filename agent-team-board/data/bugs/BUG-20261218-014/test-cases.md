# BUG-20261218-014 用例清单（已发布版本的稳定性描述修正）

本单是已发布版本的呈现文案缺陷，人工已确认口径：已发布版本保留「版本稳定性」字段并改文案为「版本稳定」，其下方发布前判定说明不再显示；未发布版本维持现状；文案改动中英同步。本文先说清用例统计与影响面，再按预期行为逐项给出红灯用例。执行环境：条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261218-014`（分支 `atb/BUG-20261218-014`，`npm install` 装配依赖后执行）。

## 用例统计

- **总数**：登记 4 条红灯用例——本单新增 3 条（SC-01～SC-03）+ 修订既有 1 条（SC-04，BUG-20261216-017 的用例按本单口径修订后随本单登记）；当前 4/4 稳定红灯（2 轮复跑一致），实现后应转绿，转绿即验收。无占位用例、无删除用例。
- **按预期行为分布**：EXPECT-01 → SC-01（已发布徽标改「版本稳定」）、SC-04（修订既有用例，同行为在另一文件的双保险）；EXPECT-02 → SC-02（已发布不显示发布前判定说明）；EXPECT-04 → SC-03（英文界面新词条）；EXPECT-03 → 本单不新增建档，由既有用例承接并入嵌在本单红灯用例里的不变量断言（见用例影响表与未覆盖范围）。
- **涉及文件与方法**：
  - `scripts/tests/ui/build/release-stability-published-bug-20261218-014.test.mjs` / `testReleasedStabilityShowsStableOnly`（SC-01）、`testReleasedHidesPreReleaseStabilityNote`（SC-02）、`testReleasedStabilityEnglishEntry`（SC-03）——本单新文件，承载三例；
  - `scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs` / `testReleasedVersionStabilityPinnedStable`（SC-04）——既有文件修订一例。
- **分区与入口记录**（按 test-entry 口径）：两份文件都在 `scripts/tests/ui/` 分区；入口为真实页面——`atb serve` 经 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard` 装配（`uiTest.startup`）+ 浏览器导航，`i_openBuild`（`scripts/tests/lib/lite-build-util.mjs`）在其上点「发布」进入构建视图并播种版本计划；helper 链：本单文件 → `lite-build-util.mjs`（`i_openBuild`、`i_VERSION`）→ `lite-board.mjs`（`i_openBoard`、`i_boardData`、`i_item`），均沿实际调用计入。红灯断言全部使用 `node:assert/strict`（红灯形态 `ERR_ASSERTION`）；Playwright 定位器只承担等待与取值，不承担红灯断言。
- **测试数据形状**（真实形状原则）：已发布版本按存量真实形态播种——`release.confirmedAt` 落账、无 `stability` 落盘（服务端对已发布版本跳过判定，`release-stability.mjs` 的既有设计），时间戳取自 BLD-20261211-001 发布链路前例；未发布稳定版本不落盘 stability，靠看板数据（仅待接受条目）走服务端首读真实判定得「稳定」，不预置判定结果。
- **用例影响与修订依据（既有用例反查清单）**：全仓测试反查「版本稳定 / 可以准备发布 / stability」，仅命中 `scripts/tests/ui/build/` 下三个文件（详情条目模块的同名「基本信息」用例走 `app.js` 另一条代码路径，不涉及本单）；逐文件核查结论如下。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| BUG-20261216-017 SC-04 已发布版本稳定性固定显示稳定 | release-info-layout-bug-20261216-017.test.mjs / testReleasedVersionStabilityPinnedStable | EXPECT-01（文案口径变化） | 原断言「含版本稳定，可以准备发布」；新口径下已发布版本显示「版本稳定」，原断言在实现后会转红 | **修改**：断言改为「含『版本稳定』且不含『可以准备发布』」，注释标注修订与单号；按本单新行为登记为本单 SC-04 | `node --test scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs`（SC-01～03 绿、SC-04 红） |
| REQ-20261215-004 SC-03/SC-04 未稳定 / 稳定文案 | release-info-tabs-req-20261215-004.test.mjs / testStabilityShowsUnstable、testStabilityShowsStable | EXPECT-03 相邻 | 断言的是**未发布版本**的两种文案；本单只改已发布分支，未发布判定展示与说明段不变 | 保留：零改动；并作为 EXPECT-03 的回归护栏 | 与相邻文件并行回归 6/6 通过 |
| REQ-20261215-004 SC-01/SC-02/SC-05/SC-06（版本页签、四页签字段、变更记录、发布防重） | 同上文件各具名回调 | 无交集 | SC-02 只断「版本稳定性」标签存在（标签文案不变），其余用例无稳定性文案锚点 | 保留：零改动 | 随该文件并行回归 6/6 通过 |
| 稳定性服务端契约（判定 / 落盘 / 事件重判） | release-stability-req-20261215-004.test.mjs / 各具名回调 | EXPECT-02 相邻 | 断言服务端 `versions[0].stability` 与 `version.json` 落盘，均为**未发布路径**；本单不改服务端（已发布跳过判定的既有设计不变） | 保留：零改动 | 并行回归 8/8 通过 |
| i18n 词典机制用例（site-i18n / i18n-wiring / i18n-dict-node） | scripts/tests/ui/site/、scripts/tests/ui/i18n/ 各文件 | EXPECT-04 相邻 | 词典机制用例不钉具体词条内容，新增「版本稳定」词条不影响其通过；新词条的英文展示由本单 SC-03 经真实页面钉住 | 保留：零改动（开发补词条后按 design.md 方案第 3 条跑 i18n 相关测试） | 本轮未跑（词典零改动；开发轮执行） |

- **红灯说明**：本单登记的 4 例均为「本单新行为」的有效断言红灯（`ERR_ASSERTION`），实现前稳定复现 2 轮全红（见执行记录）；修复实现后同一批用例应转绿，转绿即验收。

### 执行记录（2026-12-19 分析轮实测）

| 场景 | 命令（工作区内执行） | 结果 |
| --- | --- | --- |
| 新登记用例单跑（红灯基线，2 轮） | `node --test scripts/tests/ui/build/release-stability-published-bug-20261218-014.test.mjs` | 2 轮全部 3/3 失败，均为 `ERR_ASSERTION`：SC-01「徽标应为『版本稳定』」实得「版本稳定，可以准备发布」；SC-02「不应显示判定说明」实得 false（说明段照常渲染）；SC-03「应为 Version is stable」实得「Version is stable — ready to prepare the release」。红灯点与本单三处缺陷逐一对应 |
| 修订既有用例（BUG-20261216-017 文件） | `node --test scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs` | SC-01～SC-03 绿（零改动回归），SC-04 红（`ERR_ASSERTION`：已发布文案不应再含「可以准备发布」，实得全文案）——修订即本单红灯之一 |
| 相邻同族文件并行回归 | `node --test scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs`、`node --test scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs` | info-tabs 6/6 通过、stability 服务端契约 8/8 通过——未发布路径与服务端零改动回归确认 |
| 静态检查 | `npm run lint`（`eslint . --max-warnings 0`，工作区内） | 退出码 0、0 错误 0 警告 |
| 改动范围核对 | `git status --short`（工作区） | 本轮新增/修改仅：两份测试文件 + 条目文档（README / design / test-cases / ui-demo.html）；无业务源码改动 |

## 具体用例（按预期行为分组）

### EXPECT-01 已发布版本「版本稳定性」文案改为「版本稳定」

> 原文：「已发布版本（状态徽标「已发布」，含无 `stability` 落盘的存量版本）的基本信息页签里，「版本稳定性」字段保留，徽标文案为「版本稳定」——去掉「可以准备发布」这类隐含下一步动作的措辞。未发布版本的稳定文案不变（见 EXPECT-03）。验收条件：播种一条已发布版本（`release.confirmedAt` 落账、无 `stability` 落盘），基本信息页签「版本稳定性」徽标文本恰为「版本稳定」，不含「可以准备发布」，也不显示「—」。」

#### 正常流程

##### SC-01 已发布版本稳定性显示版本稳定

- 对应预期行为：EXPECT-01；前置：播种已发布版本（存量形态）+ 未发布稳定版本（看板仅待接受条目）；入口：真实页面（`atb serve` + 共享浏览器）进入发布模块 → 分别打开两条版本的基本信息页签。
- 明确预期：已发布版本的「版本稳定性」徽标整段文本恰为「版本稳定」（整段精确比对，防「版本稳定」作为旧文案前缀的包含式误判）；不变量断言：未发布稳定版本维持「版本稳定，可以准备发布」。
- 红灯依据：当前 `stabilityChip` 已发布分支复用全文案，实得「版本稳定，可以准备发布」。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-published-bug-20261218-014.test.mjs",
  "method": "testReleasedStabilityShowsStableOnly"
}
```

##### SC-04 已发布版本稳定性固定显示稳定（修订 BUG-20261216-017 既有用例）

- 对应预期行为：EXPECT-01；前置：播种已发布且无 `stability` 字段的版本计划（存量真实形状）；入口同 SC-01。
- 明确预期：先断基线「已发布」徽标在场，再断稳定性文本含「版本稳定」且**不含「可以准备发布」**；不显示「—」兜底。本例是 BUG-20261216-017 EXPECT-04 用例按本单口径的直接修订（修订依据见用例影响表第一行），与本单 SC-01 互为双保险。
- 红灯依据：当前实现显示全文案，触发「不含可以准备发布」断言失败。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-info-layout-bug-20261216-017.test.mjs",
  "method": "testReleasedVersionStabilityPinnedStable"
}
```

### EXPECT-02 已发布版本不再显示发布前判定说明

> 原文：「「版本稳定性」字段下方那段「稳定性随条目状态变化由服务端重新判定并落盘…」的说明只描述发布前行为，已发布版本不再显示；「版本稳定性」字段与「变更记录」区块保留。未发布版本仍显示该说明（见 EXPECT-03）。验收条件：已发布版本的基本信息页签文本不含「稳定性随条目状态变化」字样；切到未发布版本，说明仍在。」

#### 正常流程

##### SC-02 已发布版本不再显示发布前判定说明

- 对应预期行为：EXPECT-02；前置与入口同 SC-01（同批播种两条版本）。
- 明确预期：基线断言「版本稳定性」字段与「变更记录」区块保留（只隐藏说明段、不删内容）；已发布版本页签文本不含「稳定性随条目状态变化」；不变量断言：切到未发布版本，判定说明保留。
- 红灯依据：当前 `renderInfoPane` 无条件渲染说明段，已发布版本页签文本含该字样。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-published-bug-20261218-014.test.mjs",
  "method": "testReleasedHidesPreReleaseStabilityNote"
}
```

### EXPECT-04 文案改动中英同步

> 原文：「新文案「版本稳定」按仓库中英同步规则（BUG-20260912-001）补 i18n 静态词条；英文界面下已发布版本的「版本稳定性」显示英文词条（Version is stable），不得回退显示中文。验收条件：英文界面（顶栏 #btnLang 切换）下，已发布版本的稳定性徽标文本恰为英文词条。」

#### 正常流程

##### SC-03 英文界面已发布稳定性同步英文词条

- 对应预期行为：EXPECT-04；前置：播种已发布版本（存量形态）；入口：基本信息页签 → 顶栏 #btnLang 切英文（基线：稳定性字段标签被译为 Release stability，确认英文翻译已作用于本页签）。
- 明确预期：稳定性徽标整段文本恰为「Version is stable」——词典缺词条时英文回退显示中文原文、或残留旧全文案词条，均不通过。
- 红灯依据：当前词典只有旧全文案词条，英文实得「Version is stable — ready to prepare the release」（分析轮探针已实测当前词条经 MutationObserver 在英文态正常翻译，实现后本例可转绿）。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-stability-published-bug-20261218-014.test.mjs",
  "method": "testReleasedStabilityEnglishEntry"
}
```

### EXPECT-03 未发布版本的稳定性展示与判定说明维持现状

> 原文：「未发布版本按服务端落盘判定显示「版本稳定，可以准备发布」（稳定，绿）或「版本未稳定，不建议发布」（未稳定，红），其下方的发布前判定说明保留——「可以准备发布」对未发布版本是准确的下一步指引。验收条件：由既有用例承接（release-info-tabs-req-20261215-004 的 SC-03/SC-04，核查依据见 test-cases.md 用例影响表），并写入本单红灯用例的内嵌不变量断言。」

##### 关于既有用例承接的说明

- 本条为不变量（行为不变化），不满足「新行为红灯」登记口径，按护栏口径不单独登记 code-ref 引用；承接证据三路：①既有用例 release-info-tabs-req-20261215-004 的 SC-03/SC-04 分别断言未稳定 / 稳定全文案（本轮并行回归 6/6 通过）；②服务端契约 release-stability-req-20261215-004 断言判定与落盘（8/8 通过）；③本单红灯用例 SC-01/SC-02 内嵌未发布不变量断言（切到未发布版本后断言全文案与判定说明在场，实现后随用例转绿时一并核验）。

豁免专用用例：不变量行为无新行为可红，既有用例与内嵌断言已承接（见上），重复建档无验证增益。

## 场景登记

- **SCEN-01 打开已发布版本基本信息页签的第一眼**：已发布版本的稳定性徽标为「版本稳定」、其下方无发布前判定说明，字段与变更记录区块保留（对应：EXPECT-01 SC-01、EXPECT-02 SC-02）。
- **SCEN-02 英文界面查看已发布版本稳定性**：切英文后徽标显示英文词条 Version is stable，不回退中文（对应：EXPECT-04 SC-03）。
- **SCEN-03 未发布版本查看基本信息（回归护栏）**：未发布版本的稳定 / 未稳定全文案与判定说明维持既有契约，由既有用例承接、本单不新增建档（处置：UC-01）。

## 未覆盖范围

- **UC-01 未发布路径的回归验证不在本单新增建档**：核查确认由既有用例承接——release-info-tabs-req-20261215-004 的 SC-03/SC-04 断言未发布两种文案，release-stability-req-20261215-004 断言服务端判定与落盘；本单红灯用例 SC-01/SC-02 另内嵌未发布不变量断言。本轮并行回归全部通过（执行记录表）。（结论：不处理——既有用例已覆盖该路径且零改动回归通过，重复建档无验证增益）
- **英文界面的其余文案**（变更记录头、状态徽标、判定说明英文词条等）：走既有 i18n 词典与机制测试守护；本单只验证新增词条「版本稳定」的英文展示（SC-03），不在本单重复验证英文渲染全貌。
- **浅深色主题下的视觉核对**：说明段显隐与徽标文案是结构改动，颜色 / 圆角等视觉参数沿用既有主题，由 `ui-demo.html` 与实现评审人工核对，不进自动化断言。
