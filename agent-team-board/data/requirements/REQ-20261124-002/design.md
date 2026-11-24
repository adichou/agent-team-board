# 实施设计 — REQ-20261124-002

本单已实现：子代理提交完善完成回执时，系统先检查用例引用、lint 与真实测试结果，全部合格后才记完成。失败保留原运行，可修正后用同一 RUN-ID 重试。

## 核验与完成记录

新增 refine-verification.mjs，由 refine-store 在写完成账本之前调用。仅项目 package.json 声明 litenvi-node 时启用；其他项目保留旧流程。引用来自 test-cases.md（兼容 testcase.md）的 code-ref-js 块，复用 case-source 的 AST 方法定位，汇总 JSON、路径、文件、方法唯一性及具名测试身份错误。路径必须在项目内，真实路径也不得越界；同文件重复引用合并。

引用合格后，使用目标项目安装的 ESLint CLI 和项目自己的配置检查引用文件，JSON 诊断必须齐全、0 错误、0 警告。随后逐文件执行 node --test，以精确名称模式只选择引用用例。每个用例必须真实出现在 TAP 中且为 ERR_ASSERTION 断言失败；绿灯、跳过、待办、模块加载失败、取消、名称不匹配与无法识别的输出均拒绝。每文件上限 60 秒，计时通过 lite-timer；超时终止命令并忽略迟到结果。异步核验返回后再次核对运行和条目状态，防止覆盖期间已结束的运行或人工状态变化。

refine done 现为异步收尾，CLI 等待核验。原有摘要、人工确认、状态、文档变更与 UI 演示门槛保留。新增检查没有修改页面。

## 没有红灯用例时

使用 --no-red-tests --reason 显式声明，原因去除空白后须非空，长度不超过原回执短原因的 200 字口径；声明不能与引用块共存。声明和原因随回执、运行记录保存，check/records 可查看。此类回执记完成但不自动转入计划，明确提示待人工核对。紧凑 check 在体积限制内展示最近声明，完整记录由 records 查看。

调度提示词与打包技能已同步要求：只登记本单新行为的红灯用例，回调具名并逐例引用；护栏用例不登记；skills、commands、hooks 也要验证行为；无红灯须显式声明。

## 测试装配与人工确认

人工在看板确认采用 onRun，无需扩展 litenvi 上游，并先修正红灯样本后开发。ESLint 测试钩子只匹配目标 CLI 与 cwd，通过 lite-fs 读目标文本，调用仓库真实 createConfig 和官方 Linter 返回实际诊断，其他 Node 调用回落。模拟项目 package.json、eslint.config.mjs 原样读取仓库，不调整 lint 规则。警告、工具失败等场景只在外部命令边界注入结果，ATB 的引用解析、核验、状态与记录始终真实执行。

被 Node 原生 Worker 加载的测试源码放在独立真实临时源码目录；业务数据、项目清单和账本仍留在内存卷。临时根按 realpath 统一 macOS /var 与 /private/var 别名，测试结束清理。有效红灯输入实际执行 CLI --help，但刻意期望错误退出码，作为核验器的断言失败输入；绿灯对照期望真实成功退出码。这是核验器的输入，不依赖本单新增帮助参数，不替换业务函数或伪造 Node 测试输出。取消、模块错误、未匹配与超时场景在命令边界提供原始结果，并如实区分与真实运行。

沿用现有 litenvi-node、espree 与 ESLint，不新增依赖或复制库源码。Node 测试入口沿 package.json 的 bin scripts/atb.mjs，经 mock-agent 驱动。

## 验证结果

- 开发前，本单新增 29 例均为断言红灯；修正样本及装配后重新跑红，再实现业务。
- 最终 npm run lint 退出 0，未修改规则、配置或忽略范围。
- node --test 同时执行 bin/tasks/refine-verification-req-20261124-002.test.mjs、ui/tasks/refine-agent.test.mjs、ui/tasks/refine-panel.test.mjs、ui/requirements/req-detail-testcase.test.mjs：54/54 通过，0 取消、0 跳过。其中本单新增 29/29 通过，覆盖真实运行、引用、lint、声明、重试、超时与真实打包技能。
- 另运行 ui/tasks/refine-check-hold-bug-20261104-001.test.mjs：3 通过、3 失败。使用 git archive HEAD 的原始生产源码和同份测试，在独立临时目录复验，仍为相同 3 通过、3 失败（挂起核对提示问题）；这是该 Bug 尚未实现的既有失败，不属于本单回归。未修改它的业务或测试。
- 项目已开启 litenvi，按策略运行 lint 与本单关联用例，没有运行全量测试，也没有测量或宣称覆盖率数字。不同条目并发核验隔离尚无新增专项测试，沿用现有队列约束。

本单代码与测试通过后使用 atb report 自动收口；不手工 commit、不 push、不代替人工确认完成。


## 终端文本模式补测（2026-11-24）

按用户要求新增 SC-30/31，保留原 SC-16 的 JSON 场景，业务源码与既有断言不改。SC-30 不带 --json 提交真实无红灯回执，验证完整的“未自动转入计划，待人工核对”终端提示、最后一行 JSON 回执、独立运行账本和 accepted 状态。SC-31 从真实回执进入两次文本 check，验证同一行显示条目编号、完整声明原因与人工核对提示，并核对两次读取没有修改运行或状态。

本轮 npm run lint 退出 0；node --test --experimental-test-coverage scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs 实际执行 31/31 通过，0 取消、0 跳过。另通过既有 /api/testing/case-coverage 刷新看板报告，同样 31/31 通过，本单新增行覆盖 583/584（99.83%）。refine-store.mjs:1125 已不再列为未覆盖。

atb.mjs:1198 的终端提示已被真实输出断言验证；报告仍标记这一行，原因是同一行的 `|| []` 回退未执行。额外采集原生 NODE_V8_COVERAGE，按源码偏移检查，确认 `|| []` 的执行计数为 0。i_checkRefineBatch 在当前实现中始终返回 declarations 数组（无声明时也是空数组），因此无法通过真实 CLI 触发这个缺字段回退。没有为覆盖该回退而替换业务函数、伪造响应，或修改生产代码追求覆盖率数字。此限制在报告中如实保留。
