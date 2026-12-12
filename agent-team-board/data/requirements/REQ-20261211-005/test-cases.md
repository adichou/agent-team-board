# 测试用例 — REQ-20261211-005 AI 分析阶段增加四道检查：列全影响通道、按控件列用例、测试数据用真实形状、根因分析调用链

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- **总数**：9 条（SC-01～SC-09），全部为本轮新增；没有修改或删除任何既有用例。
- **各规格维度与数量**：SPEC-01→SC-01（1 条）、SPEC-02→SC-02（1 条）、SPEC-03→SC-03（1 条）、SPEC-04→SC-04（1 条）、SPEC-05→SC-05（1 条）、SPEC-06→SC-06（1 条）、SPEC-07→SC-07（1 条）、SPEC-08→SC-08（1 条）、SPEC-09→SC-09（1 条）；每项规格 1 条专用用例，没有跨组复用。
- **文件与方法**：全部在新增文件 scripts/tests/config/litenvi-refine.test.mjs（config 分区守护文件），9 个具名用例：testRefineSkillListsImpactChannelsBeforeSpecs、testRefineSkillChecksSpecTitleAndSharedStorage、testRefineSkillRequiresClickResultCasesPerControl、testRefineSkillRequiresSiblingChecklistAndCopyNegative、testRefineSkillRequiresRealShapedToolOutputData、testRefineSkillRequiresIsolationImpuritySeeding、testRefineSkillRequiresCallChainAnalysisForBugs、testRefineSkillFramesChecksAsFixedStepsForAllItems、testRefineSkillStatesNoSpecialChecksForSimilarNames。
- **测试入口与装配**：本单的新行为是「分析技能文档的内容」，真实入口就是交付给 Agent 的 skills/litenvi-refine/SKILL.md 原文。按项目约定 skills/<name>/SKILL.md 由 config/<name>.test.mjs 守护（eslint.config.mjs 经 atb-eslint-plugin 工厂登记 skillsDir），所以用例放 config 分区：真实读取该文件、用 node:assert 断言关键字段，不驱动 atb 命令、无浏览器导航。环境边界走 litenvi-node@1.1.0 的 lite-fs 门面：每条用例显式 fs.t_mock({ exclude: [仓库根] }) 让读取透传真实技能文件，t.after 里 t_unmock 清理；helper 链只有本文件私有的 f_readRefineSkill（只做装配与读取，断言全部留在用例体内）。
- **用例影响与依据**：9 条全部为新增——本单新行为（四道检查作为固定步骤写入技能文档）当前完全不存在，必须先红灯。核查过的既有用例：读取 skills/litenvi-refine/SKILL.md 真实内容的用例有 scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs（断言「只登记红灯」等要求存在）、scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs（断言登记口径说明存在）、scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs（断言站内链接有效）、scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs（断言技能路径可读）——四者都是「存在/包含」型断言，本单只新增章节、不动既有内容与链接，不会使其失败，因此无受影响既有用例、无修订动作；其余命中「litenvi-refine」字样的测试只把它当合成 git 夹具的路径数据或打包清单条目，不读真实内容。
- **预期红灯**：四道检查尚未写入 skills/litenvi-refine/SKILL.md，SC-01～SC-09 的全部断言当前红灯（ERR_ASSERTION、退出码 1），这是「技能文档改动尚未实现」的预期红灯，不是环境或装配问题；开发按 SPEC-01～SPEC-09 把检查写进文档后转绿。
- **未覆盖范围**：9 项规格均有专用用例，无缺口。README 验收条件第 4 条「不改业务源码」是流程约束，由评审与开发收口核对，不设可执行用例。

## 具体用例

### SPEC-01 写规格或预期行为前的固定步骤一「列全影响通道」

README 规格原文：写规格或预期行为前的固定步骤一「列全影响通道」：分析技能要求先列出影响面——涉及的对象会经过哪些通道到达用户、哪些功能会受影响；每个通道要么有规格或预期行为对应，要么写进 test-cases.md 的「未覆盖范围」。（改善痛点一）

改善的痛点：痛点一——REQ-20261206-002 的规格漏了「项目列表下发」通道，限制类规格只堵了一部分入口。

```code-ref-js
{"path": "scripts/tests/config/litenvi-refine.test.mjs", "method": "testRefineSkillListsImpactChannelsBeforeSpecs"}
```

#### 正常流程

##### SC-01 分析技能要求写规格或预期行为前先列全影响通道

- 对应规格：SPEC-01（含通道兜底分支）。
- 前置：仓库存在交付技能 skills/litenvi-refine/SKILL.md；lite-fs 门面已显式 t_mock（排除仓库根），读取透传到真实文件。
- 真实入口操作：从 config 分区守护入口读取交付技能原文（Agent 实际拿到的技能文本），对原文做关键词与共现断言。
- 明确预期：原文写明「列全影响通道」；写明步骤发生在「写规格或预期行为前」并要求列「影响面」；写明「要么有规格或预期行为对应」，以及通道兜底写进 test-cases.md 的「未覆盖范围」（「通道」与「未覆盖范围」80 字内共现，避免误命中其他语境的「未覆盖范围」）。
- 实际文件/方法：scripts/tests/config/litenvi-refine.test.mjs 的 testRefineSkillListsImpactChannelsBeforeSpecs。
- 当前结果：红灯（ERR_ASSERTION）——技能还没有这些要求，属本单预期红灯。

### SPEC-02 影响通道的两个核对动作

README 规格原文：影响通道的两个核对动作：规格标题和正文范围不一致时回头核对，不默认正文是对的；涉及共用存储（注册表、配置文件等）时，在规格里点名，说明各使用场景下读到什么。（改善痛点一）

改善的痛点：痛点一——规格标题说的范围和正文实际写的范围不一致时没人发现；共用存储被多个功能读写时规格不点名，各场景读到什么说不清。

```code-ref-js
{"path": "scripts/tests/config/litenvi-refine.test.mjs", "method": "testRefineSkillChecksSpecTitleAndSharedStorage"}
```

#### 正常流程

##### SC-02 分析技能要求核对规格标题正文范围并点名共用存储

- 对应规格：SPEC-02。
- 前置与真实入口操作：同 SC-01（读取交付技能原文）。
- 明确预期：原文写明「标题和正文范围不一致」要「回头核对」；写明涉及「共用存储」时在规格里「点名」，并说明各「使用场景」下「读到」什么。
- 实际文件/方法：scripts/tests/config/litenvi-refine.test.mjs 的 testRefineSkillChecksSpecTitleAndSharedStorage。
- 当前结果：红灯（ERR_ASSERTION），预期红灯。

### SPEC-03 写用例前的固定步骤二「按控件列用例清单」

README 规格原文：写用例前的固定步骤二「按控件列用例清单」：新增或改动的每个可点击控件，至少有一条「点击后检查独立结果」的用例，「按钮可见」不算数。（改善痛点二）

改善的痛点：痛点二——BUG-20261206-003 的「复制调度提示词」按钮只有「按钮可见」用例，剪贴板写成 undefined 还提示成功，测试全绿。

```code-ref-js
{"path": "scripts/tests/config/litenvi-refine.test.mjs", "method": "testRefineSkillRequiresClickResultCasesPerControl"}
```

#### 正常流程

##### SC-03 分析技能要求每个可点击控件有点击后检查独立结果的用例

- 对应规格：SPEC-03。
- 前置与真实入口操作：同 SC-01（读取交付技能原文）。
- 明确预期：原文写明「按控件列」用例清单；要求覆盖「可点击控件」且标准是「点击后检查独立结果」；写明「按钮可见」不算数。
- 实际文件/方法：scripts/tests/config/litenvi-refine.test.mjs 的 testRefineSkillRequiresClickResultCasesPerControl。
- 当前结果：红灯（ERR_ASSERTION），预期红灯。

### SPEC-04 按控件列清单的两个补充动作

README 规格原文：按控件列清单的两个补充动作：照搬兄弟功能实现的部分，把兄弟功能的用例清单当作检查清单逐条核对；「复制 / 保存 / 导出」类操作，用例要包含取不到内容的情况，断言不出现成功提示。（改善痛点二）

改善的痛点：痛点二——照搬兄弟功能实现时漏抄了它的测试场景；复制、保存、导出类操作只测成功路径，取不到内容时仍提示成功。

```code-ref-js
{"path": "scripts/tests/config/litenvi-refine.test.mjs", "method": "testRefineSkillRequiresSiblingChecklistAndCopyNegative"}
```

#### 正常流程

##### SC-04 分析技能要求兄弟功能清单核对与复制保存导出取不到内容负例

- 对应规格：SPEC-04（含「取不到内容」负例分支）。
- 前置与真实入口操作：同 SC-01（读取交付技能原文）。
- 明确预期：原文写明照搬「兄弟功能」实现的部分要把它的用例清单当「检查清单」逐条核对；写明「复制 / 保存 / 导出」类操作的专门要求；要求用例包含「取不到内容」的情况，且断言与「成功提示」挂钩（取不到内容时不出现成功提示）。
- 实际文件/方法：scripts/tests/config/litenvi-refine.test.mjs 的 testRefineSkillRequiresSiblingChecklistAndCopyNegative。
- 当前结果：红灯（ERR_ASSERTION），预期红灯。

### SPEC-05 造测试数据时的固定步骤三「测试数据用真实形状」

README 规格原文：造测试数据时的固定步骤三「测试数据用真实形状」：「从工具输出提取信息」的逻辑，测试数据要有真实形状——噪声在前、关键信息在后、长度超过截断阈值，以真实样本为准。（改善痛点三）

改善的痛点：痛点三——BUG-20261210-004 的测试替身都是一行短语，真实输出是文件清单在前、报错在末尾，截断后报错丢失而测试没发现。

```code-ref-js
{"path": "scripts/tests/config/litenvi-refine.test.mjs", "method": "testRefineSkillRequiresRealShapedToolOutputData"}
```

#### 正常流程

##### SC-05 分析技能要求工具输出提取类测试数据用真实形状

- 对应规格：SPEC-05。
- 前置与真实入口操作：同 SC-01（读取交付技能原文）。
- 明确预期：原文写明该步骤针对「工具输出提取」类逻辑，要求测试数据有「真实形状」；写明「噪声在前」「关键信息在后」「长度超过截断阈值」三个具体要求；写明以「真实样本」为准。
- 实际文件/方法：scripts/tests/config/litenvi-refine.test.mjs 的 testRefineSkillRequiresRealShapedToolOutputData。
- 当前结果：红灯（ERR_ASSERTION），预期红灯。

### SPEC-06 隔离类用例的前置数据要求

README 规格原文：隔离类用例的前置数据要求：隔离类用例的前置数据要刻意混入应该被隔离的对象。（改善痛点三）

改善的痛点：痛点三——隔离类用例的前置数据太干净，隔离逻辑根本没被触发，「隔离通过」不能说明真的隔离。

```code-ref-js
{"path": "scripts/tests/config/litenvi-refine.test.mjs", "method": "testRefineSkillRequiresIsolationImpuritySeeding"}
```

#### 正常流程

##### SC-06 分析技能要求隔离类用例前置数据混入应被隔离的对象

- 对应规格：SPEC-06。
- 前置与真实入口操作：同 SC-01（读取交付技能原文）。
- 明确预期：原文写明「隔离类用例」的前置数据要刻意「混入」应该「被隔离」的对象。
- 实际文件/方法：scripts/tests/config/litenvi-refine.test.mjs 的 testRefineSkillRequiresIsolationImpuritySeeding。
- 当前结果：红灯（ERR_ASSERTION），预期红灯。

### SPEC-07 Bug 条目定位根因时的固定步骤四「调用链分析」

README 规格原文：Bug 条目定位根因时的固定步骤四「调用链分析」：把涉及函数的上下文调用链分析清楚；发现其他使用点有问题或写法有误时，和用户确认三选一——本单修、单独登记、写明不修的原因。（改善痛点四）

改善的痛点：痛点四——修 Bug 只看出问题的函数，调用链上其他使用点的同类问题没人管，换个地方再犯一次。

```code-ref-js
{"path": "scripts/tests/config/litenvi-refine.test.mjs", "method": "testRefineSkillRequiresCallChainAnalysisForBugs"}
```

#### 正常流程

##### SC-07 分析技能要求 Bug 根因分析调用链并对其他使用点问题三选一

- 对应规格：SPEC-07（含发现其他使用点问题时的「三选一」确认分支）。
- 前置与真实入口操作：同 SC-01（读取交付技能原文）。
- 明确预期：原文写明定位根因时把涉及函数的上下文「调用链」分析清楚；发现「其他使用点」有问题或写法有误时和用户确认「三选一」，三个选项齐全：「本单修」「单独登记」「不修的原因」。
- 实际文件/方法：scripts/tests/config/litenvi-refine.test.mjs 的 testRefineSkillRequiresCallChainAnalysisForBugs。
- 当前结果：红灯（ERR_ASSERTION），预期红灯。

### SPEC-08 固定步骤的落点与适用范围

README 规格原文：固定步骤的落点与适用范围：四道检查写进 skills/litenvi-refine/SKILL.md，作为所有条目分析时的固定步骤——步骤一至三适用于所有条目（不限需求或 Bug，不限限制类、隔离类），步骤四适用于 Bug 条目。（改善总痛点）

改善的痛点：总痛点——四件事此前靠分析者自觉，没有固定步骤约束，漏了不会被拦。

```code-ref-js
{"path": "scripts/tests/config/litenvi-refine.test.mjs", "method": "testRefineSkillFramesChecksAsFixedStepsForAllItems"}
```

#### 正常流程

##### SC-08 分析技能把四道检查定位为所有条目分析时的固定步骤

- 对应规格：SPEC-08。
- 前置与真实入口操作：同 SC-01（读取交付技能原文）。
- 明确预期：原文把四道检查写成「固定步骤」并覆盖「所有条目」；写明「不限需求或 Bug」的适用口径；写明调用链分析「适用于 Bug」条目。
- 实际文件/方法：scripts/tests/config/litenvi-refine.test.mjs 的 testRefineSkillFramesChecksAsFixedStepsForAllItems。
- 当前结果：红灯（ERR_ASSERTION），预期红灯。

### SPEC-09 范围边界与明确不做

README 规格原文：范围边界与明确不做：名字相近但行为不同的接口不做专项检查（担心误分析、误报太多），技能文档写明这一边界，不新增四道之外的检查；本单只改技能文档、不含代码改动——「悬空项清零」「未覆盖范围须有用户结论」两项机器强制由另一条需求改 refine done 的核验逻辑实现。（改善总痛点）

改善的痛点：总痛点——把「不做的事」也写清楚，防止后续分析把「名字相近」当成要检查的通道，误分析、误报太多；同时划清与机器强制需求的分工。

```code-ref-js
{"path": "scripts/tests/config/litenvi-refine.test.mjs", "method": "testRefineSkillStatesNoSpecialChecksForSimilarNames"}
```

#### 异常流程

##### SC-09 分析技能写明名字相近接口不做专项检查的边界

- 对应规格：SPEC-09（只核验技能文档要写明的边界文字；「不含代码改动」是条目范围约束，由评审核对）。
- 前置与真实入口操作：同 SC-01（读取交付技能原文）。
- 明确预期：原文写明「名字相近」但行为不同的接口「不做专项检查」这一明确不做的决定。
- 实际文件/方法：scripts/tests/config/litenvi-refine.test.mjs 的 testRefineSkillStatesNoSpecialChecksForSimilarNames。
- 当前结果：红灯（ERR_ASSERTION），预期红灯。

## 本轮执行记录

- 命令：`node --test scripts/tests/config/litenvi-refine.test.mjs`——9 条全部红灯（tests 9 / pass 0 / fail 9），失败均为 `code: 'ERR_ASSERTION'`，退出码 1，stderr 为空。
- lint 命令：`npx eslint scripts/tests/config/litenvi-refine.test.mjs`——0 错误 0 警告（退出码 0）。
- 未实现行为：SPEC-01～SPEC-09 对应的技能文档改动由开发阶段落进 skills/litenvi-refine/SKILL.md；落文档后以上用例应全部转绿。
