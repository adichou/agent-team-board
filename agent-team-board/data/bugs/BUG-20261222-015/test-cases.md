# BUG-20261222-015 用例文档

本单是删除型 Bug：删除条目 README 的 `atb:root-docs-hold` 反向声明与「根文档带回主仓」路径（同时下线没人用的旧登记标记 `atb:root-docs`）。预期行为与删除范围见条目 README；本文按预期行为分组登记红灯用例与既有用例影响。

## 用例统计

- **红灯用例 2 个**（SC-01、SC-02），全部为本单新行为的真实断言红灯（分析阶段登记、开发阶段跑绿），均已登记 code-ref-js 引用；无护栏用例登记。
- **开发阶段改写登记 9 个**（SC-03～SC-11）：受本单删除影响的既有用例按新行为改写、用例标题随之更新（标题对照认领基线即「开发新增」，按 v2 规则登记于此）；其中夹具替换但标题不变的其余修订不占编号，见下方影响清单。
- **EXPECT-01 反向声明不再影响收口去向**：红灯 SC-01、SC-02（SC-01 单写反向声明；SC-02 反向声明与旧登记标记同写、覆盖原「hold 优先」分支）；改写登记 SC-03～SC-05、SC-09～SC-11。
- **EXPECT-02 收口回执根文档去向不再有 held**：复用 SC-01、SC-02——两例各自断言回执 `rootDocs` 点名 GUIDE.md 且去向为 `dev-doc-group`、整份清单无 `held`。该组无独立新增用例，统计只计一次（主分组 EXPECT-01）。
- **EXPECT-03 旧登记标记一并下线**：无独立红灯用例（豁免说明见该组）；行为面由 SC-02（两标记同写）与改写登记 SC-06～SC-11 承接，「检索为 0」由验收标准静态核对（开发上报前已核：生产源码 scripts/lib、scripts/web、bin、hooks 及根 AGENTS.md 中英文版、atb-req 三份分发文档均检索为 0）。
- **本单红灯用例文件与方法**：`scripts/tests/bin/tasks/root-docs-hold-removal-bug-20261222-015.test.mjs`
  - `testHeldDeclarationDocsRideDevCloseout`（SC-01）
  - `testHoldAndRegisteredMarkersBothInert`（SC-02）
- **红绿与 lint（2026-12-22 开发阶段真实运行）**：
  - 本单红灯用例 `node --test scripts/tests/bin/tasks/root-docs-hold-removal-bug-20261222-015.test.mjs` → 2 tests、2 pass、0 fail（实现后由红转绿；分析阶段记录为 2 fail 红灯）；
  - 受影响既有文件全部用例：`root-doc-default-closeout-bug-20261221-008` 3/3、`root-doc-closeout-req-20261213-003` 5/5、`worktree-cleanup-release-bug-20261204-004` 20/20、`root-doc-default-docs-bug-20261221-008` + `root-doc-closeout-guide-bug-20261218-025` 4/4、`worktree-lifecycle-req-20261125-005` 69/69，全部 pass；
  - `npm run lint`（eslint . --max-warnings 0）全仓 0 错误 0 警告。
- **装配口径**：与 `scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs` 同构——mock agent 在内存 Git 世界完整执行 `loop next / claim / report / run receipt`（开发并发度 1，回执当场合回），收口合回走生产分组提交代码，环境边界走 litenvi-node 门面；被测项目清单刻意不含 litenvi-node 与 lint 脚本，样例条目 README 无编号规格，规格映射核对按既有口径跳过。

### 用例影响（既有用例修订清单，开发阶段已落实）

本单删除声明与带回路径后，下列既有用例受影响，修复阶段全部按新行为改写，不为变绿删有效断言；标题随语义更新的用例在下方「开发阶段改写的既有用例」登记（SC-03～SC-11），标题不变的夹具修订不占编号：

| 用例编号与名称（改写后） | 实际文件/方法 | 对应预期行为变化 | 实际修订（开发阶段落实） | 结果 |
| --- | --- | --- | --- | --- |
| EXPECT-02 反向声明不再把根文档挡在 dev 外，去向清单无 held | `scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs` / `testHoldDeclarationDocsRideDevCloseout`（原 `testHeldRootDocsStayOutOfDevWithNotice`） | EXPECT-01/02：声明不再生效、清单无 held | 输入不变（写声明 + 改 GUIDE.md）；断言全部按新行为翻转（进 dev、主仓无差异、去向 dev-doc-group、全清单无 held）；原意图「人工把关出口」随特性下线，改验「声明不影响去向」 | 3/3 pass；登记 SC-03 |
| EXPECT-03 回执点名根文档改动的去向与承载提交 | `scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs` / `testReceiptNamesRootDocDestination` | EXPECT-02：清单恒为 dev-doc-group、不再有 held | 输入与断言逻辑保持不变（无声明场景逐项点名 + 承载提交 hash / 主题行核对）；标题不变，「预期 3」注释与断言诊断文案按新行为更新——去向清单恒为 `dev-doc-group`，`held` 取值随声明下线不复存在（BUG-20261222-015 起的恒定口径） | 3/3 pass |
| 整理后根文档随组提交与退回文件不拦截合回 / 遗留路径与已分组根文档并存时只点名遗留并停下合回 / 停下后人工重试可完成合回且不重复提交 / 只改根发布文档没有实现时合回照常完成 | `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` 4 处声明夹具用例 | EXPECT-01：声明行不再有解析分支 | 4 处全部删去声明夹具、换「只改根文档、不写任何标记」构造：前两例（标题更新，SC-04/SC-05）与重试例断言改为根文档随 doc 组提交进 dev、主仓无差异；「只改根文档」例改验无业务/测试组时合回照常完成；退回文件（别的条目目录）语义保持 | 69/69 pass |
| 清理场景构造（带回残留的工作区清理，SC-10 / SC-23 / SC-24） | `scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs`（`f_reachDeadlock` 的旁路文件夹具） | EXPECT-01：常规路径不再产生带回残留 | 按影响清单预案换夹具：根目录草稿的「暂不进 dev」归还形态随声明下线，旁路未提交文件改用别的条目目录文档（退回路径）构造——清理/停放/被拒入口「不触碰未提交旁路文件」的原意图保持；标题不变 | 20/20 pass |
| EXPECT-04 执行规范写明根文档一律随收口进 dev（声明下线）/ EXPECT-04 收尾规则写明一律进 dev、无暂不进 dev 出口 | `scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs` / `testBatchDocDocumentsRootDocDefault`、`testCloseoutDocumentsHoldOnlyReturn` | EXPECT-01/03：文档不再写反向声明 | 断言按新文档内容改写：写明一律进 dev、无暂不进 dev 出口，并新增 `doesNotMatch /atb:root-docs/`（标记说明检索为 0）；旧三分法口径断言保留 | 4/4 pass；登记 SC-06/SC-07 |
| SC-02 写明根文档一律进 dev、无暂不进 dev 出口 | `scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs` / `testRootDocsRegistrationGuidance` | EXPECT-01/03：同上（closeout.md 两个标记的断言） | 同上 | 同文件运行；登记 SC-08 |
| SC-01～SC-05（旧登记标记夹具的 5 个用例） | `scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs`（`testRegisteredDocAndSourceRideCloseout` 等） | EXPECT-03：旧标记一并删除 | 去掉标记夹具（`f_world` 不再有 marker 参数）、保留原验证意图；SC-01～SC-03 标题随语义更新（SC-09～SC-11），SC-04 / SC-05 标题不变、仅更新注释；断言不弱化（同步归属、主仓冲突停合回等原断言保留） | 5/5 pass |

未受影响说明（核查依据）：`groups.returned`（别的条目目录改动带回看板目录）路径与既有提交态文档进 doc 组（`f_committedRootDocsOf`）逻辑不在删除范围；依赖这两条行为的既有用例（如 BUG-20261217-023 提交态用例）不受影响，开发上报按全量 lint 与本单关联用例验证。

### 开发阶段改写的既有用例（修订登记 SC-03～SC-11）

以下用例在分析阶段已列入影响清单，开发阶段按新行为改写且用例标题随之更新（标题对照认领基线按「开发新增」口径登记于此，写出来即绿）；每例仍验证原意图在新行为下的形态。

##### SC-03 反向声明不再把根文档挡在 dev 外（修订 BUG-20261221-008 EXPECT-02 用例）

- 对应预期行为：EXPECT-01 / EXPECT-02。
- 改写说明：输入不变（条目 README 追加反向声明行 + 改 GUIDE.md 与实现、不提交），断言由「带回主仓、去向 held」翻转为新行为「随 doc 组进 dev、主仓无差异、去向 dev-doc-group、全清单无 held」；原「人工把关出口」意图随特性下线，改验「声明不影响去向」。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs",
  "method": "testHoldDeclarationDocsRideDevCloseout"
}
```

##### SC-04 根文档随组提交与退回文件不拦截合回（修订 BUG-20261203-006 兜底闸用例）

- 对应预期行为：EXPECT-01。
- 改写说明：删去声明夹具；根 README.md 改动改断言随 doc 组提交进 dev（有触及它的 doc 提交、主仓无未提交差异），退回文件（别的条目目录）照旧不进任何提交、带回看板目录保持未提交，合回不停下的原意图保持。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs",
  "method": "testGateSparesReleaseDocsAndReturnedFiles"
}
```

##### SC-05 遗留路径与已分组根文档并存时只点名遗留并停下合回（修订 BUG-20261203-006 兜底闸用例）

- 对应预期行为：EXPECT-01。
- 改写说明：删去声明夹具；根 README.md 已随文档组提交，兜底闸停下时仍只点名计划外业务遗留路径、不点名已分组的根文档；「遗留只看计划外路径」的原意图保持。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs",
  "method": "testGateNamesOnlyLeftoverBesideSparePaths"
}
```

##### SC-06 执行规范写明根文档一律随收口进 dev、标记说明检索为 0（修订 BUG-20261221-008 EXPECT-04 文档守护用例）

- 对应预期行为：EXPECT-01 / EXPECT-03。
- 改写说明：batch.md 守护断言改为「一律随收口进 dev、不再带回主仓、历史标记行只是普通注释/无暂不进 dev 出口」，并新增反向断言 `doesNotMatch /atb:root-docs/`（两个标记的说明不再出现）；回执去向说明断言保留。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs",
  "method": "testBatchDocDocumentsRootDocDefault"
}
```

##### SC-07 收尾规则写明一律进 dev、无暂不进 dev 出口（修订 BUG-20261221-008 EXPECT-04 文档守护用例）

- 对应预期行为：EXPECT-01 / EXPECT-03。
- 改写说明：closeout.md 守护断言改为「一律随收口进 dev」+ 反向断言标记说明检索为 0；旧口径「未提交且未登记即带回」的删除断言保留。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs",
  "method": "testCloseoutDocumentsHoldOnlyReturn"
}
```

##### SC-08 closeout 指南守护改验一律进 dev、标记说明检索为 0（修订 BUG-20261218-025 SC-02 用例）

- 对应预期行为：EXPECT-01 / EXPECT-03。
- 改写说明：同 SC-06/SC-07 口径——「正常收尾」节写明一律随收口进 dev，两个标记的说明反向断言检索为 0，旧三分法口径删除断言保留。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs",
  "method": "testRootDocsRegistrationGuidance"
}
```

##### SC-09 根文档与源码一起随收口提交进 dev（修订 REQ-20261213-003 SC-01 用例）

- 对应预期行为：EXPECT-01 / EXPECT-03。
- 改写说明：去掉登记标记夹具（标记下线后只是普通注释）；根 FEATURES.md 与源码一起改动时都随收口进 dev 的原断言逐条保留（doc 提交、dev 内容、主仓无遗留、commit log 可查、只快进、工作区删除）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs",
  "method": "testRegisteredDocAndSourceRideCloseout"
}
```

##### SC-10 仅改根文档时收口照常并提交文档（修订 REQ-20261213-003 SC-02 用例）

- 对应预期行为：EXPECT-01 / EXPECT-03。
- 改写说明：去掉登记标记夹具；仅改根 FEATURES.md 产生 doc 组提交且无业务提交的原断言保留。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs",
  "method": "testDocOnlyChangeRidesCloseout"
}
```

##### SC-11 未写标记的根文档随收口进 dev，子目录文档维持业务归组（修订 REQ-20261213-003 SC-03 用例）

- 对应预期行为：EXPECT-01 / EXPECT-03。
- 改写说明：登记标记已下线，夹具不再写任何标记行；「根文档随 doc 组进 dev、子目录文档按业务组进 dev」的归组断言保留——原「带目录分隔的登记项不生效」子断言随登记概念一并删除（无对应新行为，不为保留而保留）。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs",
  "method": "testUnregisteredPathsUnaffected"
}
```

未受影响说明（核查依据）：`groups.returned`（别的条目目录改动带回看板目录）路径与既有提交态文档进 doc 组（`f_committedRootDocsOf`）逻辑不在删除范围；依赖这两条行为的既有用例（如 BUG-20261217-023 提交态用例）不受影响，开发上报时按全量 lint 与本单关联用例验证。

## 具体用例

### EXPECT-01 反向声明不再影响收口去向

对应 README 预期行为全文：条目 README 写不写 `atb:root-docs-hold`、点名哪个路径，都不改变收口行为，该行按普通 HTML 注释对待；条目工作区里对根第一层文档的未提交改动一律随本单收口 doc 组进 dev。验收条件：写声明 + 改根文档的场景走完后，收口 committed；dev 出现触及该文件的 `doc:` 提交且 HEAD 内容含本单改动；主仓 `git status` 无该文件；工作区照常删除。

#### 正常流程

##### SC-01 写了反向声明的根文档改动照常进 dev

- 对应预期行为：EXPECT-01（并断言 EXPECT-02 的清单口径）
- 前置数据：dev 基线含根目录文档 `GUIDE.md`；一条已计划条目，领取后形成条目工作区。
- 真实入口操作：mock agent 经宿主工具依次执行 `loop next`、`claim --run`、在工作区改 `GUIDE.md` 与 `src/feat-w1.js`（都不提交）、条目 README 追加 `<!-- atb:root-docs-hold GUIDE.md -->`、`report --run`、`run receipt --result reported`（开发并发度 1，回执当场合回）。
- 明确预期与独立观测：
  1. 回执收口状态 `committed`；
  2. dev 出现触及 `GUIDE.md` 的 `doc:` 提交，`git show HEAD:GUIDE.md` 含本单改动（独立事实源：内存 Git 世界）；
  3. 主仓 `git status --porcelain` 无 `GUIDE.md` 行（现行行为在此处为「带回主仓保持未提交」，红灯位置）；
  4. 回执 `rootDocs` 点名 `GUIDE.md` 且 `destination` 为 `dev-doc-group`，整份清单无 `held`（现行值为 `held`，红灯位置）；
  5. `feat:` 提交含实现文件（排除「收口整体失败导致假绿」），工作区删除。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/root-docs-hold-removal-bug-20261222-015.test.mjs",
  "method": "testHeldDeclarationDocsRideDevCloseout"
}
```

##### SC-02 反向声明与旧登记标记同写不再有 hold 优先

- 对应预期行为：EXPECT-01（含 EXPECT-03 旧标记删除后的同写行为面；并断言 EXPECT-02 的清单口径）
- 前置数据：同 SC-01。
- 真实入口操作：同 SC-01，条目 README 同时追加 `<!-- atb:root-docs GUIDE.md -->` 与 `<!-- atb:root-docs-hold GUIDE.md -->`（现行口径此场景按「hold 优先」带回主仓）。
- 明确预期与独立观测：同 SC-01 全部 5 项；差异点在标记行输入——两个标记同写时改动仍进 dev、去向 `dev-doc-group`（现行行为 `held`，红灯位置）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/root-docs-hold-removal-bug-20261222-015.test.mjs",
  "method": "testHoldAndRegisteredMarkersBothInert"
}
```

#### 异常流程

无独立异常分支用例：声明行残缺、README 无法读取在删除后不再有专门容错分支——标记行就是普通注释文本，不产生任何收口副作用；该口径由 SC-01/SC-02 的标记行解析路径一并覆盖，不单列占位。

### EXPECT-02 收口回执根文档去向不再有 held

对应 README 预期行为全文：收口回执的 `rootDocs` 清单保留（仍逐个点名本单改动的根第一层文档及其承载提交），但去向取值只有 `dev-doc-group`，不再出现 `held`。验收条件：任何场景下 `rootDocs` 每一项 `destination` 都是 `dev-doc-group`，整份清单检索不到 `held`。

本组无独立新增用例：清单口径已作为 SC-01、SC-02 的「预期 3」断言（点名去向 `dev-doc-group` + 全清单无 `held`），主分组在 EXPECT-01，统计只计一次。

豁免专用用例：理由——不设独立用例与专用 SC 块；去向你清单口径在 SC-01、SC-02 内逐例断言（两例各自覆盖「点名 + 去向 + 全清单无 held」），拆出独立用例只会重复同一输入与断言。关联引用（主分组 EXPECT-01 的 SC-01）：

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/root-docs-hold-removal-bug-20261222-015.test.mjs",
  "method": "testHeldDeclarationDocsRideDevCloseout"
}
```

### EXPECT-03 旧登记标记 atb:root-docs 一并下线（分析决策）

豁免专用用例：理由——旧标记删除后的可观察行为与既有默认完全一致（分组判定早已不读它的解析结果，当前即绿），不存在可与现状区分的红灯断言；行为面由 SC-02（登记标记与反向声明同写、进 dev）承接，「源码与文档检索为 0」属静态删除验收，由开发上报时按验收标准检索留痕核对，不以读源码的业务用例表达。

## 未覆盖范围

- **兜底闸既有场景（只改根文档、无实现代码时合回照常完成）**：既有 `root-doc-default-closeout-bug-20261221-008.test.mjs` EXPECT-01 已按「不写声明」覆盖同一形态；本单删除后行为不变（改动进 dev、合回照常完成），不重复登记。
- **旧标记单独使用的行为（写 `atb:root-docs` 不写反向声明）**：删除前后行为完全一致（进 dev），无红灯可登记；既有 `root-doc-closeout-req-20261213-003.test.mjs` 5 个用例继续作为回归护栏（其夹具修订见影响清单）。
- **BUG-20261222-014 的清理卡死场景**：属另一条目的预期行为，本单只负责让它在常规路径不再可触发；014 的验收在其自身条目登记，不在本单重复。
