# 测试用例 — REQ-20261107-001 条目详情测试用例页签支持 Markdown、方法源码引用与 JS 单用例运行（含运行全部、失败导航与覆盖率报告）

## 用例统计

本单共 **7** 个具名测试用例，全部位于 [req-detail-testcase.test.mjs](../../../../scripts/tests/ui/requirements/req-detail-testcase.test.mjs)（`scripts/tests/ui/requirements/` 业务，真实页面 + 生产前后端 lite 链）：

| 用例 | 主题 | 数量 |
| ---- | ---- | ---- |
| SC-CASES-TAB-01～03 | Markdown 渲染／code-ref 引用卡片、JS 单用例运行状态机、块级错误隔离与空态 | 3 |
| SC-CASES-TAB-04～05 | 运行全部状态机与逐卡结果归属、失败用例 ↑／↓ 导航与全部通过态 | 2 |
| SC-CASES-TAB-06 | 测试覆盖率页签生成报告：按 test-cases.md 引用去重整体运行（带依赖与测试门面排除旗标，覆盖率表不含门面与项目外路径条目）、报告仅「运行输出」（覆盖率表）与「标准错误输出」两节、未覆盖行限定本单变更代码（条目提交新增的未覆盖行保留、基线纳入的非本单未覆盖行过滤）、Markdown 报告落条目目录并留痕提交、页签按 Markdown 预览渲染、留痕提交触发的抽屉重建自动重装载且恢复滚动位置（不页面跳动）、重复生成内容相同按无差异跳过提交 | 1 |
| SC-CASES-TAB-07 | 覆盖率报告保留命令输出中的规则模块路径与行、分支、函数指标；不验证 Node 或 ESLint 本体 | 1 |

实现状态：7 例均通过真实页面与 ATB 前后端验证行为，无红灯占位。外部 `node --test` 命令通过 `t_onRun` 提供 TAP、标准错误、退出码和覆盖率表；源码引用示例从 `scripts/tests/lib/fixtures/` 播种到内存卷，服务端真实解析。运行中状态由显式 Promise 闸门控制。命令参数、结果判定、报告过滤、保存、Git 留痕及页面反馈仍由 ATB 真实执行；Node 实际执行和原生覆盖率能力由 litenvi-node 命令测试验证。

用例影响依据：用户于 2026-11-17 确认按外部命令输出划分测试边界。TAB-01～05 保留交互与结果归属断言，TAB-06 保留变更行过滤、保存与留痕断言，TAB-07 改为验证命令结果中的模块路径与指标保存展示，移除真实临时源码目录及依赖软链接。

## 具体用例

### req-detail-testcase.test.mjs（7 例）

#### SC-CASES-TAB-01 测试用例页签 Markdown 与引用卡片渲染

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/req-detail-testcase.test.mjs",
  "method": "testCasesTabRendersMarkdownAndRefCards"
}
```

#### SC-CASES-TAB-02 JS 单用例运行状态机与结果归属

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/req-detail-testcase.test.mjs",
  "method": "testSingleCaseRunStateMachineAndResultOwnership"
}
```

#### SC-CASES-TAB-03 引用块错误隔离与缺文档空态

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/req-detail-testcase.test.mjs",
  "method": "testRefBlockErrorIsolationAndEmptyState"
}
```

#### SC-CASES-TAB-04 运行全部状态机与逐卡结果归属

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/req-detail-testcase.test.mjs",
  "method": "testRunAllStateMachineAndPerCardResults"
}
```

#### SC-CASES-TAB-05 失败用例上下导航与全部通过态

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/req-detail-testcase.test.mjs",
  "method": "testFailedCaseNavigationAndAllPassedState"
}
```

#### SC-CASES-TAB-06 覆盖率页签生成报告落盘留痕与重复生成覆盖

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/req-detail-testcase.test.mjs",
  "method": "testCoverageReportGenerationAndCommit"
}
```

#### SC-CASES-TAB-07 覆盖率报告保留命令输出中的规则模块路径

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/req-detail-testcase.test.mjs",
  "method": "testCoverageReportPreservesRuleModulePaths"
}
```
