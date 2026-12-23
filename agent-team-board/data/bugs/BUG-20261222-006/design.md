# 设计 — BUG-20261222-006 mock-agent 钩子夹具守卫副本清单缺 code-scan.mjs：守卫导入失败按放行处理，dev 现状 14 例拦截用例红灯

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261221-011（修复 ATB 收口复验漏选 Swift Testing suite 内用例，已合入）。其修复提交 0c8399909 给 `scripts/lib/stack-support/swift/lintest-info.mjs` 新增 `import { i_maskStructure, i_scanDeclarations } from '../../code-scan.mjs'`（后续 BUG-20261222-005 提交 0697e6451 又在同一条导入加入 `i_matchPair`，依赖的文件关系不变），但未同步 `scripts/tests/lib/mock-agent.mjs` 的 `MODULE_COPIES` 拷贝清单。
- 发现渠道：BUG-20261221-012 开发期在条目工作区复测时发现拦截用例整体失真（两个单号均经 `atb list` 核验真实存在）。

## 根因分析

1. 依赖链：守卫入口 `scripts/state-guard.mjs` → `lib/commit-store.mjs` → `stack-support/swift/lintest-info.mjs` → `../../code-scan.mjs`（即 `scripts/lib/code-scan.mjs`，自身无任何 import，拷一份即闭环）。
2. 夹具机理：钩子夹具在真实盘临时插件根里只拷 `MODULE_COPIES` 清单内文件，裸 specifier（litenvi-node 等）靠临时根的 node_modules 符号链解析，**相对导入只能靠副本**。清单缺 `code-scan.mjs` 时副本内解析失败，守卫进程启动即抛模块加载错误；宿主协议把「钩子运行失败」按放行处理（BUG-20261204-001 修复记录里已写明的失真形态），所有拦截类用例整体失真。
3. 防线为何没拦住：夹具闭包防线用例（BUG-20261204-005 家族）能检出该缺失，但 v2 模式下 BUG-20261221-011 开发只跑本单关联用例，闭包防线不在其关联集，红灯未被看到即合回。
4. 调用链上其他使用点核对：全仓检索 `code-scan.mjs` 的引用方共三处——`case-source.mjs`、`stack-support/swift/code-parser.mjs`、`stack-support/swift/lintest-info.mjs`；前两处不在守卫导入闭包内，不受影响。夹具副本清单里引它的只有 swift/lintest-info.mjs 一处。闭包防线用例报错清单仅点名 `scripts/lib/code-scan.mjs` 一项，确认缺失副本无遗漏。

## 方案

1. `scripts/tests/lib/mock-agent.mjs` 的 `MODULE_COPIES` 清单增加 `'scripts/lib/code-scan.mjs'`（一行），并在注释里写明来源链（swift/lintest-info 相对导入，BUG-20261222-006）。
2. 修复后跑本单关联用例（test-cases.md 登记的 3 例红灯用例应全部转绿），并复跑 3 个受影响测试文件确认 14 例全部恢复、放行类用例语义不变。
3. 开源选型（REQ-20260909-015）：纯清单同步修复，不引入任何新依赖，无需 licenses.md。

## 风险与边界

- 同类漏检风险仍在：此后任何给守卫闭包新增相对导入的条目都可能重演本缺陷——v2 只跑本单关联用例，夹具闭包防线不在其关联集。缓解建议：登记涉及 `scripts/lib/**` 导入变更的条目时，把夹具闭包防线用例纳入关联用例范围；本单不扩大范围，仅在此留提示，是否固化成流程由人工决策。
- `hooks.test.mjs` 其余 6 例与闭包防线其余 4 例的失败形态是守卫放行后工具调用抛错（ERR_TEST_FAILURE），不是有效断言红灯，按核验合同不登记引用；它们与登记用例同一根因，修复后随文件复跑转绿，由开发上报复验。

## 实施记录（2026-12-22，dev-atb-11）

- 按方案在条目工作区 `scripts/tests/lib/mock-agent.mjs` 的 `MODULE_COPIES` 清单末尾增补 `'scripts/lib/code-scan.mjs'` 一行，注释写明来源链（swift/lintest-info 相对导入 `../../code-scan.mjs`，该文件自身无相对导入，拷一份即闭环；BUG-20261222-006）。未改动任何用例与 lint 规则，未引入新依赖。
- 修复前基线（本工作区实测）：3 个关联测试文件共 21 例，7 通过 / 14 失败，与 README 复现一致；其中登记的 3 例红灯断言直接点名缺失副本与拦截失效。
- 修复后验证（命令与退出码）：
  - `node --test scripts/tests/bin/agent/hooks.test.mjs scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs scripts/tests/bin/agent/guard-fixture-closure-branches-bug-20261204-005.test.mjs` → 21 通过 / 0 失败，退出码 0：登记的 SC-01、SC-02、SC-03 全部转绿，其余 11 例同根因失败随文件复跑一并恢复，放行类用例（S4、S5、S5b、S5c、S9、S11、S12）保持通过，守卫判定语义不变。
  - `npm run lint`（eslint . --max-warnings 0）→ 无诊断，退出码 0。
- 开发阶段未新增用例（登记的 3 例为分析阶段登记的既有夹具闭包防线用例），test-cases.md 无需补登记。
