# 测试用例 — REQ-20261215-007 存量测试用例注释整改为方法级四要素

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- **总数**：本单新登记红灯用例 3 个（SC-01～SC-03，全部为本单新行为，分析阶段真实执行且为有效断言红灯，实现后转绿）；修订既有用例 1 例（「根配置启用测试注释编号」，期望随 SPEC-03 的依赖升级放宽为按字段断言，见用例影响表）；样例夹具注释修订 11 个文件（升级后会被逐项检查的样例源码串补「输入：」「预期：」，同样见用例影响表）。其余既有用例经反查全部保留（核查依据见用例影响表）。
- **测试文件与方法**：3 个新用例全部追加在 `scripts/tests/config/eslint.config.test.mjs`（config 分区对根 `eslint.config.mjs` 的约定守护名，既有先例：REQ-20261202-002 / REQ-20261208-006 / REQ-20261210-001 / BUG-20261214-002 等条目均按节追加）——SC-01 `test_SC_01_缺输入预期标注被四要素规则报错`、SC-02 `test_SC_02_四要素齐备不报且用例体标注不能顶替`、SC-03 `test_SC_03_受影响文件用例注释全部四段式`。
- **分区与入口**：config 分区（eslint.config.mjs → eslint.config.test.mjs 约定守护名）。每例真实读取根配置产出（`import config from '../../../eslint.config.mjs'`）并对接线字段断言；SC-01/SC-02 另经 ESLint 官方入口（`new ESLint({ cwd }).lintText`，与 npm run lint 同一引擎、同一配置）检查探针夹具；SC-03 经 `new Linter({ cwd }).verify` 用仓库真实配置对受影响文件做真实检查。helper 链：`f_lintFourElementFixture`（探针 lintText 薄封装）、`f_fourElementScanRule`（四要素扫描镜像规则）、`f_walkTestFiles`（SC-03 文件收集，本节自用）。
- **红灯性质说明**：全部是「检查尚未开启 / 交付物尚未整改」的断言红灯——SC-01/SC-02 期望的 `missingElements` 诊断在本仓当前依赖（atb-eslint-plugin 1.3.0，不含逐项检查）下不存在，升级依赖后转绿；SC-03 期望的「清单内零缺项」在存量整改完成前不成立（基线 860 例缺项），整改后转绿。无占位断言、无真实睡眠。
- **环境边界**：SC-03 的文件读取走 litenvi lite-fs 门面（`t_mock({ exclude: [仓库根] })` 透传真实文件、用例收尾还原）；探针夹具是字符串（lint 输入数据），不落盘、不在本文件真实执行；lint 结果全部来自真实检查。
- **镜像扫描基线（2026-12-22）→ 实施后（2026-12-23）**：分析阶段镜像扫描并集 860 例 / 194 文件；实施时以升级后规则的真实输出为准（SPEC-04）——真实规则 724 例 / 177 文件报 missingElements、另 155 例只缺「单号：」标签（镜像口径），并集 879 例 / 201 文件（含 7 个镜像基线后新登记的测试文件，已随整改并入 `f_AFFECTED_FILES` 清单）。全部补齐。

### 规格维度与用例映射

| 规格 | 用例 | 数量 |
| ---- | ---- | ---- |
| SPEC-01 缺要素注释改为方法级四段式 | SC-03 | 1 |
| SPEC-02 只改注释不改代码 | 豁免专用用例（见下） | 0 |
| SPEC-03 升级依赖开启逐项检查 | SC-01、SC-02 | 2 |
| SPEC-04 以规则输出为准定清单 | 豁免专用用例（见下） | 0 |
| SPEC-05 按目录分批提交 | 豁免专用用例（见下） | 0 |

### 用例影响（既有用例修订与承接）

被改动入口：依赖升级引入 `no-missing-test-comment` 的四要素逐项检查与接线选项 `referencesDir`（插件仓 REQ-20261215-005 已合入 dev；升级动作属本单 SPEC-03）。按该入口反查全部调用面：全仓测试中真实跑 ESLint 的 26 个用例文件逐一核查，受影响与保留结论如下。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| ---- | ---- | ---- | ---- | ---- | ---- |
| 根配置启用测试注释编号 | scripts/tests/config/eslint.config.test.mjs `test_根配置启用测试注释编号` | SPEC-03：规则接线选项新增 `referencesDir`（报错文案引用参考文档出处，目录可配置） | 原 `deepEqual(['error', { requireItemNumber: true }])` 全量比对选项对象，升级后选项多出 `referencesDir` 键必然失败 | 已修订：改为按字段断言（error 级 + `requireItemNumber: true`），意图「以 error 要求注释带条目编号」不变、兼容增量选项；修订依据 REQ-20261215-007 用例影响表 | `node --test scripts/tests/config/eslint.config.test.mjs` |
| 样例夹具注释（升级后样例被逐项检查，缺项会让依赖 lint 通过的回执流转变向） | scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs `f_SOURCE`（map 模板样例） | SPEC-03：样例测试文件的紧邻注释被逐项检查 | 样例注释只有「场景」与「单号」，升级后 `f_lintCommand`（真实 Linter）对样例报 2 例缺项，分析上报流从「lint 通过」变「lint 失败」 | 已修订：样例注释补「输入：」「预期：」行（夹具数据，不改断言） | `node --test scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs` |
| 同上（bin/tasks 回执流样例） | scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs（样例常量，约 48 行） | 同上 | 同上（1 例缺项） | 已修订：同上 | `node --test scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs` |
| 同上 | scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs（约 35 行） | 同上 | 同上 | 已修订：同上 | `node --test scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs` |
| 同上 | scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs（约 30 行） | 同上 | 同上 | 已修订：同上 | `node --test scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs` |
| 同上 | scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs（约 31 行） | 同上 | 同上 | 已修订：同上 | `node --test scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs` |
| 同上 | scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs（约 36 行） | 同上 | 同上 | 已修订：同上 | `node --test scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs` |
| 同上 | scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs（约 33 行） | 同上 | 同上 | 已修订：同上 | `node --test scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs` |
| 同上 | scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs（约 36 行的 .mjs 样例；56 行 .ts 占位样例不被 lint，不改） | 同上 | 同上 | 已修订（仅 .mjs 样例） | `node --test scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs` |
| 同上 | scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs（约 32 行的 .mjs 样例；51 行 .ts 占位样例不被 lint，不改） | 同上 | 同上 | 已修订（仅 .mjs 样例） | `node --test scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` |
| 同上 | scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs（约 45 行） | 同上 | 同上 | 已修订：同上 | `node --test scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs` |
| 同上 | scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs（约 100 行 JS 样例） | 同上 | 同上 | 已修订：同上 | `node --test scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs` |
| 同上 | scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs（60 行 .ts 占位样例） | SPEC-03 | 该文件「只作为扫描形态存在、不执行、引用解析阶段即被拒」，不被 lint | 保留：不在检查面内，不改 | `node --test scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs` |
| BUG-20261214-002 SC-01 涉事测试文件 lint 零诊断 | scripts/tests/config/eslint.config.test.mjs `testSubmittedUiTestFileLintsClean`（lintFiles 真实文件 project-scope-ui-bug-20261212-004.test.mjs） | SPEC-03 | 升级后该真实文件的注释也被逐项检查 | 保留：该文件不在缺项清单内（镜像扫描核查），零诊断结论不受升级影响 | 同 config 守护文件 |
| SC-01～SC-05 接线形状与工厂比较（REQ-20261210-001 / SC-4.1 等） | scripts/tests/config/eslint.config.test.mjs 各方法 | SPEC-03 | 工厂产出双方同源（同版本工厂），选项新增键两侧一致 | 保留：deepEqual 比较双方同源，不受升级影响 | 同 config 守护文件 |
| 探针样例（REQ-20261202-002 / REQ-20261208-006 的 lint 夹具） | 同文件 `f_probeTest` 系列与 clock 修复夹具 | SPEC-03 | 升级后探针注释同样被逐项检查 | 保留：探针注释已四要素齐备（镜像扫描核查），零诊断预期不变 | 同 config 守护文件 |
| 其余真实跑 ESLint 的用例（case-registration、dev-report-spec-mapping、refine-existing-refs、refine-done-reject、refine-spec-baseline、refine-nored-mapping、report-mapping-feedback、spec-mapping-no-dedicated-case、arch-api-manifest、dev-changes-test-dirs 等） | 各对应文件 | SPEC-03 | 样例夹具注释已四要素齐备或不 lint 测试文件（AST 抽取逐一核查） | 保留：不受升级影响 | 各文件单跑 |

执行命令（本轮验证范围）：

```bash
node --test scripts/tests/config/eslint.config.test.mjs
node --test scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs
node --test scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs
node --test scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs
node --test scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs
node --test scripts/tests/bin/tasks/refine-pending-gate-req-20261211-006.test.mjs
node --test scripts/tests/bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs
node --test scripts/tests/bin/tasks/refine-scenario-gate-req-20261212-003.test.mjs
node --test scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs
node --test scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs
node --test scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs
node --test scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs
node --test scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs
npx eslint --max-warnings 0 scripts/tests/config/eslint.config.test.mjs
```

分析时点真实结果（实现前基线，2026-12-22）：config 守护文件 3 个新用例全部红灯（SC-01/SC-02：探针期望的 `missingElements` 诊断在 1.3.0 下不存在，断言失败；SC-03：清单内 860 例缺项，断言失败）；修订后的「根配置启用测试注释编号」保持绿；同文件另有 2 个既有失败（SC-4.1「no-undef 接线来自插件工厂」与 REQ-20261210-001 SC-05「接线是唯一自有追加」——主仓 dev 同样失败，REQ-20261221-005 新增的栈清单一致性接线块未进工厂比较的豁免清单所致，与本单改动无关，不在本单范围）；受影响/核查文件单跑明细见下方补充记录；`npm run lint` 0 错 0 警。

补充记录（2026-12-23 实跑，工作区依赖经 `npm ci` 安装后）：

- `scripts/tests/config/eslint.config.test.mjs`：39 例，34 绿 5 红——3 红为本单 SC-01～SC-03（预期红灯）；2 红为上述 dev 既有失败（对照：主仓 dev 同文件 36 例、34 绿 2 红，失败集合与本单改动无关）。
- 其余 12 个受影响/核查文件单跑全绿（合计 92 例通过、0 失败）：analysis-test-result（4）、autoplan-doc-commit（6）、manifest-language（8）、refine-autocommit（12）、refine-pending-gate（7）、refine-scenario-gate-bug（4）、refine-scenario-gate-req（6）、refine-stack-gate（1）、refine-stack-mismatch（2）、refine-verification（31）、swift-stack（9）、refine-mjs-redlight（2）。
- `npm run lint`（`eslint . --max-warnings 0`）：0 错误 0 警告。

实施记录（2026-12-23 开发，依赖经人工决策临时接入本地源码后）：

- **依赖接入方式**：按人工 hold 决策「暂时本地源码接入」执行。在条目工作区 node_modules 里以 `npm install --no-save` 链接本地 atb-eslint-plugin 检出（四要素检查所在提交 ba2aae1）；package.json 与 package-lock.json 逐字节不变（仍登记 1.3.0，锁文件无本地链接）。插件仓正式发布含四要素检查的版本后按 SPEC-03 原路径升级即可平滑切换（本地链接会被 npm ci / npm install 自动换回 npm 版本，整改后的注释在两个版本下都是合规的）。
- **SPEC-04 准确缺失清单（真实规则输出，取代镜像基线）**：升级后规则扫 scripts/tests 全部测试文件——724 例 / 177 文件报 `missingElements`（缺三标记之一或全部），`missingItemNumber` 零例；另有 155 例只缺「单号：」标签（镜像口径，真实规则不查标签）。两类并集 879 例 / 194+7=201 文件（其中 7 个为镜像基线后新登记的测试文件，随整改并入 f_AFFECTED_FILES 清单）。
- **SPEC-01 整改结果**：879 例缺项全部补齐方法级四要素（场景 / 输入 / 预期 / 单号各占一行）。只改注释行：不改任何可执行代码、断言、夹具与导入顺序。7 个新文件已并入 `f_AFFECTED_FILES` 清单（194→201 文件）。
- **整改后验证**：`npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告；config 守护文件 41 例全绿（SC-01～SC-03 转绿，dev 既有 2 失败不在本单范围）；用例影响表 12 个受影响 / 核查文件单跑全绿（合计 92 例通过、0 失败）。

## 具体用例

### SPEC-01 缺要素用例注释全部改为方法级四段式

整改范围内（以 SPEC-04 的规则输出为准；2026-12-22 基线为 194 个文件 860 个用例）每个缺项用例的方法级注释补齐四要素：「场景：」「输入：」「预期：」「单号：」各占一行，写法按 test-comments.md；输入和预期从现有注释和用例代码里提炼，不臆造用例没有验证的内容，原文正确内容保留原意只归位；用例体内的 `// 输入：`、`// 预期 N：` 行注释保留不动，不顶替方法级四要素。

##### SC-03 受影响文件用例注释全部四段式：对登记的受影响文件清单（实施并入后 201 个文件）逐个按规则同语义镜像扫描，断言每个用例的紧邻注释含「场景：」「输入：」「预期：」标记与「单号：」标签、解析零致命错误。实现（存量整改）前红灯：清单内 860 例缺项。升级依赖并整改后转绿。

```code-ref-js
{"path": "scripts/tests/config/eslint.config.test.mjs", "method": "test_SC_03_受影响文件用例注释全部四段式"}
```

### SPEC-02 只改注释，不改用例代码和断言

整改只增删注释行：不改任何可执行代码、断言、夹具与导入顺序，每份整改文件的用例运行结果与整改前一致。

豁免专用用例：验收方式是收口时逐批 `git diff` 核对变更行全部落在注释内并比对整改前后用例运行结果，属于开发与收口的过程核对，没有可独立执行的单测断言面（对照基线是整改前的工作区状态，不进仓库）；按 SPEC-02 验收标准以 diff 与运行结果留痕验收。

### SPEC-03 升级插件依赖并开启四要素逐项检查

`devDependencies.atb-eslint-plugin` 升级到包含四要素逐项检查的发布版本后，检查随 `no-missing-test-comment` 生效：缺「场景：」「输入：」「预期：」任一项的用例报 `missingElements`（error 级，点名缺失项）；四要素齐备的用例不报；方法级注释缺项时用例体内的行注释不能顶替。升级后整改完成，`npm run lint` 0 错误 0 警告。

##### SC-01 缺「输入」「预期」标注的用例被四要素检查报错：方法级注释只有「场景」与「单号」的探针测试文件经仓库真实配置检查，应得到 error 级 `atb/no-missing-test-comment` 诊断且点名「输入」「预期」。实现（依赖升级开启检查）前红灯：1.3.0 规则无逐项检查、探针零诊断。

```code-ref-js
{"path": "scripts/tests/config/eslint.config.test.mjs", "method": "test_SC_01_缺输入预期标注被四要素规则报错"}
```

##### SC-02 四要素齐备零诊断且用例体标注不能顶替：齐备探针零该规则诊断（不误报）；方法级注释缺「输入」「预期」但用例体内写了 `// 输入：` 与 `// 预期 1：` 行注释的探针照报缺项——方法级四要素不可下移到用例体。实现前红灯：体标注探针零诊断。

```code-ref-js
{"path": "scripts/tests/config/eslint.config.test.mjs", "method": "test_SC_02_四要素齐备不报且用例体标注不能顶替"}
```

### SPEC-04 整改前先跑新规则拿准确的缺失清单

升级依赖后、动手整改前，先跑新规则拿全仓缺失清单，以规则输出为整改清单与验收依据；本描述统计只作规模参考。

豁免专用用例：该规格约束的是实施过程的动作顺序与清单来源，产出物是规则输出的清单本身（登记进 design.md 与用例影响表），没有可独立执行的单测断言面；SC-03 的受影响文件清单即其镜像基线，实施时按规则输出校准。

### SPEC-05 按目录分批提交，每批 lint 通过

文件多，按目录分批整改与提交，每批完成后 lint 通过再进下一批。

豁免专用用例：该规格约束的是提交批次纪律，由收口流程与 test-report.md 的批次留痕验收，没有可独立执行的单测断言面。
