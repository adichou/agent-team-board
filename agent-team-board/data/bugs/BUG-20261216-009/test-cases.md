# BUG-20261216-009 用例清单

## 用例统计

本单是交付物同步修复：唯一要验收的行为（宿主插件壳与包内 atb-req 技能的 description 一致）已经有守护用例，而且当前正红。因此本轮不新增、不修改、不删除任何用例；本单没有新增行为可立红灯，回执按无红灯声明（`--no-red-tests`）上报，转人工核对。护栏用例不登记、不写进条目用例，所以本文档没有 code-ref-js 引用块，验收方式以文字指回既有守护用例。

- 总用例数：新增 0 例；登记引用块 0 个（领取时已有 0 个，本轮新登记 0 个）。
- 本单关联既有用例：`scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs`（REQ-20261215-008 登记，共 7 例）。其中 SC-07「宿主插件技能改壳且清单指向壳目录」（方法 `testPluginSkillsAreShellsPointedByManifests`）当前红灯——它就是本单缺陷的暴露口，修复后应转绿；其余 6 例当前通过，与本单无关。
- 分区与入口：该测试文件在 `scripts/tests/bin/agent/`（bin 分区），经真实入口 `f_entry` 装配后读取真实仓库交付物文件断言；本单不改测试，分区与装配不动。

### 用例影响反查

被改动的「入口」是交付物文件 `plugin/skills/atb-req/SKILL.md`。按读取关系反查全部测试（检索 `plugin/skills`、`skills/atb-req` 引用，已逐个核对读取对象）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-07 宿主插件技能改壳且清单指向壳目录 | `scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` / `testPluginSkillsAreShellsPointedByManifests` | 无（EXPECT-01 落地后该用例恢复通过，断言不变） | 读取真实 `plugin/skills/` 与 `skills/` 文件，断言三组技能壳 frontmatter 与包内一致（第 199 行即本单失败断言） | 保留不改——护栏用例由 REQ-20261215-008 登记，不重复登记进本单 | `node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` |
| 同文件其余 6 例（SC-06、SC-08…SC-12） | 同上文件各具名方法 | 无 | 不读取 `plugin/skills/`，不受修复影响 | 保留不改（反查依据：全仓读取 `plugin/skills/` 的测试仅此文件） | 同上 |
| 引用 `skills/atb-req/` 的其余测试（skills-runtime-sync、merged-state-docs、plugin-publish、atb-req 配置守护等） | 各自文件与方法 | 无 | 读取对象是包内 `skills/atb-req/`（本单不改）或 runtime 副本（由 atb 命令刷新，不随本修复改动） | 保留不改 | 随全量 `npm test` 观察无新增失败 |

### 执行与验收命令（开发收口执行，均在本单工作区）

- `npm run lint`——本单不改测试与业务码，应保持 0 错误 0 警告。
- `node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs`——修复后应 7/7 通过、退出码 0（即 EXPECT-02 验收）。

## 场景登记

- SCEN-01 宿主插件按清单加载 atb-req 技能：读取到的壳 description 与包内技能逐字一致，触发词与现行状态机相符，不再出现已废止的「待测试」（对应：EXPECT-01 SC-01）
- SCEN-02 修复只落壳文件一行：测试、脚本、包内正文、atb-refine / atb-dev 两个壳、runtime 副本与两份插件清单均保持原状（对应：EXPECT-03 SC-03）

## 具体用例

### EXPECT-01 修复动作：壳文件 description 与包内对齐，只改这一行

把 `plugin/skills/atb-req/SKILL.md` frontmatter description 里「已计划」「待测试」的「待测试」改为「已合入」，与包内 `skills/atb-req/SKILL.md` 逐字一致，其余字符一律不动。
验收条件：两文件第 3 行 description 逐字相同；`git diff` 只含 `plugin/skills/atb-req/SKILL.md` 这一个文件、这一行；不修改测试，不修改 `scripts/` 与包内技能正文。

##### SC-01 既有守护用例核验壳与包内一致（修复前红、修复后绿）

- 验证方式：复用既有守护用例，不新增用例——`scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` 的 SC-07（方法 `testPluginSkillsAreShellsPointedByManifests`，REQ-20261215-008 登记）。该用例读取真实仓库三组技能的壳与包内文件，断言壳 frontmatter name/description 与包内逐字一致，失败断言在第 199 行。
- 当前状态：红灯，失败诊断即本单缺陷本身（壳「待测试」、包内「已合入」的逐字 diff）。
- 修复后预期：该例转绿，且 `git diff` 恰为 EXPECT-01 描述的那一行。
- 本条目不登记 code-ref-js 引用：护栏用例不登记、不写进条目用例；本单也没有新增行为可立红灯（回执按 `--no-red-tests` 声明，依据见「用例统计」）。

### EXPECT-02 回归口径：复现命令恢复全绿

按 README 复现步骤第 2 条执行，同文件 7 例全部通过（SC-07 由红转绿）。
验收条件：`node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` 退出码 0；`npm run lint` 0 错误 0 警告；全量 `npm test` 不再有本单失败。

##### SC-02 单文件测试退出码 0、lint 0 错 0 警

- 验证方式：开发收口在本单工作区执行上面「执行与验收命令」两条命令，断言测试 7/7 通过、退出码 0，lint 0 错误 0 警告。
- 判红依据：README「复现步骤」——同一命令当前 6 通过 1 失败（SC-07），修复后同一命令必须全绿。
- 开发按 v2 口径只跑 lint 与本单关联用例，本节即关联用例范围；不要求开发跑全仓测试换取通过。

### EXPECT-03 其他使用点不受影响

修复不得波及其他交付物与既有行为：atb-refine、atb-dev 两个壳保持与包内一致（分析时已核对一致，修复后仍应一致）；包内 `skills/atb-req/SKILL.md` 不回退；看板运行时目录的技能副本（`agent-team-board/runtime/skills/`）由 atb 命令从包内技能刷新，不随本修复改动（主仓副本已核对为「已合入」）；npm 发布产物随下次发布自然带上修复后的壳。
验收条件：`git diff` 范围与 EXPECT-01 一致；全量测试无新增失败；两份插件清单（`.zcode-plugin/plugin.json`、`.codex-plugin/plugin.json`）与 `package.json` files 不需要任何改动——它们只透传壳文件，不复制内容。

##### SC-03 反查核实：读取壳文件的测试仅 SC-07 一处

- 验证方式：静态反查（分析时已执行，命令可复跑）：在测试目录检索 `plugin/skills` 命中 `scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` 一个文件；逐个核对引用 `skills/atb-req/` 的其余测试（skills-runtime-sync、merged-state-docs、plugin-publish、test-comments-skill、receipt-usage-hint、skill-reorg、skill-ext、product-docs、atb-req 配置守护），读取对象都是包内文件或 runtime 副本。
- 修复后预期：本单 `git diff` 不触及上述任何文件，全量测试除 SC-07 转绿外结果不变；插件清单与 `package.json` 零改动。
