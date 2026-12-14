# 测试用例 — BUG-20261214-007 三份打包 skills 文档去单号，SC-PACK-01 恢复通过

## 用例统计

- **总数**：登记红灯用例 1 条——SC-PACK-01（`scripts/tests/config/package.test.mjs` 的 `test_打包skills文档全文无单号且扫描覆盖发布清单`，BUG-20261212-009 交付的既有守护，登记时因本缺陷而红）。EXPECT-01 与 EXPECT-02 共用同一观测面：SC-PACK-01 的失败清单就是三处命中的直接证据，修复后同一用例转绿即两条规格同时验收；按用例数统计计 1 条，两条规格各留专用 SC 说明块（SC-01 / SC-02），不重复计数。
- **本单不新增测试、不修改测试**：缺陷本身是文档文字违规，行为守护已存在且正在红——登记它的意义是把「当前红、修完应绿」的验收合同固定下来，供 refine done 真实核验红灯、供开发完成后对照转绿。这与「确无红灯」的 --no-red-tests 情形不同：本单有真实断言红灯，且它就是验收标准本身。
- **护栏用例（不登记、不计红灯）**：三份文档的含义守护——`scripts/tests/config/atb-dev.test.mjs` SC-12（`testDevSkillRequiresUiCaseStabilityRecheck`）、`scripts/tests/config/atb-refine.test.mjs` SC-13（`testRefineSkillRequiresReverseLookupOfCallerTests`）、`scripts/tests/bin/commands/test-writing-skill-req-20261214-006.test.mjs` SC-01/SC-02（`testWritingSkillRequiresTextAssertionDiscipline` / `testWritingSkillLimitsSingleCaseDuration`）。它们断言规范词句含义、不绑定单号，登记时全绿（2026-12-14 实测：atb-dev 2 例、atb-refine 13 例、test-writing 2 例全部通过）；按「护栏用例不登记」口径不进红灯清单，修复后必须保持绿，开发不得回退这些断言。
- **分区与入口**：config 分区约定守护文件——package.test.mjs 真实读取发布清单与 skills 文档原文（lite-fs 门面排除仓库根透传真实文件），扫描范围由清单推导（skills/ 整体携带、排除三个 -ext），与 npm pack 打包口径一致。

### 用例影响（受影响既有用例反查与处置）

被改动对象只有三份打包 skills 文档的三个括注（唯一变化：删完整单号、换不带编号的说法）。按「谁读取/断言这三份文档」反查全部测试文件：`grep -rln "references/test-writing\|atb-refine/v2\|atb-dev/v2" scripts/tests/`（2026-12-14 在本单工作区重跑，命中 7 个文件，与引入单 REQ-20261214-006 留档的反查表一致，无遗漏）。逐项处置如下：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单（BUG-20261212-009） | scripts/tests/config/package.test.mjs `test_打包skills文档全文无单号且扫描覆盖发布清单` | 无行为变化——它就是本缺陷的验收守护 | 预期 2 当前红：命中 3 个文件 3 行（即本缺陷现场，命中清单见 README 复现步骤第 3 步） | 新增登记（引用现有用例）：用例本身一字不改，修复后由红转绿即验收 | `node --test scripts/tests/config/package.test.mjs`（登记时 1 红 8 绿） |
| SC-12 开发技能要求新增界面用例做稳定性复核（REQ-20261214-006） | scripts/tests/config/atb-dev.test.mjs `testDevSkillRequiresUiCaseStabilityRecheck` | EXPECT-01 的「含义保留」边界 | 断言锚点（单跑循环多次、相邻同族测试文件并行、复核结果写进测试报告）都在第 11 行正文词句上，不在括注单号上 | 保留不动：登记时实测绿；改写保留锚点词句即不受影响 | `node --test scripts/tests/config/atb-dev.test.mjs`（2 例全过） |
| SC-13 分析技能要求改动入口时反查全部调用它的测试文件并留档清单（REQ-20261214-006） | scripts/tests/config/atb-refine.test.mjs `testRefineSkillRequiresReverseLookupOfCallerTests` | 同上 | 断言锚点（反查全部调用它的测试文件、留档、不能只改已经看到的）在第 17 行正文词句上 | 保留不动：登记时实测绿 | `node --test scripts/tests/config/atb-refine.test.mjs`（13 例全过） |
| SC-01/SC-02 通用测试写作参考两条纪律（REQ-20261214-006） | scripts/tests/bin/commands/test-writing-skill-req-20261214-006.test.mjs `testWritingSkillRequiresTextAssertionDiscipline` / `testWritingSkillLimitsSingleCaseDuration` | 同上 | 断言锚点（改用户可见文案前先查、稳定的关键词或结构、不绑定整句；2 秒内执行完）在第 27 行正文与其余小节 | 保留不动：登记时实测绿 | `node --test scripts/tests/bin/commands/test-writing-skill-req-20261214-006.test.mjs`（2 例全过） |
| 反查命中的其余文件 | scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs（存在性/包含匹配）；scripts/tests/ui/setting/litenvi-req-20261031-001、litenvi-test-scope-req-20261031-001、litenvi-mode-prompt-req-20261214-004（只断言提示词里的路径字符串）；scripts/tests/bin/commands/test-comments-skill-req-20261204-003、test-spec-skill-req-20261130-003、skill-ext-req-20261211-011（读取目标是别的文档或 -ext 目录） | 无 | 不读三份文档正文，或只断言路径字符串存在；删括注单号不减既有匹配 | 保留不动：沿用引入单反查表的核查依据，不在本单执行范围，合回后全量测试兜底 | 不适用（无读取正文断言） |

### 运行命令

```bash
# 本单登记红灯用例（登记时红；修复后应绿）
node --test scripts/tests/config/package.test.mjs
# 含义守护（登记时绿；修复后必须仍绿，开发不得回退断言）
node --test scripts/tests/config/atb-dev.test.mjs
node --test scripts/tests/config/atb-refine.test.mjs
node --test scripts/tests/bin/commands/test-writing-skill-req-20261214-006.test.mjs
# lint（被引用文件 0 错误 0 警告，登记轮已实测）
npx eslint scripts/tests/config/package.test.mjs --max-warnings 0
```

### 红灯与执行事实（2026-12-14 分析轮，工作区分支 atb/BUG-20261214-007）

- SC-PACK-01 实测红灯（ERR_ASSERTION 断言红灯，非装配失败）：`node --test scripts/tests/config/package.test.mjs` 退出码 1，1 fail / 8 pass；失败信息逐文件列出 3 处命中，与 README 现象一致。另按 refine done 同口径单跑（`node --test --test-name-pattern '^SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单$'`）确认：退出码 1、标准错误为空、TAP `not ok` 带 `ERR_ASSERTION`，属有效断言红灯。
- 被引用文件 lint：`npx eslint scripts/tests/config/package.test.mjs --max-warnings 0` 退出码 0（0 错误 0 警告）。
- 含义守护实测全绿：atb-dev 2 例、atb-refine 13 例、test-writing 2 例，退出码均 0。
- 合回后全量测试的原始失败记录（本地留存）：agent-team-board/runtime/dispatch/fulltest-2026-12-14T06-02-29-981Z.log 第 649 例 not ok。

### 未覆盖范围

- **改写后的具体措辞**：分析只约定「不带编号、含义保留、守护锚点不动」的边界，最终词句由开发定稿；词句质量由人工评审与既有含义守护用例核对，不设专用断言（无法在修复前为还不存在的句子写断言）。
- **三个 -ext 目录与条目文档允许单号的分界**：由 BUG-20261212-009 的分界规则与扫描范围（清单推导、排除 -ext）共同承载，本单不改该口径，不重复设例。

## 具体用例

### EXPECT-01 三处新增说明不再写完整单号，规范含义完整保留：【对象】skills/atb-dev/v2.md「开发阶段对新增的界面用例做稳定性复核」条（现第 11 行，括注引用 REQ-20261214-002）、skills/atb-refine/v2.md「改动接口或校验入口时反查全部调用它的测试文件」条（现第 17 行，括注引用 BUG-20261214-003）、skills/references/test-writing.md「改文案先查断言用例」条（现第 27 行，括注引用 BUG-20261214-003）。【操作】只改三个括注的单号表述：完整单号换成不带编号的说法（如「此前一轮界面用例稳定性复核的先例」「教训来自一次真实事故」），括注里的实质内容（做法、后果、数字细节）保留，三条规范的指导词句与其余内容不动，三个 -ext 项目自身技能允许单号的分界不变。【预期结果】三份文档搜不到完整单号，句子通顺、照着能做；断言这些规范词句的既有守护用例（atb-dev SC-12、atb-refine SC-13、test-writing SC-01/SC-02）保持通过。

核心场景：SC-PACK-01 的失败清单就是三处命中本身——登记时每个命中行都出现在失败信息里，修复后同一次扫描命中清零。「含义保留」由既有含义守护用例（护栏，不登记）与人工评审核对承载，不由新断言承载。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "test_打包skills文档全文无单号且扫描覆盖发布清单"
}
```

#### 正常流程

##### SC-01 三处括注命中清零，规范词句与打包范围基线不动

- 对应预期：EXPECT-01（验收条件 1）。
- 前置数据：仓库 dev（含 882673af）的三份打包 skills 文档原文与发布清单（真实读取，无种子）。
- 真实入口操作：config 分区守护 SC-PACK-01——先断言清单打包范围（携带 skills/、排除三个 -ext、恰推导出四个目录），再对四个打包目录逐文件扫描全文。
- 预期：登记时失败信息恰好命中 skills/atb-dev/v2.md 第 11 行 REQ-20261214-002、skills/atb-refine/v2.md 第 17 行 BUG-20261214-003、skills/references/test-writing.md 第 27 行 BUG-20261214-003 三处（这就是本缺陷的直接证据）；三处清理后重跑，同一次扫描命中为空；清单范围断言与扫描覆盖基线（≥22 个打包文件）不变。
- 独立观测：文件内容即交付物本身；命中清单来自扫描器对真实文件的逐行匹配，不是接口返回或人工声明。

### EXPECT-02 打包 skills 文档全文无单号的规则恢复成立，SC-PACK-01 恢复通过：【对象】BUG-20261212-009 确立的打包面单号卫生规则及其守护用例 SC-PACK-01（scripts/tests/config/package.test.mjs，按发布清单推导打包目录、逐文件扫描全文）。【操作】完成 EXPECT-01 的三处清理后，重跑该守护文件与全量测试。【预期结果】扫描不再命中任何完整单号，SC-PACK-01 由红转绿，package.test.mjs 全部 9 例通过，全量测试不再出现这条失败；扫描覆盖基线（≥22 个打包文件）与逐文件逐行的失败信息呈现方式不变。【边界】本单不新增、不修改任何测试与源码，验收即既有守护由红转绿，开发完成后该用例不得再红。

核心场景：规则的恢复以守护转绿为准——登记时同文件 1 红 8 绿，修复后 9 例全绿；红灯的验收意义只在登记轮成立，开发完成后该用例不得再红。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "test_打包skills文档全文无单号且扫描覆盖发布清单"
}
```

#### 正常流程

##### SC-02 SC-PACK-01 由红转绿，package.test.mjs 全文件恢复全绿

- 对应预期：EXPECT-02（验收条件 2）。
- 前置数据：同 SC-01；三处括注已完成不带单号的改写。
- 真实入口操作：重跑 `node --test scripts/tests/config/package.test.mjs`（开发收口按本命令验收；全量测试在合回后另行兜底）。
- 预期：退出码 0，9 例全部通过；本单不新增、不修改任何测试与源码。
- 独立观测：测试进程真实退出码与 TAP 结果，不以本文档文字为准。
