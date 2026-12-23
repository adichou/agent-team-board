# 设计 — BUG-20261222-002 REQ-20261221-005 合回后 lint 接线与文档断言不一致（3 条）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261221-005（公共接口清单与一致性规则；经 `atb show REQ-20261221-005` 核验真实存在，状态 merged，开发 run-20261221-1329）
- 具体引入点（两处，同一单）：
  1. **接线块与比较口径脱节**：SPEC-02 / SPEC-03 实施在根 `eslint.config.mjs` 新增 `atb-local/stack-api-manifest-consistency` 接线块（files 限定 `scripts/lib/stack-support/**/*.mjs`，位于「REQ-20261221-005 SPEC-02 / SPEC-03」注释处），但没有同步 `scripts/tests/config/eslint.config.test.mjs` 的「自有追加」比较口径——SC-4.1 与 REQ-20261210-001 SC-05 合回即红。REQ-20261218-002 曾为同型问题修订过同一口径（其 test-cases.md「既有用例影响表」有完整记录），本单是同型遗漏复发。
  2. **文档文字未随合回落库**：SPEC-06 要求根 AGENTS.md / AGENTS_en.md 写明接口变更流程约定，合回时未落库（SC-20 红）；2026-12-22 人工以 doc 提交 a606bf1a2 各补一行解决。

## 根因分析

调用链（按「定位根因先看上下文调用链」的固定检查反查）：

- `eslint.config.mjs` `createConfig()` 新增清单一致性接线块 → `scripts/tests/config/eslint.config.test.mjs` 的文件级私有 helper `f_ownAdditionsRemoved()`（写作时在第 213 行）→ 该 helper 的全部调用点恰好两处：SC-4.1（`test_SC_4_1_no_undef接线来自插件工厂且ATB无自有分片`）与 REQ-20261210-001 SC-05（`test_SC_05_接线是唯一自有追加且公共配置不承担`），两处各自 `assert.deepEqual(f_ownAdditionsRemoved(), factoryOutput)` 失败。
- helper 的豁免集合只点名四类块（内部库边界、bin 关规则、逐文件 globals、本地栈识别边界，按规则名精确匹配）；新接线块的规则名 `atb-local/stack-api-manifest-consistency` 不在集合里，于是作为「多余自有追加」出现在深度比较的 actual 里，两条用例红在同一处断言。
- 同一能力其他使用点核查：全仓检索 `f_ownAdditionsRemoved` 仅上述两处调用，无其他受影响使用点；另一处出现工厂比较字样的 `scripts/tests/ui/requirements/dev-changes-test-dirs-bug-20261217-019.test.mjs` 实为 litenvi 测试目录用例，与本口径无关。新接线块的形态守护已由 REQ-20261221-005 SC-04（`scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs` · `testConsistencyRuleWiredAtError`：恰好一个块、error 级、files 覆盖栈目录）承担且实测通过，不受本单修复影响，本单不重复建形态守护。
- **红灯可核验性事实（分析期实测）**：这两条用例的深度比较断言失败时，AssertionError 的 actual/expected 携带插件工厂的规则 create 函数引用，经 `node --test` 子进程序列化后错误码退化为 `ERR_TEST_FAILURE`（Node v22.12.0 实测；dev 全量日志 not ok 887 / 904 同形），红灯核验要求的 `ERR_ASSERTION` 无法满足。因此分析阶段在文件内新增 SC-01 用例（`testBug20261222002SC01清单一致性接线块未纳入自有追加豁免`）：复用同一 `f_ownAdditionsRemoved` 口径、以「函数剥离投影」（`f_jsonSafeProjection`，函数 → 占位串）比较，失败以真实 `ERR_ASSERTION` 上报，作为本单登记红灯；两条件有用例不删不弱化。
- 结论：不是接线方式选错，而是「根配置每新增一个自有接线块，必须同步两处——比较豁免集合 + 块形态守护」的成对约束在 REQ-20261221-005 实施时只做了后者。AGENTS 文字缺失属文档落库遗漏，与比较口径无关，已由人工补齐闭环。

## 方案

**开源选型（REQ-20260909-015）**：本单不引入任何新库（纯测试口径修订），不创建 licenses.md。

修订仅限 `scripts/tests/config/eslint.config.test.mjs` 一个测试文件；不改 `eslint.config.mjs`、不改 atb-eslint-plugin 工厂、不改任何业务源码：

1. `f_ownAdditionsRemoved()` 的豁免集合增加排除 `atb-local/stack-api-manifest-consistency` 接线块；helper 注释写明修订依据（BUG-20261222-002，比照 REQ-20261214-014 / REQ-20261218-002 先例：接线块入豁免集合、形态由专项用例守护）。
2. SC-4.1 与 REQ-20261210-001 SC-05 的方法级注释与深度比较断言消息同步点名新豁免块（消息改为「移除内部库边界、bin 守护关规则块、文件级 globals、本地栈识别边界与清单一致性接线块后应与工厂产出完全一致」），注释补本单修订记录；断言与比较逻辑本身不放宽。
3. 分析阶段已在文件内新增登记红灯用例 SC-01（`testBug20261222002SC01清单一致性接线块未纳入自有追加豁免`，函数剥离投影比较，现状红在 ERR_ASSERTION）：开发修订豁免集合后它与两条件有用例一同转绿，转绿后保留为投影级守护；不重复建新块形态守护（REQ-20261221-005 SC-04 已承担）。
4. AGENTS 文字已在位，本单不动根文档；验收时复跑 SC-20 确认保持绿。

## 风险与边界

- 比较口径每放宽一次，「根配置零未声明自有追加」的守护就多一个点名豁免。该豁免必须与形态守护成对存在、同步维护：后续再新增自有接线块时，按同一先例同时更新豁免集合与专项形态守护，否则同类红灯复发（本单即教训）。风险可控：豁免按规则名精确匹配，不按块位置或顺序匹配，不会误伤其他块。
- 修复不改变任何 lint 生效行为（生产配置零改动）：全仓 lint、该文件其余 34 条配置守护用例、REQ-20261221-005 SC-01～SC-10 一致性用例均不受影响。
- 涉事文件在 dev 与本单工作区完全一致（git diff 核对为零差异），修复可在工作区直接验证后收口。

## 实施记录（2026-12-22，dev-atb-10）

按方案完成，改动仅限 `scripts/tests/config/eslint.config.test.mjs` 一个文件：

1. `f_ownAdditionsRemoved()` 豁免集合新增一条按规则名精确匹配的排除：`atb-local/stack-api-manifest-consistency` 接线块；helper 注释写明 BUG-20261222-002 修订依据与 REQ-20261214-014 / REQ-20261218-002 先例。
2. SC-4.1 与 REQ-20261210-001 SC-05 的方法级注释各补一段本单修订记录；两处深度比较断言消息统一改为「移除内部库边界、bin 守护关规则块、文件级 globals、本地栈识别边界与清单一致性接线块后应与工厂产出完全一致」。断言与比较逻辑本身零放宽。
3. SC-01（分析阶段登记的红灯用例）未改动，随豁免集合修订自动转绿，保留为投影级守护。
4. 根文档未动。

验证结果（工作区 `atb/BUG-20261222-002`）：

- 修复前：`node --test scripts/tests/config/eslint.config.test.mjs` 34 通过 / 3 失败（SC-4.1、SC-05、SC-01，其中 SC-01 红在 ERR_ASSERTION）。
- 修复后：同命令 37 通过 / 0 失败，全绿。
- `node --test scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs` 6 通过 / 0 失败（SC-20 保持绿，已解决部分未回退）。
- `node --test scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs` 11 通过 / 0 失败（REQ-20261221-005 SC-04 形态守护未被放宽）。
- `npm run lint`（`eslint . --max-warnings 0`，工作区执行）：退出码 0、无输出——0 错误 0 警告；涉事文件单独 `npx eslint scripts/tests/config/eslint.config.test.mjs --max-warnings 0` 同样通过。

## 分析轮复核记录（2026-12-22，refine-22，交回分析后重新落基线）

开发上报被已确认用例保护拦下：SC-4.1（原属 REQ-20261208-005）与 REQ-20261210-001 SC-05 是他单已确认用例，正文修订必须交回分析轮修订并重新落用例基线。两处修订内容随停放现场保留（工作区分支提交 f9bff48a8，改动仅 `scripts/tests/config/eslint.config.test.mjs`）。本轮（refine-22，run-20261222-224756-46d1）只复核与验证，不重做实现：

1. **两条用例正文修订复核在位**：`f_ownAdditionsRemoved()` 豁免集合含 `atb-local/stack-api-manifest-consistency` 接线块排除项（按规则名精确匹配，helper 注释写明 BUG-20261222-002 修订依据与 REQ-20261214-014 / REQ-20261218-002 先例）；SC-4.1 与 REQ-20261210-001 SC-05 的方法级注释各补本单修订记录，深度比较断言消息统一为「移除内部库边界、bin 守护关规则块、文件级 globals、本地栈识别边界与清单一致性接线块后应与工厂产出完全一致」，点名新豁免块。断言与比较逻辑零放宽。
2. **登记引用块复核一致**：test-cases.md 的 code-ref-js 块（path `scripts/tests/config/eslint.config.test.mjs`，method `testBug20261222002SC01清单一致性接线块未纳入自有追加豁免`）与工作区用例具名回调逐字对应，本轮原样保留（领取时已有登记，不再要求红灯）。
3. **实测全绿（工作区 `atb/BUG-20261222-002`）**：`node --test scripts/tests/config/eslint.config.test.mjs` 37 通过 / 0 失败（SC-4.1、SC-05、SC-01 全部转绿）；`node --test scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs` 6 通过 / 0 失败（SC-20 保持绿）；`node --test scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs` 11 通过 / 0 失败（REQ-20261221-005 SC-04 形态守护未被放宽）；`npm run lint`（`eslint . --max-warnings 0`）退出码 0，0 错误 0 警告。
4. **基线去向**：本轮回执通过后条目转入计划；下次开发认领那一刻系统按工作区现状重新捕获已确认用例对照基准（含两条修订后用例正文），上报保护不再拦本单的用例修订。开发侧按原验证口径复核并上报即可，无需再改代码。
