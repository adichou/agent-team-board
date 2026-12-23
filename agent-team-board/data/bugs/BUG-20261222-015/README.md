# BUG-20261222-015 删除根文档「暂不进 dev」反向声明（atb:root-docs-hold）：带回主仓的路径连同卡死风险一并下线

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：BUG-20261221-008（引入了 `atb:root-docs-hold` 反向声明；更早的「未提交根文档带回主仓」路径来自 REQ-20261213-003）
- 创建：2026-12-22T12:26:50.419Z
- 关联：BUG-20261222-014（带回时主仓同一文件已改，清理永久卡死）、REQ-20261216-001（根第一层产品文档收口去向，本单的旧口径随本单作废）

## 问题现象

条目 README 里可以用一行 `<!-- atb:root-docs-hold 路径… -->` 声明某些根第一层文档「暂不进 dev」。声明后，本单对这些文档的未提交改动不会进任何 dev 提交，合回后被带回主仓，保持为未提交差异。实现位置：`scripts/lib/worktree.mjs` 的 `f_heldRootDocsOf` 解析声明，路径分组时把声明的文档放进 `groups.rootDocs` 带回主仓，收口回执 `rootDocs` 清单把这类文档的去向记为 `held`。

这个出口有两个问题：

- **没人用**：本仓库所有条目 README 里，没有任何一条真正写过这个声明，唯一出现它的是介绍它的 BUG-20261221-008 文档本身。
- **用了会卡死**：走这条路带回的文档，如果合回后主仓的同一文件又被改过，清理会永久停在「文件有新的改动，无法安全带回」（BUG-20261222-014）。同批还有多个缺口都是「带回主仓」这条路径派生的。

默认值翻转后，根文档已经默认随收口进 dev，这个反向声明是「带回主仓」仅剩的常规入口。

同一族还有一个更早的「显式进 dev」登记标记 `<!-- atb:root-docs 路径… -->`：默认值翻转后它与默认行为完全相同，而且分组判定已经不读它的解析结果（`f_groupChangedPaths` 的 `registeredRootDocs` 参数在函数体内没有任何引用，属死参数）；检索全部条目 README 也没有任何一条写过它。属于同一批没人用的冗余标记。

## 复现步骤

以下步骤在任一已初始化 ATB 的 Git 项目（dev 分支）上复现；真实入口是 `atb` 命令，全程不做手工 git 操作。

1. 准备环境与数据：项目根目录有 `GUIDE.md`（已提交基线）；有一条已计划条目，经批量开发领取（`atb loop next` + `atb claim --run`）形成条目独立工作区。
2. 在**工作区内**的条目 README（`agent-team-board/data/…/<条目ID>/README.md`）追加一行 `<!-- atb:root-docs-hold GUIDE.md -->`。
3. 从真实入口执行操作：在工作区修改 `GUIDE.md`（如末尾追加一节）和一个实现文件（如 `src/feat.js`），都不提交；然后 `atb report <ID> --framework … --summary … --run <RUN-ID>`，再交 `atb run receipt <RUN-ID> --result reported --report-ref test-report.md`（开发并发度为 1 时回执当场合回；大于 1 时再执行 `atb loop mergeback` 串行合回）。
4. 记录出现问题的位置及结果（合回显示成功，但结果与「默认进 dev」相悖）：
   - `GUIDE.md` 不进任何本单 dev 提交，dev 上保持基线内容；
   - 改动被带回主仓保持为未提交差异（`git status --porcelain` 可见 `GUIDE.md`）；
   - 收口回执 `rootDocs` 清单里 `GUIDE.md` 的 `destination` 为 `held`。
5. 关联卡死复现（BUG-20261222-014 的场景，本单合入后在常规路径上不再可触发）：合回后人工在主仓再改 `GUIDE.md`，后续清理该工作区时永久停在「文件有新的改动，无法安全带回」。

## 预期行为

删除该声明与「根文档带回主仓」路径后，收口行为只剩一种：本单改动的根第一层文档一律随收口 doc 组进 dev。

### EXPECT-01 反向声明不再影响收口去向

- 条目 README 写不写 `atb:root-docs-hold`、点名哪个路径，都不改变收口行为：该行按普通 HTML 注释对待，不再有专门解析分支。
- 条目工作区里对根第一层文档的未提交改动一律随本单收口 doc 组进 dev。
- 验收条件：写声明 + 改根文档的场景按复现步骤走完后——收口 `committed`；dev 出现触及该文件的 `doc:` 提交且 HEAD 内容含本单改动；主仓 `git status` 无该文件；工作区照常删除。

### EXPECT-02 收口回执根文档去向不再有 held

- 收口回执的 `rootDocs` 清单保留（仍逐个点名本单改动的根第一层文档及其承载提交），但去向取值只有 `dev-doc-group`，不再出现 `held`。
- 验收条件：任何场景下 `rootDocs` 每一项 `destination` 都是 `dev-doc-group`，整份清单检索不到 `held`。

### EXPECT-03 旧登记标记 atb:root-docs 一并下线（分析决策）

- 「显式进 dev」登记标记与默认行为完全相同、解析结果已是死参数、全部条目无使用，随本单一并删除；删除后写不写它行为不变。
- 验收条件：`scripts/` 与根 `AGENTS.md` 中英文版、`atb-req` 三份分发文档里，两个标记的说明与处理逻辑检索为 0；同写两个标记的场景按 EXPECT-01 处理（进 dev）。
- 说明：本条删除后的可观察行为与既有默认完全一致（当前即绿），没有可与现状区分的红灯断言，不单独登记红灯用例；行为面由 SC-02（两个标记同写）与验收标准的检索核对承接。

### 异常与边界

- 声明行残缺、README 无法读取不再有专门容错分支——标记行就是普通注释文本，不产生任何收口副作用（现行口径「按未声明处理」随声明删除而消失）。
- 「别的条目目录改动带回看板目录」（`returned`）路径与本单无关，照旧保留；BUG-20261222-014 修复的清理重试逻辑对 `returned` 路径仍需要。
- 与 BUG-20261222-014 的先后：两条可并行，互不阻塞。本单先行会让 014 描述的卡死在常规路径上不再可触发（`rootDocs` 带回消失），014 的范围是否收窄由其自身条目评估。

## 删除范围与分析决策（分析阶段定案）

- **源码**：`scripts/lib/worktree.mjs`——`f_heldRootDocsOf` 与 `f_registeredRootDocsOf` 两个解析函数、`f_groupChangedPaths` 的 `registeredRootDocs` / `heldRootDocs` 死参数、`groups.rootDocs` 分组及其全部消费点（主仓冲突检查、`sparePaths` 清理、回执去向）；`i_rootDocDestinationsOf` 保留但不再读声明，去向恒为 `dev-doc-group`。
- **文档**：根 `AGENTS.md` 与 `AGENTS_en.md` 的「根第一层文档收口去向」一段（改写为「默认随收口进 dev，无暂不进 dev 出口」）；`skills/atb-req/SKILL.md`、`closeout.md`、`batch.md` 里两个标记的相关说明。
- **测试（6 个文件，修复阶段以实际检索为准）**：
  1. `scripts/tests/bin/tasks/root-doc-default-closeout-bug-20261221-008.test.mjs`——EXPECT-02 按现行 held 行为断言，须按新行为改写（声明不再生效）；
  2. `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs`——4 处用声明构造「只剩根文档不进提交」的归还场景，改用「只改根文档、不写标记」构造（改动直接进 dev、合回照常完成）；
  3. `scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs`——1 处用声明构造带回残留的清理场景，同上换夹具；
  4. `scripts/tests/bin/commands/root-doc-default-docs-bug-20261221-008.test.mjs`——文档守护用例断言 batch.md / closeout.md 写有反向声明，按新文档内容改写；
  5. `scripts/tests/bin/commands/root-doc-closeout-guide-bug-20261218-025.test.mjs`——文档守护用例断言 closeout.md 保留两个标记，按新文档内容改写；
  6. `scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs`——旧登记标记的夹具（删除后标记行成 inert 注释，用例仍绿但夹具意图失效），按新行为改写夹具、保留原验证意图（根文档改动随 doc 组进 dev）。
  处置原则：按新行为改写并仍验证原意图，不为变绿删有效断言；不能按新行为表达的原意图，说明原因后删除。
- **分析决策**：旧登记标记 `atb:root-docs` 一并删除（依据：零使用、死参数、语义与默认完全相同）；「兜底闸」用例换夹具方式见上；与 BUG-20261222-014 并行不互阻塞。

## 删除后的影响

- **不再有「不进 dev」的根文档出口**：AI 开发时改了根文档，合回就会进 dev。想让某份文档改动不进 dev，只能在开发时不去改它，或者让 Agent 把它提交到别处再人工处理。
- **发布文档流程不变**：发版时的文档整理仍由发布检查需求承接，不受本单影响。
- **分发文档**：`skills/atb-req/` 下的三份文档随 npm 包分发，改动后需要发版才能到达其他项目。

## 验收标准

- [ ] 条目 README 写了 `atb:root-docs-hold` 声明时，被点名的根文档未提交改动仍随收口进 dev，主仓不出现该文件的未提交差异（EXPECT-01）
- [ ] 收口回执的根文档去向清单里不再出现 `held`（EXPECT-02）
- [ ] 源码、根 `AGENTS.md` 中英文版、`atb-req` 三份分发文档里不再有 `atb:root-docs-hold` 与旧标记 `atb:root-docs` 的说明与处理逻辑（可检索为 0，EXPECT-03）
- [ ] 受影响的 6 个测试文件全部有明确处置：按新行为改写并仍然验证原意图，或说明原因后删除；没有为了变绿而删掉有效断言
- [ ] 没有声明的根文档改动行为不变（默认进 dev，既有用例回归通过）
- [ ] 中英文文档内容对应一致
- [ ] 本项目 lint 与本单关联用例通过

## 界面展示

不涉及界面改动。收口回执里根文档去向清单少一种取值（`held`），属于接口返回内容的变化，看板页面无对应界面调整。
