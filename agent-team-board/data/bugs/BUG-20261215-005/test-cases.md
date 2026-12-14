# 测试用例 — BUG-20261215-005 挑选合并托管豁免的删除与短路前提（3 条红灯用例）

## 用例统计

- **总数**：本单登记红灯用例 3 条（SC-01～SC-03），全部为本单新增的测试文件 `scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs`（build 分区的发布合并流程用例，经真实发布流程合并入口驱动）；无占位用例、无跳过。修复完成前 3 例全红（2026-12-15 实测，ERR_ASSERTION 断言红灯），开发完成后应全部转绿。
- **预期行为与数量**：

| 预期行为 | 用例 | 数量 | 文件/方法 |
| --- | --- | --- | --- |
| EXPECT-01 提交删除（含改名迁出）的文档合并托管文件不再被「保留 main 版本」吞掉 | SC-01、SC-02 | 2 | 同上文件 / `test_SC01_提交删除的托管文件不得被恢复回main`、`test_SC02_提交删除且main已改托管文件时按真实冲突报错` |
| EXPECT-02 纯托管提交短路记「已包含」前必须确认文档合并确实携入了超出提交基线的内容 | SC-03 | 1 | 同上文件 / `test_SC03_基线与main一致的纯托管提交照常重放落盘` |

- **护栏用例（不登记、不计红灯）**：文档合并托管的既有守护——`scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs`（5 例：纯文档短路、混合提交文档跳过、只算代码冲突、文档合并未做时行为不变、同行被改写托管）、`scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs` 与 `build-merge-realdata-bug-20261209-009.test.mjs`（合计 9 例）。它们断言的正是本单规则明确不回退的「main 相对提交基线确有文档合并演进」场景，登记时实测全绿（2026-12-15：5 例 + 9 例，退出码均 0）；开发完成后必须保持绿，不得为转绿本单红灯而弱化这些断言。
- **四道固定检查**：
  - 步骤一（影响通道）：已执行，见「场景登记」——受影响对象是「版本所选提交对托管文件的删除/改名迁出」与「晚于文档合并落笔的纯托管提交」，逐通道核对（main 分支树是发布合并、文档合并、打包清单、发布门禁多方读写的共用存储，各使用场景读到的内容在 README 现象节逐一点名）。
  - 步骤二（按控件列用例清单）：不适用——本单不新增、不改动任何可点击控件；用例经发布流程现有合并入口驱动完整业务流程，核对的是合并后的 main 树事实而非控件可见性。
  - 步骤三（测试数据用真实形状）：适用并已落实——三条用例在内存 Git 里按 BLD-20261211-001 的真实提交形态构造历史（文档提交先行、main 侧同内容重放、其后提交删除/改写托管文件），docsMerge 落账结构与服务端 i_recordDocsMerge 一致（f_patchVersion 直写版本计划文件，服务端据此真实组装托管集合），不用仿造的简化历史。
  - 步骤四（Bug 调用链）：适用——发布流程合并步 → server.mjs 合并接口（组装 docsManaged）→ build-git.mjs `i_docsMergeManaged` → `i_mergeIsolatedIntoMain` 的三处托管消费点（纯托管短路 / 成功后恢复+amend / 冲突定向重放 skipExtra），已逐一分析并定位两处盲区，全链与取舍见 design.md 根因分析；`f_replaySkippingDocs` 的另一个无 skipExtra 调用点（已删除条目的条目文档跳过）按设计不进 main、与本缺陷无关，不扩大范围。
- **入口证据**：三条用例经发布流程真实合并入口驱动（版本卡 → 合并步 → 合并入口 → 确认，生产前后端与内存 Git 完整执行），main 树事实用 `git show refs/heads/main:<文件>` 独立核对，不以接口返回或单方回显为准。
- **运行命令**（工作区根执行）：

```bash
# 本单登记红灯用例（登记时 3 例全红；修复后应全绿）
node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs
# 托管既有护栏（登记时全绿；修复后必须仍绿，开发不得回退断言）
node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs
node --test scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs scripts/tests/ui/build/build-merge-realdata-bug-20261209-009.test.mjs
# 发布门禁三文件（dev 上登记时全绿；修复并重试合并后在 main 复核转绿）
node --test scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs
node --test scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs
node --test scripts/tests/config/package.test.mjs
# lint
npm run lint
```

### 用例影响（受影响既有用例反查与处置）

改动面（开发轮将修改的入口）是挑选合并重放对托管集合的消费逻辑（build-git.mjs 的 `i_mergeIsolatedIntoMain` 三处：纯托管短路、成功后恢复+amend、冲突定向重放 skipExtra；配套 `i_docsMergeManaged` 语义不变）。按「谁直接断言这些路径」反查全部测试文件：`grep -rln "docsMerge\|docs-merge\|i_mergeIsolatedIntoMain" scripts/tests/`（2026-12-15 在本单工作区执行，命中 build 分区三个托管用例文件，无遗漏；其余 ui/bin/config 测试不构造 docsMerge 账，不进入托管分支）。逐项处置：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| BUG-20261209-007 五例（纯文档短路 / 混合跳过 / 只算代码冲突 / 未做不变 / 同行改写） | scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs | 无行为变化——其场景 main 相对提交基线均有文档合并演进，本单规则下托管照常生效 | EXPECT-01/EXPECT-02 的【边界】：这些场景必须保持绿 | 保留不动：登记时实测 5 例全绿；开发不得回退其断言 | `node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261209-007.test.mjs`（5 pass） |
| BUG-20261209-008 / 009（重放跳过收窄 / 真实数据合并） | scripts/tests/ui/build/build-merge-replayskip-bug-20261209-008.test.mjs、build-merge-realdata-bug-20261209-009.test.mjs | 无 | 与删除豁免、短路前提无交集（核查依据：其场景不含「提交删除托管文件」与「main=基线的全托管提交」形态） | 保留不动：登记时实测 9 例全绿 | 同文件合跑（9 pass） |
| SC-01/SC-04/SC-08/SC-PACK-01 发布门禁（REQ-20261211-010 / REQ-20261130-003 / 打包守护） | scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs、scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs、scripts/tests/config/package.test.mjs | 无用例变化——它们断言的目标状态正是本单修复后 main 应达到的状态 | 在 dev 全绿、在 main 红（本缺陷现场）；修复后经发布重试在 main 转绿 | 不重复登记：按「只登记本单新行为红灯」口径，本单不新增引用块（登记时会因 dev 上为绿而无法满足红灯核验）；转绿由人工经发布流程复核（见 UC-05） | dev 实测三文件 12+5+9=26 例全绿 |

### 红灯与执行事实（2026-12-15 分析轮，工作区分支 atb/BUG-20261215-005）

- 三例红灯实测（`node --test scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs`，退出码 1，3 fail / 0 pass，均为 ERR_ASSERTION 断言红灯、非装配失败）：
  - SC-01：`main 不应残留被所选提交删除的托管文件 DOC.md`——实际 main 残留 `D0\nD1-DOC\nD2\n`（纯托管短路保留了被删除文件）；
  - SC-02：`提交删除托管文件且 main 已改时应停在失败待重试`——实际 `merged`（删除被「文档部分以文档合并为准」吞成成功重放）；
  - SC-03：`main=提交基线的纯托管提交应照常重放：AGENTS.md 应为 D1 的瘦身版内容`——实际停留 `L0\nL1-DOC\nL2\n`（短路记已包含、改动丢失）。
- 既有护栏实测全绿：BUG-20261209-007 五例（5 pass / 0 fail）、BUG-20261209-008/009 九例（9 pass / 0 fail）。
- 发布门禁三文件在 dev 实测全绿：skill-reorg 12 例、test-spec 5 例、package 9 例（同命令在 main 的失败即本 Bug 现场，见 README 复现步骤）。
- lint：`npx eslint scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs --max-warnings 0` 退出码 0（0 错误 0 警告）；`npm run lint` 结果见「本轮实测结果」。
- **已知测试环境局限（如实记录，非装配失败）**：内存 Git（litenvi-node lite-cmd-git）不支持 `commit --amend --no-edit`（手动探针实测 fatal: no commit message given），因此「混合提交 + main=基线删除」形态在本环境走不到恢复成功、观察不到旧文件复活结果——SC-01 改经纯托管短路形态（纯删除提交）守护同一条「删除不豁免」规则；该能力缺口属 litenvi-node 上游（待人工决定是否向 litenvi-node 提需求），不影响本单红灯的有效性与开发实现。

### 未覆盖范围

- UC-01 提交删除托管文件且 main 与提交基线一致时的落盘行为（本单现场形态，SCEN-01）（结论：由本单新增红灯用例 SC-01 守护——Bug 条目场景无法以 SPEC 编号闭合（核验器已知缺口，BUG-20261215-002），对应关系在此留账；SC-01 现红，修复后转绿即验收）。
- UC-02 提交删除托管文件且 main 已改出基线时的冲突点名行为（SCEN-02）（结论：由本单新增红灯用例 SC-02 守护——同 UC-01 口径留账；SC-02 现红，修复后转绿即验收）。
- UC-03 纯托管提交在 main=基线时不得短路假已包含（SCEN-03）（结论：由本单新增红灯用例 SC-03 守护——同 UC-01 口径留账；SC-03 现红，修复后转绿即验收）。
- UC-04 main 相对提交基线确有文档合并演进时的托管豁免保持（SCEN-04）（结论：不做——不新增用例，由 BUG-20261209-007 既有 5 例护栏覆盖（登记时实测全绿），开发完成后必须保持绿，弱化这些断言视同未完成）。
- UC-05 发布门禁四用例（SC-01/SC-08/SC-04/SC-PACK-01）在 main 转绿（SCEN-05）（结论：不做——不重复登记：它们是 REQ-20261211-010 / REQ-20261130-003 / 打包守护的既有用例且 dev 上全绿，本单按「只登记本单新行为红灯」口径不新增引用块；修复合入后由人工经发布流程重试合并、在 main 复核转绿并继续发布，属发布流程人工动作）。
- UC-06 合并警告留痕（mergeWarnings）被重放落账覆盖丢失（分析中新发现的相邻缺陷：server.mjs 合并接口先 `version.mergeWarnings = r.warnings`、随后 `i_saveMergeReplays` 重读版本记录返回，警告字段丢失——托管文档恢复失败等「请手工核对」类警告实际到不了版本账本）（结论：单独登记——属独立缺陷，与删除豁免、短路前提无因果，不在本单扩大范围修；建议人工开单独条目承接）。
- UC-07 内存 Git 不支持 `commit --amend --no-edit`（分析中实测的 litenvi-node 能力缺口，影响混合提交恢复路径在测试环境的可观察性）（结论：不做——本单用例已绕开该缺口仍可有效红灯，不阻塞分析与开发；是否向 litenvi-node 提能力需求由人工决定，发现过程见「红灯与执行事实」）。

## 场景登记

影响通道核对（步骤一）：受影响对象一为「所选提交对托管文件的删除/改名迁出」（技能重组删除旧技能文档即此形态），经挑选合并重放的纯托管短路、成功后恢复+amend、冲突定向重放三条路径到达 main 分支树，再经打包清单推导、分发包断链检查、发布门禁用例到达发布结果；二为「晚于文档合并落笔的纯托管提交」（AGENTS/AGENTS_en 瘦身即此形态），经纯托管短路到达 main 分支树与根协作规则文档读取方。main 分支树是共用存储：发布合并、文档合并、打包清单推导、发布门禁多方读写，各场景读到的差异已在 README 现象节逐一点名。逐通道登记如下：

- SCEN-01 提交删除的托管文件在 main 与其基线一致（本单现场形态）时，删除照常落盘：main 不残留旧路径文件，合入证据是真实重放行、不得记 via='docs-merge'（处置：UC-01）。
- SCEN-02 提交删除的托管文件被 main 改出基线时，删除与演进核对不上：合并停在失败待重试、报错按「隔离合并冲突」点名旧路径文件、条目不标已合并（处置：UC-02）。
- SCEN-03 全部变更文件归托管的提交晚于文档合并落笔（main 内容=提交基线）时，不短路记已包含：提交照常重放、改动真实落进 main（处置：UC-03）。
- SCEN-04 main 相对提交基线确有文档合并演进（文档合并更晚改写过该文件）时，托管豁免照常生效：纯文档短路、混合提交文档跳过、只算代码冲突、未做不变、同行改写五类既有行为不回退（处置：UC-04）。
- SCEN-05 机制修复并经发布流程重试合并后，main 状态达到门禁预期：旧技能目录消失、AGENTS(_en).md 指向新路径、四条发布门禁用例转绿（处置：UC-05）。

## 具体用例

### EXPECT-01 提交删除（含改名迁出）的文档合并托管文件不再被「保留 main 版本」吞掉：【对象】发布流程挑选合并重放（scripts/lib/build-git.mjs 的 i_mergeIsolatedIntoMain）对「所选提交删除的文件」的托管豁免——混合提交的恢复路径与纯托管短路两条路径。【操作】把删除从托管豁免中排除，按未托管文件参与三方核对：main 当前内容与该提交基线不同时按真实冲突处理——合并停在失败待重试、报错按「隔离合并冲突」点名旧路径文件，条目不标已合并；main 当前内容与该提交基线一致时删除照常落盘，main 不残留旧路径文件，合入证据是真实重放行、不得记 via='docs-merge'。【预期结果】修复后在同构提交历史下重放，main 不残留被所选提交删除的旧路径文件（对应 v2.0.1 现场的 skills/agent-team-board/ 残留），两种形态分别由红灯用例 SC-01、SC-02 守护。【边界】main 携入了超出基线新内容的「修改」形态托管行为不变（BUG-20261209-007 既有护栏不回退）；冲突点名后的恢复属发布流程人工动作，不由本单用例承载。

核心场景：复刻 BLD-20261211-001 技能重组「改名迁出旧技能文档」的删除半边——文档提交先把文件带入托管集合，其后所选提交删除它。正常形态（main=基线）下删除应照常落盘；异常形态（main 已改出基线）下应按真实冲突点名而不是把删除吞成成功重放。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs",
  "method": "test_SC01_提交删除的托管文件不得被恢复回main"
}
```

#### 正常流程

##### SC-01 提交删除的托管文件（main=基线）照常落盘，main 不残留旧路径

- 对应预期：EXPECT-01（main 与提交基线一致形态）。
- 前置数据：内存 Git 真实构造——main 基线（DOC.md = D0/D1/D2、lib.js）→ dev 文档提交 DOC（D1 改为 D1-DOC）→ main 侧同内容提交（等同文档合并重放后，DOC.md 入托管集合）→ dev 提交 M（P 的提交：仅删除 DOC.md，变更文件全部在托管集合且 main 与其基线一致）→ dev 提交 X（R 的提交，lib.js 追加 X-功能）；版本落 docsMerge 账。
- 真实入口操作：经发布流程合并步真实执行挑选合并（版本卡 → 合并步 → 合并入口 → 确认），等合并结算到终态。
- 预期：合并走完；main 树不残留 DOC.md（登记时红灯：现行实现按纯托管短路记 via='docs-merge' 已包含，DOC.md 留在 main——v2.0.1 现场在真实 Git 下经恢复路径复活旧文件同属此规则盲区）；M 的合入证据是真实重放行、不带 via='docs-merge'；X 的 lib.js 改动照常落盘。
- 独立观测：main 树用 `git show refs/heads/main:DOC.md` 独立读取（不存在即断言 null），重放证据读版本计划 merge.replays 账，不以接口返回或文档文字为准。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs",
  "method": "test_SC02_提交删除且main已改托管文件时按真实冲突报错"
}
```

#### 异常流程

##### SC-02 删除与 main 演进核对不上时按真实冲突点名，不静默保留

- 对应预期：EXPECT-01（main 已改出基线形态）。
- 前置数据：同构布局、方向相反——main 基线后 dev 提交 M（P 的混合提交：删除 DOC.md + lib.js 追加 M-功能）→ dev 文档提交 DOC（D1 改为 D1-DOC）→ main 侧真实提交把同一行改写为 D1-MAIN（与 dev 文档版三方不同）→ dev 提交 X；版本落 docsMerge 账。
- 真实入口操作：经发布流程合并步真实执行挑选合并，等合并结算到终态。
- 预期：版本停在 failed 待重试；报错含「隔离合并冲突」并点名 DOC.md（登记时红灯：现行实现把删除当托管豁免吞掉、按成功重放走完）；失败合并不改动 main（DOC.md 保持 main 侧内容、lib.js 保持基线、X 未重放）；条目 P 不标已合并。
- 独立观测：终态与报错读版本计划记录；main 树独立读取；条目 mergedAt 读版本条目行。

### EXPECT-02 纯托管提交短路记「已包含」前必须确认文档合并确实携入了超出提交基线的内容：【对象】挑选合并重放中「全部变更文件都归文档合并托管」提交的纯托管短路（记 via='docs-merge' 已包含、不在 main 产生新提交）。【操作】短路前逐文件核对 main 当前内容与该提交父提交（基线）的内容：两者一致的文件说明文档合并没有携入超出该提交基线的新内容、不存在「以文档合并为准」的依据——不得参与短路记已包含，提交照常重放（该形态下 main 与三方基线一致、重放必然干净应用），改动真实落进 main。【预期结果】AGENTS.md/AGENTS_en.md 瘦身这类晚于文档合并落笔的纯文档提交随重放进 main，不再出现「记已包含、main 停留旧版」的静默丢失（对应 v2.0.1 现场的主根协作规则文档停留旧引用），由红灯用例 SC-03 守护。【边界】main 相对提交基线确有文档合并演进的文件照旧豁免——BUG-20261209-007 的纯文档短路、混合提交文档跳过与「同行被改写」托管场景全部不回退。

核心场景：复刻 11e3f5c9（AGENTS.md 瘦身提交）现场——文档合并先把 L1 改成 L1-DOC 落进 main，其后纯文档提交 D1 把 AGENTS.md 改为瘦身版；D1 的基线与 main 当前一致，不存在「以文档合并为准」的依据，改动必须落盘而不是被记「已包含」。

```code-ref-js
{
  "path": "scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs",
  "method": "test_SC03_基线与main一致的纯托管提交照常重放落盘"
}
```

#### 正常流程

##### SC-03 main=基线的纯托管提交照常重放落盘，不记假已包含

- 对应预期：EXPECT-02。
- 前置数据：内存 Git 真实构造——main 基线（AGENTS.md = L0/L1/L2、lib.js）→ dev 文档提交 DOC（L1 改为 L1-DOC）→ main 侧同内容提交（AGENTS.md 入托管集合）→ dev 纯文档提交 D1（P 的提交：AGENTS.md 改为 L0/L1-SLIM——其父提交内容与 main 当前一致）；版本落 docsMerge 账。
- 真实入口操作：经发布流程合并步真实执行挑选合并，等合并结算到终态。
- 预期：合并走完；main 的 AGENTS.md 为 D1 的瘦身版内容 L0/L1-SLIM（登记时红灯：现行实现按纯托管短路记已包含，main 停留 L0/L1-DOC/L2——v2.0.1 现场 AGENTS(_en).md 停留旧引用即此机制）；D1 的合入证据是真实重放行、不带 via='docs-merge'；条目 P 记录合并完成。
- 独立观测：main 树用 `git show refs/heads/main:AGENTS.md` 独立读取，重放证据读版本计划 merge.replays 账，不以接口返回或文档文字为准。
