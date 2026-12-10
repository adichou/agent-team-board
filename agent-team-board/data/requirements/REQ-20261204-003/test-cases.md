# 测试用例 — REQ-20261204-003 将测试用例注释规范开放给 ATB 管理的仓库

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

**总数：6 例，全部是本单新登记的真实行为用例，当前均为红灯（通用文档与入口链接尚未实现，2026-12-07 第一轮分析）。** 没有占位用例；红灯都是 `ERR_ASSERTION` 有效断言失败（断言分发包缺少 `skills/litenvi-refine/references/test-comments.md` 或入口缺链接），没有加载错误、跳过或待办。

测试文件只有一个：`scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs`。本单的「真实入口」是插件分发产物：用例经 `scripts/tests/lib/npm-atb-snapshot.mjs` 的模拟 npm pack 生成真实包快照（`npm pack` 是 bin 分区认可的真实入口），再对包内文件清单与文档正文断言；文档内容本身就是本单的交付物，因此内容断言是行为断言而非源码检查。

| 规格编号 | 对应用例 | 数量 | 文件/方法 |
| --- | --- | --- | --- |
| SPEC-01 通用文档随包发布且真源唯一 | SC-01（主）、SC-02 | 2 | 同文件 · `testGenericDocShippedOnce` / `testGenericDocCoversCommentFormat` |
| SPEC-02 双语言示例与本体边界 | SC-03 | 1 | 同文件 · `testGenericDocHasBothLanguageExamples` |
| SPEC-03 三入口同一文档且链接可解析 | SC-04（主）、SC-05 | 2 | 同文件 · `testEntriesLinkSameGenericDoc` / `testGenericDocLinksResolveInPackage` |
| SPEC-04 本体专属要求保留 | SC-06 | 1 | 同文件 · `testAtbSpecKeepsOwnRequirements` |

跨规格覆盖：SC-01 同时覆盖异常流程「出现重复真源」（包内含通用规范标题的文件只有真源这一份）；SC-05 同时覆盖异常流程「入口缺失或断链」「通用文档自身链接断开」（四份文档逐链接解析）；SC-06 同时覆盖异常流程「本体要求被抽取带走」。统计只计一次，不重复编号。

**实际运行命令**（在条目工作区根目录执行）：

```bash
node --test scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs
npx eslint scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs
```

**当前红绿结果（第一轮分析，2026-12-07）**：6 例全部 `ERR_ASSERTION` 红灯；`npx eslint` 对该文件 0 错误 0 警告，全仓 `npm run lint` 通过。红灯原因：`skills/litenvi-refine/references/test-comments.md` 尚不存在（SC-01～SC-06 的首个失败断言）、三份入口文档还没有指向它的链接（开发完成后由 SC-04、SC-06 的链接断言继续把关）。

**测试入口与装配**（按项目 `atb/no-undeclared-entry-in-test` 规则）：

- 文件分区 `bin/commands/`：与 REQ-20261126-001、REQ-20261130-003 的包产物用例同区，入口是子进程执行的 `npm pack --json`，经 `litenvi-node` 的 `lite-child_process` / `lite-process` / `lite-fs` 门面装配，产物只落内存卷。
- 调用的 helper 链：`scripts/tests/lib/mock-agent.mjs`（`i_resetHookWorld`、`i_MOCK_PROJECT_ROOT`）、`scripts/tests/lib/npm-atb-snapshot.mjs`（`i_packAtbSnapshot`）。
- 环境边界：真实仓库文件只读进入包快照，断言全部针对包内内容；每例在 `t.after` 卸载全部门面，用例间不串场。
- 措辞留白：内容断言只锁标题、四要素、单号归属规则、双语言示例的存在性与入口链接的落点，不逐字锁全文，给开发留措辞空间。

**用例影响与核查**：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 本单 SC-01～SC-06（新增） | `scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs` 六个具名方法 | 本单为新行为，无既有用例受影响 | 新增包收录、内容、链接与保留断言 | 新增。核查范围是 scripts/tests/ 全部既有测试：本单只新增文档与一个测试文件，不改业务源码与既有断言；REQ-20261130-003 的 SC-01～SC-05 继续覆盖 `atb-test-writing.md` 本体位置与链接，与本单的通用文档断言互补，无冲突 | `node --test scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs` |

**未覆盖范围**：

- 文档正文的行文质量（是否通俗、示例是否真正可照抄运行）：由评审核对，不以字符串断言代替语义验证（对齐 atb-test-writing.md「测试与静态检查的职责边界」）。
- Swift 示例能否在真实 SwiftPM 项目编译：本仓无 Swift 工具链入口，示例只断言 `@Test` + `func` 结构存在；可运行性归 litenvi-swift 消费项目验证。
- 其他仓库「按各自语言和配置选择自动检查方式」：属使用方仓库的自主选择，ATB 侧不强制、不设用例。

## 具体用例

### SPEC-01 通用注释规范文档随插件发布且真源唯一。

新建一份通用参考文档《测试用例注释通用规范》，路径固定为 `skills/litenvi-refine/references/test-comments.md`（与 `test-entry.md`、`plain-language.md` 并列；本轮分析给定，开发与用例都按此路径执行）。文档正文先讲清「为什么写、写在哪、写什么」：测试定义上方紧邻的方法级多行注释标注「场景：」「输入：」「预期：」「单号：」四要素；用例体内以所用语言的行注释标注「输入：」和「预期 1：」「预期 2：」等逐项预期。单号规则：有归属条目时填写实际 REQ- 或 BUG- 编号；无归属条目时单号可省略，其余三要素仍须标注。分发包内含《测试用例注释通用规范》标题正文的文件只有这一份。

对应用例：SC-01（主，收录与真源唯一，含异常流程「出现重复真源」）、SC-02（正文要点与单号归属规则）。

#### 正常流程

##### SC-01 分发包收录通用注释规范文档且真源唯一

- 对应规格：SPEC-01（含异常流程「出现重复真源」）。
- 前置数据：真实仓库文件与 `package.json` 发布清单（`skills/` 在 files 内）。
- 入口操作：模拟 `npm pack --json` 生成包快照，读包文件清单与 `test-comments.md` 正文。
- 预期：包内存在 `skills/litenvi-refine/references/test-comments.md`；正文含标题「# 测试用例注释通用规范」；包内含该标题正文的 `.md` 文件恰好列出这一个路径。
- 观测位置：包快照的文件清单与包内文件内容（只读，不落真实盘）。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs",
  "method": "testGenericDocShippedOnce"
}
```

##### SC-02 通用规范覆盖四要素、用例体内标注与单号归属规则

- 对应规格：SPEC-01。
- 前置数据：包内已有 `test-comments.md`（先断言存在再读正文）。
- 入口操作：读取包内通用规范正文并做内容断言。
- 预期：正文包含「场景：」「输入：」「预期：」「单号：」四要素与「预期 1：」式逐项预期标注的说明；写明有归属条目填实际 REQ-/BUG- 单号、无归属可省略。
- 观测位置：包内 `test-comments.md` 正文。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs",
  "method": "testGenericDocCoversCommentFormat"
}
```

### SPEC-02 提供 node:test 与 Swift @Test 双语言示例，并写明与本体规范的边界。

文档给出两个可直接照抄的完整示例：node:test 版（`import { test } from 'node:test'`、具名回调、四要素注释、用例体内输入与逐项预期标注）和 Swift Testing 版（`import Testing`、`@Test` 函数、同样的注释结构，用 Swift 行注释标注）。示例只依赖语言自身与对应测试框架，不依赖 ATB 本体的装配工具或 ESLint 插件。通用文档注明：ATB 本体自身开发另遵循《ATB 测试用例编写规范》（`atb-test-writing.md`），本体专属的测试命名、code-ref 与 ESLint 要求不在通用文档中复制。

对应用例：SC-03（主）。

#### 正常流程

##### SC-03 通用规范提供 node:test 与 Swift @Test 双语言示例

- 对应规格：SPEC-02。
- 前置数据：包内已有 `test-comments.md`。
- 入口操作：读取包内通用规范正文并做内容断言。
- 预期：正文含 `node:test` 与 `test('…')` 注册写法、`@Test` 与 `func` 函数定义，并出现 `atb-test-writing` 的边界说明。
- 观测位置：包内 `test-comments.md` 正文。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs",
  "method": "testGenericDocHasBothLanguageExamples"
}
```

### SPEC-03 三个入口链接同一份通用文档。

以下三份文档各自含有指向通用文档的站内相对链接，且在分发包内解析到同一个文件：`skills/agent-team-board/SKILL.md`（主技能）、`skills/litenvi-refine/SKILL.md`（分析技能）、`skills/agent-team-board/atb-test-writing.md`（本体测试规范）。三份入口文档与通用文档自身的全部站内相对链接在分发包内都指向存在的文件，不因新增文档产生断链。

对应用例：SC-04（主，三入口同落点）、SC-05（含异常流程「入口缺失或断链」「通用文档自身链接断开」的逐链接解析）。

#### 正常流程

##### SC-04 三个入口文档链接到同一份通用规范

- 对应规格：SPEC-03。
- 前置数据：包内已有 `test-comments.md` 且正文标题正确。
- 入口操作：读取三份入口文档，提取站内相对链接并按各自目录解析成包内路径。
- 预期：三份入口文档的链接目标列表都包含 `skills/litenvi-refine/references/test-comments.md`。
- 观测位置：包内三份入口文档的正文与解析后的链接目标。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs",
  "method": "testEntriesLinkSameGenericDoc"
}
```

##### SC-05 四份文档的站内链接在分发包内全部有效

- 对应规格：SPEC-03（含异常流程「入口缺失或断链」「通用文档自身链接断开」）。
- 前置数据：包内已有四份文档。
- 入口操作：对四份文档逐条提取站内相对链接，解析后核对包文件清单。
- 预期：每份文档至少含一条站内链接，且每条链接解析后都对应包内存在的文件，无断链。
- 观测位置：包快照文件清单、四份文档正文。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs",
  "method": "testGenericDocLinksResolveInPackage"
}
```

### SPEC-04 抽取不削弱 ATB 本体要求。

`atb-test-writing.md` 继续保留本体专属内容：具名回调的测试命名要求、`code-ref-<language>` 引用语法、ESLint 要求（`no-missing-test-comment`、`no-invalid-test-assertions` 等）与本体用例单号要求。ATB 本体 `scripts/tests/` 的用例注释仍按本体规范执行，单号必填；不因通用文档「无归属可省略」而放宽。

对应用例：SC-06（主，同时覆盖异常流程「本体要求被抽取带走」）。

#### 正常流程

##### SC-06 本体测试规范保留专属要求并新增通用规范入口

- 对应规格：SPEC-04。
- 前置数据：包内已有 `atb-test-writing.md` 与 `test-comments.md`。
- 入口操作：读取包内本体规范正文做保留断言，并解析其站内相对链接。
- 预期：正文仍含 `no-missing-test-comment`、`no-invalid-test-assertions`、`code-ref-<language>`/`code-ref-js`、具名回调与单号要求；链接目标列表包含通用规范 `test-comments.md`。
- 观测位置：包内 `atb-test-writing.md` 正文与解析后的链接目标。

```code-ref-js
{
  "path": "scripts/tests/bin/commands/test-comments-skill-req-20261204-003.test.mjs",
  "method": "testAtbSpecKeepsOwnRequirements"
}
```
