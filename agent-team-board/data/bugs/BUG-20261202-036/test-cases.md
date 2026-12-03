# 用例 — BUG-20261202-036

预期行为编号见 [README](./README.md)。本单登记 **6 条用例**，都在同一个测试文件里，都是真实行为用例（没有占位、没有跳过），在当前 dev（不含停放实现）上全部为有效断言红灯。

## 用例统计

- 测试文件：`scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs`
- 入口分区：`ui/`。服务端行为（SC-C01～SC-C05）经看板 HTTP 接口 `POST /api/cron-tasks` 创建定时任务后由真实调度触发，变异阶段走 cron-tasks.mjs 的真实 Git 基线工作区与复验进程链路；SC-C06 另经真实页面操作（顶栏「全局」→ 全局面板「定时测试结果」→ 历史运行「查看输出」「复制」）。UI 首跳页面：看板首页（全局面板覆盖在其上）。
- 调用的 helper 链：`i_openBoard` / `i_boardData` / `i_item` / `i_clipboard`（`scripts/tests/lib/lite-board.mjs`）、内存 Git（`git.i_run`）、`mgr`（`litenvi-node/lite-cmd-mgr.mjs`，npm / node 命令应答）、`liteTimer`（`litenvi-node/lite-timer.mjs`，虚拟时钟）、`register` 加载钩子（向 cron-tasks.mjs 预置 lite-timer 导入，与 `cron-mutation-req-20261127-001.test.mjs` 同一装配）。文件内自有的 `f_fixture` / `f_run` / `f_resultOf` / `f_bugs` / `f_keyOf` 只做装配、操作与读取，断言都在用例本体。
- 环境边界：只控制命令与时钟——全量 `npm test` 回全绿，变异复验 `node --test` 按轮次回固定 TAP。候选选取、基线检出、复验循环、提单、Bug 落盘、运行详情渲染全部走生产代码，不替换任何自研业务函数。

| 预期行为 | 用例 | 数量 | 当前结果（2026-12-03，dev 头 d7c9e996 的 `scripts/lib/cron-tasks.mjs`，不含停放实现） |
| --- | --- | --- | --- |
| EXPECT-01 复跑由还没定案的跑绿用例决定 | SC-C01、SC-C02、SC-C05 | 3 | 红（SC-C01 复跑 1 次；SC-C02 复跑 2 次；SC-C05 复跑 1 次） |
| EXPECT-02 每条用例各有结论 | SC-C01、SC-C02、SC-C04 | 3 | 红（账本没有 `caseVerdicts`） |
| EXPECT-03 跑绿用例逐条提 Bug，同名用例分得开 | SC-C01、SC-C03 | 2 | 红（SC-C01 提单 0 条；SC-C03 提单 1 条、无识别键） |
| EXPECT-04 运行详情按用例逐条显示 | SC-C06 | 2 处（展开显示、复制文本） | 红（逐用例结论 0 行） |
| EXPECT-05 不改变的行为 | 无新增（由既有用例守护） | 0 | — |

跨组用例只计一次：SC-C01 主归 EXPECT-01，同时验证 EXPECT-02、EXPECT-03；SC-C02 主归 EXPECT-01，同时验证 EXPECT-02；SC-C03 主归 EXPECT-03；SC-C04 主归 EXPECT-02；SC-C05 主归 EXPECT-01；SC-C06 主归 EXPECT-04。

### 用例影响与修订（2026-12-03 重新分析，run-20261203-081138-0056）

开发方交回原因：SC-C02 自相矛盾——夹具里案丙和案乙一样三轮全绿，按本单预期应各提一单，断言却写「恰好 1 条 Bug」。复核属实（在停放实现上实测：提单 2 条，断言 2 !== 1 失败）。处理：修正断言为「乙、丙各 1 条」，没有删弱任何断言，并补上逐用例结论断言。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-C01 红绿混合文件跑满三轮且跑绿用例各自提 Bug | `cron-mutation-percase-bug-20261202-036.test.mjs` / `testMixedFileStillRerunsAndFilesBugs` | EXPECT-02 新增逐用例结论字段；EXPECT-03 新增识别键、运行 `bugIds` 汇总；文件级结论取最严 | 输入不变；预期增加：`caseVerdicts`（甲 failed、乙丙 stable-green，按首次出现顺序）、`cases` 只列乙丙、文件级 `stable-green`、运行 `failed`、乙丙各 1 条 Bug、甲不出现、运行 `bugIds` 含两条 | 修改：原断言只有复跑次数与提单数，未约束逐用例结论、文件级结论与运行结果 | `node --test scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs` |
| SC-C02 先通过后失败的用例判不稳定且不影响跑绿用例提 Bug | 同文件 / `testPassedThenFailedIsUnstablePerCase` | EXPECT-02 逐用例结论；EXPECT-01 复跑由未定案用例决定 | 输入不变；预期：复跑 3 次、甲 unstable、乙丙 stable-green、文件级 unstable 且说明点名案甲、**乙丙各 1 条 Bug（原写 1 条，是漏写）**、甲 0 条 | 修改：修正自相矛盾的提单数断言；去掉用「不稳定\|unstable」正则凑结论的做法，改为逐用例断言 | 同上 |
| SC-C03 同名用例按识别键区分各自提 Bug | 同文件 / `testSameNameCasesFiledSeparately` | EXPECT-03 识别键口径明确为「用例名#同名序」；新增再次跑绿的追加 | 输入：由「两条同名」改为「乙 + 两条同名」，用来验证同名序不受其他名字影响；第二次运行回包相同。预期：3 条 Bug、识别键 `案乙#1` / `案同#1` / `案同#2`、再次跑绿不新建且各自追加 1 条 | 修改：原文的「文件 + 分组路径 + 用例名」在当前 TAP 解析下拿不到分组路径，改为可落地的识别键；补追加断言 | 同上 |
| SC-C04 复跑轮次缺结果的用例判未核验且不提 Bug | 同文件 / `testMissingResultIsUnverifiedPerCase` | EXPECT-02 异常分支：某轮缺结果判未核验 | 新增：首轮甲乙丙通过、后两轮只有甲。预期：甲 stable-green 提 1 条 Bug；乙丙 unverified 不提；文件级 unverified；运行 failed | 新增：原用例没有覆盖「某轮缺这条结果」的结论 | 同上 |
| SC-C05 范围内用例全部定案后不再复跑 | 同文件 / `testStopsEarlyOnceAllCasesDecided` | EXPECT-01：全部定案可提前结束 | 新增：首轮甲失败乙通过、第二轮甲乙都失败。预期：复跑 2 次、甲 failed、乙 unstable、运行 failed、0 条 Bug | 新增：原文「跑满三轮」需要说清什么时候可以不跑满 | 同上 |
| SC-C06 运行详情按用例逐条显示结论并可复制 | 同文件 / `testRunDetailShowsPerCaseVerdicts` | EXPECT-04 界面展示 | 新增：真实运行两次后展开第一次运行的「查看输出」。预期：4 行逐用例结论、同名行带识别键、跑绿行各带自己的 Bug、复制文本含这些行 | 新增：原文把界面展示留给「随实现落」，没有可执行验收 | 同上 |

**受影响的既有用例核查**（逐个读过夹具与断言，本轮没有需要修订的既有用例）：

| 既有用例（文件 / 方法） | 场景 | 本单后是否受影响 |
| --- | --- | --- |
| `cron-mutation-req-20261127-001.test.mjs`：`testIntegrationWindow`、`testSkipMutation`、`testStableGreen`、`testUnavailableBaseline`、`testMixedMutation`、`testLoadingFailure`、`testNoImplNoGreenBug`、`testNoRepeatedFalsePositive`、`testImplStableGreenRegisters`、`testSharedFileRegisters` | 都是单用例文件，或「单用例先绿后红」「加载失败」「无实现不核验」 | 不受影响：逐用例判定在单用例文件上与原来的文件级结论一致；`testMixedMutation` 仍要求文件级 `unstable`；复用 Bug 的断言在逐条提单下不变 |
| `cron-mutation-case-level-bug-20261202-011.test.mjs`：`testDeletionOnlyNoStableGreen`、`testBugNamesVerifiedCase` | 只删存量用例不提单；存量 + 新增各 1 条、只新增的是核验对象 | 不受影响：核验范围口径不变，范围外的存量用例不进结论、不提单；提单仍点名核验对象 |
| `cron-mutation-case-attribution-bug-20261202-021.test.mjs`：`testStableGreenBugNamesMergedCase`、`testMergedCaseGreenSurvivesSiblingFailure` | 范围内 1 条 + 范围外 1 条（范围外失败 / 范围外通过） | 不受影响：范围外用例不进结论；范围内那条三轮全绿仍提 1 单、运行 failed、实跑 3 轮 |
| `cron-mutation-case-level-bug-20261202-024.test.mjs`：`testMixedWithinFile`、`testGreenBugListsAllCases`、`testCommentOnlyChangeSkipped` | 024 的同处缺口（范围内甲通过 + 乙断言失败）；两条全绿；仅注释变更 | 本单实现后 SC-CASE-01 转绿；SC-CASE-02「合单或分单均可」在逐条提单下仍绿；SC-CASE-03 不涉及 |
| 其余变异用例（`cron-mutation-bug-20261201-020`、`…-008`、`…-010`、`…-012`、`…-014`、`…-015`、`…-018`、`…-019`、`…-029`、`…-030`、`…-035`、`cron-mutation-assembly-only-bug-20261202-012` 等） | 零真实用例、迁移回归、搬迁、只删用例、仅装配变更 | 不受影响：这些分支在方案里维持整文件口径（design.md 第 2 点），不进入逐用例判定 |

开发收口时请把上表这些文件作为回归一起跑（它们都在 `scripts/tests/ui/tasks/` 下，文件名以 `cron-mutation-` 开头）。

**运行命令**（在条目工作区根执行；红灯判断要在**不含停放实现**的 `scripts/lib/cron-tasks.mjs` 上做）：

```bash
# 本单用例（当前 6 红）
node --test scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs
```

**本轮实测**：

- 红灯：把工作区的 `scripts/lib/cron-tasks.mjs` 临时换成 dev 头（d7c9e996，与停放实现的父提交一致）的版本后运行，6 例全部在 `ERR_ASSERTION` 上失败，没有超时或装配错误；跑完已把停放实现恢复原样（`git status` 只剩测试文件改动）。
- lint：`npx eslint` 0 错误 0 警告。
- 对照停放实现（提交 4b65c054）也跑了一遍：6 例同样全红，差异点逐条写在 design.md「关于停放工作区里的实现」。

**未覆盖范围**：

- 摘要「核验 N 条 / 断言成功 B 条」按文件计还是按用例计：本单不改，不设用例（见 design.md「不做的部分」）。
- `describe` 分组里的子用例、分组内的同名用例：当前 TAP 解析读不到分组，不设用例。
- 同一文件里既有核验范围内用例、又有非断言错误用例：维持「整份文件记未核验」的现状，不设用例（024 也把它列为不扩展）。
- 英文界面下逐用例结论行的文案：开发补 i18n 后由项目的 i18n 测试守护，本单不单独立用例。

## 具体用例

共用装配（下文各例不再重复）：内存 Git 仓库；昨天 0 点前 dev 上没有 `scripts/tests/sort-req-20261031-001.test.mjs`；昨天窗口内功能分支提交这份测试文件（`test:` 提交）和一笔 `feat: … REQ-20261101-003` 实现，快进合入 dev；看板有条目 REQ-20261101-003（done）。经 `POST /api/cron-tasks` 创建「昨日集成核验」任务，虚拟时钟推进到期触发；全量 `npm test` 回全绿；变异复验 `node --test` 按轮次回固定 TAP（轮次超出后重复最后一个）。观测位置都是内存卷里的 `runtime/cron/runs.json` 与 `data/bugs/`，不读被测实现的内部状态。

### EXPECT-01 复跑由还没定案的跑绿用例决定

#### 正常流程

##### SC-C01 红绿混合文件跑满三轮且跑绿用例各自提 Bug

- 对应预期行为：EXPECT-01（主）、EXPECT-02、EXPECT-03。
- 前置数据：共用装配。
- 真实入口操作：触发运行；`node --test` 三轮都回「`not ok 案甲`（ERR_ASSERTION）+ `ok 案乙` + `ok 案丙`」。
- 明确预期与观测：`runs = 3`；账本该文件 `caseVerdicts` 为 甲 `failed`、乙 `stable-green`、丙 `stable-green`（按首次出现顺序）；`cases` 为 `[案乙, 案丙]`；文件级 `status = stable-green`；运行 `status = failed`；`data/bugs/` 恰 2 条，乙、丙各出现在 1 条 Bug 的「- 用例名：」行，甲出现在 0 条；运行 `bugIds` 恰为这 2 条。
- 实际文件/方法：`scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs` · `testMixedFileStillRerunsAndFilesBugs`。
- 当前结果：红（复跑 1 次）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs","method":"testMixedFileStillRerunsAndFilesBugs"}
```

##### SC-C02 先通过后失败的用例判不稳定且不影响跑绿用例提 Bug

- 对应预期行为：EXPECT-01（主）、EXPECT-02。
- 前置数据：共用装配。
- 真实入口操作：触发运行；首轮回「甲乙丙 ok」，后两轮回「甲 fail + 乙丙 ok」。
- 明确预期与观测：`runs = 3`（乙丙还需要第三轮确认）；运行 `status = failed`；`caseVerdicts` 为 甲 `unstable`、乙 `stable-green`、丙 `stable-green`；文件级 `status = unstable`、`message` 含「案甲」；`data/bugs/` 恰 2 条，乙、丙各 1 条，甲 0 条。
- 实际文件/方法：同文件 · `testPassedThenFailedIsUnstablePerCase`。
- 当前结果：红（复跑 2 次）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs","method":"testPassedThenFailedIsUnstablePerCase"}
```

##### SC-C05 范围内用例全部定案后不再复跑

- 对应预期行为：EXPECT-01。
- 前置数据：共用装配。
- 真实入口操作：触发运行；首轮回「甲 fail + 乙 ok」，第二轮回「甲乙都 fail」。
- 明确预期与观测：`runs = 2`（甲已定案失败、乙第二轮转失败已定案不稳定，没有待确认的跑绿用例）；运行 `status = failed`；`caseVerdicts` 为 甲 `failed`、乙 `unstable`；`data/bugs/` 为空。
- 实际文件/方法：同文件 · `testStopsEarlyOnceAllCasesDecided`。
- 当前结果：红（复跑 1 次）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs","method":"testStopsEarlyOnceAllCasesDecided"}
```

### EXPECT-02 每条用例各有结论

#### 异常流程

##### SC-C04 复跑轮次缺结果的用例判未核验且不提 Bug

- 对应预期行为：EXPECT-02（某轮缺这条结果记未核验）、EXPECT-05（运行失败口径不变）。
- 前置数据：共用装配。
- 真实入口操作：触发运行；首轮回「甲乙丙 ok」，后两轮只回「甲 ok」。
- 明确预期与观测：运行 `status = failed`；`caseVerdicts` 为 甲 `stable-green`、乙 `unverified`、丙 `unverified`；`cases = [案甲]`；文件级 `status = unverified`、`message` 含「案乙」；`data/bugs/` 恰 1 条且点名甲，乙丙不在任何 Bug 里。
- 实际文件/方法：同文件 · `testMissingResultIsUnverifiedPerCase`。
- 当前结果：红（账本没有 `caseVerdicts`；现实现把最后一轮的名单当成全部结果，乙丙悄悄消失）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs","method":"testMissingResultIsUnverifiedPerCase"}
```

### EXPECT-03 跑绿用例逐条提 Bug，同名用例分得开

#### 正常流程

##### SC-C03 同名用例按识别键区分各自提 Bug

- 对应预期行为：EXPECT-03。
- 前置数据：共用装配。
- 真实入口操作：触发运行；三轮都回「`ok 案乙` + `ok 案同` + `ok 案同`」；随后再推进一分钟触发第二次运行，回包相同。
- 明确预期与观测：第一次运行后 `caseVerdicts` 为 `案乙 / 案乙#1`、`案同 / 案同#1`、`案同 / 案同#2`，都是 `stable-green`；`data/bugs/` 恰 3 条，识别键行「- 用例识别键：…」各恰好对应 1 条；第二次运行后 Bug 编号不变，每条 Bug 恰多 1 段「追加跑绿记录」且写的是自己的识别键。
- 实际文件/方法：同文件 · `testSameNameCasesFiledSeparately`。
- 当前结果：红（只提 1 条，无识别键）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs","method":"testSameNameCasesFiledSeparately"}
```

### EXPECT-04 运行详情按用例逐条显示

#### 正常流程

##### SC-C06 运行详情按用例逐条显示结论并可复制

- 对应预期行为：EXPECT-04。
- 前置数据：共用装配。
- 真实入口操作：触发运行，三轮都回「甲 fail + 乙 ok + 案同 ok + 案同 ok」；再推进一分钟触发第二次运行，让第一次运行成为历史行。页面上点顶栏「全局」打开全局面板，在「定时测试结果」区点第一次运行的「查看输出」，再点「复制」。
- 明确预期与观测（真实可见控件与文本，不读内部状态）：
  - 第一次运行的 `.cron-mutation-detail` 可见，其中 `.cron-mutation-case` 恰 4 行；
  - 第 1 行含「案甲」和「断言失败」，不含任何 Bug 编号；
  - 第 2 行含「案乙」「断言成功」和乙自己的 Bug 编号；
  - 第 3、4 行分别含「案同#1」「案同#2」「断言成功」，并各带自己识别键对应的 Bug 编号；
  - 剪贴板文本含「案甲…断言失败」与「案同#1…断言成功」的行。
- 实际文件/方法：同文件 · `testRunDetailShowsPerCaseVerdicts`。
- 当前结果：红（能展开到变异明细，但逐用例结论 0 行）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-percase-bug-20261202-036.test.mjs","method":"testRunDetailShowsPerCaseVerdicts"}
```
