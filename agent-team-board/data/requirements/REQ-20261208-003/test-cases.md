# 测试用例 — REQ-20261208-003 版本计划合并入 main 时，所选提交依赖的无条目归属提交自动纳入计划一并合入，未被依赖的不纳入

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本轮（run-20261208-013234-2575）为首次分析，以下 7 例全部为本单新登记的红灯用例。

## 用例统计

- **总数 7**，全部为真实行为用例（无占位、无跳过），集中在 1 个测试文件：`scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs`（方法名与用例号同名的具名函数）。
- 规格维度映射（每条规格 1 例，规格文字以 README「规格」节为准、已在各条目原文引用）：

| 规格 | 用例 | 方法 | 文件 |
| ---- | ---- | ---- | ---- |
| SPEC-01 试重放判定并自动纳入 | SC-01 | test_SC_DEPS_01_试重放判定并自动纳入被依赖提交 | build-deps-req-20261208-003.test.mjs |
| SPEC-02 留账与包含性认可 | SC-02 | test_SC_DEPS_02_依赖纳入留账与重放证据 | 同上 |
| SPEC-03 合并页展示依赖纳入 | SC-03 | test_SC_DEPS_03_合并页依赖纳入区块展示 | 同上 |
| SPEC-04 不被依赖不纳入 | SC-04 | test_SC_DEPS_04_不被依赖的未选祖先不纳入 | 同上 |
| SPEC-05 重试幂等 | SC-05 | test_SC_DEPS_05_重试幂等不重复执行 | 同上 |
| SPEC-06 点名诊断（异常） | SC-06 | test_SC_DEPS_06_有条目归属前置点名诊断 | 同上 |
| SPEC-07 执行隔离（异常） | SC-07 | test_SC_DEPS_07_执行隔离与工作区不受影响 | 同上 |

- **本轮执行命令**（红）：

```bash
node --test scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs
# 实跑结果（2026-12-08）：7 fail / 0 pass，全部为 ERR_ASSERTION 有效断言红灯（stderr 空、退出码 1）——
# SC-01/02/03/04/05/07：期望版本转 merged，实得 failed（依赖未实现时所选提交真实冲突）；
# SC-06：基线 failed 成立后，报错仍只报「隔离合并冲突」、未点名缺失前置（8 位 hash / 主题 / 条目号）断言失败。
```

- **lint**：`npx eslint scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs --max-warnings 0` → exit 0（0 错误 0 警告）。
- **测试入口分区与 helper 链（UI 分区，入口 `atb serve`）**：`i_openBuild`（scripts/tests/lib/lite-build-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ litenvi-node lite 链（内存 fs + 内存 Git + 真实生产前后端 + Playwright 页面）；UI 首跳页面「发布」→ `#buildView` 版本计划页签 → 版本详情「挑选合并」步。Git 环境边界在各用例 `setup` 内用真实 git 命令构造（`liteChildProcess.spawnSync` 驱动内存仓库），依赖关系用「祖先提交补丁上下文缺失 → cherry-pick 必冲突」的真实历史表达，不 Mock 自研业务。

### 用例影响与既有用例核查

- **新增 7 例**（上表），**既有用例零修改、零删除**。核查范围：`build-merge-snapshot.test.mjs`（隔离合并成功 / 共享提交幂等）、`build-workflows.test.mjs` SC-BUILD-FLOW-16（隔离分析分类去重）等合并既有用例——本单新行为只叠加在「重放冲突」分支上，既有成功路径、幂等路径、共享提交去重、发布文档祖先分类语义均不变，不受影响。
- 护栏（不登记、不设红灯用例）：隔离分析只读不改计划、共享提交 hash 去重、发布文档祖先随「文档合并」步、本地依赖拦截、dev 前置、已发布锁定——由上述既有用例承接；新增界面文案的 i18n 中英一致由既有 i18n 测试机制承接。

### 未覆盖范围

- SPEC-06 的恢复路径（人工把有条目归属前置加入版本计划后重试通过）依赖既有「加入条目 + 合并重试」机制，本单不单独设用例。
- 发布创建「额外提交」清单不把依赖纳入提交计为额外（SPEC-02 验收句）：由 `merge.replays` 追加 dep 行的数据契约使既有排除逻辑自动覆盖，沿用既有发布包含性用例口径，不在 UI 端到端重复断言。
- 与依赖无关的真实冲突（main 侧改动）报错维持现状，属护栏，不在本轮断言面内。

## 具体用例

### SPEC-01 试重放判定并自动纳入被依赖提交

试重放判定并自动纳入被依赖提交：合并入 main 执行中（临时隔离工作树内按依赖顺序逐条 cherry-pick 重放），某个所选提交重放冲突时，在该提交的未选祖先里找出**改过本批冲突文件**、且属「无条目归属」的提交，认定为被它依赖：自动纳入本次合并，按祖先序先于依赖它的提交重放（`cherry-pick -x` 保留溯源），然后继续重放；纳入本身再遇冲突时按同一规则迭代（依赖链逐级纳入），直到全部所选提交合入或确认无法自动恢复。被依赖的提交同步写入版本计划（见 SPEC-02）。验收：合并完成后版本状态为已合并（merged）；main 上先有被依赖提交的重放（含其文件变更）、后有依赖它的所选提交的重放。

#### 正常流程

##### SC-01 试重放判定并自动纳入被依赖提交

- 对应规格：SPEC-01。
- 前置数据：看板 1 个已完成条目 A；内存 Git——main 一个基线提交；dev 依次提交无单号祖先 X（lib.js 加一行「X-功能」）和条目提交 A（lib.js 再加一行「A-功能」，补丁上下文依赖 X 行）；版本计划仅关联 A 的提交。main 缺 X 内容时 A 的 cherry-pick 必冲突（真实依赖）。
- 真实入口操作：发布页 → 选中版本 → 「挑选合并」步 → 点「挑选合并到 main」→ 确认合并。
- 明确预期：版本状态转 merged；main 树 lib.js 内容恰为「A-功能 / X-功能 / 基线」叠加；`merge.replays` 含 X 与 A 且 X 最先重放；main 提交增量恰 2 条；重放提交体含 `(cherry picked from commit`（-x 溯源）；`merge.depsIncluded` 记录 X（origin=no-ticket、dependedBy=A）。
- 独立观测：`git show refs/heads/main:lib.js`、`git rev-list --count refs/heads/main`、`git log --format=%B refs/heads/main` 与版本文件 `version.json` 内容。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs",
  "method": "test_SC_DEPS_01_试重放判定并自动纳入被依赖提交"
}
```

### SPEC-02 依赖纳入留账与发布包含性认可

依赖纳入留账与发布包含性认可：每次自动纳入逐条记录到版本计划 `merge.depsIncluded`，行结构 `[{ hash, subject, origin, ticket?, dependedBy, includedAt }]`——`hash` / `dependedBy`（依赖它的所选提交）为 40 位小写提交号；`origin` 取 `deleted-item`（已删除条目，附解析出的 `ticket`）或 `no-ticket`（无单号提交）；`includedAt` 为纳入时间。被纳入提交的重放证据行（`itemId` 记 `dep`）追加进既有 `merge.replays`，重试按 `original` 去重累积。记录随版本文件持久化，刷新或重开页面后仍可查。发布创建的包含性检验与「额外提交」清单沿用重放证据口径：依赖纳入提交的重放提交不计为额外提交。

#### 正常流程

##### SC-02 依赖纳入留账与重放证据

- 对应规格：SPEC-02。
- 前置数据：同 SC-01 结构，但祖先 X 主题带看板已不存在的编号（「refactor: 重构 lib 基础 REQ-20260901-001」→ 已删除条目）。
- 真实入口操作：同上经页面确认合并，成功后刷新页面。
- 明确预期：`merge.depsIncluded` 一行逐字段齐全（hash / subject / origin=deleted-item / ticket=REQ-20260901-001 / dependedBy / includedAt）；`merge.replays` 追加 X 的证据行（itemId=dep、replayed 非空），A 的重放行保持 itemId=条目号；刷新后留账仍在、版本页签呈现「代码已并入」。
- 独立观测：版本文件 `version.json`（刷新前后各读一次）与页面页签文本。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs",
  "method": "test_SC_DEPS_02_依赖纳入留账与重放证据"
}
```

### SPEC-03 合并页展示依赖纳入明细

合并页展示依赖纳入明细：合并步「隔离分析」区域在存在依赖纳入提交时渲染折叠区块（`details.bld-iso-auto`），summary 一行汇总「自动纳入 N 个被依赖提交（合并时按文件重叠判定）」；展开逐条列出 8 位短提交号（与合并页既有展示口径一致）、提交主题、归属徽标（「已删除条目 <编号>」或「无单号提交」）和「被 <所选提交 8 位短hash>（<条目号>）依赖」。合并成功、失败两种形态都按账本渲染；区块只读，不提供纳入/移出入口。无依赖纳入时不渲染该区块。

#### 正常流程

##### SC-03 合并页依赖纳入区块展示

- 对应规格：SPEC-03。
- 前置数据：祖先 X1（主题含看板不存在的 REQ-20260901-001）与 X2（无单号）都改 lib.js，A 依赖两者；版本仅关联 A。
- 真实入口操作：页面确认合并成功后，在合并步展开 `.bld-iso-auto` 折叠区块。
- 明确预期：区块渲染且 summary 含「自动纳入 2 个被依赖提交」；展开后恰 2 行，含 X1 / X2 的 8 位短 hash、主题、「已删除条目 REQ-20260901-001」徽标、「无单号提交」徽标、被依赖说明与 A 的条目号。
- 独立观测：合并步 `.bld-iso-auto` 区块的可见文本与行数。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs",
  "method": "test_SC_DEPS_03_合并页依赖纳入区块展示"
}
```

### SPEC-04 只发所选口径保持（不被依赖不纳入）

只发所选口径保持（不被依赖不纳入）：未触发依赖判定的未选祖先不纳入——不出现在 `merge.depsIncluded` 与展示区块，不重放进 main；合并完成后 main 相对合并前只新增「所选提交 + 依赖纳入提交」的重放提交。有条目归属但未入选的祖先即使改过冲突文件也不自动纳入（处理见 SPEC-06）。发布文档祖先（仅触及根第一层发布文档的提交）维持既有分类，随「文档合并」步处理，不随依赖判定纳入。

#### 正常流程

##### SC-04 不被依赖的未选祖先不纳入

- 对应规格：SPEC-04。
- 前置数据：X（lib.js 前置，被依赖）→ Y（other.js，无关未选祖先）→ A；版本仅关联 A。
- 真实入口操作：页面确认合并。
- 明确预期：版本 merged；main 树无 other.js（Y 未进入）；main 提交增量恰 2（X + A）；`depsIncluded` 恰为 [X]；区块仅 1 行且不含 Y 短 hash。
- 独立观测：`git show refs/heads/main:other.js`（返回 null）、提交计数、版本文件与区块文本。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs",
  "method": "test_SC_DEPS_04_不被依赖的未选祖先不纳入"
}
```

### SPEC-05 重试幂等

重试幂等：合并成功后重开合并、或失败后重试，已重放的提交（含依赖纳入的）幂等记成功、不重复 cherry-pick；main 不产生重复内容的提交；`merge.depsIncluded` 与 `merge.replays` 分批重试按提交号去重累积、不丢失此前批次。

#### 正常流程

##### SC-05 重试幂等不重复执行

- 对应规格：SPEC-05。
- 前置数据：X（被依赖）→ A；先经页面完成一次含依赖纳入的合并。
- 真实入口操作：对已合并版本再次点「挑选合并到 main」并确认（重开合并补入口径），以 `merge.startedAt` 变化确认第二轮合并确已开始。
- 明确预期：版本保持 merged；main 提交数不变（无重复重放）；`merge.replays` 行数不变；`depsIncluded` 按 hash 去重（X 恰 1 行）。
- 独立观测：`git rev-list --count refs/heads/main` 与版本文件前后快照对比。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs",
  "method": "test_SC_DEPS_05_重试幂等不重复执行"
}
```

### SPEC-06 无法自动纳入时点名诊断

无法自动纳入时点名诊断：被依赖判定命中的祖先属「有条目归属但未入选」（主题编号在当前看板仍存在）时不自动纳入：合并中止、版本置失败（failed），报错必须点名缺失的前置提交（8 位短提交号 + 主题）和依赖它的所选提交（8 位短提交号 + 条目号），不再只报「隔离合并冲突」；人工把该提交加入版本计划后重试可通过。与依赖无关的真实冲突（main 侧改动等）维持现有冲突报错口径（含冲突文件清单）不变。

#### 异常流程

##### SC-06 有条目归属前置点名诊断

- 对应规格：SPEC-06。
- 前置数据：看板两个已完成条目（REQ-20261001-001 在板但未入选版本、REQ-20261001-002 入版本）；Git：前置 W 主题含 REQ-20261001-001（有条目归属未入选）→ A 依赖 W 行；版本仅关联 002 的提交。
- 真实入口操作：页面确认合并。
- 明确预期：版本置 failed（可重试）；`merge.error` 点名缺失前置（W 的 8 位短 hash + 主题「前置导航交互」）与依赖它的所选提交（A 的 8 位短 hash + 条目号 REQ-20261001-002），不再只报「隔离合并冲突」；`depsIncluded` 为空；main 提交数不变；无 `.bld-iso-auto` 区块。
- 独立观测：版本文件 `merge.error` 字段、提交计数、页面区块存在性。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs",
  "method": "test_SC_DEPS_06_有条目归属前置点名诊断"
}
```

### SPEC-07 执行隔离与工作区不受影响

执行隔离与工作区不受影响：依赖判定、纳入与重放全程在临时隔离工作树执行——当前分支保持 dev，用户工作区的未提交改动不受影响，main 仅按重放前进，合并完成后临时工作树清理（既有隔离执行口径全部不变）。

#### 异常流程

##### SC-07 执行隔离与工作区不受影响

- 对应规格：SPEC-07。
- 前置数据：X（被依赖）→ A；版本仅关联 A；工作区另有一处未提交改动（scratch.txt，不入库）。
- 真实入口操作：页面确认合并。
- 明确预期：版本 merged；当前分支保持 dev；scratch.txt 内容原样保留；main 树 lib.js 含 X + A 叠加内容（合并经临时隔离工作树作用于 main 引用）。
- 独立观测：`git branch --show-current`、工作区文件内容、`git show refs/heads/main:lib.js`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-deps-req-20261208-003.test.mjs",
  "method": "test_SC_DEPS_07_执行隔离与工作区不受影响"
}
```
