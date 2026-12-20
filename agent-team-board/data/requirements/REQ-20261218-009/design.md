# 设计 — REQ-20261218-009 废弃 MEIT（模拟环境）开关与技术栈白名单

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

MEIT（模拟环境）开关是 REQ-20261007-001 引入的项目级设置，含技术栈白名单（`MEIT_STACKS` 仅 `node-js`）、Mock 库选择核验（`development-testing.mjs` + `/api/development-testing/validate`）与提示词行。REQ-20261218-002 技术栈自动识别落地后，人工选栈失去意义，经确认整体废弃。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为功能废弃，无新增依赖，不引入开源库，不创建 licenses.md。

删除按消费链路逐段收口，不保留兼容壳（与 `/api/eslint/settings` 随 REQ-20261031-001 整体移除的先例一致）：

1. **设置数据层** `scripts/lib/task-settings.mjs`：删 `MEIT_STACKS`、`MOCK_LIBRARY_SOURCES`、`MOCK_LIBRARY_FIELD_MAX`；`f_defaultDevelopmentTesting` 收敛为 `{ subcutaneousTdd: { enabled: false } }`；`f_normalizeDevelopmentTesting` 只读皮下 TDD（`meit` 字段静默忽略，落实 SPEC-05）；`f_applyDevelopmentTestingPatch` 删 `meit` 分支与「MEIT 开启必须提供库地址与版本」整体拒绝（请求带 `meit` 时忽略，落实 SPEC-06）。
2. **服务端路由** `scripts/lib/testing-routes.mjs`：删 `/api/development-testing/validate` 分支与 `f_validateMeitEnable`；`/api/tasks/quality` 删 MEIT 开启核验与库核验回填，保存后同步规范文档的行为不变。旧路径请求由未匹配分支返回标准 404（SPEC-07）。
3. **校验模块** `scripts/lib/development-testing.mjs`：整文件删除（唯一消费方是上述路由；页面测试另有对 `browser-timer-resource.mjs` 导入图的引用，随用例核对）。
4. **提示词生成** `scripts/lib/testing-policy.mjs`：`f_buildTestingPolicyDoc` 删「模拟环境（MEIT）」行与开启时的库说明子行；`f_buildAgentsManagedBlock` 删对应行；规范版本派生（`f_policyVersion`）不再含 `meit`——含 `meit` 的旧设置读取归一后即不含，保存后版本自然漂移、托管文档随下次保存更新（SPEC-08，不做即时迁移）。
5. **前端动作层** `scripts/web/actions/settings.mjs`：删 `developmentTesting` 模型（`meit` 字段、`adoptDevelopmentTesting`、`developmentTestingPatchOf` 的 `meit` 拼装）、`validateMockEnvironmentSelection`、`saveDevelopmentTestingPolicy` 的 `meit` 部分；`renderSettingsView` 删 MEIT 并行加载。皮下 TDD 保留其原有动作与保存通道。`app.js` / `index.html` / `i18n.js` 现状无 MEIT 界面与词条，无需改动、不得新增（SPEC-04）。
6. **增栈指南** `skills/references/stack-support.md`：删 `MEIT_STACKS` 白名单句，技术栈识别口径改指自动识别（REQ-20261218-002）。

**影响面（既有用例反查）**：`scripts/tests` 内引用 MEIT 的只有两个文件——`ui/setting/settings.test.mjs`（SC-SETTING-01 种子含 `meit`，断言不含 `meit`，归一后仍通过，见 test-cases.md 影响说明）与 `bin/commands/stack-support-doc-req-20261216-002.test.mjs`（断言指南引用且 `task-settings.mjs` 定义 `MEIT_STACKS`，须随本单修订删除该符号核对）。`/api/tasks/quality`、`i_syncTestingPolicy`、`i_validateDevelopmentTestingSelection` 当前无其他测试引用。

## 风险与边界

- 规范版本派生变化会让已保存项目的托管文档在下次保存时判「replace」整文替换——这是既有同步机制，不是迁移缺口。
- `subcutaneousTdd` 提示词行与皮下 TDD 保存通道保持逐字不变；保存设置的其他分区（testing / litenvi / concurrency 等）不受影响。
- 删除动作层模型时不得顺手改动设置页其余分区的加载与保存接线（`branchCoverage` 模型本单不动）。
