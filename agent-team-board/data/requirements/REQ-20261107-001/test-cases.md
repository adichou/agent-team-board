# 测试用例 — REQ-20261107-001 条目详情测试用例页签支持 Markdown、方法源码引用与 JS 单用例运行（含运行全部与失败导航）

## 用例统计

本单共 **5** 个具名测试用例，全部位于 [req-detail-testcase.test.mjs](../../../../scripts/tests/requirements/req-detail-testcase.test.mjs)（`scripts/tests/requirements/` 业务，真实页面 + 生产前后端 lite 链）：

| 用例 | 主题 | 数量 |
| ---- | ---- | ---- |
| SC-CASES-TAB-01～03 | Markdown 渲染／code-ref 引用卡片、JS 单用例运行状态机、块级错误隔离与空态 | 3 |
| SC-CASES-TAB-04～05 | 运行全部状态机与逐卡结果归属、失败用例 ↑／↓ 导航与全部通过态（本轮新增） | 2 |

实现状态：5 例均为真实行为用例（node 命令替身按 `--test-name-pattern` 模式回放真实 TAP 形态，运行中中间态经 Promise 闸门稳定断言，不依赖固定时长）；新增界面文案的中英同步由 `scripts/tests/i18n/` 覆盖卡点把关（case-ref.js 在扫描范围内）。服务端 HTTP 合同套件 SC-CASES-API-01～12（`cases/case-source.test.mjs`）2026-11-09 删除，其历史「通过」不再有执行载体，服务端解析矩阵与运行判定边界自此无自动化回归（已确认接受的覆盖缺口，口径见 [design.md](./design.md)「eslint 角色接线」节）。

## 具体用例

### req-detail-testcase.test.mjs（5 例）

#### SC-CASES-TAB-01 测试用例页签 Markdown 与引用卡片渲染

```code-ref-js
{
  "path": "scripts/tests/requirements/req-detail-testcase.test.mjs",
  "method": "testCasesTabRendersMarkdownAndRefCards"
}
```

#### SC-CASES-TAB-02 JS 单用例运行状态机与结果归属

```code-ref-js
{
  "path": "scripts/tests/requirements/req-detail-testcase.test.mjs",
  "method": "testSingleCaseRunStateMachineAndResultOwnership"
}
```

#### SC-CASES-TAB-03 引用块错误隔离与缺文档空态

```code-ref-js
{
  "path": "scripts/tests/requirements/req-detail-testcase.test.mjs",
  "method": "testRefBlockErrorIsolationAndEmptyState"
}
```

#### SC-CASES-TAB-04 运行全部状态机与逐卡结果归属

```code-ref-js
{
  "path": "scripts/tests/requirements/req-detail-testcase.test.mjs",
  "method": "testRunAllStateMachineAndPerCardResults"
}
```

#### SC-CASES-TAB-05 失败用例上下导航与全部通过态

```code-ref-js
{
  "path": "scripts/tests/requirements/req-detail-testcase.test.mjs",
  "method": "testFailedCaseNavigationAndAllPassedState"
}
```
