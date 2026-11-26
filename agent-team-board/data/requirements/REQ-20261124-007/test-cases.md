# 测试用例 — REQ-20261124-007

## 用例统计

本轮登记 4 条行为用例，无占位。全部位于 `scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs`。

| 规格 | 条数 | 用例和回调 |
| --- | --- | --- |
| SPEC-01、SPEC-02 已完成分析结果与最近一轮 | 2 | SC-01 `testLatestCompletedAnalysis`、SC-02 `testRejectedAnalysisKeepsCompletedResult` |
| SPEC-03 无执行与无记录 | 2 | SC-03 `testDeclaredNoExecution`、SC-04 `testLegacyAnalysisHasNoRecordedResult` |

入口分区为 `ui/`。用例经 `i_openReqBoard → i_openBoard` 运行 `scripts/atb.mjs serve`，首跳 `http://127.0.0.1:{动态端口}/?project=...`，点击「需求」列表行打开详情。上报经 `i_createMockAgent → scripts/atb.mjs refine`，ATB 真实处理回执与记录。litenvi-node 0.1.0 复用仓库的本地依赖；使用内存文件、回环服务和真实浏览器。外部 ESLint 及 Node 测试运行器返回报告作为环境输入，计数、验收、留档和显示由生产程序处理；核验命令的参数和调用次数可独立核对。

复核 `requirements-detail.test.mjs` 的 `test_SC_REQ_DETAIL_01_详情打开高亮与关闭`、`test_SC_REQ_DETAIL_03_缺失文档与固定测试页签空态`、`refine-agent.test.mjs` 的 `test_领取后未修改拒绝完成_Agent_补全后收口`，以及 `refine-verification-req-20261124-002.test.mjs` 的 `testValidRedExecutes`、`testNoRedDeclaration`。原用例验证的打开/关闭、页签、回执门槛和转计划行为均继续适用，新增只读字段不改变其输入或预期，无需修改既有用例。

验证命令为 `npm run lint` 和 `node --test scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs`。实际 lint 通过（零错误、零警告）；4 条新用例均在「基本信息缺少执行情况字段」断言处按预期失败，退出码为 1。上段 5 条既有用例按名称筛选重跑通过。请求等待和取消边界另由既有详情与完善核验用例覆盖，本单用实际取消结果验证不会覆盖上次完成记录。浏览器的网络迟到顺序沿用现有详情路由，由详情层继续处理。

## 具体用例

### SPEC-01 与 SPEC-02 已完成结果和最近一轮

#### SC-01 最近一次成功上报覆盖旧摘要且重读不重跑

输入为一条已接受需求，两轮分别登记 1 条和 2 条红灯，上一轮结果生成后通过看板重新接受。两次真实 Agent 上报完成后，打开基本信息并刷新。摘要应显示 2 条已执行、2 条预期红灯和第二次上报时间，外部进程只执行两次；读出的状态和账本都不因打开详情而改变。

```code-ref-js
{"path":"scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs","method":"testLatestCompletedAnalysis"}
```

#### SC-02 未完成核验保留上轮结果

同一需求的第一轮以 1 条红灯成功上报，第二轮登记 2 条但外部执行被取消，随后记录失败回执。基本信息应保留上轮的 1 条已执行和 1 条预期红灯。独立核对第二轮失败记录以及外部命令确实启动过。

```code-ref-js
{"path":"scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs","method":"testRejectedAnalysisKeepsCompletedResult"}
```

### SPEC-03 未执行与无记录

#### SC-03 无红灯声明显示未执行及原因

已接受需求没有用例引用，Agent 显式声明没有红灯并完成上报，理由为「只核对已有装配，无需新增红灯」。基本信息应显示「未执行」和这条原因。命令账本无测试子进程，运行账本保留原声明，状态仍为已接受。

```code-ref-js
{"path":"scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs","method":"testDeclaredNoExecution"}
```

#### SC-04 无历史执行证据时展示空态

使用未启用测试核验的项目，条目文档有一个用例引用，真实 Agent 完成上报且该轮没有执行测试。基本信息显示「暂无分析用例执行记录」，不根据文档推算一条执行结果。读取前后的运行账本内容一致。

```code-ref-js
{"path":"scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs","method":"testLegacyAnalysisHasNoRecordedResult"}
```
