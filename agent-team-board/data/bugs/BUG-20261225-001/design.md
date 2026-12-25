# 设计 — BUG-20261225-001 合回复验批量筛选调用的结果参数与文件格式均与 atb-lintest 实际契约不符，批量调用总被拒绝并回退逐方法

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261224-005（编号经条目目录核验真实存在）。该单登记时按示意命令写了 `--filter-result-json` 参数名与「JSON 数组 + id/executed/passed/task」的最小消费夹具契约，并在 README「待确认」预留「上游字段映射如有出入，实现按实际契约映射并经交回分析修订夹具与断言」；真实插件联调（2026-12-25 atb-swift-lint REQ-20261223-002 合回）暴露出入，本单按实际契约对齐。

## 根因分析

对照上游 atb-swift-lint 源码（本机检出 `/Users/adichou/Documents/src/atb-swift-lint`）核实，REQ-20261224-005 落地的批量调用有两处与插件实际协议不符：

1. **参数名**：`scripts/lib/worktree-verification.mjs` 的 `f_swiftBatchArgsOf` 发出 `--filter-result-json <文件>`；插件入口实际解析的是 `--result-json <文件>`（`Plugins/ATBLintest/ATBLintest.swift`：`--result-json` 后取一个结果文件路径）。`--filter-result-json` 是插件不认识的参数——共享入口（`Sources/Checkers/LintestFilterRouting.swift`）对未登记参数按配置错误拒绝，报「新版配置使用 lint [任务名]、test [任务名]、test [任务名] --only-testing <用例> 或 --filter <用例标识>。」，本轮筛选根本没有执行。
2. **结果文件格式**：`f_swiftStructuredCheck` 按测试夹具的最小消费契约解析（JSON 数组、每条 `{ id, executed, passed, task, framework }`）；插件实际写出结构化报告对象（`Plugins/ATBLintest/FilterResultReport.swift`，schema `atb-lintest-filter-result/1`）：顶层 `{ schema, outcome, requested, tasks, counts, cases }`，`cases` 每条 `{ identifier（原始实参形态，如 目标.类型链/方法）, resolved（斜杠规范形态 目标/类型链/方法）, task, engine, destination, framework, status, displayName, failure }`，`status` 词形为 `passed / failed / skipped / not-executed / not-found`。数组形态的期望在对象形态的现实面前必然解析失败（「不是数组 → unparsable」），逐方法核对拿不到任何可信证据。

**为什么被归为「旧插件能力不足」而回退**：`f_swiftBatchRejectedOf` 的能力缺失词形判定（unknown option / unexpected argument / 「--filter」+ error 类词形）恰好命中插件对未知参数的配置错误输出（输出同时含「--filter」提示文本与 config-error 词形）——判定按既有口径工作正常，是发出的参数本身错了，于是按 REQ-20261224-005 SPEC-03 回退逐方法，每次合回都重复「被拒 + 全量逐方法」的现场（两轮合计约 90 分钟）。

**上下文调用链（步骤四）核查结论**：批量装配 `f_swiftBatchArgsOf` 与结构化核对 `f_swiftStructuredCheck` 只服务 `i_runCloseoutChecks` / `i_runCloseoutChecksAsync` 两体（合回前验证、合回后复验、清理复验、失败复验共用，无第四个使用点）；判定入口 `f_swiftBatchVerdictOf` 同时被 judge 回调（`f_swiftBatchPlanOf`，截断前判定）与失败结论分类（`f_swiftFailureVerdict`）调用——后两者按 `args.includes('--filter-result-json')` 识别批量条目，**修复参数名时这两处识别必须同步改为 `--result-json`**，否则修复后批量条目的失败结论会退化成逐方法聚合分组、点名错误。终端输出词形判定（`i_swiftRangeVerdict`、`i_swiftHasCaseRecords`、`f_swiftBatchRejectedOf`）只看终端输出、与结果文件协议无关，不动。逐方法手动执行入口（i_testOne）不经批量装配，不受影响。

## 方案

只对齐两处，不扩大范围：

1. **参数名**：`f_swiftBatchArgsOf` 的结果文件实参 `--filter-result-json <路径>` 改为 `--result-json <路径>`；`f_swiftFailureVerdict` 与 `f_swiftBatchEntryOf` 的批量条目识别同步改 `--result-json`。入口形态 `swift package --disable-sandbox atb-lintest`、每标识一个 `--filter` 实参、结果文件落运行记录目录、账本字段与留痕口径全部不变。
2. **结果消费**：`f_swiftStructuredCheck` 改按真实协议解析——读文件失败仍为 missing；解析结果须为对象且含 `cases` 数组（数组、非 JSON、无 cases 视为损坏 / unparsable；schema 字段仅作留痕参考、不做硬校验，避免插件升级 schema 版本时误判损坏）；逐登记标识按 `identifier`（原始形态）与 `resolved`（斜杠形态）等价映射（沿用既有 `f_swiftIdKeyOf` 首点号 ↔ 斜杠映射）对应 `cases` 记录；记录唯一且 `status === 'passed'` → 通过；`failed` → 断言失败；`skipped / not-executed / not-found` 与无记录 → 未执行类；映射后落在请求集合之外的记录或无法定位标识的记录计入「与请求不符」（state mismatch，无可信证据）。失败结论文案（断言失败 / 零匹配 / 未执行逐方法点名）与既有五类分类、judge 截断前判定保持既有形态。

**开源选型（REQ-20260909-015）**：本单是看板侧对既有上游插件（atb-swift-lint，已按依赖方式在受检项目接入）协议的对齐，不引入新依赖，无 licenses.md。

## 风险与边界

- **识别遗漏风险**：`--result-json` 改名后若漏改 `f_swiftFailureVerdict` / `f_swiftBatchEntryOf` 的识别，批量条目失败结论会错列（红灯用例 SC-03 / SC-04 的结论点名断言可暴露）。
- **旧插件兼容**：`f_swiftBatchRejectedOf` 词形判定保留——真不支持 `--result-json` 的旧插件输出（Unknown option --result-json 等）仍按 SPEC-03 回退逐方法（EXPECT-06）。
- **夹具契约同步**：4 个既有测试文件（swift-batch-closeout-req-20261224-005、lintest-range-req-20261222-003、swift-mode-routing-req-20261216-012、swift-suite-filter-bug-20261221-011）的 swift 命令夹具按「真实插件契约」修订（只认 `--result-json`、写对象形态结果文件、对 `--filter-result-json` 按插件真实配置错误形态拒绝），断言同步按对象协议改写，断言强度不弱化；修订后这些用例在修复前的实现上为红灯，修复后转绿。
- **未覆盖范围**：真实插件端到端联调（索引构建耗时对照、iOS 任务取证）本仓无 Swift 工具链无法自动化，沿 REQ-20261224-005 SPEC-05 口径在开发合回后于 litenvi-swift 现场实测并记入 test-report.md。

## 实施记录（开发阶段补）

按方案只改 `scripts/lib/worktree-verification.mjs` 一个生产文件，四处落点全部落地，未动公共接口（arch 清单无变更）、未动入口形态与逐方法路径：

1. **参数名**：`f_swiftBatchArgsOf` 结果文件实参改为 `--result-json <路径>`；`f_swiftFailureVerdict` 与 `f_swiftBatchEntryOf` 的批量条目识别同步改为 `args.indexOf('--result-json')` / `args.includes('--result-json')`——两处漏改会让批量条目的失败结论退化成逐方法聚合分组、点名错误（design 风险节预判，SC-03 / SC-04 的结论点名断言可暴露）。
2. **结果消费**：`f_swiftStructuredCheck` 改按真实协议解析——读文件失败仍为 missing；解析结果须为对象且含 `cases` 数组（数组、非 JSON、无 cases 一律判 unparsable 损坏）；逐登记标识按 `identifier`（原始形态）优先、`resolved`（斜杠形态）兜底，经既有 `f_swiftIdKeyOf` 首点号 ↔ 斜杠映射对应 `cases` 记录；记录唯一且 `status === 'passed'` → pass，`failed` → 断言失败，`skipped / not-executed / not-found` 及其他词形 → 未执行，无记录 → missing，多条 → ambiguous；落在请求集合之外的记录或无法定位标识的记录照旧计入 mismatch。schema 字段仅留痕参考、不做硬校验（插件升级 schema 版本不误判损坏）。`f_swiftBatchVerdictOf` 的损坏文案按 README EXPECT-05 措辞补「形态不符」（「损坏（不可解析 / 形态不符）」），其余结论文案、五类分类、judge 截断前判定与回退判定（`f_swiftBatchRejectedOf` 词形不变，旧插件拒 `--result-json` 仍按 EXPECT-06 回退）全部保持既有形态。
3. **注释同步**：文件头、`i_runCloseoutChecks` 与两处识别函数的注释更新为新契约，并在改名处标注 BUG-20261225-001 溯源；未改任何 lint 规则与配置。

**验证（v2 口径，lint 与本单关联用例）**：

- `npm run lint`（`eslint . --max-warnings 0`）：0 错误 0 警告，退出码 0。
- 本单关联用例 5 个文件一起跑：`node --test scripts/tests/bin/tasks/swift-batch-closeout-bug-20261225-001.test.mjs scripts/tests/bin/tasks/swift-batch-closeout-req-20261224-005.test.mjs scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`——33 条全部通过（本单 SC-01 ～ SC-06 修复前 6 条全红、修复后转绿；修订的既有用例同步转绿），退出码 0。
- 稳定性复核：本单新用例文件单独复跑一次，6 条再次全通过（非界面用例，按 bin 分区口径做复跑核对）。
- 未跑全量 npm test（v2 口径不要求）；dev 既有与本单无关的红灯（BUG-20261225-002 / BUG-20261225-003 登记）不在本单范围、未改动。
