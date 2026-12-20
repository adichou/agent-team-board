# 设计 — BUG-20261215-002 场景登记的「对应」标记只认 SPEC 编号，Bug 条目的已覆盖场景无法登记为对应到用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261212-003（编号经 `atb list` 核验真实存在，状态 done）。该单 SPEC-04 交付「场景登记」登记项的引用与处置核验（scripts/lib/refine-scenario-gate.mjs，与 REQ-20261106-003 系登记模式同构）。实现时核验口径完全按需求条目的形态落：需求按「规格」维度分组、对应标记写 SPEC 编号——Bug 条目按预期行为（EXPECT 编号）分组、没有规格节的形态没有被纳入核验与文案，也没有任何用例覆盖 Bug 条目场景，缺陷由此引入。BUG-20261215-001 分析轮首次在 Bug 条目上使用场景登记即暴露（其分析报告注明「Bug 条目无规格清单，各场景的验收去向统一处置到 UC-01」）。

## 根因分析

调用链（四道固定检查步骤四：从出错函数反查全部上下文，已确认调用点唯一）：

`atb refine done` → finishRefineRun（scripts/lib/refine-store.mjs）→ i_verifyScenarioGate（scripts/lib/refine-scenario-gate.mjs）→ f_scenarioProblems → f_correspondingProblems。

三处只认 SPEC：

1. **编号收集**：f_correspondingProblems 用 `SPEC_REF_RE = /SPEC-\d[\w.-]*/g` 收集「对应」标记里的编号，`specRefs` 为空直接报「缺规格编号」——「EXPECT-01」不含 SPEC- 字面量，收集结果为空表，SC 编号校验也被这一步短路跳过。
2. **README 清单装配**：调用方传 `readmeSpecIds = i_readmeSpecIds(README)`，该函数只扫「规格」节里的编号列表项——Bug 条目 README 是「预期行为」节，结果恒为空表；即使编号被收集也无处核对。
3. **报错文案**：f_correspondingProblems 的专属行与 refine-store 拒绝信息的整体提示（「场景每项以「（对应：SPEC-xx SC-xx）」对应到规格与用例…」）都写死 SPEC 形态，Bug 条目被引导去写不存在的 SPEC。

同调用链上可复用的既有能力：`caseScIds = i_caseSpecScIds(用例文档)` 走 f_caseSpecEntries，其编号正则不限于 SPEC 字面量——用例文档里的 `### EXPECT-01` 用例条目连同条目内的 `##### SC-数字` 说明块**已经被正确解析**进 Map。所以 Bug 侧的真实缺口只有两个：「对应」编号的收集形态，与 README 预期行为清单的提取。技能侧缺口：skills/atb-refine/SKILL.md 步骤一的场景登记说明只写了「（对应：SPEC-xx SC-xx）」一种形态。

## 方案

门控按条目类型分形态，不新增第二套解析、不另造登记格式，全部沿用既有口径：

1. **类型入参**：i_verifyScenarioGate 增加条目类型入参（调用方 finishRefineRun 已解析出 itemType，直接传入）。
2. **Bug 口径的对应核验**：Bug 条目改用 `EXPECT_REF_RE = /EXPECT-\d[\w.-]*/g` 收集「对应」标记编号（尾部连字符/点归一同现状）；必填校验与落空校验和 SPEC 侧同构——EXPECT 编号须在 README「预期行为」清单，SC 编号继续用 caseScIds 核对（Map 已含 EXPECT 条目，取对应预期条目内的说明块编号并集，多预期引用并集核对，与 SPEC 侧多规格引用行为一致）。需求条目路径原样保留 SPEC。
3. **预期行为清单提取**：新增 README「预期行为」清单提取——节名以「预期行为」或「期望行为」开头的节内，带 EXPECT-数字 编号的条目两种形态均认：列表条目（剥粗体后以 EXPECT-数字 开头，同 f_registeredItems 口径）与标题条目（`### EXPECT-数字`，同 f_caseSpecEntries 口径）。两名并存是现状（core.md 结构示例用「预期行为」、Bug 登记模板用「期望行为」），本单同时认两种，不借机统一命名。
4. **报错文案按类型**：Bug 条目专属行提示「（对应：EXPECT-xx SC-xx）」、落空提示指向「README 预期行为清单」；refine-store 的整体拒绝提示按条目类型出文案，Bug 条目输出不再出现「（对应：SPEC-xx SC-xx）」字样；需求条目文案不变。
5. **技能文档**：skills/atb-refine/SKILL.md 步骤一的场景登记说明补 Bug 条目写法（「（对应：EXPECT-xx SC-xx）」对应到预期行为与用例）；core.md 若有同一句式说明则同步（目前 core.md 未写该句式，仅 SKILL.md 需改）。

**开源选型（REQ-20260909-015）**：本单为既有纯文本解析逻辑的口径扩展，无新增外部能力需求，未评估引入开源库（自研理由：改动落在仓库既有核验器内部，无对应开源库可替代）；不创建 licenses.md。

## 风险与边界

- **影响面收敛**：i_verifyScenarioGate 的调用点唯一（refine done，已反查）；看板界面不读取场景登记内容；核验器为纯文本解析，无环境与数据依赖。
- **需求条目零变化**：SPEC 路径原样保留，既有 refine-scenario-gate-req-20261212-003.test.mjs 六例（4 红 + 2 护栏）为回归防线。
- **存量文档不追溯**：既有 Bug 条目（BUG-20261215-001 等）的场景登记已按旧口径写成「处置」，修复后不自动改写历史分析文档；是否按新口径修订由该条目人工决定。
- **编号形态边界**：EXPECT 编号与 SPEC 编号互不越界——Bug 条目写「（对应：SPEC-01 SC-01）」仍按缺预期编号拒绝（提示 EXPECT 写法）；需求条目写 EXPECT 同理维持现状（缺规格编号）。
- **SCEN 编号重复、处置引用、悬空项等既有核验不变**：本单只扩「对应」标记的编号形态与文案，其余登记规则共用同一实现。

## 实施记录（开发轮）

按上文「方案」节落地，2026-12-15 由 dev-4 在条目工作区实施：

- `scripts/lib/refine-scenario-gate.mjs`：新增 `EXPECT_REF_RE` 与「对应」核验的两种口径表（需求条目沿用 SPEC 编号与规格清单文案，Bug 条目改用 EXPECT 编号与「README 预期行为清单／预期条目」文案，尾部连字符/点归一同现状；核验结构共用同一实现，未知类型回落需求口径）；`i_verifyScenarioGate` 增加 `itemType` 与 `readmeExpectIds` 入参；新增导出 `i_readmeExpectIds`——提取 README「预期行为」或「期望行为」节内的 EXPECT 编号，列表条目（剥粗体后以 EXPECT-数字 开头，同 f_registeredItems 口径）与 `### EXPECT-数字` 标题条目（同 f_caseSpecEntries 口径）两种形态均认、保序去重，节缺失返回空表；缺闭合标记、缺编号、引用落空的专属报错按口径出文案。
- `scripts/lib/refine-store.mjs`：finishRefineRun 的场景登记核验改传 `itemType`（取自既有 i_resolveItemDir 解析）与 `i_readmeExpectIds(pendingReadme)`；整体拒绝提示按条目类型出文案——Bug 条目输出不再出现「（对应：SPEC-xx SC-xx）」字样，需求条目文案逐字不变。
- `skills/atb-refine/SKILL.md`：步骤一场景登记说明补 Bug 条目写法「（对应：EXPECT-xx SC-xx）」（对应到 README 预期行为清单里的预期行为与用例），保留需求条目的 SPEC 形态，两种口径并存有区分；core.md 未写该句式，无需同步。

验证（均在工作区执行，命令与退出码如实记录）：

- `npm run lint`（eslint . --max-warnings 0）：通过，0 错误 0 警告。
- `node --test scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs`：4/4 通过（SC-01～SC-04 由红灯转绿）。
- `node --test scripts/tests/config/atb-refine.test.mjs`：14/14 通过（SC-14 转绿，SC-01～SC-13 既有断言不变）。
- `node --test scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs`：6/6 通过（需求条目只认 SPEC 的回归防线不变）。

开发阶段未新增用例（5 例均由分析轮登记并已有 code-ref-js 引用块），用例文档只需同步红绿状态；无新增依赖，开源选型结论同上（未评估引入）。引入来源归因：REQ-20261212-003（编号经 `atb list` 核验真实存在，见上文「引入来源（源单）」节）。

### 复工复核（2026-12-16，dev-d1）

上一轮上报后人工撤单重排（条目历史 2026-12-15T22:55 退回已计划），本轮按复工口径处理：复用原工作区，上轮实现改动已在分支提交 aa394624「chore: 上报前保存现场 BUG-20261215-002」保存，工作区无未提交改动；本地 dev（5febf012）已包含于工作区分支，来源分支无需再同步。业务实现未做任何改动，只复核验证：

- `npm run lint`（eslint . --max-warnings 0）：通过，0 错误 0 警告，退出码 0。
- `node --test scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs scripts/tests/config/atb-refine.test.mjs scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs`：24/24 通过（本单 SC-01～SC-04 共 4 例、技能守护 SC-01～SC-14 共 14 例、需求条目 SPEC 口径回归 6 例）。
