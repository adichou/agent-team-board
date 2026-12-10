# REQ-20261204-003 将测试用例注释规范开放给 ATB 管理的仓库

- 状态：submitted（待人工接受）
- 创建：2026-12-04T02:51:25.083Z

## 背景

ATB 有一套固定的测试用例注释写法：每个测试定义上方紧邻的方法级多行注释标注「场景 / 输入 / 预期 / 单号」四要素，用例体内再用行注释标出本次输入和逐条预期。这套写法目前只写在 ATB 本体专属的《ATB 测试用例编写规范》（`skills/agent-team-board/atb-test-writing.md`）里，和 litenvi 假世界装配、ESLint 规则、code-ref 引用语法等本体专属内容混在同一份文档中。

ATB 除了开发自身，还用来管理其他项目（Node、Swift 等各类仓库）。那些项目里的 Agent 走 `litenvi-refine` / `litenvi-dev` 技能工作，常用的入口是通用技能文档与 `skills/litenvi-refine/references/` 下的通用参考（`test-entry.md`、`node.md`、`swift.md`），而不是 ATB 本体的规范。

## 痛点

- 其他仓库的 Agent 与人从常用技能入口找不到通用的注释约定：四要素格式埋在 ATB 本体专属规范里，其他仓库按技能路径找不到，也不敢直接引用一份写明「ATB 自身专属」的文档。
- 各仓库各自描述一遍注释格式，容易重复维护、口径漂移；同一个团队在不同语言的项目里对「场景 / 输入 / 预期 / 单号」的写法不一致。
- 本体规范里的 Node 专属要求（npm 分区、ESLint 规则名、code-ref）容易被误套到 Swift 等其他语言的测试上。

## 规格

先列正常流程（文档发布、内容、入口链接、本体边界），再列异常流程（怎样算不满足）。涉及的产品事实已核实：`skills/` 已在 `package.json` 的 `files` 清单内，新增技能目录下的文档会随 npm 包与插件发布，无需改清单；分发包产物用模拟 `npm pack` 验证。

### 正常流程

- **SPEC-01 通用注释规范文档随插件发布且真源唯一。** 新建一份通用参考文档《测试用例注释通用规范》，路径固定为 `skills/litenvi-refine/references/test-comments.md`（与 `test-entry.md`、`plain-language.md` 并列；本轮分析给定，开发与用例都按此路径执行）。文档正文先讲清「为什么写、写在哪、写什么」：测试定义上方紧邻的方法级多行注释标注「场景：」「输入：」「预期：」「单号：」四要素；用例体内以所用语言的行注释标注「输入：」和「预期 1：」「预期 2：」等逐项预期。单号规则：有归属条目时填写实际 REQ- 或 BUG- 编号；无归属条目时单号可省略，其余三要素仍须标注。分发包内含《测试用例注释通用规范》标题正文的文件只有这一份。
- **SPEC-02 提供 node:test 与 Swift @Test 双语言示例，并写明与本体规范的边界。** 文档给出两个可直接照抄的完整示例：node:test 版（`import { test } from 'node:test'`、具名回调、四要素注释、用例体内输入与逐项预期标注）和 Swift Testing 版（`import Testing`、`@Test` 函数、同样的注释结构，用 Swift 行注释标注）。示例只依赖语言自身与对应测试框架，不依赖 ATB 本体的装配工具或 ESLint 插件。通用文档注明：ATB 本体自身开发另遵循《ATB 测试用例编写规范》（`atb-test-writing.md`），本体专属的测试命名、code-ref 与 ESLint 要求不在通用文档中复制。
- **SPEC-03 三个入口链接同一份通用文档。** 以下三份文档各自含有指向通用文档的站内相对链接，且在分发包内解析到同一个文件：`skills/agent-team-board/SKILL.md`（主技能）、`skills/litenvi-refine/SKILL.md`（分析技能）、`skills/agent-team-board/atb-test-writing.md`（本体测试规范）。三份入口文档与通用文档自身的全部站内相对链接在分发包内都指向存在的文件，不因新增文档产生断链。
- **SPEC-04 抽取不削弱 ATB 本体要求。** `atb-test-writing.md` 继续保留本体专属内容：具名回调的测试命名要求、`code-ref-<language>` 引用语法、ESLint 要求（`no-missing-test-comment`、`no-invalid-test-assertions` 等）与本体用例单号要求。ATB 本体 `scripts/tests/` 的用例注释仍按本体规范执行，单号必填；不因通用文档「无归属可省略」而放宽。

### 异常流程

- 出现重复真源：分发包内任何其他文件出现《测试用例注释通用规范》标题正文，视为不满足 SPEC-01（验证见 SC-01 的唯一性断言）。
- 入口缺失或断链：任一入口文档没有指向通用文档的站内链接、或四份文档任一站内链接在包内解析不到文件，视为不满足 SPEC-03（验证见 SC-04、SC-05）。
- 本体要求被抽取带走：`atb-test-writing.md` 丢失上述本体专属章节或单号要求，视为不满足 SPEC-04（验证见 SC-06 的保留断言）。
- 通用文档自身链接断开（如引用 `plain-language.md` 拼写错误）：视为不满足 SPEC-03（验证见 SC-05 对四份文档的逐链接检查）。

### 界面展示

不涉及界面改动：本单只新增技能参考文档并在既有文档间加链接，不改看板页面、控件与交互，无需 `ui-demo.html` 可交互演示。

### 验收条件

- 分发包收录（对应 SPEC-01）：模拟 `npm pack` 生成的分发包包含 `skills/litenvi-refine/references/test-comments.md`，标题为「测试用例注释通用规范」，且包内含该标题正文的文件仅此一份。
- 正文要点齐全（对应 SPEC-01）：覆盖四要素标注（「场景：」「输入：」「预期：」「单号：」）、用例体内「输入：」与「预期 1：」式逐项预期标注，并写明单号「有归属填实际 REQ-/BUG- 编号，无归属可省略」。
- 双语言示例在列（对应 SPEC-02）：文档同时包含 node:test（`test('…', …)` 注册）与 Swift `@Test`（`@Test` + `func`）示例，并注明本体开发另遵循 `atb-test-writing.md`。
- 三入口同落点且无断链（对应 SPEC-03）：主技能 `SKILL.md`、`litenvi-refine SKILL.md`、`atb-test-writing.md` 的站内链接均落到包内 `test-comments.md`；四份文档的全部站内链接在包内可解析。
- 本体要求原样保留（对应 SPEC-04）：`atb-test-writing.md` 仍包含 `no-missing-test-comment`、`no-invalid-test-assertions`、code-ref 引用语法、具名回调命名与单号要求的说明，并有指向通用文档的入口链接。
- 不涉及页面界面，无需 ui-demo.html。
