# 测试用例 — BUG-20261221-008 批量合回：根文档默认随收口进 dev

## 用例统计

- **总数**：9 例，全部登记红灯（每例都断言本单新行为——未声明根文档默认随收口进 dev、反向声明带回、回执去向清单、文档新口径——在现行实现下必然失败）。
- **按预期行为分布**：EXPECT-01 ×4（SC-01～SC-04）；EXPECT-02 ×1（SC-05）；EXPECT-03 ×1（SC-06）；EXPECT-04 ×3（SC-07～SC-09）；EXPECT-05、EXPECT-06 为行为不变项与护栏不变量，豁免专用用例（见各条目内说明）。
- **涉及文件与方法**：
  - 新增 `scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs`（3 例：批量串行合回、反向声明带回、回执去向）；
  - 新增 `scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs`（2 例：batch.md 与 closeout.md 新口径）；
  - 修订 `scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` SC-03（未声明 GUIDE.md 改断言随 doc 组进 dev）；
  - 修订 `scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs` SC-07（未提交未声明 GUIDE.md 改断言进 dev）；
  - 修订 `scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` SC-02（closeout.md 文案断言改新口径）；
  - 修订 `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` SC-08（根 README.md 改断言随 doc 组进 dev）。
- **用例影响（规格变化 → 修订动作）**：默认值翻转使「未提交且未登记/未声明的根第一层文档带回主仓保持未提交」变为「随本单文档组进 dev」。上述 4 例既有用例的该断言整组翻转（输入不变、预期改为进 dev + 主仓无未提交差异），原因与逐例变化见 design.md「影响面」表；其余用例核查不受影响（依据同见 design.md）。
- **护栏修订（保持绿灯、不登记红灯）**：`worktree-lifecycle-req-20261125-005.test.mjs` 的 BUG-20261203-006 兜底闸用例（分析侧迁三个，开发侧补迁第四个「只改根发布文档没有实现时合回照常完成」——旧断言未声明根文档带回主仓，新默认下必红，按同款声明语义迁移）与 `worktree-cleanup-release-bug-20261204-004.test.mjs` SC-10/23/24 夹具，根文档改用 `atb:root-docs-hold` 声明表达「归还」语义——新旧行为下都保持原断言成立，属语义迁移不是新行为。
- **登记用例执行命令**（范围限定本单文件，工作区根执行）：
  - `node --test scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs`
  - `node --test scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs`
  - `node --test scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs`
  - `node --test scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs`
  - `node --test scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs`
  - `node --test scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`
- **当前红绿结果**：9 例登记用例全部红灯（断言失败 ERR_ASSERTION、退出码 1、stderr 为空，2026-12-21 在条目工作区实测）；lint（0 错误 0 警告）通过；护栏修订用例保持绿灯（worktree-lifecycle 全文件 69 例 68 绿 1 红（即修订的 SC-08）、worktree-cleanup-release 20 例全绿）。红灯原因均为未实现的新行为，可作开发输入；无缺依赖、解析失败或环境穿透形态的伪红灯。
- **开发阶段红绿结果（2026-12-21 实施后实测）**：9 例中 8 例绿灯（SC-02～SC-09）；lint 通过；护栏用例全绿（worktree-lifecycle 69/69、worktree-cleanup-release 20/20）。**SC-01 仍红，失败点不在本单分组行为而在测试世界能力缺口**：夹具让两条条目改同一批根文档（互不重叠区域），依赖同步 dev 时行级三方自动合并；litenvi-node 1.3.0 mock git 的 merge 是文件级三方合并（`f_applyTreeDelta`），同文件两单改动同步 dev 必然冲突（实测「同步 dev 冲突：FEATURES.md」；独立探针证实不相邻行改动也判冲突）。真实 git 可自动合并、生产行为正确；按 atb-dev v2 能力缺口流程交回分析（建议 litenvi-node 上游补 mock git 行级合并，或经用户批准后修订该夹具），完整证据见 design.md「实施记录」与 `runtime/dispatch/runs/run-20261221-1332/`。
- **重新分析轮红绿结果（2026-12-21，夹具修订后在工作区实测）**：SC-01 夹具改为两条先后开发、先后合回（同步 dev 天然跳过，mock 世界不再触发文件级合并），其 EXPECT-01 断言组全绿——两轮合回无失败条目、第一条合回后主仓无未提交差异、dev 树含两单根文档改动、回执之外的工作区行为全部符合新默认；SC-02～SC-09 绿灯；护栏全绿（worktree-lifecycle 69/69、worktree-cleanup-release 20/20）；lint 0 错误 0 警告。**SC-01 仅预期 6 红，且为新发现的业务实现缺陷（有效断言红灯，作开发输入，非 mock 缺口）**：`atb report` 先把未提交改动收编为现场保存提交并同步 dev（core.mjs 约 1624-1628 行），`run receipt` 才装配回执并读工作区 porcelain 预判延迟合回的 rootDocs（batch.mjs `i_finishRun` 约 725-745 行）——此刻 porcelain 只剩条目目录内 test-report.md，清单恒为空，「延迟合回回执先给文件与去向」（EXPECT-03）在该模式从未达成；既有用例从未跑到该断言（原 SC-01 在预期 1 提前红，其余用例均为当场合回路径）。诊断与修订后的机制建议见 design.md「重新分析修订」第 2 点。
- **测试数据形状说明**：SC-01 的两条条目按真实开发顺序先后开发、先后合回（每轮 mergeback 后按调度口径 `loop fulltest --result pass` 归档，loop 回空闲再开下一轮）：第二条在前一条合回后的最新 dev 上继续改同一批根文档，改动按「当前内容 → 新内容」变换而不是整份覆盖基线。这样合回前的同步 dev 按 merge-base 判定天然跳过，全程不发生内容合并——同批并发形态下第二条同步必须合并同名文件，litenvi-node 1.3.0 mock git 是文件级三方合并必然冲突（能力缺口）；串行形态让红点只落在「带回残留挡住下一条」与「延迟合回回执 rootDocs」上，不混入同步冲突。重叠改同一批文件是判别力来源（合回冲突检查是「本单将写入路径 ∩ 主仓未提交路径」的交集判定，错开文件旧默认也不再挡下），不可错开；详见 design.md「重新分析修订」。
- **开发第 2 轮红绿结果（2026-12-21，修复延迟合回回执 rootDocs 恒空后在工作区实测）**：9 例登记用例全部绿灯（SC-01 含原红的预期 6——两笔延迟合回回执的 rootDocs 均把 README.md、FEATURES.md 记为 dev-doc-group 无 hash；SC-02～SC-09 不变全绿）；lint 0 错误 0 警告；护栏全绿（worktree-lifecycle 69/69、worktree-cleanup-release 20/20）。修复内容见 design.md「开发第 2 轮」。护栏外延核查：`mergeback-rerun-failed-bug-20261217-014`（4 例）与 `doc-config-closeout-bug-20261217-023` SC-06 在条目工作区布局下失败，但失败点全在用例装配第一跳的 npm 依赖检查（先于任何断言与本单代码路径），同批文件在主仓布局 5/5 全绿——属既有测试装配对工作区布局的适配缺口（121/126 个 mock-agent 测试文件同影响），不是本单行为回归，已登记 BUG-20261221-012 交人工排期，未就地改他单用例。

## 具体用例

### EXPECT-01 未声明的根文档改动默认随本单收口进 dev

条目工作区里未提交、且条目 README 没有 `atb:root-docs-hold` 反向声明的根第一层文档改动（根目录 `.md` 与无扩展名 `LICENSE`），收口合回时随本单文档组提交进 dev；「带回主仓保持未提交」不再是默认结果。同批多条条目都改同一批根文档且未提交未声明时，一次 `atb loop mergeback` 各条全部合回成功，合回结束后主仓 `git status` 不出现根目录文档的未提交差异。

#### 正常流程

##### SC-01 前一条合回后的根文档不再挡住后一条合回

对应 EXPECT-01 批量场景（2026-12-21 重新分析修订夹具：同批并发一次合回在测试世界不可行——第二条同步 dev 必须合并同名文件，mock git 文件级三方合并必然冲突；改为两条先后开发、先后合回，每轮 mergeback 后按调度口径归档全量测试；判别力不变，理由与逐点对照见 design.md「重新分析修订」）。前置：内存 Git 世界 dev 基线含 README.md 与 FEATURES.md，两条已计划条目；输入：第一条在工作区改这批根文档与实现文件、不提交不声明，report 延迟合回后执行 `loop mergeback` 并归档首轮全量测试；第二条在合回后的最新 dev 上继续改同一批根文档（按当前内容变换）、不提交不声明，再 report、`loop mergeback`；预期：两轮合回均无失败条目（各 `merged=1, failed=0`）、第一条合回后主仓 porcelain 即无未提交差异（旧默认在这里带回残留，正是挡住第二条的东西）、合回结束后同样无差异、两单各有触及 README.md 的 doc 提交且 dev 树含两单改动、FEATURES.md 同样、实现进 dev 且 dev 检出含两单实现文件、两笔回执 rootDocs 把两个根文档记为 dev-doc-group（延迟合回无 hash）、工作区删除；独立观测：`git status --porcelain`、`git show HEAD:<文件>`、回执 JSON。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs",
  "method": "testBatchMergebackRootDocsRideDev"
}
```

##### SC-02 单条条目的未声明 GUIDE.md 随收口进 dev（修订既有用例）

对应 EXPECT-01 单条形态（修订自 REQ-20261213-003 SC-03）。前置：dev 基线含 FEATURES.md、GUIDE.md、docs/notes.md，条目登记标记列出 FEATURES.md 与带目录分隔的 docs/notes.md；输入：工作区同时改源码、FEATURES.md、未声明的 GUIDE.md、docs/notes.md，上报即合回；预期：未声明的 GUIDE.md 出现在 dev 的 doc 组提交且含本单小节、主工作区无 GUIDE.md 未提交改动（原断言「不进任何提交、带回主仓」按新默认翻转）；docs/notes.md 维持业务归组；修订原因见 design.md「影响面」。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs",
  "method": "testUnregisteredPathsUnaffected"
}
```

##### SC-03 未提交未声明的产品文档随收口进 dev（修订既有用例）

对应 EXPECT-01 的「已提交 + 未提交未声明并存」形态（修订自 REQ-20261216-001 SC-07）。前置：dev 基线含 DESIGN.md 与 GUIDE.md，条目无登记标记；输入：工作区合规提交 DESIGN.md 改动、GUIDE.md 只改不提交，上报即合回；预期：两者都进 dev 的 doc 组提交且含本单小节，主工作区无两者未提交遗留（GUIDE.md 原断言「带回主仓」按新默认翻转）；修订原因见 design.md「影响面」。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs",
  "method": "testCommittedAndUncommittedDocsSplit"
}
```

##### SC-04 根目录 README.md 的改动随收口进 dev（修订既有用例）

对应 EXPECT-01 的根 README.md 形态（修订自 REQ-20261125-005 SC-08）。前置：基线仓库根有 README.md；输入：认领后在工作区改根 README.md 并写实现，report 即收口；预期：dev 有触及根 README.md 的 doc 组提交、看板目录 README.md 是工作区版本且无未提交差异、工作区删除（原断言「根文档不进任何提交、带回看板目录保持未提交」按新默认翻转）；修订原因见 design.md「影响面」。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs",
  "method": "testRootReleaseDocsReturnUncommitted"
}
```

### EXPECT-02 人工出口：声明暂不进 dev 的根文档带回主仓并点名

条目 README 用独占一行 `<!-- atb:root-docs-hold 路径… -->`（路径为相对仓库根的根目录文件名、空格分隔，语法与现行登记标记相同）声明「暂不进 dev」的根文档后，该条目对这些文档的改动不进任何 dev 提交，合回后带回主仓保持未提交，收口输出（回执的根文档去向清单）说明是哪个条目的哪些文件、为什么没有提交。已在工作分支普通提交里的根文档不受声明影响，仍随文档组进 dev。现行登记标记 `atb:root-docs` 保留；同一文档同时出现在两个标记里时按「暂不进 dev」处理。

#### 正常流程

##### SC-05 反向声明的 GUIDE.md 带回主仓且回执点名 held

对应 EXPECT-02。前置：dev 基线含 GUIDE.md；输入：工作区在条目 README 追加 `<!-- atb:root-docs-hold GUIDE.md -->` 声明行，改 GUIDE.md 与实现文件且都不提交，上报即合回；预期：收口 committed；GUIDE.md 不进任何本单提交、dev 保持基线；改动带回主仓保持未提交且内容是工作区版本；回执 rootDocs 点名 `GUIDE.md → held`；实现照常进 dev、工作区删除；独立观测：dev 提交路径清单、`git show HEAD:GUIDE.md`、主仓 porcelain 与文件内容、回执 JSON。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs",
  "method": "testHeldRootDocsStayOutOfDevWithNotice"
}
```

### EXPECT-03 回执可核对：根文档去向随回执上抛

上报回执的收口结果里带根目录文档去向清单（rootDocs）：本单改动的每个根文档一条，写明去向——`dev-doc-group`（随本单文档组进 dev；当场合回模式下附承载提交的 hash 与主题行）或 `held`（声明暂不进 dev，带回主仓）；延迟合回模式下回执先给文件与去向，实际提交 hash 随合回结果与 `atb commit log <单号>` 可查；没有根文档改动时清单为空或不出现。串行合回的逐条结果同样带这份清单。

#### 正常流程

##### SC-06 回执点名每个根文档的去向与承载提交

对应 EXPECT-03 当场合回形态。前置：dev 基线含 README.md 与 FEATURES.md；输入：工作区改这两个根文档与实现文件、都不提交不声明，上报即合回；预期：回执 rootDocs 每个改动根文档一条、去向 dev-doc-group、hash 与 dev 上触及该文件的 doc 提交一致、主题行含条目编号；无声明时不出现 held 项；独立观测：回执 JSON 与 dev 提交路径清单互相印证。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs",
  "method": "testReceiptNamesRootDocDestination"
}
```

### EXPECT-04 执行规范与收尾文档按新行为改写

`worker-spec.md`（真源 `skills/atb-req/batch.md`）写明开发子代理对根目录文档改动的处理方式（默认随收口进 dev、反向声明用法、上报后文档去向）；`skills/atb-req/closeout.md` 的「根第一层文档收口三分法」按新行为改写，手动 `/dev` 与批量路线口径一致；中英文如有对应版本一并同步。

#### 正常流程

##### SC-07 执行规范写明默认进 dev、反向声明与回执去向

对应 EXPECT-04 的 batch.md 部分。输入：从 npm 发布快照读取 `skills/atb-req/batch.md`（worker-spec.md 真源，随包分发文本）；预期：写明未声明根文档默认随收口进 dev 不再带回、写明 `atb:root-docs-hold` 反向声明的用法与带回结果、写明回执 rootDocs 去向说明；独立观测：包快照文本断言。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs",
  "method": "testBatchDocDocumentsRootDocDefault"
}
```

##### SC-08 收尾规则改写为带回仅限反向声明

对应 EXPECT-04 的 closeout.md 部分。输入：从 npm 发布快照读取 `skills/atb-req/closeout.md`；预期：写明默认随收口进 dev、写明 `atb:root-docs-hold` 声明后才带回主仓、旧口径「未提交且未登记即带回/保留」从文本删除；独立观测：包快照文本断言。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs",
  "method": "testCloseoutDocumentsHoldOnlyReturn"
}
```

##### SC-09 收尾指南对新口径的交付断言（修订既有用例）

对应 EXPECT-04 的随包收尾指南（修订自 BUG-20261218-025 SC-02）。输入：从 npm 发布快照读取 closeout.md「正常收尾」节；预期：保留登记标记说明、新增反向声明标记与默认进 dev 说明、旧口径断言改为 doesNotMatch；修订原因：原文案断言旧三分法（未提交且未登记即带回），与新默认冲突。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs",
  "method": "testRootDocsRegistrationGuidance"
}
```

### EXPECT-05 合回前验证与合回后复验行为不变

根文档进 dev 不改变合回前验证与合回后复验的执行范围与结论口径；本单关联用例复测与全量测试留痕照旧。

豁免专用用例：行为不变项没有可红的新行为——合回前验证在分组之前执行、不读取根文档分组结果，合回后复验只跑本单登记用例与 lint；EXPECT-01/02/03 的合回流程已真实走完整收口路径并以 committed 收尾（含验证通过才能合回的前置），本项由这些用例的流程覆盖，评审对照 design.md「方案 · 明确不做」核对即可。

### EXPECT-06 升级前既有差异保持原样

升级前已合回条目留在主仓的未提交根文档差异，升级后保持原样，不被自动提交或丢弃；后续条目合回不触碰这些差异。该条目未声明且也改了同一文件时，按既有冲突口径合回失败交人工处理，不静默覆盖。

豁免专用用例：护栏不变量——现行实现不存在提交或丢弃主仓既有未提交差异的写入路径（对主仓只做只读冲突检查与快照带回），本单方案明确不新增此类路径（design.md「明确不做」）；SC-13（worktree-lifecycle）已覆盖「主仓人工改动不被覆盖、合回失败交人工」的冲突形态，无需为不变量登记红灯。

## 场景登记

- SCEN-01 同批多条条目改同一批未声明根文档，串行合回时前一条带回的差异挡住后一条、一条一轮（对应：EXPECT-01 SC-01）
- SCEN-02 单条条目的未声明根文档改动被带回主仓成为未提交差异，与登记标记文档并存时各自分流（对应：EXPECT-01 SC-02）
- SCEN-03 已提交与未提交未声明两种形态并存，收口各按路径处理时未提交形态不再带回（对应：EXPECT-01 SC-03）
- SCEN-04 根目录 README.md（发布文档主入口）的改动去向决定发布文档流程是否被打破（对应：EXPECT-01 SC-04）
- SCEN-05 人工需要把某份根文档（如未定稿发布说明）留在主仓不进 dev（对应：EXPECT-02 SC-05）
- SCEN-06 调度员核对子代理回执里根文档改动的去向，不再只凭一句「已提交」（对应：EXPECT-03 SC-06）
- SCEN-07 worker 执行规范缺失根文档处理说明导致子代理误判「已提交」（对应：EXPECT-04 SC-07）
- SCEN-08 收尾文档三分法口径与新默认冲突、手动与批量路线口径不一致（对应：EXPECT-04 SC-08）
- SCEN-09 同批条目改同一根文档同一区域，后续条目同步 dev 时合并冲突（处置：UC-01）

## 未覆盖范围

- UC-01 同一区域重叠改动的同步合并冲突形态（对应 SCEN-09）：属既有「同步 dev 冲突」流程（REQ-20261125-005 / `i_syncWorktreeToDev`），本单只改根文档默认去向、不改合并算法，冲突时的失败原因从「带回冲突」变为「同步冲突」都是诚实失败（结论：不做——既有流程已覆盖该形态且本轮实际证据中的 REQ-20261215-005 即为此类，修复后行为不变；不为本单登记红灯）。
