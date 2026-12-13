# 测试用例 — REQ-20261212-003 AI 分析按影响路径推导关键场景，并核对规格与用例的对应关系

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本单为 v2（已引入 litenvi-node）：分析登记本单新行为的红灯用例，护栏用例不登记。

## 用例统计

- 总用例数：登记红灯用例 8（config 守护 3 + refine done 场景核验 4 + SPEC-05 映射锚点复用 1，实际执行 7 条唯一用例），另有两个护栏用例随 bin 测试文件交付、不登记红灯。
- 规格维度与用例分布：
  - SPEC-01 路径盘点 → SC-01（config SC-10，1 条）
  - SPEC-02 场景推导 → SC-02（config SC-11，1 条）
  - SPEC-03 文档追踪 → SC-03（config SC-12，1 条）
  - SPEC-04 完成核验 → SC-04～SC-07（bin SC-01～SC-04，4 条）
  - SPEC-05 先试写再固化 → SC-08（复用 bin SC-01 作映射锚点，豁免专用用例，见该条目说明）
- 涉及测试文件与方法：
  - `scripts/tests/config/atb-refine.test.mjs`：`testRefineSkillRequiresTwoWayPathSurvey`（SC-10）、`testRefineSkillRequiresScenarioDerivationByPath`（SC-11）、`testRefineSkillRequiresScenarioRegistryAndDocTrace`（SC-12）。config 分区，按守护名约定守护 `skills/atb-refine/SKILL.md`（`i_configTestName`：skills/atb-refine/SKILL.md → atb-refine.test.mjs），经 litenvi-node `lite-fs` 门面读取真实技能原文断言。
  - `scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs`：`testScenarioRefMissingSpecRejectsDone`、`testScenarioWithoutClosureRejectsDone`、`testScenarioUncoveredRefMissingRejectsDone`、`testScenarioCaseRefMissingRejectsDone`（红灯），`testCleanItemCompletesNormally`、`testConcludedScenarioCompletesNormally`（护栏，不登记）。bin 分区，经宿主终端工具执行 package.json bin 声明的 atb 命令（样例项目 bin 入口 scripts/atb.mjs 导入真仓库 atb.mjs），业务真实运行、看板数据落 lite 内存卷；外部 ESLint 与 node --test 边界由本文件承接（真实规则检查样例文件、样例 TAP 提供红灯输入）。
- 用例影响：本轮全部新增（条目此前无用例）。既有用例核查范围：`scripts/tests/config/atb-refine.test.mjs` 的 SC-01～SC-09（REQ-20261211-005）断言的四道检查文字与本单新增要求同在 SKILL.md 步骤一区域，本单只增补新要求、不改既有断言词句，既有用例保持绿灯；`scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs` 的悬空项核验与本单场景核验并列叠加，本单不改其行为，该文件不改动。
- 执行命令（本单范围，不需要全量）：
  - `node --test scripts/tests/config/atb-refine.test.mjs`（红灯验证期按登记用例名过滤：`--test-name-pattern "testRefineSkillRequires(TwoWayPathSurvey|ScenarioDerivationByPath|ScenarioRegistryAndDocTrace)"`）
  - `node --test scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs`
- lint 命令：`npm run lint`（本单登记引用的两文件 0 错误 0 警告；不改规则与配置）。
- 当前红绿结果：登记的 7 条唯一用例全红（新行为未实现：SKILL.md 尚无新增要求文字；refine done 尚无场景核验）；两个护栏用例绿灯（现有行为）。lint 0 错误 0 警告。
- 未覆盖范围：无（本单行为全部落用例；「场景取舍和遗漏的人工评审」由 SPEC-04 规格文字明确为人工职责，不属于机器可验行为）。

## 具体用例

### SPEC-01 路径盘点

- **SPEC-01 路径盘点**：分析技能现有第一道检查内，从用户入口和受影响对象的读写、传递和展示两个方向核对；记录每条受影响路径的来源和用户可见结果，来源应能回查到现有入口、接口、任务或规则。

落点为 skills/atb-refine/SKILL.md「分析时的四道固定检查」的步骤一节：在既有「从用户入口列通道」之外增加从受影响对象出发的反向核对（对象被谁读取、写入、怎么传递和展示），并要求每条受影响路径记录来源与用户可见结果。用例读取真实交付的技能原文断言这些要求存在。

```code-ref-js
{"path":"scripts/tests/config/atb-refine.test.mjs","method":"testRefineSkillRequiresTwoWayPathSurvey"}
```

##### SC-01 步骤一要求两个方向盘点路径并记录来源与用户可见结果

场景：分析技能把路径盘点落成步骤一固定文字。输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。预期：技能写明「两个方向」核对（用户入口 + 受影响对象的读写、传递和展示）、每条受影响路径记录来源与用户可见结果、来源回查到现有入口、接口、任务或规则。单号：REQ-20261212-003。

### SPEC-02 场景推导

- **SPEC-02 场景推导**：按路径识别会改变业务结果的前置条件、边界值和状态切换，覆盖适用的已有数据、权限变化、操作中失败或取消、重复操作和并发；仅在组合会改变结果、产生副作用或需要明确规则优先级时单列场景；共用规则可合并描述，并保留各入口执行该规则的依据。

落点同为 SKILL.md 步骤一节（通道之后推导场景）：场景类别（已有数据、权限变化、操作中失败或取消、重复操作和并发）、单列标准（组合改变结果、产生副作用、规则优先级）与共用规则合并描述并保留各入口执行依据。用例读取技能原文断言。

```code-ref-js
{"path":"scripts/tests/config/atb-refine.test.mjs","method":"testRefineSkillRequiresScenarioDerivationByPath"}
```

##### SC-02 步骤一要求按路径推导场景并写明单列标准与共用规则口径

场景：分析技能把场景推导落成步骤一固定文字。输入：SKILL.md 原文。预期：写明前置条件、边界值、状态切换，覆盖已有数据、权限变化、失败或取消、重复操作、并发；单列标准与共用规则合并口径齐备。单号：REQ-20261212-003。

### SPEC-03 文档追踪

- **SPEC-03 文档追踪**：README 的规格写明适用条件、用户可见结果和数据结果，适用时说明如何恢复或继续；test-cases.md 用「场景登记」节按 SCEN-数字编号登记关键场景，编号本条目内唯一，每项以「（对应：SPEC-xx SC-xx）」对应到规格与用例、或以「（处置：UC-xx）」交接到未覆盖范围登记项；简单条目沿用现有编号和段落，多入口或多状态条目可用表；采用 REQ-20261211-006 的待确认与未覆盖登记约定。

落点为 SKILL.md 的分析方法与交接约定：文档追踪要求（规格写适用条件、用户可见结果、数据结果、恢复或继续）与场景登记写法（SCEN 编号、两个闭合标记、与 PEND / UC 约定衔接）。用例读取技能原文断言。

```code-ref-js
{"path":"scripts/tests/config/atb-refine.test.mjs","method":"testRefineSkillRequiresScenarioRegistryAndDocTrace"}
```

##### SC-03 技能写明场景登记写法与文档追踪要求

场景：分析技能把场景登记与文档追踪落成固定约定。输入：SKILL.md 原文。预期：写明「场景登记」节、SCEN 编号唯一、「（对应：…）」与「（处置：…）」两种闭合标记、README 规格写适用条件 / 用户可见结果 / 数据结果 / 恢复或继续、沿用 REQ-20261211-006 登记约定。单号：REQ-20261212-003。

### SPEC-04 完成核验

- **SPEC-04 完成核验**：refine done 复用现有规格与用例映射并衔接 REQ-20261211-006，校验已登记场景的引用和处置：场景缺「（对应：…）」与「（处置：…）」闭合标记、对应引用的规格编号不在 README 规格清单、对应引用的用例编号不在对应规格条目、处置引用的未覆盖编号不在未覆盖范围，或场景编号重复时，拒绝完成并指出具体场景、所在文件和修正方式；条目保持已接受，保留原运行供修正后重试；无场景登记项的条目不新增输入要求照常通过；人工评审核对路径来源、场景取舍和遗漏。

经真实入口验证：宿主终端执行 `atb refine done`，条目文档装配在 lite 内存卷、规格映射与悬空项核验均处于可过状态，唯一变量是「场景登记」节的登记内容；断言完成被拒、报错点名场景编号与所在文件并给修正方式、条目保持已接受且运行不记完成。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs","method":"testScenarioRefMissingSpecRejectsDone"}
```

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs","method":"testScenarioWithoutClosureRejectsDone"}
```

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs","method":"testScenarioUncoveredRefMissingRejectsDone"}
```

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs","method":"testScenarioCaseRefMissingRejectsDone"}
```

##### SC-04 对应引用的规格编号不在 README 规格清单时完成被拒

场景：场景登记项写「（对应：SPEC-99 SC-01）」而 README 规格清单无 SPEC-99。输入：装配条目 README 规格清单含 SPEC-01、场景登记引用 SPEC-99；Git dev 基线。预期：退出码非 0，报错点名 SCEN-01 与 SPEC-99、指出所在文件并给修正方式（先在 README 规格清单落规格）；条目保持已接受、运行不记完成。单号：REQ-20261212-003。

##### SC-05 场景缺对应与处置闭合标记时完成被拒

场景：场景登记项既无「（对应：…）」也无「（处置：…）」。输入：装配场景登记只写场景描述；Git dev 基线。预期：退出码非 0，报错点名 SCEN-01 并说明两种闭合写法；条目保持已接受、运行不记完成。单号：REQ-20261212-003。

##### SC-06 处置引用的未覆盖编号不在未覆盖范围节时完成被拒

场景：场景登记项写「（处置：UC-99）」而用例文档「未覆盖范围」节无 UC-99。输入：装配场景登记处置引用 UC-99；Git dev 基线。预期：退出码非 0，报错点名 SCEN-01 与 UC-99、指出修正方式（先在未覆盖范围落该编号）；条目保持已接受、运行不记完成。单号：REQ-20261212-003。

##### SC-07 对应引用的用例编号不在对应规格条目时完成被拒

场景：场景登记项写「（对应：SPEC-01 SC-88）」而 SPEC-01 条目内不存在 `##### SC-88` 用例说明块（条目内只有 SC-01）。输入：装配场景登记对应引用 SC-88；Git dev 基线。预期：退出码非 0，报错点名 SCEN-01 与 SC-88；条目保持已接受、运行不记完成。单号：REQ-20261212-003。

### SPEC-05 先试写再固化

- **SPEC-05 先试写再固化**：分析指引修订先试写再固化——先按新要求用 REQ-20261206-002、BUG-20261206-003、BUG-20261210-004 的原始输入回放，再确定机器核验需要的最少字段；回放分别检查是否识别项目列表下发、是否验剪贴板结果、是否使用超过截断阈值且末尾带报错的输出；另用「权限撤销后提交未保存编辑」检验同一入口的状态切换，要求明确反馈和数据结果；回放产物留存条目目录供评审追查。

SPEC-05 是本单分析阶段「先试写再固化」的流程动作：回放产物是 design.md「回放验证」节的文字记录（评审从回放产物追查补出的路径、场景、规格和用例），没有独立可机器验证的运行行为；其「确定机器核验需要的最少字段」的固化落点即 SPEC-04 的场景核验实现，故引用 SPEC-04 的红灯用例作映射锚点。

```code-ref-js
{"path":"scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs","method":"testScenarioRefMissingSpecRejectsDone"}
```

##### SC-08 最少字段格式的固化落点可由黑盒核验承接

场景：SPEC-05 固化的「SCEN-编号 + 闭合标记」最少字段格式由 SPEC-04 的场景核验承接验证（引用其红灯用例作锚点）。输入与预期：同 SC-04；最少字段格式与两个闭合标记的设计依据见 design.md「方案」节，回放依据见 design.md「回放验证」节。单号：REQ-20261212-003。

豁免专用用例：SPEC-05 是分析阶段的流程动作，回放产物为 design.md「回放验证」节文字记录，无独立可机器验证的运行行为；固化落点（场景核验实现）已由 SPEC-04 的 SC-04～SC-07 覆盖，故本条目复用 SC-04 用例作映射锚点，不另设专用用例。
