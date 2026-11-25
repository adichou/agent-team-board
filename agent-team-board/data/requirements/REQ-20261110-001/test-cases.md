# 测试用例 — REQ-20261110-001 报告执行日期

## 用例统计

本单登记 **4 个真实新行为用例**：保留并修订已有分析用例 3 个，新增 1 个；删除 0 个，无占位、跳过或待办。SPEC-01 对应 SC-01、SC-02、SC-04 共3例，SPEC-02 对应 SC-03 共1例。此处统计为本单分析用例，不是全项目数量，也不是AI开发变更数。

测试文件均为 `scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs`。UI 经 `scripts/atb.mjs serve` 启动真实生产服务并导航回环动态端口首页；helper 链为 lite-board 的 i_openReqBoard/i_boardData/i_item 与 req-selectors 的 i_lane/i_openItem。文件、Git 使用 lite-board 内存世界，外部 `node --test` 命令仅在命令边界提供原始输出；日期通过 lite-timer 的模块Date绑定注入、t_mock与t_advanceMs控制，TZ固定Asia/Shanghai并恢复。没有替换报告生成或留痕业务。

### 本轮用例修订依据（先登记影响，再修改可执行用例）

| 编号与名称 | 文件 / 方法 | 规格与影响 | 修订动作与原因 |
| --- | --- | --- | --- |
| SC-01 本地日期 | coverage-report-date-req-20261110-001.test.mjs / testCoverageReportCarriesLocalExecutionDate | SPEC-01 日期格式、位置、唯一性及非UTC值不变 | 修改：日期断言从 helper 移回用例体，预期和强度保持不变，便于直接登记真实断言 |
| SC-02 失败报告日期 | 同上 / testFailedCoverageReportStillCarriesDate | SPEC-01 失败仍产出报告 | 修改：断言移回用例体，不改失败输入与预期 |
| SC-03 跨日留痕 | 同上 / testSameDaySkipAndCrossDayRecommit | SPEC-02 同日不重复提交，跨日重新提交 | 修改：日期断言移回用例体，生成操作 helper 仅操作和等待，断言均在用例内 |
| SC-04 无覆盖率表 | 同上 / testCoverageReportWithoutTableStillCarriesDate | SPEC-01 异常输出不丢日期 | 新增：覆盖命令无覆盖率表、stderr非空时的日期和错误保留 |


既有回归核查：`req-detail-testcase.test.mjs` 的 SC-CASES-TAB-06 / testCoverageReportGenerationAndCommit 已在前轮分析同步为同日内容一致口径；07/08只断言内容、路径和净新增行统计，01～05不依赖日期。它们不登记为本单新增红灯，本轮不再修改这个共享文件。其当前运行情况记在 design.md，不能把护栏通过数混入本单4例。

运行命令：
- `node --test scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs`
- `node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs`
- `npm run lint`

本轮实测结果与日志入口见 design.md。预期红灯是报告缺执行日期的 ERR_ASSERTION；加载失败、取消、超时不算有效红灯。未覆盖覆盖率命令600秒超时与真实spawn失败，不能宣称完整错误路径覆盖；SC-04只覆盖外部命令已结束但无覆盖率表的输出。

## 具体用例

### SPEC-01 报告显示本地执行日期

#### 正常流程

##### SC-01 覆盖率报告带本地执行日期（UTC 跨日时点取本地值）

输入：有效用例引用、通过的覆盖率命令输出；东八区，虚拟时刻2026-11-24 17:30 UTC，本地为11月25日。操作：条目基本信息点击测试，等待报告页签激活。预期：报告真实落盘，日期为2026-11-25而非UTC的11月24日；独立行只出现一次、位置在覆盖率之后和标准错误之前，页面预览同步呈现。通过文件与页面交叉观察，不以回执自证。

```code-ref-js
{"path":"scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs","method":"testCoverageReportCarriesLocalExecutionDate"}
```

#### 异常流程

##### SC-02 命令失败的报告同样带执行日期

输入：同上日期、退出码1、失败TAP与明确标准错误。操作：仍经页面测试按钮生成报告。预期：报告含且仅含一行本地执行日期，位置和格式同SC-01，并保留标准错误原文；失败不能使日期消失。

```code-ref-js
{"path":"scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs","method":"testFailedCoverageReportStillCarriesDate"}
```

##### SC-04 无覆盖率表的报告仍带本地执行日期

输入：有效引用，初始无报告，命令退出1、TAP零用例且不含覆盖率表、stderr为“覆盖率执行没有产出表格”。操作：页面点击测试。预期：仍生成报告，本地日期2026-11-25出现一次、错误原文保留，页面预览含日期；不把无表格误判为本次没有执行。

```code-ref-js
{"path":"scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs","method":"testCoverageReportWithoutTableStillCarriesDate"}
```

### SPEC-02 同日跳过与跨日重新留痕

#### 正常流程

##### SC-03 同日重复生成跳过留痕与跨日重新留痕

输入：三轮相同原始命令输出，初始本地11月25日17时。操作：页面连续生成三轮，第二轮前推进2小时、第三轮前再推进7小时。预期：第一轮日期11月25日并提交一次；第二轮同日内容逐字相同且提交数仍为1；第三轮为11月26日、内容变化且提交数为2。每轮读取内存文件与独立Git日志核对，不以页面成功提示代替落盘事实。日期只更新当前生成结果，不累积多行。

```code-ref-js
{"path":"scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs","method":"testSameDaySkipAndCrossDayRecommit"}
```
