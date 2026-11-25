# 测试用例 — REQ-20261116-002

## 用例统计

本轮登记 **2 条真实行为红灯用例**，均验证 SPEC-04 的技能分发内容；没有占位、跳过或环境失败用例。另回归既有页面文件 9 例与官方 Linter 夹具 1 例，共 10 例通过，不登记为待实现红灯。SPEC-03 通过独立导入命令核查。

| 规格维度 | 本轮登记编号 / 数量 | 实际文件 / 方法 |
| --- | --- | --- |
| SPEC-01 官方引擎与真实规则 | 0；既有夹具 1 例回归 | scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs / testCoverageRuleFixtureRunsRealConfig |
| SPEC-02 页面真实执行与源码归属 | 0；既有页面文件共 9 例回归，核心 TAB-07 | scripts/tests/ui/requirements/req-detail-testcase.test.mjs / testCoverageReportAttributesRealRuleModules |
| SPEC-03 模块退役 | 0；独立导入核查 | import('litenvi-node/lite-cmd-eslint.mjs') |
| SPEC-04 分发技能指引 | SC-SKILL-04-01、SC-SKILL-04-02 / 2 | scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs / testRefineSkillUsesOfficialEslintApi、testDevSkillUsesOfficialEslintApi |
| SPEC-05 关联验证 | 0；lint 与上述关联范围 | 不新增与业务无关的断言 |

### 用例影响与修订依据

以下影响先于新文件落地记录；既有共享文件和他人未提交改动均保留。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格与输入、预期影响 | 本轮修订动作及原因 |
| --- | --- | --- | --- |
| SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint | scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs / testRefineSkillUsesOfficialEslintApi | SPEC-04；真实 pack 产物不含退役命令指导，包含 RuleTester 与 Linter.verify | 新增；原文仅有设计，现补成可执行用例 |
| SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令 | 同文件 / testDevSkillUsesOfficialEslintApi | SPEC-04；官方 API 指引替代异步命令，不能伪造结果纪律保留 | 新增；验证实际分发内容，不扫描业务源码实现 |
| SC-CASES-TAB-07 覆盖率报告按源码文件归属真实规则模块 | scripts/tests/ui/requirements/req-detail-testcase.test.mjs / testCoverageReportAttributesRealRuleModules | SPEC-02 已有未提交改动恢复真实官方引擎、配置、规则执行，并验证原始覆盖率表与报告、Git、页面 | 保留已存在的真实装配与断言，本轮未改此文件；纠正文档过时的方法名 |
| SC-CASES-TAB-01～06、08～09 | 同页面文件的既有具名回调 | 本需求不改变这些报告、页签与净新增行行为 | 全部保留，实际全文件回归 9/9 |

### 真实入口与验证范围

新增文件位于 bin/commands。package.json 声明 atb → scripts/atb.mjs；helper 链 f_packSkills → i_createMockAgent.run 在 lite 虚拟 Node 命令中完整执行生产 CLI 的 pack。读取的是本次生成的分发包内技能内容，未向产物预置文本。文件、进程和命令门面逐例恢复，输出仅写内存卷。依赖复用现有 litenvi-node，无新增依赖或共享装配修改。

页面回归经 f_openReqBoard → i_openBoard 执行 scripts/atb.mjs serve，并导航到 http://127.0.0.1:{port}/；TAB-07 真实命令运行官方引擎，不回放命令结果。

实际命令：

- npm run lint：本轮改前、改后均运行全范围扫描，不改配置或忽略项。
- node --test scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs：2 条 ERR_ASSERTION，原因是分发技能仍含旧口径。
- node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs：9/9 通过。
- node --test --experimental-test-coverage --test-coverage-exclude='**/node_modules/**' --test-coverage-exclude='/Users/adichou/Documents/src/litenvi-node/**' scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs：1/1 通过，原生表包含 atb-eslint-plugin 与 no-silent-catch.mjs，排除 litenvi-node。
- node --input-type=module -e "import('litenvi-node/lite-cmd-eslint.mjs').then(()=>process.exit(1),e=>{console.log(e.code);process.exit(e.code==='ERR_MODULE_NOT_FOUND'?0:1)})"：输出 ERR_MODULE_NOT_FOUND，退出 0。

未覆盖：本轮不重跑外部 litenvi-node 与插件的完整套件，不把既有历史结果当作本轮验证；未运行全量 npm test，遵循已开启的 litenvi 关联测试策略；未增加故障、取消、超时或竞态的独立新增用例，页面已有 TAB-02、04、05、06 的状态机与报告行为随本次全文件回归验证。

## 具体用例

### SPEC-04 现行技能分发内容与官方 API 指引

#### 正常流程

##### SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint

对应 SPEC-04 分析技能清理。前置为当前真实插件与不存在的内存输出目录。Agent 执行 atb pack /mock/eslint-skill-distribution，产物生成后读取其中 skills/litenvi-refine/references/node.md 两次。预期打包成功且原输出不存在；两次内容相同；产物不再指导使用已退役的 ESLint 异步命令，并说明 RuleTester 与 Linter.verify。产物文件是独立事实源，未使用业务步骤替身。

```code-ref-js
{"path":"scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs","method":"testRefineSkillUsesOfficialEslintApi"}
```

##### SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令

对应 SPEC-04 开发技能清理。逐例复位后从同一真实 CLI 生成新包，读取 skills/litenvi-dev/SKILL.md 两次。预期输出由本次命令生成、重读内容一致；不再要求 ESLint 异步命令；给出 RuleTester 与 Linter.verify 官方入口；保留“不能伪造结果或退出码”的约束。退出码与产物内容共同验证真实交付。

```code-ref-js
{"path":"scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs","method":"testDevSkillUsesOfficialEslintApi"}
```

#### 异常流程

打包失败、缺文件或读取错误时用例直接失败，不计作本需求的业务红灯；实际本轮两次打包成功，失败均来自旧指引内容断言。测试 teardown 在断言失败时同样恢复文件、命令和进程门面，避免污染后续用例。
