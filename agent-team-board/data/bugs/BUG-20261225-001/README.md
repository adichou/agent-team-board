# BUG-20261225-001 合回复验批量筛选调用的结果参数与文件格式均与 atb-lintest 实际契约不符，批量调用总被拒绝并回退逐方法

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T03:19:06.836Z

## 现象

REQ-20261224-005 把合回前验证、合回后复验与清理复验的登记 Swift 方法合并为一次 atb-lintest 调用，但发出的结果文件参数是 --filter-result-json，而 atb-lintest 实际只接受 --result-json（Plugins/ATBLintest/ATBLintest.swift）。插件按未知参数报 config-error（新版配置使用 lint [任务名]、test [任务名]、test [任务名] --only-testing <用例> 或 --filter <用例标识>），看板把它归为「旧插件能力不足」，按 SPEC-03 回退逐方法路径，合回复验仍然一用例一条命令，合并调用的提速完全没有生效。

现场：2026-12-25 atb-swift-lint 的 REQ-20261223-002 合回，命令账本 runtime/commits/verification/REQ-20261223-002/1798165717141-fd821b6f/ 第 1 条（合回前验证）与第 33 条（合回后复验）都是 31 个 --filter 加 --filter-result-json 的批量调用，退出码 1；随后各回退 31 条逐方法命令，每条约 1～4 分钟，两轮合计约 90 分钟。31 条用例逐方法执行全部通过。

除参数名外，结果文件的格式也对不上，只改参数名仍无法放行：看板按测试夹具的最小消费契约读取，期望 JSON 数组，每条 { id, executed, passed, task, framework }；插件实际写出的是对象 { schema: atb-lintest-filter-result/1, outcome, requested, tasks, counts, cases }，cases 每条为 { identifier, resolved, task, engine, destination, framework, status, displayName, failure }（Plugins/ATBLintest/FilterResultReport.swift）。

预期：合回复验对已接入 atb-lintest 的项目发起一次批量调用，使用插件真实支持的参数与结果文件格式，按结构化结果逐方法核对后放行，不再回退逐方法。

引入来源待定位：REQ-20261224-005 的设计与用例均按 --filter-result-json 与夹具契约登记，并写明本仓无法读取上游插件协议、真实插件联调推迟到开发合回之后。

## 复现步骤

1.

## 期望行为
