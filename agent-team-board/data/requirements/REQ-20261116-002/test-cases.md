# 测试用例 — REQ-20261116-002

## 用例统计

登记 **2 条真实行为红灯用例**，均验证 SPEC-04 的技能分发内容。页面文件和官方 Linter 夹具另外执行回归，结果见下面的执行记录。SPEC-03 由独立导入命令核查。

| 规格维度 | 本轮登记编号 / 数量 | 实际文件 / 方法 |
| --- | --- | --- |
| SPEC-01 官方引擎与真实规则 | 0；既有夹具 1 例回归 | scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs / testCoverageRuleFixtureRunsRealConfig |
| SPEC-02 页面真实执行与源码归属 | 0；既有页面文件共 9 例回归，核心 TAB-07 | scripts/tests/ui/requirements/req-detail-testcase.test.mjs / testCoverageReportAttributesRealRuleModules |
| SPEC-03 模块退役 | 0；独立导入核查 | import('litenvi-node/lite-cmd-eslint.mjs') |
| SPEC-04 分发技能指引 | SC-SKILL-04-01、SC-SKILL-04-02 / 2 | scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs / testRefineSkillUsesOfficialEslintApi、testDevSkillUsesOfficialEslintApi |
| SPEC-05 关联验证 | 0；lint 与上述关联范围 | 不新增与业务无关的断言 |

### 用例影响与修订依据

现有两条技能用例已能复现退役指引仍随包分发。本轮修订沿用原编号、具名回调、真实打包入口和既有断言，补足对项目真实配置与真实 lint 结果的核验。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格与输入、预期影响 | 本轮修订动作及原因 |
| --- | --- | --- | --- |
| SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint | scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs / testRefineSkillUsesOfficialEslintApi | SPEC-04，同一次 pack 的 Node 分析指引须给出官方 API、使用项目真实配置工厂，并保留真实 lint 结果要求 | 修订产物断言。只出现 API 名称时，无法证明技能仍指导使用本项目的实际配置，也无法核对结果是否必须来自真实检查 |
| SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令 | 同文件 / testDevSkillUsesOfficialEslintApi | SPEC-04，同一次 pack 的 Node 开发指引须交代配置工厂，继续要求真实执行并保留退出码纪律 | 修订产物断言。沿用原有真实打包输入，补一条使用项目真实配置工厂的检查 |
| SC-CASES-TAB-07 覆盖率报告按源码文件归属真实规则模块 | scripts/tests/ui/requirements/req-detail-testcase.test.mjs / testCoverageReportAttributesRealRuleModules | SPEC-02，已有装配在本次领取的分支上使用官方引擎、真实配置和规则，验证原始覆盖率表、报告、Git 和页面 | 保留装配和断言，运行现有页面回归 |
| SC-CASES-TAB-01～06、08～09 | 同页面文件的既有具名回调 | 本需求不改变这些报告、页签与净新增行行为 | 全部保留，实际全文件回归 9/9 |

### 真实入口与验证范围

技能分发用例位于 `bin/commands`，沿 `f_packSkills → i_createMockAgent.run` 执行 package.json 声明的 CLI `scripts/atb.mjs pack`，再独立读取实际生成的技能文件。逐例恢复文件、进程和命令门面，产物写入内存卷。

页面回归沿 `f_openReqBoard → i_openBoard` 启动 `scripts/atb.mjs serve`，经真实浏览器进入 `http://127.0.0.1:{port}/`。TAB-07 执行真实覆盖率命令，在服务返回、落盘报告、Git 留痕和页面四处核对结果。

本轮验证使用 Node 22.12.0、npm 10.9.0、ESLint 9.39.4 和现有 litenvi-node 0.1.0（本机依赖检出 `b0080a4`）。独立工作区复用项目的 `node_modules` 链接，已实际验证模块可加载。npm 的依赖树检查将两个目录型依赖标记为 invalid，因为链接解析到主仓库的邻接目录。此处的结果来自实际运行，未验证在独立工作区重新安装。

| 执行命令 | 分析轮（2026-11-26）实际结果 |
| --- | --- |
| `npm run lint` | 改前和改后均退出 0，0 错误 0 警告 |
| `node --test scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs` | 退出 1，两次真实打包成功，两个用例均因分发指引仍含退役命令产生 `ERR_ASSERTION` |
| `node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs` | 退出 0，9/9 通过，包含真实规则源码归属 |
| 运行下方夹具命令 | 退出 0，1/1 通过。原生表含 `atb-eslint-plugin` 和 `no-silent-catch.mjs`，排除了 `litenvi-node` |
| 运行下方导入命令 | 退出 0，唯一输出为 `ERR_MODULE_NOT_FOUND`，确认已安装版本移除了命令 |
| 浏览器直接打开 `ui-demo.html` | 实测空态、从基本信息发起检视、加载禁用、成功后自动切页、切换输出示例、失败后切换仍保留诊断以及重试成功 |

开发轮（2026-11-27）在同一独立工作区完成两处技能指引清理后复跑，未改任何用例与断言：

| 执行命令 | 开发轮实际结果 |
| --- | --- |
| 技能用例实施前复跑 | 退出 1，两条 `ERR_ASSERTION`（退役指引仍在分发产物中），与登记红灯一致 |
| `node --test scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs` | 实施后退出 0，2/2 通过（SC-SKILL-04-01、SC-SKILL-04-02） |
| `node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs` | 退出 0，9/9 通过，包含真实规则源码归属 |
| `node --test scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs` | 退出 0，1/1 通过 |
| 夹具加 `--experimental-test-coverage` 与排除项直跑（同下命令） | 退出 0，1/1 通过；原生表含 `atb-eslint-plugin` 目录及 `no-silent-catch.mjs`、`no-out-of-level-access.mjs`、`eslint.config.mjs` 行覆盖数据，无 `litenvi-node` 条目 |
| 运行下方导入命令 | 输出 `ERR_MODULE_NOT_FOUND`，退出 0 |
| `npm run lint` | 全范围退出 0，0 错误 0 警告；本单改动仅两处技能文档，无新增诊断 |

```sh
node --test --experimental-test-coverage --test-coverage-exclude='**/node_modules/**' \
  --test-coverage-exclude="$(realpath node_modules/litenvi-node)/**" \
  scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs

node --input-type=module -e "import('litenvi-node/lite-cmd-eslint.mjs').then(()=>process.exit(1),e=>{console.log(e.code);process.exit(e.code==='ERR_MODULE_NOT_FOUND'?0:1)})"
```

本轮覆盖 ATB 本单关联用例。页面已有用例包括异步加载、失败结果和重复生成。本轮未单独注入覆盖率超时或取消，也未运行 ATB 全量测试或外部项目套件。

## 具体用例

### SPEC-04 现行技能分发内容与官方 API 指引

#### 正常流程

##### SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint

对应 SPEC-04 分析技能清理。前置为当前真实插件与不存在的内存输出目录。Agent 执行 atb pack /mock/eslint-skill-distribution，产物生成后读取其中 skills/litenvi-refine/references/node.md 两次。预期打包成功且原输出不存在；两次内容相同；产物不再指导使用已退役的 ESLint 异步命令，并说明 RuleTester、Linter.verify 与项目实际配置工厂的用途，同时保留真实 lint 结果的要求。产物文件是独立事实源，未使用业务步骤替身。

```code-ref-js
{"path":"scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs","method":"testRefineSkillUsesOfficialEslintApi"}
```

##### SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令

对应 SPEC-04 开发技能清理。逐例复位后从同一真实 CLI 生成新包，读取 skills/litenvi-dev/SKILL.md 两次。预期输出由本次命令生成、重读内容一致；不再要求 ESLint 异步命令；给出 RuleTester 与 Linter.verify 官方入口及项目实际配置工厂；保留“不能伪造结果或退出码”的约束。退出码与产物内容共同验证真实交付。

```code-ref-js
{"path":"scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs","method":"testDevSkillUsesOfficialEslintApi"}
```

#### 异常流程

打包失败、缺文件或读取错误时用例直接失败，不计作本需求的业务红灯；实际本轮两次打包成功，失败均来自旧指引内容断言。测试 teardown 在断言失败时同样恢复文件、命令和进程门面，避免污染后续用例。
