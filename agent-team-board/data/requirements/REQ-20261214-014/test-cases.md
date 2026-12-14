# 测试用例 — REQ-20261214-014 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.2.0

> TDD 流程说明：本单用例由上一轮开发引入（停放工作区），本轮按分析口径复核、补全影响与场景登记后确认。本单新行为（关规则块的存在、形态与生效）由 2 条红灯用例（SC-01、SC-02）守护，code-ref 引用块为领取时已有、逐字一致；移除根配置关规则块时实跑 2 红灯（2026-12-14 本轮复验），关规则块在位时全部通过。依赖升级与工厂比较口径由修订既有用例承接——修订后由红转绿，按 v2 口径修订既有用例不登记红灯、不新加引用块（取舍见「未覆盖范围」UC-01 / UC-02）。

## 用例统计

- **总数**：本单登记红灯用例 2 条（SC-01～SC-02，code-ref 引用块均为领取时已有、逐字一致）；修订既有用例期望 5 处（`package.test.mjs` 3 条 + `eslint.config.test.mjs` 2 条）；无占位用例、无跳过。
- **规格维度与数量**：

| 规格 | 用例 | 数量 | 文件/方法 |
| --- | --- | --- | --- |
| SPEC-01 bin 覆盖守护在根配置被唯一块显式关闭 | SC-01 | 1 | `scripts/tests/config/eslint.config.test.mjs` / `test_SC_01_根配置恰好用一个块关闭bin覆盖守护` |
| SPEC-02 关闭在真实引擎生效、lint 恢复通过 | SC-02（lint 部分另行实跑核验，见实测结果） | 1 | `scripts/tests/config/eslint.config.test.mjs` / `test_SC_02_生效配置中bin覆盖守护为off` |
| SPEC-03 关规则块被误删或形态被破坏时守护报红 | SC-31、SC-32（复用 SC-01 / SC-02 方法的红灯形态，引用块与领取记录逐字一致） | 2 | 同文件 / `test_SC_01_根配置恰好用一个块关闭bin覆盖守护`、`test_SC_02_生效配置中bin覆盖守护为off` |
| 依赖升级三处一致（不设编号规格，见 UC-01） | 修订既有守护用例（见用例影响表前三行） | 3 | `scripts/tests/config/package.test.mjs` / `testManifestEcosystemDependenciesUseNpmExactVersions`、`testLockfileHasNpmEntriesWithoutLocalLinks`、`testManifestRegistryKeyHasFiveSections`（共用常量 `REGISTERED_VERSION`） |

- **四道固定检查**：
  - 步骤一（影响通道）：已执行，见「场景登记」——受影响对象为「依赖版本登记（清单 / 锁 / 登记键）」与「根 ESLint 配置」，逐通道核对。
  - 步骤二（按控件列用例清单）：不适用——本单不涉及任何界面控件，没有新增或改动的可点击控件；改动面为依赖清单、锁文件与 ESLint 根配置，用例按配置守护口径（config 分区约定守护名）组织。
  - 步骤三（测试数据用真实形状）：适用并已落实——SC-01 / SC-02 直接读取仓库真实 `eslint.config.mjs` 产出与真实 ESLint 引擎计算的生效配置，比较对照取同选项的真实工厂产出，不用仿造配置。
  - 步骤四（Bug 调用链）：不适用——本条目是需求（依赖升级），不是 Bug。
- **入口证据**：真实导入仓库根配置（`import config from '../../../eslint.config.mjs'`）断言字段；SC-02 另经真实 ESLint 引擎 `calculateConfigForFile('eslint.config.mjs')` 取生效配置，两处互相印证；package 守护用例经 lite-fs 门面读取真实 `package.json` 与 `package-lock.json`。
- **运行命令**（工作区根执行）：`npm run lint`；`node --test scripts/tests/config/eslint.config.test.mjs scripts/tests/config/package.test.mjs`。红灯复验命令：临时移除根配置关规则块后执行 `node --test --test-name-pattern "REQ-20261214-014" scripts/tests/config/eslint.config.test.mjs`（复验后立即恢复原文件，本轮恢复后与 HEAD 逐字节一致）。
- **本轮实测结果**（2026-12-14，工作区 atb/REQ-20261214-014）：`npm run lint` 0 错误 0 警告；两个关联测试文件 38 条用例全部通过；移除关规则块后 REQ-20261214-014 两例实跑失败（`# tests 2 / # pass 0 / # fail 2`），恢复关规则块后通过。全量 `npm test` 结果归测试报告（上一轮停放现场记录 2321 条全过，待开发收口按收口口径复核）。

### 用例影响（既有用例修订）

反查口径：按被改动入口反查全部调用测试文件——入口 A「package.json 依赖声明 + package-lock.json + 「//」登记键」的真实消费入口是 `scripts/tests/config/package.test.mjs`（`REGISTERED_VERSION` 常量全仓仅该文件使用）；入口 B「根配置 eslint.config.mjs（追加关规则块）」的真实导入者仅 `scripts/tests/config/eslint.config.test.mjs`（`createFactoryConfig` 全仓仅该文件 3 处调用）。ui / bin 各测试中出现的 `package.json`、`eslint.config.mjs` 引用均为 mock 项目夹具，不受影响（核查依据见下方清单）。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 清单生态依赖只写 npm 精确正式版本（REQ-20261106-003） | scripts/tests/config/package.test.mjs / `testManifestEcosystemDependenciesUseNpmExactVersions` | 依赖升级面：两生态依赖 1.1.0 → 1.2.0（验收口径见 README 规格节说明与 UC-01） | 期望常量 `REGISTERED_VERSION` 由 `'1.1.0'` 改为 `'1.2.0'`；断言逻辑一字不动 | 修订：只改共用常量一行（该用例注释写明「升级依赖时随登记表一起修订本例期望」）。修订前实跑失败（期望 1.1.0、实际 1.2.0），修订后通过 | `node --test scripts/tests/config/package.test.mjs` |
| 锁文件没有本地链接残留且与清单一致（REQ-20261106-003） | 同文件 / `testLockfileHasNpmEntriesWithoutLocalLinks` | 同上 | 预期 4 的锁内 `node_modules/<包名>` 版本断言引用 `REGISTERED_VERSION` | 修订：随共用常量修订，无单独改动 | 同上 |
| 清单登记键含五部分约定内容（REQ-20261106-003） | 同文件 / `testManifestRegistryKeyHasFiveSections` | 同上 | 预期 2 的登记行匹配正则由 `REGISTERED_VERSION` 拼出 | 修订：随共用常量修订，无单独改动 | 同上 |
| SC-4.1 no-undef 接线来自插件工厂且 ATB 无自有分片（REQ-20261208-005） | scripts/tests/config/eslint.config.test.mjs / `test_SC_4_1_no_undef接线来自插件工厂且ATB无自有分片` | SPEC-03：自有追加深度相等口径新增「关规则块」一类 | 比较前需多移除「只含 `atb/no-missing-bin-tests: 'off'` 的块」 | 修订：新增豁免谓词 `f_isBinGuardOffBlock` 并入 `f_ownAdditionsRemoved()`；断言仍是深度相等。修订前实跑失败（根配置多出关规则块），修订后通过 | `node --test scripts/tests/config/eslint.config.test.mjs` |
| REQ-20261210-001 SC-05 接线是唯一自有追加且公共配置不承担 | 同文件 / `test_SC_05_接线是唯一自有追加且公共配置不承担` | 同上 | 预期 2 的比较口径同上；预期 1（边界块唯一）、预期 3（库外不管辖）不变 | 修订：同上（共用 `f_ownAdditionsRemoved()`） | 同上 |

其余既有用例核查后不受本单影响（核查依据）：

- `package.test.mjs`：`testManifestRegistryMatchesRealDependencies`（断言登记与真实字段逐字对照、不引用版本常量，两侧同步改动时恒绿；登记漏改仍会被它报红）、`testEcosystemLockMatchesDependencyMode`（BUG-20261210-001，锁形态与清单写法对照，版本无关）、`test_发布清单保留_ATB_命令入口与测试前置检查`、`test_bin命令入口是可执行Shell启动器`、`testManifestRegistryDocumentsLocalLinking`、`SC-PACK-01`（均不读依赖版本数值）。
- `eslint.config.test.mjs`：no-undef 探针与文件级 globals 用例（`test_根配置同时守护命令_页面和_hook_配置`、`test_根配置启用测试注释编号`、SC-1.1～SC-4.3、REQ-20261202-002 三例、REQ-20261208-006 三例、REQ-20261213-001、BUG-20261214-002 SC-01）——按规则名 `find` / `some` 定位块，追加一个独立块不影响其断言。
- 全仓其余测试：ui / bin 各测试引用的 `package.json` 与 `eslint.config.mjs` 均为 mock 项目夹具（如 `config-classify-req-20261213-005`、build 分区各用例，`npm-atb-snapshot.mjs` 夹具不含两包版本断言）；`ai-testing-offline-req-20261210-011` 注释中的「1.1.0」是说明文字非断言；`hooks.test.mjs` / `codex.test.mjs` / `atb-dev.test.mjs` / `atb-refine.test.mjs` / `atb-req.test.mjs` 不读根配置与依赖版本。全量测试在开发收口时实跑复核。

## 场景登记

影响通道核对（步骤一）：受影响对象一为「依赖版本登记」，经清单、锁文件、登记键、npm 装配（install / ci）、发布打包读取清单等通道到达使用方；二为「根 ESLint 配置」，经测试导入、ESLint 引擎计算、npm run lint / npm test 前置检查、bin 用例运行等通道到达使用方。逐通道登记如下（依赖升级面的通道验收由修订既有守护用例承接，见 UC-01 / UC-02 与用例影响表）：

- SCEN-01 升级完成后 npm install / npm ci 按锁装配，node_modules 装到两包 1.2.0 的 npm 版（非本地链接），lint 与测试运行在 1.2.0 依赖上（处置：UC-01）。
- SCEN-02 「//」登记键与真实依赖分组同步为 1.2.0；漏改任一侧被守护报红并按断言指引修正（处置：UC-02）。
- SCEN-03 根配置读取（测试导入与 ESLint 引擎）看到唯一关规则块，规则全仓一致关闭，关闭动作不夹带其他改动（对应：SPEC-01 SC-01）。
- SCEN-04 真实引擎生效配置中该规则为 off，npm run lint 恢复 0 错误 0 警告（对应：SPEC-02 SC-02）。
- SCEN-05 关规则块被误删或形态被破坏（带 files、夹带其他规则、值非 off）时守护报红，恢复固定形态后恢复通过（对应：SPEC-03 SC-31 SC-32）。
- SCEN-06 规则关闭期间新增 bin 命令没有缺用例提醒（守护缺口，人工已知悉）（处置：UC-03）。
- SCEN-07 litenvi-node 1.2.0 请求体替换入口在本仓测试侧未接入（升级只换版本不接新能力）（处置：UC-04）。
- SCEN-08 规则口径修正并升级依赖后恢复启用（删除关规则块），由后续单承接（处置：UC-05）。

## 未覆盖范围

- UC-01 依赖升级面——清单、锁文件、「//」登记键三处一致 1.2.0——不设本单编号规格与专用用例（结论：不做——验收由修订既有守护用例承接：REQ-20261106-003 三条与 BUG-20261210-001 锁形态守护，修订明细见用例影响表；按 v2 口径修订既有用例不登记红灯、不新加 code-ref 引用，且本单实现已停放完成、无未实现行为可作红灯断言，编号规格无法满足「每规格一个引用且引用须红灯」的回执核验合同）。
- UC-02 登记漏改、锁内本地链接残留、生态依赖重复声明或本地写法的报红行为（结论：不做——属 REQ-20261106-003 与 BUG-20261210-001 的既有守护行为，本单仅修订共用期望常量并核查其不受影响，见用例影响表，不重复设规格与用例）。
- UC-03 规则 `atb/no-missing-bin-tests` 关闭期间「新增 bin 命令缺用例提醒」缺失（结论：不做——人工已确认本单先关闭该规则让升级落地，缺口已知悉；恢复条件写进根配置注释）。
- UC-04 litenvi-node 1.2.0 请求体替换入口在本仓测试侧的接入（结论：不做——由 REQ-20261212-006 承接，本单只升版本、不验证新能力）。
- UC-05 恢复启用规则，即删除关规则块（结论：不做——待 atb-eslint-plugin REQ-20261214-003 发布、本仓升级依赖后另行处理）。
- UC-06 规则 `atb/no-missing-bin-tests` 自身的判定逻辑，即命名口径与静态调用图（结论：不做——由 atb-eslint-plugin 仓库的规则测试守护，不在本仓验证）。

## 具体用例

### SPEC-01 bin 覆盖守护在根配置被唯一块显式关闭（正常流程）

> SPEC-01 bin 覆盖守护在根配置被唯一块显式关闭。前置环境：atb-eslint-plugin 1.2.0（工厂默认启用该规则）。系统触发：读取仓库根 `eslint.config.mjs` 产出的配置数组。预期结果：关闭 `atb/no-missing-bin-tests` 的配置块恰好一个；该块 `rules` 深度等于 `{ 'atb/no-missing-bin-tests': 'off' }`，只含这一条规则、不带 `files` 范围（规则在全仓一致关闭）；根配置里其余提到该规则的配置块与同选项调用插件工厂的产出逐个相同（关闭动作不夹带其他改动）。恢复条件写进根配置注释：规则接受本仓口径（atb-eslint-plugin REQ-20261214-003 发布并升级依赖）后删除该块。

#### 正常流程

##### SC-01 关规则块唯一、形态固定、不夹带改动

- 前置数据：仓库按锁文件安装依赖（atb-eslint-plugin 1.2.0，工厂默认启用该规则）。
- 真实入口操作：真实导入仓库 `eslint.config.mjs` 产出的配置数组并按块形态筛选；以同选项调用插件工厂取对照。
- 明确预期：关规则块数量为 1；`rules` 深度等于 `{ 'atb/no-missing-bin-tests': 'off' }`；根配置里其余提到该规则的块与工厂产出深度相等。
- 独立观测：根配置数组与工厂产出两处来源对比，不只看关规则块自身。
- 红灯依据：移除关规则块时零块，数量断言失败（2026-12-14 复验：2 例实跑失败后恢复，见 SPEC-03 SC-31）。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_SC_01_根配置恰好用一个块关闭bin覆盖守护"}
```

### SPEC-02 关闭在真实引擎生效、lint 恢复通过（正常流程）

> SPEC-02 关闭在真实引擎生效、lint 恢复通过。前置环境：依赖升级与 SPEC-01 在位。系统触发：真实 ESLint 引擎计算 `eslint.config.mjs` 自身的生效配置；在仓库根执行 `npm run lint`。预期结果：生效配置中 `atb/no-missing-bin-tests` 严重级为 0（off）；`npm run lint` 0 错误 0 警告——`scripts/tests/bin` 下 98 个 bin 用例文件不再被该规则报错，`npm test` 不再被前置 lint 挡住。

#### 正常流程

##### SC-02 静态读取与引擎生效配置一致为 off

- 前置数据：同 SC-01。
- 真实入口操作：真实 ESLint 引擎 `calculateConfigForFile('eslint.config.mjs')` 取生效配置；真实读取根配置数组。
- 明确预期：根配置数组里关规则块取值列表为 `['off']`；生效配置中该规则严重级为 0。
- 独立观测：引擎计算与静态读取互相印证；lint 部分由 `npm run lint` 实跑核验（2026-12-14：0 错误 0 警告）。
- 红灯依据：移除关规则块时零块且工厂默认启用，生效严重级为 2（2026-12-14 复验：2 例实跑失败后恢复，见 SPEC-03 SC-31）。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_SC_02_生效配置中bin覆盖守护为off"}
```

### SPEC-03 关规则块被误删或形态被破坏时守护报红（异常流程）

> SPEC-03 关规则块被误删或形态被破坏时守护报红。前置环境：人为移除根配置的关规则块，或把块改成带 `files` 范围、夹带其他规则、值不是 `'off'`（回归演示形态，不落在交付配置）。系统触发：重新运行 SC-01 / SC-02 守护用例。预期结果：块被移除时零块——SC-01 数量断言失败、SC-02 生效严重级回到工厂默认的 2（error）；形态不符的块不被豁免谓词 `f_isBinGuardOffBlock` 放行——数量与形态断言失败，且该块参加工厂比较令 REQ-20261208-005 SC-4.1、REQ-20261210-001 SC-05 的深度相等断言失败（修订口径见用例影响表）；把块恢复为固定形态后全部恢复通过。

#### 异常流程

##### SC-31 关规则块被误删时两例守护红灯

- 前置数据：仓库按锁文件安装依赖，但根配置的关规则块被移除（演示形态：本轮复验临时删除该行后立即恢复，交付配置不受影响）。
- 真实入口操作：运行 `node --test --test-name-pattern "REQ-20261214-014" scripts/tests/config/eslint.config.test.mjs`。
- 明确预期：SC-01 数量断言失败（`根配置应恰好有一个块关闭 atb/no-missing-bin-tests`）、SC-02 生效严重级断言失败（回到工厂默认 2）；两例 `not ok`，`# tests 2 / # pass 0 / # fail 2`。
- 独立观测：2026-12-14 本轮复验实测失败输出与恢复后与 HEAD 逐字节一致的核对记录（见用例统计「本轮实测结果」）。
- 与 SC-01 / SC-02 的关系：同一对守护用例在「关规则块在位」时验证 SPEC-01 / SPEC-02（绿灯、引用块见上两节），在「块被误删」时按本节预期红灯——引用块与领取记录逐字一致，随登记沿用。

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_SC_01_根配置恰好用一个块关闭bin覆盖守护"}
```

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"test_SC_02_生效配置中bin覆盖守护为off"}
```

##### SC-32 关规则块形态被破坏时不被豁免、参加工厂比较

- 前置数据：根配置的关规则块被改成形态不符（带 `files`、夹带其他规则或值不是 `'off'`；演示形态，不落在交付配置）。
- 真实入口操作：重新运行 SC-01 与修订后的 SC-4.1 / REQ-20261210-001 SC-05（`node --test scripts/tests/config/eslint.config.test.mjs`）。
- 明确预期：形态不符的块不被豁免谓词 `f_isBinGuardOffBlock` 放行——SC-01 的块数量断言失败；该块参加工厂比较令 SC-4.1 / SC-05 的深度相等断言失败（修订口径见用例影响表）。
- 独立观测：豁免谓词 `f_isBinGuardOffBlock` 只放行「单规则、值 `'off'`、无 `files`」的块（`scripts/tests/config/eslint.config.test.mjs` 内定义），SC-01 的断言与工厂比较两处来源互相印证。
- 说明：本条预期由在位守护的结构保证（形态破坏即失败），不单设演示用例；修订后的 SC-4.1 / SC-05 见用例影响表（修订既有用例，当前绿灯、不登记红灯）。
