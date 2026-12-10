# 设计 — REQ-20261204-003 将测试用例注释规范开放给 ATB 管理的仓库

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

四要素注释格式（场景/输入/预期/单号）目前只写在 ATB 本体专属的 `skills/agent-team-board/atb-test-writing.md` 里，其他接入 ATB 的仓库从常用技能入口找不到通用约定。本单把格式抽成随插件发布的通用参考文档，并从三个入口链接过去；本体专属要求留在原地。

## 方案

（技术选型、接口设计、影响面）

- **新文档**：`skills/litenvi-refine/references/test-comments.md`，标题「测试用例注释通用规范」，与既有通用参考（`test-entry.md`、`plain-language.md`、`node.md`、`swift.md`）并列。内容四块：① 为什么写、写在哪（测试定义上方紧邻的方法级多行注释）；② 四要素（场景/输入/预期/单号）与用例体内「输入：」「预期 N：」的写法；③ node:test 与 Swift Testing 两个完整示例；④ 边界说明——ATB 本体开发另遵循 `atb-test-writing.md`，命名、code-ref、ESLint 要求不复制进通用文档。
- **入口接线（三处，各一条相对链接）**：`skills/agent-team-board/SKILL.md`（主技能，加在 TDD 流程提示附近，用 `../litenvi-refine/references/test-comments.md`）；`skills/litenvi-refine/SKILL.md`（分析技能，与 `references/test-entry.md` 的引用方式一致，用 `references/test-comments.md`）；`skills/agent-team-board/atb-test-writing.md`（本体规范注明四要素通用格式已抽到通用文档，用 `../litenvi-refine/references/test-comments.md`）。
- **打包**：`skills/` 已在 `package.json` `files` 清单内，新文档自动随 npm 包与三宿主插件发布，不改清单、不改业务源码。
- **测试**：新增 `scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs`（6 例），沿用 REQ-20261130-003 的验证方式——经 `scripts/tests/lib/npm-atb-snapshot.mjs` 的模拟 npm pack 生成真实分发包产物，断言包收录、文档内容、双语言示例、三入口链接与包内链接解析、本体规范内容保留。

**开源选型（REQ-20260909-015）**：本单只新增文档与测试，不引入任何开源库，不创建 licenses.md。

## 风险与边界

- 文档内容漂移：用例锁定标题、四要素、单号归属规则与双语言示例的存在性，措辞细节留给开发，不逐字锁全文。
- 链接断裂：包内逐链接解析检查（SC-05）防止新增文档后入口或文档自身断链。
- 本体要求被误搬走：SC-06 以断言锁定 `atb-test-writing.md` 的 ESLint、code-ref、具名回调与单号章节仍存在。
- Swift 示例只描述注释结构（Swift Testing 的 `@Test` 写法），不涉及 litenvi-swift 的环境装配；装配指引仍归 `references/swift.md`，避免两份文档职责重叠。
