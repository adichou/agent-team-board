# 测试用例 — REQ-20261215-004 发布模块整体流程优化：版本计划按版本号组织，稳定性驱动发布检查，清单对比后一键发布

> v2（已引入 litenvi）分析口径：本单全部用例为分析阶段登记的**红灯用例**——描述的是本单新行为，当前代码尚未实现，断言按新预期写、现在跑红；开发按用例实现后转绿。用例黑盒驱动真实看板服务与页面（litenvi 内存环境），服务层用例直接请求生产 HTTP 接口，界面用例经真实页面操作。每例登记 code-ref-js 引用（path + method，测试回调具名）。

## 用例统计

- **总数：23 例**（20 例为分析阶段登记的红灯用例 + 3 例为开发阶段新登记的携带行为用例，见文末「携带行为用例」；护栏用例不登记、不写进本文档）。
- 按测试文件：
  - `scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs`（2 例）：版本计划按版本号创建与变更记录服务契约（SPEC-01 ～ SPEC-03、SPEC-05、SPEC-06、SPEC-24）。
  - `scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs`（8 例）：稳定性判定与发布检查需求（SPEC-08 ～ SPEC-16）。
  - `scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs`（2 例）：清单对比三类分组（SPEC-17、SPEC-18）。
  - `scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs`（3 例）：一键发布十三步动作清单（SPEC-19 ～ SPEC-24）。
  - `scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs`（6 例）：页面结构契约（SPEC-01、SPEC-04 ～ SPEC-09）+ 发布启动防重携带用例（见文末「携带行为用例」）。
  - `scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs`（2 例）：发布步携带行为的服务契约（开发阶段新增，见文末「携带行为用例」）。
- **用例影响**：本单为发布模块整体重构，本单登记用例全部为新增行为用例（保留 0 / 修改 0 / 新增 23）。旧机制（版本名称字段、手选条目、按条目合并、发布前检查+二次确认、发布时写回版本号）随 SPEC-01 / SPEC-03 / SPEC-19 / SPEC-20 / SPEC-23 删除，依附旧机制的历史用例经 2026-12-16 分析复核确认淘汰——文件级删除 61 个 `scripts/tests/ui/build/` 用例文件与 1 个只被它们使用的测试夹具，用例级修剪 11 例（跨 3 个混合测试文件），逐项规格依据与替代验证见下方「用例淘汰」节。本轮不登记护栏用例去「守护」旧行为。
- **未实现占位说明**：20 例在分析登记时全部红灯（断言失败 `ERR_ASSERTION`，无加载错误、无跳过），红灯原因均为新行为尚未实现（如创建接口仍要求手选条目返回 400、`/api/build/state` 不带稳定性字段、发布运行仍是旧七步、页面仍是旧五步页签），属有效的开发输入；环境装配类失败不计入。实现完成后已转绿（见下方「交回分析修订记录」与「交回分析复核记录」）。
- **交回分析修订记录（2026-12-16）**：开发交回 release-info-tabs 四例为用例代码缺陷（`f_viewText()` 漏传 `f`；SC-02 ～ SC-05 在 `i_openBuild` 后立即 `count()` 读 `[data-step]`，未等 `.rel-detail` 就绪与 loading 态竞争）。本轮已修订该文件：`f_expectViewText` 补传 `f`，新增 `f_waitDetailReady` 就绪等待（沿用既有 `#buildView .rel-detail` 就绪标记口径），断言意图与引用块原文不变；反查其余 4 个用例文件均为纯服务端契约用例、无同类缺陷。修订后按工作区现成实现复跑：本单 20 例全绿（info-tabs 5/5、服务端 15/15），修订文件 lint 0 错误 0 警告，可继续开发收口。
- **交回分析复核记录（2026-12-16 第二轮，运行 run-20261216-132621-a113）**：开发上报被已确认用例完整性核对拦截——旧机制历史用例的删除须由分析按规格复核确认，不能由开发径行淘汰。本轮复核结论：工作区已执行的删除（62 个文件 + 11 例修剪）与已确认规格（SPEC-01 / 03 / 19 / 20 / 23）一致，淘汰依据、逐项清单与替代验证已补写进上方「用例淘汰」节；受影响条目（REQ-20261211-007、REQ-20261207-002）文档已同步标注。复核时实测：工作区 `npm run lint` 0 错误 0 警告，本单 6 个用例文件 22 例全部通过（12 + 10，2026-12-16）。本轮未新登记用例、未新增红灯（行为已实现并转绿，引用块与领取时逐字一致）。
- **测试范围说明**（下列各点规格内已有对应规格，本轮用例未驱动，均不属范围取舍，无需用户另作决定）：
  - 清单对比「点开看差异、不用弹层」与发布按钮「无弹窗直接执行」的页面交互细节：规格内（SPEC-17 / SPEC-20），服务端契约已由用例钉住，页面形态由 ui-demo.html 演示对照，开发阶段补界面用例。
  - 第 7 步合并前「再核对一次 dev 干净」的并发竞态（合并窗口内条目被接受 / 新 AI 任务启动）：规格内（SPEC-21 第 7 步），需要测试期间并发改变看板事实的注入手段，开发阶段配合服务端事件时序补用例。
  - 第 13 步发布到 App Store（iOS 上架目标）：规格内（SPEC-21 第 13 步），本仓库为 Node 项目，用例按 npm / 本地版本包口径覆盖，App Store 适配随对应项目另行验证。
  - 发布检查需求说明的完整文案与「每份文档处理结论」排版：规格内（SPEC-13 / SPEC-16），用例只断言关键留痕要素（第几次、依据、版本号、文档清单、翻译、MIT），措辞由开发组织并经人工核对。
  - 英文界面下的页签与提示文案 i18n 同步：仓库既有硬约束（文案集中 `scripts/web/i18n.js`、中英同步），本轮用例以中文界面断言，开发阶段按 i18n 规则登记并跑 i18n 用例。
  - 版本计划在全局搜索中按编号 / 版本号命中进面板：行为保留（searchHits 改按编号 / 版本号 / 关联条目匹配），但搜索面板属 REQ-20261207-002 范围、不在本单规格清单内，本单未为其新增专项断言；旧「按版本名称命中」用例（SP-05）已随名称字段淘汰（见下方「用例淘汰」节）。

### 用例淘汰（2026-12-16 分析复核确认，开发交回分析轮）

**淘汰依据（由已确认规格证明旧行为已取消）**：README 已确认规格删除旧发布机制——版本名称字段（SPEC-01：版本计划的名称就是版本号）、手选条目与候选 / 添加条目面板（SPEC-03：范围自动为已合入条目）、按条目提交合并到 main 的合并机器（SPEC-03 整体删除）、发布前「自动检查 → 二次确认」入口（SPEC-20：点发布直接执行动作清单）、发布前检查区域（SPEC-19：四项检查并入动作清单前四步）、「写回版本号并提交」步骤（SPEC-23）。已确认口径 4 同时确认无未发布存量版本计划、旧路径不做兼容。依附这些行为的登记用例随行为删除整体失效，按「用例文件整体驱动已删除机制的随删除事实删除文件；混合文件只删依附已删机制的用例、保留存活契约用例」的口径淘汰。

**文件级淘汰（62 个文件，已在本工作区执行，lint 与本单 22 例复跑全绿）**：

- `scripts/tests/ui/build/` 下 61 个旧机制用例文件删除，覆盖：旧候选面板与手选范围 / 名称字段（build-edit、build-ver-card、build-snapshot、build-time 等）、按条目合并机器（build-merge-* 11 个文件）、旧五步页签结构与版本卡片（build-layout、build-rich、build-workflows、build-i18n 等）、发布前检查与二次确认（build-review-approve-busy、build-answer 等）、发布时写回版本号（publish-writeback-order、publish-writeback-plugin-manifests、publish-version 等）、旧发布动作七步与发布失败形态（build-publish、publish-push、publish-reconcile、publish-failure-names、publish-npm-* 等）、旧文档与翻译页签（build-docs* 6 个文件、build-skills-*、build-api-docs、build-guide-doc）、Beta 页签（build-beta* 4 个文件）、本地依赖守护（build-local-deps）、旧依赖版本检查明细（dep-versions、dep-baseline）、main 全量测试与失败重跑旧入口（main-full-test、main-test-* 4 个文件）、发布恢复（build-restore）、发布描述（release-desc）、范围自动完成旧判定（release-scope-autodone、board-residue-release-autodone）、npm OTP 网页验证旧面板（npm-otp-* 2 个文件）。
- `scripts/tests/lib/mock-apple-connect-store.mjs`（只被上述文件使用的上架目标夹具）删除；`scripts/tests/lib/lite-build-util.mjs` 移除只被上述文件使用的 `i_selectVersion` / `i_openDocuments` 两个 helper，其余导出保留。

**混合文件的用例级修剪（11 例）**：

- `build-service-contract.test.mjs`：删 SC-BUILD-STORE-01 ～ 05、07（版本计划名称 / 手选条目 / 合并账本 / merging 惰性恢复的存取契约，随 SPEC-03 删除）；保留 SC-BUILD-API-01（分支日志）、SC-BUILD-API-02（静态资源）、SC-BUILD-STORE-06（版本删除状态矩阵）三个存活契约用例。
- `feature-flag-req-20261211-007.test.mjs`（REQ-20261211-007）：删 SC-4-01 / SC-4-02 / SC-5-01——「创建版本计划面板特性开关提示区」与面板内去掉开关入口依附候选面板，面板随 SPEC-03 整体删除；特性开关机制本身保留（SC-1 / SC-2 按钮创建、SC-3 合回登记实跑存活，护栏 SC-1-02 保留）。
- `feature-flag-ledger-req-20261211-007.test.mjs`（REQ-20261211-007）：删 SC-6-01——「勾选开关生成去掉单」的页面入口随候选面板删除，合回移除登记的落账机制保留但暂无界面入口（该能力是否按新发布页签形态补回，与 BUG-20261215-009 看板内登录面板同类，留待人工决定是否另立条目）。
- `search-panel-req-20261207-002.test.mjs`（REQ-20261207-002）：删 SP-05——按版本名称「v1.0」命中版本计划的断言依附名称字段（SPEC-01 起版本以「编号 · 版本号」为标识、不再有名称字段）；搜索面板其余 10 例实跑存活。

**行为迁移与替代验证**：删除的旧行为中，验证职责由本单登记用例承接的——依赖版本检查并入动作清单第 2 步（SPEC-19 / SPEC-21，`testPublishThirteenStepsSucceed` 断言 deps-check）、失败用例自动重跑并入第 5 / 8 步（SPEC-22，`testPublishRerunsOnlyFailedCases`）、版本号写入改由发布检查需求提前完成并在第 1 步核对（SPEC-13 / SPEC-19，`testFirstCheckRequirementContent`、`testPublishStopsWhenVersionNotWritten`）、发布凭证失效定性（BUG-20261215-009）与网页验证 script 启动失败分流（BUG-20261215-010）随新 publish 步携带（携带行为用例 `testPublishAuthClassified`、`testWebAuthScriptStartupFailure`）。无替代行为的删除（候选面板、按条目合并、二次确认、写回步、名称字段）由对应规格直接取消，不再存在可验证行为，无需替代用例；版本计划按编号 / 版本号参与搜索的行为保留但不属本单规格清单（见上方「测试范围说明」）。

**受影响条目文档同步**：REQ-20261211-007 与 REQ-20261207-002 的 test-cases.md 已随本轮淘汰同步——被删用例的 code-ref 引用移除并在原小节标注淘汰去向，统计行更新；两条目均已完成（done），当时的执行记录属历史留痕、保留原样，淘汰原因以本节为准。

### 与 dev 并行修订的合回冲突解决（2026-12-16 合回轮）

本单收口合回 dev 时，两个被淘汰文件在 dev 上有并行修订（modify/delete 冲突），逐文件处置如下：

- `build-publish.test.mjs`：dev 侧修订为 BUG-20261216-003（检查在途断言适配 BUG-20261215-009 后的弹窗 DOM：过渡态占位按钮禁用、`#bldRelGo` 终态才渲染）。该修订的断言对象是旧「发布前检查 → 二次确认」弹窗，弹窗随 SPEC-20 整体删除，修订后的用例无法在新代码上运行；其守护的业务保障「发布在途防重复发起（请求只创建一次）」在新流程仍有效（发布按钮在启动在途时禁用，`doPublishStart` 对运行中版本拒绝重复发起），由本单新登记携带用例 `SC-06 发布启动在途防重复发起`（release-info-tabs）承接。文件维持删除。
- `build-i18n-bug-20261208-001.test.mjs`：dev 侧修订为 BUG-20261216-002（SC-07 绿锚点改用提交门禁行 `.bld-docs-gate` 的自动等待断言，消除英文断言与异步重翻的竞态）。该修订是用例内部的锚点与时序调整，不携带产品行为（该单 design 明确不改界面、不动业务源码）；其断言对象「文档与翻译」页签随 SPEC-03 / SPEC-15 删除，锚点节点 `.bld-docs-gate` 在新四页签结构中不存在，修订无可移植内容。新构建视图的英文界面文案按仓库硬约束集中在 `scripts/web/i18n.js` 中英同步，本单已确认口径为页面用例以中文界面断言、i18n 由词条同步机制守护，不另登记英文页面用例。文件维持删除。

## 具体用例

### SPEC-01 版本计划的名称就是版本号

版本计划的名称就是版本号：新建版本计划只填版本号（例如 `1.0.0`），不再填写版本名称。发布模块的版本页签上直接显示「版本计划编号 · 版本号」，例如 `BLD-20261211-001 · 1.0.0`。版本号格式与现在一致。

用例从两侧钉住：接口侧只传版本号即可创建成功（不再有名称与手选条目），页面侧版本页签文本为「编号 · 版本号」而非旧名称。

```code-ref-js
{"path":"scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs","method":"testCreateVersionByNumberOnly"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs","method":"testVersionTabShowsIdAndVersion"}
```

##### SC-01 只填版本号创建成功且页签显示「编号 · 版本号」

场景：看板有一条已合入条目与一条待接受条目，POST /api/build/version 只带版本号 2.0.2。
输入：版本号文本 `2.0.2`，无名称、无条目清单。
预期：创建返回 200；版本清单里该计划的版本号为 2.0.2；页面版本页签显示 `BLD-20261008-001 · 2.0.2`（旧名称字段不再显示为页签名）。实现前红灯：创建接口 400「版本至少关联一个条目」。

### SPEC-02 版本号即写回文本

版本号即写回文本：版本号就是之后写进项目、填充各处版本字段的文本（例如 `package.json` 的 `version`、插件清单的 `version`），格式与现在保持一致。

创建时填写的版本号原样落进版本计划记录，供发布检查需求写入项目、发布第 1 步核对，不做改写。

```code-ref-js
{"path":"scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs","method":"testCreateVersionByNumberOnly"}
```

##### SC-01 创建后版本计划记录里的版本号与填写文本一致

场景：创建版本计划后读版本清单。
输入：版本号 `2.0.2`。
预期：`versions[0].version === '2.0.2'`，与后续写回 package.json / 插件清单的文本同源（发布侧核对见 SPEC-19 用例）。

### SPEC-03 版本范围自动确定

版本范围自动确定：版本计划关联的条目不再人工选择。未发布的版本，范围是**当前所有已合入的条目**；发布成功时把当时的范围固化到版本计划目录的 `items.json`，此后一直读这个文件。旧的「手选条目、按条目提交合并到 main」机制整体删除（候选面板、添加条目面板及其说明文字），不为未发布的存量版本计划保留兼容路径。

未发布侧：创建时范围自动等于当前已合入条目（待接受条目不进范围）。发布成功侧：范围固化 `items.json`，版本清单随后读它。

```code-ref-js
{"path":"scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs","method":"testCreateVersionByNumberOnly"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs","method":"testPublishThirteenStepsSucceed"}
```

##### SC-01 未发布版本范围自动为当前已合入条目

场景：看板一条已合入条目（待测试且关联提交已合回 dev）加一条待接受条目，只填版本号创建。
输入：无手选条目。
预期：版本清单里 `items` 恰为已合入条目编号数组，待接受条目不出现。实现前红灯：创建接口仍要求手选条目。

##### SC-02 发布成功时范围固化 items.json

场景：四项检查就绪的版本一键发布成功后，读版本计划目录 `items.json` 与版本清单接口。
输入：唯一已合入条目 REQ-20261001-001。
预期：`items.json` 含该条目；版本清单接口的 `items` 读自固化结果。

### SPEC-04 页签内容

页签内容：第一个页签名叫「基本信息」，包含基本信息区和变更记录区。

页面结构契约：版本计划内页签恰为四个，第一个是「基本信息」。

```code-ref-js
{"path":"scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs","method":"testInfoTabLayoutAndFields"}
```

##### SC-01 版本计划内页签为基本信息/清单对比/发布/需求和 Bug

场景：打开发布模块选中版本计划，读页签元素。
输入：一条版本号 2.0.2 的版本计划。
预期：`[data-step]` 依次为 `info / diff / release / items`（基本信息 / 清单对比 / 发布 / 需求和 Bug），旧的「选择条目与提交 / 挑选合并 / 文档与翻译」页签不存在。实现前红灯：旧结构没有 info 页签。

### SPEC-05 变更记录读 CHANGELOG

变更记录读 CHANGELOG：变更记录直接从项目根的 `CHANGELOG.md` 里按版本号取对应的那一段（该版本号的标题到下一个版本标题之间）；英文界面读 `CHANGELOG_en.md`。页签上只做引用展示，不提供编辑。

服务侧钉「按版本号取段、不跨段、英文读 _en 文件」，页面侧钉引用展示。

```code-ref-js
{"path":"scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs","method":"testChangelogServiceByVersion"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs","method":"testChangelogQuotedAndMissingHint"}
```

##### SC-01 按版本号取到本段且不跨段，英文读 CHANGELOG_en.md

场景：项目根 CHANGELOG.md / CHANGELOG_en.md 各含 2.0.2 与 2.0.1 两段；请求 GET /api/build/changelog。
输入：`id=<2.0.2 的版本计划>`，`lang` 缺省与 `lang=en`。
预期：缺省返回 2.0.2 段内容（不含 2.0.1 段）；`lang=en` 返回英文段内容。实现前红灯：接口不存在（404）。

### SPEC-06 找不到版本号时提示尚未生成

找不到版本号时提示尚未生成：`CHANGELOG.md` 里没有这个版本号时，变更记录区显示提示「变更记录尚未生成」，不显示任何变更内容。

服务侧返回 missing 标记且不带正文；页面侧显示提示文案。

```code-ref-js
{"path":"scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs","method":"testChangelogServiceByVersion"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs","method":"testChangelogQuotedAndMissingHint"}
```

##### SC-01 无对应版本号段时标记未生成且页面显示提示

场景：创建 9.9.9 版本计划（CHANGELOG 无该段），请求变更记录接口并打开页面基本信息页签。
输入：`id=<9.9.9 的版本计划>`。
预期：接口返回 `missing: true` 且无 `text`；页面显示「变更记录尚未生成」，不显示其他版本段内容。

### SPEC-07 基本信息字段

基本信息字段：创建时间、版本计划状态、版本稳定性。版本计划状态的取值与现状一致（计划中 / 已发布 / 失败等）。

基本信息区三个字段齐备，随 SPEC-04 的页面用例断言。

```code-ref-js
{"path":"scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs","method":"testInfoTabLayoutAndFields"}
```

##### SC-01 基本信息区显示创建时间/版本计划状态/版本稳定性

场景：打开基本信息页签读面板文本。
输入：一条计划中的版本计划。
预期：文本含「创建时间」「版本计划状态」「版本稳定性」。

### SPEC-08 稳定性的定义

稳定性的定义：只要有需求或 Bug 处于**已接受（含完善中）、已计划、开发中（含已上报未合入）**，则为「版本未稳定」；没有任何条目处于这几个状态，则为「版本稳定」。待接受的需求与 Bug、已合入、已完成都不计入。

两个方向的正反用例：进行中状态判未稳定；静止状态（待接受 / 已完成 / 已合入）判稳定。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testStabilityCountsActiveItems"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testStabilityIgnoresQuietStates"}
```

##### SC-01 有已接受/已计划/开发中条目时判未稳定

场景：看板各有 accepted / planned / in-progress（未上报）条目一枚，创建版本计划。
输入：三类进行中条目。
预期：版本清单 `stability.stable === false`。实现前红灯：清单不带稳定性字段。

##### SC-02 待接受/已完成/已合入条目不影响稳定

场景：看板只有 submitted / done / 已合入（待测试且关联提交在 dev）三类条目，创建版本计划。
输入：三类静止条目。
预期：`stability.stable === true`。

### SPEC-09 展示

展示：未稳定用红色文字显示「版本未稳定，不建议发布」；稳定用绿色文字显示「版本稳定，可以准备发布」。

页面按稳定性结果显示对应文案（红 / 绿配色在演示稿与实现中沿用，用例钉文案与出现条件）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs","method":"testStabilityShowsUnstable"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs","method":"testStabilityShowsStable"}
```

##### SC-01 未稳定时显示「版本未稳定，不建议发布」

场景：看板有一条已接受条目，打开版本计划基本信息页签。
输入：稳定性 = 未稳定。
预期：页面出现「版本未稳定，不建议发布」。实现前红灯：旧结构无该文案。

##### SC-02 稳定时显示「版本稳定，可以准备发布」

场景：看板只有待接受条目（不计入），打开基本信息页签。
输入：稳定性 = 稳定。
预期：页面出现「版本稳定，可以准备发布」。

### SPEC-10 稳定性不靠定时轮询判定

稳定性不靠定时轮询判定：稳定性由**条目状态变化**驱动，不设每 2 秒一次的检查。任何需求或 Bug 的状态发生变化（创建、接受、移入计划、认领、上报、合回、退回、完成等），以及新建版本计划、看板服务启动时，系统重新判定每个未发布版本的稳定性并落盘。界面上稳定性只是读这个结果，随看板现有的刷新显示，不增加专门的请求。这样即使没有人打开看板页面，该触发的发布检查需求也不会漏。

用例经状态流转接口驱动变化（接受 → 未稳定、驳回 → 稳定），每步核对接口结果与 version.json 落盘——服务端在状态变化时重判定并持久化，不经页面轮询。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testStabilityRerunsOnStatusChange"}
```

##### SC-01 状态变化后稳定性重判定并落盘 version.json

场景：只有待接受条目时创建版本计划（稳定），经看板状态接口接受条目、再驳回接受。
输入：POST /api/item/<id>/status 两次流转。
预期：接口稳定性 稳定 → 未稳定 → 稳定；version.json 落盘的 `stability.stable` 与接口一致。实现前红灯：清单与落盘均无稳定性。

### SPEC-11 每次由不稳定变稳定时自动创建发布检查需求

每次由不稳定变稳定时自动创建发布检查需求：重新判定稳定性时（见 SPEC-10），发现版本**从不稳定变为稳定**，系统自动创建一条需求，标题为「<版本号> 发布检查第 X 次」（例如 `1.0.1 发布检查第 1 次`）。X 按该版本计划下最近一条发布检查需求的序号加 1，没有则为 1。版本计划创建时就已经稳定的，同样触发第 1 次。创建的需求是普通的待接受需求，由人工接受后走正常流程。「每次」指每经历一段未稳定、再变回稳定，就触发一次；同一段稳定期间不重复触发。

两个触发入口各一例：创建即稳定、不稳定变稳定。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testPublishCheckCreatedWhenStableAtCreate"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testPublishCheckCreatedOnUnstableToStable"}
```

##### SC-01 创建即稳定同样触发第 1 次

场景：看板只有待接受条目（不计入未稳定），只填版本号创建。
输入：创建时即稳定。
预期：看板出现标题「2.0.2 发布检查第 1 次」的待接受需求。实现前红灯：无发布检查需求机制。

##### SC-02 从不稳定变为稳定触发第 1 次

场景：看板有一条已接受条目（创建时未稳定），创建后经状态接口驳回接受使其变稳定。
输入：accepted → submitted 流转。
预期：创建时无发布检查需求；变稳定后出现「2.0.2 发布检查第 1 次」。

### SPEC-12 再次触发的条件

再次触发的条件：发布检查需求创建之后，如果又有新的 Bug 或新的代码合入使版本变为未稳定，等它再次变为稳定时，再自动创建下一条发布检查需求。发布检查需求自身及其合回不算「未稳定」，不会因为它的存在或完成而再次触发。

序号递增与「同一段稳定期间不重复触发」由一例覆盖：第一段稳定触发第 1 次；同段内再次接受不新增；第二段稳定触发第 2 次。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testPublishCheckRetriggerIncrements"}
```

##### SC-01 再次经历未稳定→稳定时序号递增

场景：已接受 + 待接受两条；创建 → 驳回 1（第 1 次）→ 接受 2（不新增）→ 驳回 2（第 2 次）。
输入：两次 accepted→submitted 流转夹一次 submitted→accepted。
预期：发布检查需求恰好两条，标题依次为「第 1 次」「第 2 次」。

### SPEC-13 第一次检查的内容

第一次检查的内容：

（子项：把版本号写入项目源码里所有带版本字段的位置并提交到 dev，写回范围与 BUG-20261215-012 修完的范围一致；按当前已合入条目逐份核对发布文档是否需要优化，文档清单与「文档与翻译」页签一致；`LICENSE.md` 不存在时默认按 MIT 协议准备。）用例钉说明文档中的关键要求：版本号写入要求、依据条目、文档清单、MIT 缺省协议；写入与提交动作由 Agent 在开发该需求时执行，属人工验收的开发行为。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testFirstCheckRequirementContent"}
```

##### SC-01 第一次发布检查需求说明含版本号/依据条目/文档清单/MIT

场景：一条已合入条目 + 一条待接受条目（创建即稳定），读第 1 次发布检查需求 README。
输入：版本号 2.0.2、依据条目 REQ-20261001-001。
预期：说明含「第 1 次」、依据条目编号、要写入的版本号、CHANGELOG 等文档清单、翻译要求、LICENSE.md 按 MIT 准备。

### SPEC-14 后续检查的内容

后续检查的内容：第二次及以后不再是全量文档比对，只针对**上一条发布检查需求创建之后新建的 Bug**（按条目创建时间判断）看哪里需要修正。

第二例钉「只依据第 1 次之后新建的 Bug」。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testSecondCheckRequirementContent"}
```

##### SC-01 第二次发布检查只写明第 1 次之后新建的 Bug

场景：第 1 次触发后新建一条 Bug，再次经历未稳定→稳定触发第 2 次，读第 2 次 README。
输入：POST /api/new 新建 Bug（创建时间晚于第 1 次）。
预期：第 2 次说明含「第 2 次」与新建 Bug 编号，不再列已合入条目依据。

### SPEC-15 文档的修改与翻译在 AI 开发阶段完成

文档的修改与翻译在 AI 开发阶段完成：需要优化的文档由 Agent 在开发这条需求时修改，不存在的文档自动创建，并完成各语言翻译；翻译流程沿用现在「文档与翻译」页签的翻译流程。

用例核对发布检查需求说明写明翻译要求（Agent 据此在开发阶段执行）；文档修改与翻译动作本身属开发阶段行为，不在分析阶段实现。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testFirstCheckRequirementContent"}
```

##### SC-01 发布检查需求说明写明翻译沿用文档与翻译流程

场景：同 SPEC-13 SC-01 的第 1 次需求 README。
输入：第 1 次触发。
预期：说明含「翻译」要求（完成各语言翻译、沿用「文档与翻译」页签流程）。

### SPEC-16 生成内容留痕

生成内容留痕：发布检查需求的说明里写明本次是第几次、依据哪些已合入条目（第一次）或哪些 Bug（后续）、文档清单与每份的处理结论，便于人工核对。

第 1 次与第 2 次两例分别核对留痕要素。

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testFirstCheckRequirementContent"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs","method":"testSecondCheckRequirementContent"}
```

##### SC-01 第几次与依据、文档清单在说明中留痕

场景：第 1 次（依据已合入条目）与第 2 次（依据新建 Bug）各读一次说明。
输入：两轮触发。
预期：说明分别写明「第 1 次 / 第 2 次」、依据清单与文档清单。完整措辞形态属开发阶段呈现细节（见「用例统计 · 测试范围说明」）。

### SPEC-17 对比范围

对比范围：这个页签列出 dev 与 main 之间、**要随本次构建发布的文件**的对比，以 main 为基准，看 dev 相对 main 多了什么、改了什么、删了什么。不在构建产物里的文件（开发用测试、工具脚本等）不列。每行显示文件路径与变更类型（新增 / 修改 / 删除），点开可以看具体内容差异，差异的展示方式沿用「代码变更明细」的做法，直接显示在面板上，不用弹层。

服务侧钉「以 main 为基准、只列随构建发布文件、每行带路径与变更类型」；行内差异展示交互见 UC-01。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs","method":"testReleaseDiffGroupsShippedChanges"}
```

##### SC-01 以 main 为基准列出发布文件与变更类型

场景：dev 相对 main 有配置/公开接口/产品文档/内部实现/测试五类改动，创建版本计划后请求 GET /api/build/release-diff。
输入：package.json 改（M）、commands/release.md 增（A）、README.md 改（M）、CHANGELOG.md 删（D）、内部实现与测试各一处。
预期：返回的分组行恰为前三类文件与 M/A/D 标记；`scripts/` 下的内部实现与测试不出现在任何分组。实现前红灯：接口不存在。

### SPEC-18 按三类分组列出

按三类分组列出：

（子项：配置变更——项目配置类文件；公开接口变更——对外暴露接口有变化的文件，内部实现改动不归此类也不在清单对比里列出；产品文档变更——根目录发布文档、语言变体与 SKILL 文档。某类没有变化时显示该类「无变更」。）用例钉三类归属边界与空组形态。

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs","method":"testReleaseDiffGroupsShippedChanges"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs","method":"testReleaseDiffEmptyWhenOnlyInternalChanges"}
```

##### SC-01 三类各自只收自己的文件，空组返回空

场景：同 SPEC-17 SC-01 的多类改动，核对各分组内容。
输入：三类文件各就各位。
预期：配置=package.json；公开接口=commands/release.md；产品文档=README.md 与 CHANGELOG.md；内部实现改动后三组全空（另例）。

### SPEC-19 发布前的四项检查是动作清单的前四步

发布前的四项检查是动作清单的前四步：不再有单独的「发布前检查」区域。点「发布」后先依次执行下面四项检查，任何一项不通过就停在这里，后面的步骤不执行：

（四项：版本号已写入 dev；依赖库版本已发布到包仓库；项目版本号与远端无冲突；dev 是干净的。）用例两例：十三步顺序里前四步是检查；版本号未写入 dev 时停在第一步、其余保持未执行。

```code-ref-js
{"path":"scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs","method":"testPublishThirteenStepsSucceed"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs","method":"testPublishStopsWhenVersionNotWritten"}
```

##### SC-01 四项检查就绪时发布按十三步成功

场景：dev/main 版本文件 2.0.2、依赖相对 main 无变化、远端无该版本号、唯一条目已合入且无在途任务；创建发布运行并直接启动（不再要求预检令牌）。
输入：POST /api/build-publish/from-build + POST /api/build-publish/run/<id>/start。
预期：动作清单十三步且前四步为检查（version-check / deps-check / remote-version / dev-clean），无「写回版本号并提交」步；发布成功。实现前红灯：创建与启动均 400。

##### SC-02 版本号未写入 dev 时停在第一步

场景：dev/main 版本文件为 1.2.2（第 1 步不通过），直接启动发布。
输入：同上接口，版本文件 1.2.2。
预期：运行失败收尾，version-check 步失败，其余十二步保持未执行。

### SPEC-20 发布按钮

发布按钮：「发布」按钮不以检查通过为前提，点击后直接开始执行动作清单，不弹二次确认；由前四步检查拦住不该发布的版本。现在的「自动检查 → 二次确认」入口和弹窗整体取消。

接口契约侧钉「直接启动、不再要求预检令牌」——启动请求本身即点「发布」的服务端等价物，不再有检查与确认两段；页面按钮可点形态与弹窗取消的界面细节见 UC-01 与 ui-demo 演示。

```code-ref-js
{"path":"scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs","method":"testPublishThirteenStepsSucceed"}
```

##### SC-01 无预检无二次确认直接启动动作清单

场景：不经任何预检与确认，直接 from-build + start 启动发布运行。
输入：一条计划中（新口径）的版本计划。
预期：start 返回 200 并开始执行动作清单（旧契约要求先 precheck 取令牌，红灯）。

### SPEC-21 动作顺序

动作顺序：点击「发布」后按下面的顺序执行十三个步骤，每一步失败都不执行后面的步骤：

（十三步：①检查版本号已写入 dev ②检查依赖库版本已发布到包仓库 ③检查项目版本号与远端无冲突 ④检查 dev 是干净的 ⑤dev 全量测试 ⑥dev 本地打包（产物即删）⑦合并 dev 到 main（合并前再核对 dev 干净）⑧main 全量测试 ⑨main 本地打包（保留产物）⑩打 `v<版本号>` 标签 ⑪推送 dev、main 与标签 ⑫版本计划置为已发布 ⑬发布到上架目标。）用例钉十三步键顺序与各步事实（标签、推送、产物去留）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs","method":"testPublishThirteenStepsSucceed"}
```

##### SC-01 十三步按序执行且各步事实成立

场景：四项检查就绪的版本一键发布成功后读运行记录、git 引用与运行目录。
输入：npm test 打桩全过、测试远端挂 git 命令边界。
预期：步骤键依次为 version-check / deps-check / remote-version / dev-clean / dev-test / dev-pack / merge / main-test / main-pack / tag / push / released / publish；main 含 dev 提交、`v2.0.2` 标签指向 main；dev、main、v2.0.2 都推到远端；运行目录只保留 main 打包产物（dev 打包产物已删）。

### SPEC-22 失败即停、从失败步骤重试

失败即停、从失败步骤重试：全量测试失败时只自动重跑**失败的用例**一次（不重跑整个全量），重跑通过则视为该步通过并记下重跑情况；重跑仍失败才算这一步失败。其余步骤没有自动重跑。任一步失败，运行记录标出失败的那一步和原因，后面的步骤保持未执行。界面的重试按钮从失败的那一步继续，已成功的步骤不重做。

两例：失败用例只重跑一次且命令指向失败用例；检查不通过即停在失败步、后续未执行（与 SPEC-19 共用）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs","method":"testPublishRerunsOnlyFailedCases"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs","method":"testPublishStopsWhenVersionNotWritten"}
```

##### SC-01 全量测试失败只重跑失败用例一次并留痕

场景：dev 全量测试第一次回 1 个失败用例（SC-RERUN-DEMO），之后全过；直接启动发布。
输入：npm test 打桩按次数回包。
预期：发布最终成功；dev-test 步已完成且 rerun 留痕含失败用例名；恰好一条重跑命令的参数指向该失败用例（非重跑全量）。

### SPEC-23 不再在发布时写回版本号

不再在发布时写回版本号：现在动作清单里的「写回版本号并提交」一步取消（版本号已由发布检查需求提前写到 dev，并在第 1 步检查里核对）。main 上不再另写版本号提交。

十三步键清单断言不含 writeback（与 REQ-20261212-005 的旧七步对照）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs","method":"testPublishThirteenStepsSucceed"}
```

##### SC-01 动作清单不含写回版本号步

场景：同 SPEC-21 SC-01 的运行记录。
输入：十三步发布成功。
预期：步骤键清单无 `writeback`；main 不产生版本号写回提交（main 与 dev 指向同一合并结果）。

### SPEC-24 条目清单自动读取

条目清单自动读取：页签列出本版本计划关联的需求与 Bug。版本已发布的，读版本计划目录下的 `items.json`；未发布的，自动读取当前已合入的条目。不需要用户手动选择，列出的条目可点开详情。

未发布侧与已发布侧各一断言（与 SPEC-03 共用用例）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs","method":"testCreateVersionByNumberOnly"}
```

```code-ref-js
{"path":"scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs","method":"testPublishThirteenStepsSucceed"}
```

##### SC-01 未发布自动读已合入、已发布读 items.json

场景：未发布版本读清单接口（自动范围）；发布成功后版本清单的条目清单与 items.json 固化结果一致。
输入：唯一已合入条目 REQ-20261001-001。
预期：两个阶段 `items` 的条目编号均为该条目，无需任何手动选择。

## 携带行为用例（开发阶段新增登记，2026-12-16）

本单重写发布模块时按「沿用」口径携带两项此前已合入 dev 的修复：发布步的凭证失效定性（BUG-20261215-009 的 404 + 登录态查询定性口径）与网页验证的 script 启动失败分流（BUG-20261215-010）。两项行为的目标代码在新流程里存活，但原修复的用例驱动旧发布页签（预检、二次确认面板），随旧机制淘汰——开发阶段新登记以下两例，把携带行为钉在新流程的接口契约上（服务端契约用例，不开页面）。这两个用例写出时即为绿灯（按已实现的携带行为编写），不属红灯口径。

### 携带行为：发布步凭证失效定性（BUG-20261215-009 携带）

```code-ref-js
{"path":"scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs","method":"testPublishAuthClassified"}
```

##### SC-AUTH-01 发布步 404 配合 whoami 未登录被定性为凭证失效

场景：package.json 配置发布仓库，npm publish 回真实事故形态的 E404，npm whoami 回 E401（凭证失效），创建发布运行并直接启动。
输入：【边界】publish 恒回 E404、whoami 恒回 E401。
预期：运行失败收尾且失败停在 publish 步（前十二步完成）；publish 步带 authRequired 标记；运行错误消息定性凭证失效并点名发布仓库（kind 为 npm-auth）；完整原始 404 stderr 随运行错误留痕；404 后恰好补一次 whoami 查询。

### 携带行为：网页验证 script 启动失败分流（BUG-20261215-010 携带）

```code-ref-js
{"path":"scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs","method":"testWebAuthScriptStartupFailure"}
```

##### SC-WEB-01 网页验证 script 启动失败给出包装命令提示

场景：npm publish 回 EOTP 拒绝（publish 步带 otpRequired），script 用户命令无输出、以「tcgetattr」报错行退出 1；启动发布后请求网页验证。
输入：【边界】publish 恒回 EOTP；script 启动即报错退出。
预期：script 以真实终端形态（`-q /dev/null npm publish … --browser=false`）恰好发起一次；运行失败且错误消息为「无法启动终端包装命令 script」并带原始报错行，不含「该账号可能仅支持验证器验证码」的账号能力表述（kind 为 web-auth）。

### 携带行为：发布启动在途防重复发起（BUG-20261216-003 防重契约携带，2026-12-16 合回冲突轮登记）

旧「检查在途防重与关闭保护」用例（SC-BUILD-PUBLISH-03）守护的弹窗 DOM 随 SPEC-20 删除，但其「在途防重复创建」的业务保障在新发布流程仍有效：点「发布」后 from-build 响应在途时发布按钮禁用（busyStart），运行中版本拒绝重复发起。本例把该契约钉在新流程的页面形态上（登记原因与 dev 侧修订的处置见「用例淘汰」节「与 dev 并行修订的合回冲突解决」）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs","method":"testPublishStartBusyGuard"}
```

##### SC-BUSY-01 发布启动在途防重复发起且失败后不误启动

场景：from-build 响应被闸门挂起（放行后回 500），点「发布」后观察在途窗口，放行后核对失败展示。
输入：【边界】from-build 响应在途挂起；放行回 500。
预期：在途时发布按钮禁用并显示「启动中…」，from-build 请求恰好创建 1 次；放行后错误条展示失败原因、按钮恢复可点且文案回「发布」，from-build 仍 1 次，未发起任何 start（失败即停，不误启动）。

## 场景登记

- SCEN-01 只填版本号创建版本计划，页签显示「编号 · 版本号」（对应：SPEC-01 SC-01）
- SCEN-02 未发布版本范围自动为当前已合入条目，待接受条目不进范围（对应：SPEC-03 SC-01 SPEC-24 SC-01）
- SCEN-03 发布成功固化范围到 items.json 并作为条目清单读取（对应：SPEC-03 SC-02 SPEC-24 SC-01）
- SCEN-04 进行中条目判未稳定、静止条目不计入（对应：SPEC-08 SC-01 SC-02）
- SCEN-05 条目状态变化驱动稳定性重判定并落盘（对应：SPEC-10 SC-01）
- SCEN-06 创建即稳定与不稳定变稳定均触发第 1 次发布检查需求（对应：SPEC-11 SC-01 SC-02）
- SCEN-07 再次经历未稳定→稳定时序号递增，同段稳定不重复触发（对应：SPEC-12 SC-01）
- SCEN-08 第一次发布检查说明留痕：第几次、依据条目、版本号、文档清单、翻译、MIT（对应：SPEC-13 SC-01 SPEC-15 SC-01 SPEC-16 SC-01）
- SCEN-09 第二次发布检查只针对之后新建的 Bug（对应：SPEC-14 SC-01 SPEC-16 SC-01）
- SCEN-10 清单对比以 main 为基准、三类分组、内部实现与测试不列（对应：SPEC-17 SC-01 SPEC-18 SC-01）
- SCEN-11 一键发布十三步按序执行、四项检查是前四步（对应：SPEC-19 SC-01 SPEC-21 SC-01 SPEC-20 SC-01 SPEC-23 SC-01）
- SCEN-12 检查不通过停在失败步、后续保持未执行（对应：SPEC-19 SC-02 SPEC-22 SC-01）
- SCEN-13 全量测试失败只自动重跑失败用例一次（对应：SPEC-22 SC-01）
- SCEN-14 页面四页签结构、基本信息字段与稳定性红绿文案（对应：SPEC-04 SC-01 SPEC-07 SC-01 SPEC-09 SC-01 SC-02）
- SCEN-15 变更记录按版本号引用展示、缺失提示尚未生成（对应：SPEC-05 SC-01 SPEC-06 SC-01）
- SCEN-16 发布启动在途防重复发起、失败回收不误启动（对应：携带行为 SC-BUSY-01）
