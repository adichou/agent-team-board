# 测试用例 — REQ-20261214-006 测试编写规范补充三条：改动影响面反查、文案断言与耗时约束、新界面用例稳定性复核

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本单为 v2（已引入 litenvi-node）：分析登记本单新行为的红灯用例，护栏用例不登记。本单的新行为是三份技能规范文档里的四条要求文字（SPEC-01～SPEC-04），守护用例读真实交付原文断言要求存在，实现（改规范文字）前全红。

## 用例统计

- 总用例数：登记红灯守护用例 4（SPEC-01～SPEC-04 各 1 条，实际执行 4 条唯一用例）；条目此前无用例，本轮全部新增，无保留、修改或删除。
- 规格维度与用例分布：
  - SPEC-01 改动影响面反查 → SC-01（config SC-13，1 条）
  - SPEC-02 文案断言不绑整句 → SC-02（bin SC-01，1 条）
  - SPEC-03 单用例耗时约束 → SC-03（bin SC-02，1 条）
  - SPEC-04 新增界面用例稳定性复核 → SC-04（config SC-12，1 条）
- 涉及测试文件与方法：
  - `scripts/tests/config/atb-refine.test.mjs`：`testRefineSkillRequiresReverseLookupOfCallerTests`（SC-13）。config 分区按技能目录命名约定守护 skills/atb-refine/（入口 SKILL.md 断言路由 + v2.md 断言新要求，双文件读取写法与 atb-dev.test.mjs SC-11 一致），经 litenvi-node `lite-fs` 门面读取真实技能原文断言。
  - `scripts/tests/config/atb-dev.test.mjs`：`testDevSkillRequiresUiCaseStabilityRecheck`（SC-12）。同上口径守护 skills/atb-dev/（SKILL.md + v2.md 双文件读取）。
  - `scripts/tests/bin/commands/test-writing-skill-req-20261214-006.test.mjs`：`testWritingSkillRequiresTextAssertionDiscipline`（SC-01）、`testWritingSkillLimitsSingleCaseDuration`（SC-02）。bin 分区（references 文档不在 config 分区登记范围，沿 test-comments-skill-req-20261204-003 先例），经模拟 npm 生成的真实分发包（`i_packAtbSnapshot`）读取交付原文断言——同时覆盖仓库内文字与随包交付两个通道。
- 用例影响（SPEC-01 的反查清单留档）：被改动入口 = skills/atb-refine/v2.md、skills/atb-dev/v2.md、skills/references/test-writing.md 三份文档；按「谁读取/断言这些文档」反查全部测试文件如下，逐个列明是否受影响——

  | 测试文件（读取目标） | 用例 | 是否受影响 | 核查依据 |
  | --- | --- | --- | --- |
  | `scripts/tests/config/atb-refine.test.mjs`（atb-refine/SKILL.md） | SC-01～SC-12 | 不受影响 | 本单只改 v2.md，不动 SKILL.md，SC-01～SC-12 全部只断言 SKILL.md 原文 |
  | `scripts/tests/config/atb-dev.test.mjs`（atb-dev/SKILL.md + v2.md） | SC-11 | 不受影响 | 断言为包含匹配（`assert.match`），本单增量补写只增不减，SC-11 断言的词句（登记合同、code-ref-js、上报检查）原样保留 |
  | `scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs`（三份目标文档在内的全部技能文件） | SC-01～SC-06 | 不受影响 | 断言为存在性／包含匹配（文件齐全清单、`match` 关键词），增量文字不移除既有匹配 |
  | `scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs`（提示词含 atb-refine/v2.md、atb-dev/v2.md 路径） | 全部 | 不受影响 | 只断言路径字符串出现在提示词里，不读文档正文 |
  | `scripts/tests/ui/setting/litenvi-test-scope-req-20261031-001.test.mjs`（同上） | 全部 | 不受影响 | 同上 |
  | `scripts/tests/ui/setting/litenvi-mode-prompt-req-20261214-004.test.mjs`（同上） | SC-11、SC-12 | 不受影响 | 同上 |
  | `scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs`（相邻文档 test-comments.md） | SC-01～SC-06 | 不受影响 | 读取目标是 test-comments.md 与入口 SKILL.md 链接，不断言 test-writing.md 正文 |
  | `scripts/tests/bin/commands/test-spec-skill-req-20261130-003.test.mjs`、`scripts/tests/bin/commands/skill-ext-req-20261211-011.test.mjs`（扩展目录 atb-refine-ext/test-writing.md） | 全部 | 不受影响 | 读取目标是 -ext 目录的专属文档（不进 npm 包），非本单三份目标文档 |

  复核方式：`grep -rln "references/test-writing\|atb-refine/v2\|atb-dev/v2" scripts/tests/` 全量反查（2026-12-14 在本单工作区执行，命中上表 7 个文件，无遗漏）；既有守护理由同样适用于本单新增的两条（同文件、同断言形态）。
- 执行命令（本单范围，不需要全量）：
  - `node --test scripts/tests/config/atb-refine.test.mjs`
  - `node --test scripts/tests/config/atb-dev.test.mjs`
  - `node --test scripts/tests/bin/commands/test-writing-skill-req-20261214-006.test.mjs`
- lint 命令：`npx eslint --max-warnings 0 <上述三个文件>`（0 错误 0 警告；不改规则与配置）。
- 当前红绿结果：登记的 4 条用例全红（新行为未实现：三份规范文档尚无新增要求文字，断言 ERR_ASSERTION）；既有用例复核绿灯——atb-refine SC-01～SC-12、atb-dev SC-11、skill-reorg 与 test-comments、test-spec 三文件共 23 例全部通过（上表清单的抽查复核）。
- 未覆盖范围：无（四条规格全部落守护用例；规范文字的实际行文质量由人工评审核对，属 SPEC 落点里写明的人工职责，不属于机器可验行为）。

## 具体用例

### SPEC-01 改动影响面反查

- **SPEC-01 改动影响面反查**：分析阶段改动接口或校验入口、既有用例可能受影响时，按被改动的入口反查全部调用它的测试文件，逐个列出清单——测试文件、用例、是否受影响；清单留档在条目 test-cases.md 的影响说明里，受影响的用例全部修订，不受影响的写明核查依据；不能只改已经看到的那个文件。

落点为 skills/atb-refine/v2.md「规格影响先说明，再直接修订用例」一节：在既有「逐项列明影响、直接修订」要点后补反查要求（BUG-20261214-003 的教训：只给看到的 1 个文件补种子，漏了另外 2 个同族调用方）。用例读取入口 SKILL.md 与 v2.md 原文断言。

```code-ref-js
{"path":"scripts/tests/config/atb-refine.test.mjs","method":"testRefineSkillRequiresReverseLookupOfCallerTests"}
```

##### SC-01 分析技能要求改动入口时反查全部调用它的测试文件并留档清单

场景：分析技能把「改动影响面反查」落成 v2.md 固定文字。输入：仓库真实交付的 skills/atb-refine/SKILL.md 与 v2.md 原文。预期：入口路由到 v2.md；v2.md 写明按被改动的入口反查全部调用它的测试文件、清单逐个列出文件／用例／是否受影响并留档、受影响的全部修订、不能只改已经看到的那个文件。单号：REQ-20261214-006。

### SPEC-02 文案断言不绑整句

- **SPEC-02 文案断言不绑整句**：改用户可见文案前，先查出所有断言这段文案的用例并随文案修订同步更新；用例断言匹配稳定的关键词或结构，不绑定整句文案，避免措辞微调打断一片用例。

落点为 skills/references/test-writing.md「断言规则」区新增一条（BUG-20261214-003 文案断言类的教训：SC-15 绑整句旧文案，文案一改断言即失败）。用例经模拟 npm 生成的真实分发包读取交付原文断言。

```code-ref-js
{"path":"scripts/tests/bin/commands/test-writing-skill-req-20261214-006.test.mjs","method":"testWritingSkillRequiresTextAssertionDiscipline"}
```

##### SC-02 通用测试写作参考写明文案断言纪律

场景：分发包内的通用测试写作参考写明文案断言纪律。输入：真实发布清单经模拟 npm pack 生成的包内 skills/references/test-writing.md 正文。预期：写明改用户可见文案前先查所有断言这段文案的用例，断言匹配稳定的关键词或结构、不绑定整句。单号：REQ-20261214-006。

### SPEC-03 单用例耗时约束

- **SPEC-03 单用例耗时约束**：每个测试用例应在 2 秒内执行完；不写靠放宽耗时阈值才能通过的用例。

落点同 skills/references/test-writing.md「断言规则」区（BUG-20261214-004 例 2 的教训：SC-BUILD-DOC-PROMPT-11 空载约 1 秒、全量负载 5～7.5 秒贴线失败）。用例经同一分发包读取交付原文断言。

```code-ref-js
{"path":"scripts/tests/bin/commands/test-writing-skill-req-20261214-006.test.mjs","method":"testWritingSkillLimitsSingleCaseDuration"}
```

##### SC-03 通用测试写作参考写明单用例耗时约束

场景：分发包内的通用测试写作参考写明单用例耗时约束。输入：包内 skills/references/test-writing.md 正文。预期：写明每个测试用例应在 2 秒内执行完、不写靠放宽耗时阈值才能通过的用例。单号：REQ-20261214-006。

### SPEC-04 新增界面用例稳定性复核

- **SPEC-04 新增界面用例稳定性复核**：开发阶段对新增的界面用例做稳定性复核——单跑循环多次全部通过，并与相邻同族测试文件并行跑一次；复核结果（两种跑法的通过情况）写进测试报告；复核发现单跑通过、并行失败时按用例稳定性问题处理（BUG-20261214-004 的 SC-CS-09 根因已确认是用例写法问题，按登记原文约定并入本条），不当作环境偶发忽略。

落点为 skills/atb-dev/v2.md（REQ-20261214-002 的先例：顺序 40 遍、20 路并发 120 例复核后全量稳定）。用例读取入口 SKILL.md 与 v2.md 原文断言。

```code-ref-js
{"path":"scripts/tests/config/atb-dev.test.mjs","method":"testDevSkillRequiresUiCaseStabilityRecheck"}
```

##### SC-04 开发技能要求新增界面用例做稳定性复核

场景：开发技能把稳定性复核落成 v2.md 固定文字。输入：仓库真实交付的 skills/atb-dev/SKILL.md 与 v2.md 原文。预期：入口路由到 v2.md；v2.md 写明对新增界面用例做稳定性复核——单跑循环多次、与相邻同族测试文件并行跑一次、复核结果写进测试报告。单号：REQ-20261214-006。
