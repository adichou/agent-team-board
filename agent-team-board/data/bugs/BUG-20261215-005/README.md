# BUG-20261215-005 发布前 main 全量测试失败（v2.0.1，4 个用例）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-14T17:10:45.775Z
- 引入来源：BUG-20261209-007（文档合并托管机制：把「文档合并带入 main 的文件」整体豁免出挑选合并比对，但豁免没有区分「提交修改文件」与「提交删除/改名迁出文件」，纯托管短路也不核实「文档合并确实携入了超出提交基线的内容」——本次发布中文档合并先于技能重组落笔，两条豁免路径分别吞掉了改名迁出的删除半边与 AGENTS/AGENTS_en 瘦身提交，归因与排查过程见 design.md）

## 现象

先说结论：v2.0.1（版本计划 BLD-20261211-001）发布在「main 全量测试」步被 4 个用例拦下，发布停止、版本保持未发布。这 4 个用例在 dev 上全部通过（2026-12-15 在本单工作区实测：三个所属测试文件共 26 例全绿），只在 main 上失败——不是用例写错，而是 main 的仓库状态被这次发布的挑选合并弄错了。

main 上残留了两组错误状态，4 个失败用例全部由它们直接或间接造成：

1. **旧技能目录残留**：main 仍有 `skills/agent-team-board/SKILL.md` 和 `skills/agent-team-board/dev-closeout.md`（可用 `git ls-tree -r --name-only main skills/agent-team-board/` 复核）。技能重组（REQ-20261211-010）已在 dev 把它们改名迁出到 `skills/atb-req/` 等新目录，但合并重放时这两个文件落在本版本文档合并托管集合里，被按「文档部分以文档合并为准」处理：混合提交 7759efc2 的重放（b1c6a1e7，重放证据行带 docsManaged:true）恢复了 main 版本，改名迁出的「删除旧文件」半边被吞掉。
2. **根协作规则文档停留旧版**：main 的 `AGENTS.md` / `AGENTS_en.md` 仍指向 `skills/agent-team-board/SKILL.md`、`skills/agent-team-board/batch-execution.md`、`skills/litenvi-refine/references/plain-language.md` 等旧路径（`git show main:AGENTS.md` 可复核）。REQ-20261211-010 的两份瘦身提交（11e3f5c9 改中文、ab8fcde 改英文，2026-12-13 落 dev，晚于 12-11 完成的文档合并）变更文件全部在托管集合里，合并时被纯托管短路直接记「已包含（via='docs-merge'）」——瘦身内容从未落进 main，留痕里的依据提交还是 12-11 的旧文档重放 cf2f98fd。

四个失败用例与两组残留的对应关系（发布运行 BPUB-2fc79270-ed27-4ea0-96ed-ee37c48bf1de，失败记录见本地 runtime/builds/publish-runs/）：

| 失败用例 | 所在测试文件 | 被哪组残留打红 |
| --- | --- | --- |
| SC-01 三技能改名并同步引用 | scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs | 残留 1（断言旧技能目录应已删除） |
| SC-08 过时表述按现状修正 | 同上 | 残留 2（断言 AGENTS.md 指向 skills/atb-req/SKILL.md 且不再指旧路径） |
| SC-04 分发包无迁出断链且扩展文档链接在仓库内有效 | scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs | 残留 1 的派生伤害：分发包整体携带 skills/，残留的旧 SKILL.md 进入包内，带着指向已迁出 atb-test-writing 的断链 |
| SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单 | scripts/tests/config/package.test.mjs | 残留 1 的派生伤害：按发布清单推导打包目录时多出第五个 skills 目录（agent-team-board） |

发布账本里的机制证据（agent-team-board/runtime/builds/versions/BLD-20261211-001/version.json，本地留存）：`docsSkills.files` 记录本版技能文档提交改的正是旧路径两文件；REQ-20261211-010 名下 7759efc2 的重放行带 `docsManaged:true`，11e3f5c9 与 ab8fcde 的重放行 `via:'docs-merge'`。这三行与上面两组残留一一对应。

## 复现步骤

1. 准备环境与数据：本地仓库含 main 与 dev 分支；v2.0.1（BLD-20261211-001）已执行完文档合并与挑选合并（版本计划状态 merged），发布停在「main 全量测试」步。dev、main 均已安装依赖（`npm install`）。
2. 从真实入口执行：经发布流程对该版本重跑「main 全量测试」步；或等价地，在合并后的 main 上直接跑全量测试：

   ```bash
   npm test
   ```

   单看失败用例可分别跑三个文件：

   ```bash
   node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
   node --test scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs
   node --test scripts/tests/config/package.test.mjs
   ```

   同样的命令在 dev 上全部通过（本单工作区 2026-12-15 实测 12+5+9=26 例全绿），可对照确认失败只来自 main 状态。
3. 记录出现问题的位置及结果：main 上共 4 例失败——SC-01（`旧技能目录 skills/agent-team-board 应已删除`，true !== false）、SC-08（`AGENTS.md 应指向 skills/atb-req/SKILL.md`）、SC-04（`包内 skills/agent-team-board/SKILL.md 不应有指向已迁出 atb-test-writing 的断链（当前：skills/agent-team-board/atb-test-writing.md）`）、SC-PACK-01（`预期 1：按清单推导应恰打包四个 skills 目录`，实际多出 agent-team-board）。
4. 机制级复现（开发与评审用）：本单新增的红灯用例以内存 Git 构造同构提交历史（文档提交先行、其后提交删除/改写托管文件、main 侧同内容重放），经发布流程合并步真实驱动：

   ```bash
   node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs
   ```

   修复前 3 例红（断言红灯，见 test-cases.md），修复后应转绿。

## 期望行为

修复方向一句话：挑选合并重放对「文档合并托管文件」的豁免必须补上两个前提——删除不豁免、短路要证据。统一规则：**文档合并托管豁免只适用于「main 当前内容与该提交基线不同」的文件**（即文档合并确实携入了超出该提交基线的新内容，才存在「以文档合并为准」）。提交删除的托管文件按未托管文件参与三方核对；main 内容与提交基线一致的全托管提交照常重放。该规则不回退 BUG-20261209-007 的既有行为——它的全部场景里 main 相对提交基线都有文档合并演进，托管照常生效（既有 5 例护栏必须保持通过）。

修复后对本次发布的影响：在 main 上重放/重试 REQ-20261211-010 的相关提交后，`skills/agent-team-board/` 旧目录随删除落盘消失，AGENTS.md/AGENTS_en.md 瘦身内容落进 main，四个门禁用例恢复通过；发布可继续走人工确认后的既定步骤。

### EXPECT-01 提交删除（含改名迁出）的托管文件不再被托管豁免吞掉

**问题对应**：残留 1 的机制根因。所选提交删除的文件（改名迁出 = 旧路径删除 + 新路径新增）落在托管集合里时，现行实现有两条吞掉删除的路径：混合提交重放时把删除当「文档部分」跳过、保留 main 版本（真实 Git 下经恢复路径直接复活旧文件，v2.0.1 现场 b1c6a1e7 的 docsManaged:true 留痕）；变更文件全部为被删除托管文件的提交则被纯托管短路记「已包含」，删除完全不落盘。

**修复后的行为**：删除从托管豁免中排除，按未托管文件参与三方核对——

- main 当前内容与该提交基线**不同**（main 已改出基线）：删除与 main 演进核对不上，按既有真实冲突口径处理——合并停在失败待重试，报错按「隔离合并冲突」点名旧路径文件；条目不标已合并。恢复走人工路径（重做该版本的发布/技能文档使旧路径按新布局删除，或人工处理后重试合并），不由合并器代劳。
- main 当前内容与该提交基线**一致**（v2.0.1 现场形态，文档合并的内容就是该提交的基线）：删除干净落盘，main 不残留旧路径文件；合入证据是真实重放行，不得记 via='docs-merge' 假已包含。

**验收条件**：红灯用例 SC-01、SC-02 由红转绿（`node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs`）；BUG-20261209-007 既有 5 例与 BUG-20261209-008/009 既有 9 例护栏不回退。

### EXPECT-02 纯托管提交记「已包含」前必须有「文档合并携入了新内容」的证据

**问题对应**：残留 2 的机制根因。AGENTS.md/AGENTS_en.md 瘦身提交（11e3f5c9、ab8fcde）变更文件全部在托管集合里，被纯托管短路直接记「已包含（via='docs-merge'）」——但它们落笔晚于文档合并，main 的内容就是它们的基线，文档合并根本没有携入任何超出基线的新内容，「以文档合并为准」的前提不成立，瘦身内容被静默丢弃。

**修复后的行为**：纯托管短路前逐文件核对 main 当前内容与该提交父提交（基线）的内容——两者一致的文件不得参与短路；提交因此不再「全部托管」时走正常重放（该形态下 main 与三方基线一致，重放必然干净应用），改动真实落进 main。main 相对基线确有文档合并演进的文件照旧豁免（避免「重放早先改过这些文件的历史提交只会因找不到提交当时的旧文字误报冲突」的原设计目标不回退）。

**验收条件**：红灯用例 SC-03 由红转绿；BUG-20261209-007 既有 5 例护栏（含纯文档短路 SC-01、「同行被改写」托管 SC-05）不回退。

## 界面展示

不涉及界面改动。本单修的是发布合并的重放判定逻辑（scripts/lib/build-git.mjs），不新增任何看板控件、文案与样式；红灯用例沿用发布流程现有合并入口驱动，无需演示文件。

## 规格

以下清单与 test-cases.md 逐项对应（分组标题逐字一致）；每项的详细边界见「期望行为」节同名小节。

- EXPECT-01 提交删除（含改名迁出）的文档合并托管文件不再被「保留 main 版本」吞掉：【对象】发布流程挑选合并重放（scripts/lib/build-git.mjs 的 i_mergeIsolatedIntoMain）对「所选提交删除的文件」的托管豁免——混合提交的恢复路径与纯托管短路两条路径。【操作】把删除从托管豁免中排除，按未托管文件参与三方核对：main 当前内容与该提交基线不同时按真实冲突处理——合并停在失败待重试、报错按「隔离合并冲突」点名旧路径文件，条目不标已合并；main 当前内容与该提交基线一致时删除照常落盘，main 不残留旧路径文件，合入证据是真实重放行、不得记 via='docs-merge'。【预期结果】修复后在同构提交历史下重放，main 不残留被所选提交删除的旧路径文件（对应 v2.0.1 现场的 skills/agent-team-board/ 残留），两种形态分别由红灯用例 SC-01、SC-02 守护。【边界】main 携入了超出基线新内容的「修改」形态托管行为不变（BUG-20261209-007 既有护栏不回退）；冲突点名后的恢复属发布流程人工动作，不由本单用例承载。
- EXPECT-02 纯托管提交短路记「已包含」前必须确认文档合并确实携入了超出提交基线的内容：【对象】挑选合并重放中「全部变更文件都归文档合并托管」提交的纯托管短路（记 via='docs-merge' 已包含、不在 main 产生新提交）。【操作】短路前逐文件核对 main 当前内容与该提交父提交（基线）的内容：两者一致的文件说明文档合并没有携入超出该提交基线的新内容、不存在「以文档合并为准」的依据——不得参与短路记已包含，提交照常重放（该形态下 main 与三方基线一致、重放必然干净应用），改动真实落进 main。【预期结果】AGENTS.md/AGENTS_en.md 瘦身这类晚于文档合并落笔的纯文档提交随重放进 main，不再出现「记已包含、main 停留旧版」的静默丢失（对应 v2.0.1 现场的主根协作规则文档停留旧引用），由红灯用例 SC-03 守护。【边界】main 相对提交基线确有文档合并演进的文件照旧豁免——BUG-20261209-007 的纯文档短路、混合提交文档跳过与「同行被改写」托管场景全部不回退。

## 验收条件

- [ ] 新登记红灯用例 3 例由红转绿：`node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs`（EXPECT-01/EXPECT-02）。
- [ ] 既有护栏不回退：BUG-20261209-007（5 例）、BUG-20261209-008/009（9 例）全部通过；发布门禁三文件在 dev 保持绿（SC-01/SC-04/SC-08/SC-PACK-01 由 main 状态修复后在发布流程复核转绿）。
- [ ] 本单不修改业务源码之外的验证标准；lint 0 错误 0 警告。
- [ ] 修复合入后由人工经发布流程重试合并与 main 全量测试，确认 main 不再残留 `skills/agent-team-board/`、AGENTS(_en).md 指向新路径后继续发布。

## 关联

- 引入来源：BUG-20261209-007（文档合并托管机制；两条豁免路径的盲区见 design.md 根因分析）。
- REQ-20261211-010：技能重组（触发提交 7759efc2 技能改名迁出、11e3f5c9/ab8fcde 根协作规则瘦身；其交付的门禁用例正是本次失败的四例中的两例）。
- REQ-20261201-009：发布前 main 全量测试自动登记（本 Bug 的登记来源，发布运行 BPUB-2fc79270-ed27-4ea0-96ed-ee37c48bf1de）。
- REQ-20261130-003：SC-04 守护用例（分发包断链检查）的来源单。
- 受影响既有用例反查、场景登记与登记用例清单见 [test-cases.md](./test-cases.md)。
