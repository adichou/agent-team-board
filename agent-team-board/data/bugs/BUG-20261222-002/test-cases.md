# 用例 — BUG-20261222-002 REQ-20261221-005 合回后 lint 接线与文档断言不一致（3 条）

## 用例统计

- **总数**：登记红灯用例 1 条（SC-01，第 1 轮分析在既有守护文件内新增的具名用例）；登记时实跑 1 红 / 0 绿，无占位、无跳过。另有两条既有红灯用例（SC-4.1、REQ-20261210-001 SC-05）承载同一行为、随开发修订转绿，因错误码序列化限制无法登记（见下），在影响表中列明修订动作。**2026-12-22 第 2 轮分析（开发侧交回）**：按本单规格修订 SC-4.1 与 REQ-20261210-001 SC-05 用例正文（注释与断言消息点名清单一致性接线块）并重新落用例基线，修订后工作区实跑该文件 37 通过 / 0 失败。
- **预期行为与数量**：EXPECT-01（工厂比较口径涵盖公共接口清单一致性接线块）1 条登记用例——SC-01。README 里「已解决部分保持绿」不设独立预期编号，随 EXPECT-01 验收条件复跑确认：对应守护（REQ-20261221-005 SC-04 形态守护、SC-20 根 AGENTS 文字守护）在他单登记且当前为绿，本单不重复登记（登记引用须红灯，与事实冲突）。
- **测试文件与方法**：
  - 登记用例：`scripts/tests/config/eslint.config.test.mjs` · `testBug20261222002SC01清单一致性接线块未纳入自有追加豁免`（SC-01）。
  - 同口径既有用例（不登记、随开发修订转绿）：同文件 `test_SC_4_1_no_undef接线来自插件工厂且ATB无自有分片`（SC-4.1）、`test_SC_05_接线是唯一自有追加且公共配置不承担`（REQ-20261210-001 SC-05）。
- **既有两条用例为何不登记（核验合同限制，实测证据）**：它们的深度比较断言失败时，AssertionError 的 actual/expected 携带插件工厂的规则 create 函数引用，经 `node --test` 子进程序列化后，TAP 诊断的错误码退化为 `ERR_TEST_FAILURE`（本仓 Node v22.12.0 实测，dev 全量日志 fulltest-2026-12-21T16-43-01-852Z.log 中 not ok 887 / 904 同形），红灯核验要求的 `ERR_ASSERTION` 永远无法满足——红灯是真实的（同一断言、同一差异块），只是错误码形态不可核验。SC-01 用「函数剥离投影」比较同一口径（函数替换为占位串），失败以真实 `ERR_ASSERTION` 上报，登记可核验；两条件有用例不删不弱化，仍由开发修订豁免集合后转绿。
- **分区与入口（Node 测试入口归类）**：config 分区（约定守护名 `eslint.config.mjs` → `eslint.config.test.mjs`）。入口证据：真实导入仓库根配置（`import config from '../../../eslint.config.mjs'`）、同选项调用插件工厂（`createFactoryConfig(f_FACTORY_OPTIONS)`）做深度比较；无 bin / export / ui 入口。helper 链：SC-01 → `f_ownAdditionsRemoved`（本单修订对象）→ `f_isFileGlobalsBlock` / `f_isBinGuardOffBlock`，另用本轮新增 `f_jsonSafeProjection`（函数剥离投影）；既有两用例还经真实 ESLint 引擎 `calculateConfigForFile` 断言四类受管面 no-undef error。复用既有 `f_ruleSeverity`、`f_FACTORY_OPTIONS`，复用不改语义。
- **红灯形态**：SC-01 红在投影后的深度比较（ERR_ASSERTION），actual 多出 files 为 `scripts/lib/stack-support/**/*.mjs` 的 atb-local 接线块——是「接线块未同步进比较口径」造成的真实断言红灯，不是加载错误、跳过、等待超时或环境穿透。登记红灯已按预期随豁免集合修订转绿，保留为投影级守护（当前工作区实测通过）。
- **用例影响（既有用例修订；第 1 轮列明动作，第 2 轮分析已修订并重新落基线）**：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-4.1 no-undef 接线来自插件工厂且 ATB 无自有分片（原属 REQ-20261208-005） | `scripts/tests/config/eslint.config.test.mjs` · `test_SC_4_1_no_undef接线来自插件工厂且ATB无自有分片` | EXPECT-01：豁免集合须涵盖 REQ-20261221-005 落地的清单一致性接线块 | 输入不变（根配置产出 + 同选项工厂产出）；深度比较前的豁免集合多一类点名块；断言意图不变（除点名豁免外零自有追加、no-undef 保障不变） | 修改（不删不弱化）：`f_ownAdditionsRemoved` 增加该块豁免，注释与断言消息写明本单修订依据；登记时红（ERR_TEST_FAILURE 形态），第 2 轮分析已按规格修订正文（断言消息与注释点名清单一致性接线块），工作区实测 37 通过 / 0 失败 | `node --test scripts/tests/config/eslint.config.test.mjs` |
| REQ-20261210-001 SC-05 接线是唯一自有追加且公共配置不承担 | 同文件 · `test_SC_05_接线是唯一自有追加且公共配置不承担` | 同上（预期 2 的同一处深度比较） | 同上 | 同上 | 同上 |
| BUG-20261222-002 SC-01（第 1 轮新增，已登记） | 同文件 · `testBug20261222002SC01清单一致性接线块未纳入自有追加豁免` | EXPECT-01 的可核验红灯载体 | 与 SC-4.1/SC-05 同口径、经函数剥离投影；豁免集合修订后已转绿，保留为投影级守护 | 新增（第 1 轮分析登记红灯；不实现业务，仅复用既有 helper 与工厂入口；第 2 轮原样保留） | `node --test --test-name-pattern "SC-01 清单一致性接线块" scripts/tests/config/eslint.config.test.mjs` |

- **同文件其余用例核查**（现状全绿，不修订）：本单不改 `eslint.config.mjs` 与工厂，SC-1.1～SC-4.2 的探针断言、REQ-20261213-001 文件级全局、REQ-20261218-002 SC-07-01 / SC-07-02（本地栈识别边界块守护）、BUG-20261214-002 一节用例的输入与预期均无规格变化；被改的 `f_ownAdditionsRemoved` 只被 SC-4.1、SC-05 与本轮 SC-01 调用（已反查），不波及他人。
- **他单守护引用（不登记、不计红灯）**：新块形态守护 REQ-20261221-005 SC-04（`scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs` · `testConsistencyRuleWiredAtError`）与根 AGENTS 文字守护 SC-20（`scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs`）当前均为绿；本单只随验收复跑确认保持绿。
- **运行命令**（工作区根执行）：`node --test scripts/tests/config/eslint.config.test.mjs`（登记时 34 通过 / 3 失败，本单登记用例红在 ERR_ASSERTION；第 2 轮分析修订既有用例正文后实测 37 通过 / 0 失败）；lint：`npm run lint`（`eslint . --max-warnings 0`，实测 0 错 0 警）。
- **未覆盖范围**：清单一致性规则自身的深水区行为（清单 / 门面导出 / 栈装配三方漂移的各形态）由 REQ-20261221-005 SC-05～SC-10 承担，本单不重复；「全仓 lint 不引红」由 npm test 前置 lint 承接。

## 具体用例

### EXPECT-01 工厂比较口径涵盖公共接口清单一致性接线块（修复后比较用例全部转绿）

规格全文见 README「预期行为 · EXPECT-01」：`scripts/tests/config/eslint.config.test.mjs` 的自有追加豁免集合在既有四类之外，再点名排除 `atb-local/stack-api-manifest-consistency` 接线块；SC-01（登记红灯）与 SC-4.1、REQ-20261210-001 SC-05（既有，未登记）修复后全部通过且守护强度不弱化（未点名自有块仍被拦下）；形态守护（REQ-20261221-005 SC-04）与根 AGENTS 文字守护（SC-20）保持绿。

#### 正常流程

##### SC-01 现状红灯：自有追加豁免集合未涵盖清单一致性接线块（修复后转绿）

- 对应预期：EXPECT-01。
- 前置数据：真实仓库根配置产出（含 REQ-20261221-005 落地的接线块）与同选项插件工厂产出。
- 真实入口操作：复用既有比较口径 `f_ownAdditionsRemoved()`（仅移除既有四类自有追加）→ 双方经 `f_jsonSafeProjection` 函数剥离投影 → 深度比较。
- 预期（修复后）：投影后深度一致。现状（修复前）：红在深度比较（ERR_ASSERTION），actual 多出目标接线块。
- 登记（红灯；开发修订 `f_ownAdditionsRemoved` 后同方法转绿）：

```code-ref-js
{"path":"scripts/tests/config/eslint.config.test.mjs","method":"testBug20261222002SC01清单一致性接线块未纳入自有追加豁免"}
```

#### 异常流程

豁免专用用例：异常侧（未点名的自有块仍须被深度比较拦下、点名豁免不得被扩大成整段放行）与 SC-01、SC-4.1、REQ-20261210-001 SC-05 是同一个断言的多面——当前红灯正是该拦截生效的直接证据，修复后继续由同一深度比较语义承担；接线块的形态与范围另有他单专项守护（REQ-20261221-005 SC-04、REQ-20261218-002 SC-07-02，均绿），无独立可观察行为可再单造用例，不重复登记。
