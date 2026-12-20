# 测试用例 — REQ-20261216-008 不同技术栈，生成的源文件和测试用例文件也要用对应技术栈来编写。

## 用例统计

- **总数**：登记红灯用例 3 个（SC-01 ～ SC-03，均为本单新行为、当前断言红灯）；另有 1 个**未登记护栏用例**（SC-04，当前已绿，守护「不误标」口径，不占红灯登记）。
- **规格维度与用例对应**：
  - SPEC-01（TypeScript 技术栈识别与技术栈标注）：SC-01、SC-03；
  - SPEC-02（提示词写明对应技术栈的生成约定）：SC-01、SC-02、SC-03；
  - SPEC-03（标注边界）：混合栈并存由 SC-03 覆盖；「未声明 typescript 不误标」为护栏（SC-04，未登记）。
- **实际文件与方法**：`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`
  - `testRefineNextAnnotatesTypeScriptStack`（SC-01）
  - `testLoopPromptStatesTypeScriptConventions`（SC-02）
  - `testMixedStackAnnotationCoexists`（SC-03）
  - `testNonTypeScriptProjectsKeepCurrentPrompt`（SC-04，护栏，未登记）
- **执行命令**（项目根 = 本单工作区）：
  - 用例：`node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`
  - 静态检查：`npm run lint`（等效对本单文件 `npx eslint scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs --max-warnings 0`）
- **当前红绿（分析登记时点，实现前）**：SC-01 ～ SC-03 红（`ERR_ASSERTION`：技术栈标注只有 Node.js（混合栈为 Node.js + Swift）、无 TypeScript 标注与 .ts / .test.ts 生成约定文字）；SC-04 绿；本单文件 lint 0 错误 0 警告。
- **用例影响（新增 / 修改 / 保留）**：全部为**新增**，无既有用例修改或删除。改动入口反查：本单只改 `scripts/lib/litenvi-policy.mjs` 的技术栈识别与提示词装配（`i_litenviInstructions` 输出的「litenvi 引入判定」行与指引文字），经检索调用该入口的既有测试并核对各自世界的清单形态：
  - `scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs`、`refine-existing-refs-bug-20261128-008.test.mjs`、`refine-spec-baseline-req-20261201-001.test.mjs`、`refine-pending-gate-req-20261211-006.test.mjs`、`swift-stack-req-20261215-002.test.mjs`——世界清单复制真实仓 `package.json`（不声明 typescript）或另配 Swift 清单：按 SPEC-03 维持现状，**不受影响**；
  - `scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs`（清单 name=demo、无 litenvi 依赖）、`scripts/tests/bin/agent/skills-runtime-sync-req-20261215-008.test.mjs`、`scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs`、`refine-loop-fix-bug-20261204-001.test.mjs`（世界无 litenvi 清单）——走 v1 分支，本就不装配技术栈指引，**不受影响**。

## 具体用例

### SPEC-01 TypeScript 技术栈识别与技术栈标注

TypeScript 技术栈识别与技术栈标注：v2（litenvi 测试驱动）模式下，项目根 `package.json` 的 dependencies 或 devDependencies 声明 `typescript` 依赖时，ATB 把该项目识别为「Node.js + TypeScript」技术栈：上述两路提示词的「litenvi 引入判定」行技术栈标注为含 TypeScript（现行只标 Node.js，识别后为 Node.js 与 TypeScript 并列、Swift 标注逻辑不变）。

（上段与 README「规格」节 SPEC-01 逐字一致。）

#### 正常流程

##### SC-01 TS 项目分析领取提示标注 TypeScript 并写明生成约定

- 对应规格：SPEC-01（主）、SPEC-02（关联）。
- 前置数据：lite 内存世界中的 v2 项目（`package.json` devDependencies 声明 `typescript`），一条已接受需求条目；真实 atb CLI 经安装快照入口执行。
- 真实入口操作：模拟 Agent 执行 `atb refine next --by refine-1`。
- 明确预期：领取成功；输出的「litenvi 引入判定」行技术栈标注含 TypeScript；输出写明源文件按 TypeScript（.ts）生成；输出写明测试用例文件用 `.test.ts` 命名。
- 独立观测：命令输出原文（stdout + stderr）逐条断言。
- 实际文件/方法：`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` · `testRefineNextAnnotatesTypeScriptStack`
- 当前状态：红灯（实现前无 TypeScript 标注与生成约定）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs",
  "method": "testRefineNextAnnotatesTypeScriptStack"
}
```

### SPEC-02 提示词写明对应技术栈的生成约定

提示词写明对应技术栈的生成约定：识别为 TypeScript 的项目（含混合栈中声明了 typescript 的），上述两路提示词写明生成文件约定——AI 生成的**源文件按 TypeScript 编写（.ts）**，**测试用例文件按 `.test.ts` 命名**；测试形态（node:test、具名回调）与测试目录布局沿用 tech/node.md 既有口径，不因扩展名改变。

（上段与 README「规格」节 SPEC-02 逐字一致。）

#### 正常流程

##### SC-02 TS 项目开发调度提示词写明同一生成约定

- 对应规格：SPEC-02（主）、SPEC-01（关联）。
- 前置数据：同 SC-01 的 v2 TS 项目世界。
- 真实入口操作：模拟 Agent 执行 `atb loop prompt`。
- 明确预期：提示词成功生成；技术栈标注含 TypeScript；写明源文件按 TypeScript（.ts）生成；写明测试用例文件用 `.test.ts` 命名。
- 独立观测：命令输出原文逐条断言。
- 实际文件/方法：`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` · `testLoopPromptStatesTypeScriptConventions`
- 当前状态：红灯（实现前提示词无 TypeScript 标注与生成约定）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs",
  "method": "testLoopPromptStatesTypeScriptConventions"
}
```

### SPEC-03 标注边界

标注边界：仅当项目清单声明 `typescript` 时才追加 TypeScript 标注与生成约定。
- 未声明 `typescript` 的 Node 项目（含混合 Node+Swift）：提示词不出现 TypeScript 字样，技术栈标注与现状完全一致；
- 混合栈（Node + TypeScript + Swift）：技术栈行同时标注 TypeScript 与 Swift，各栈指引并存、互不覆盖；
- v1 模式（未引入 litenvi）：提示词不装配技术栈指引，维持现状（v1 本就不给出 v2 技术栈文件路径）。

（首段与 README「规格」节 SPEC-03 逐字一致，三个子条为 README 该规格项下的子条目原文。）

#### 异常流程

##### SC-03 混合栈项目技术栈标注并存且生成约定并存

- 对应规格：SPEC-03（混合栈并存）、SPEC-01（关联）。
- 前置数据：lite 内存世界中的混合栈项目（`package.json` 声明 `typescript`，`Package.swift` 声明 litenvi-swift；识别按清单文本，不需要真实 Swift 工具链）。
- 真实入口操作：模拟 Agent 执行 `atb refine next --by refine-1`。
- 明确预期：领取成功；技术栈行同时标注 TypeScript 与 Swift；`.test.ts` 生成约定在混合栈不缺位。
- 独立观测：命令输出原文逐条断言。
- 实际文件/方法：`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` · `testMixedStackAnnotationCoexists`
- 当前状态：红灯（实现前技术栈行只有 Node.js + Swift，无 TypeScript）。

```code-ref-js
{
  "path": "scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs",
  "method": "testMixedStackAnnotationCoexists"
}
```

「未声明 typescript 不误标」与「v1 维持现状」两个子条的核对方式：由文件内**未登记护栏用例** `testNonTypeScriptProjectsKeepCurrentPrompt`（SC-04）覆盖「未声明 typescript 的 Node 项目两入口输出无 TypeScript 字样、标注维持 Node.js」；不登记为红灯用例的理由：该口径是现状守护（当前实现已满足、实现后必须保持），不满足「本单新行为红灯」的登记定义。v1 分支本就不装配技术栈指引、本单不改 v1 行为，由既有 v1 世界用例（`loop-next-req-20261201-012.test.mjs`、`skills-runtime-sync-req-20261215-008.test.mjs`、`refine-concurrency-req-20261216-003.test.mjs`）与 SC-04 同型世界共同守护，不另设红灯用例。

## 未覆盖范围

- **看板对 .ts 测试文件的机器链路**（发现、登记、定位展示、单条运行、关联复验、覆盖率）：由 REQ-20261216-009 跟踪，本单用例不覆盖。
- **技术栈接入指导文档**：由 REQ-20261216-002 跟踪，本单不覆盖。
- **`atb loop next`（开发单项领取）与看板页面「▶ AI 分析 / ▶ AI 开发」按钮复制的提示词**：与已测入口（`refine next` / `loop prompt`）共用同一 litenvi 指令装配来源（litenvi-policy 单一判定），本单未单独驱动页面或单项领取入口验证其文字；实现后如装配来源改变须同步补用例。
- **技能文件 tech/node.md 的 TypeScript 段落内容**：如实现选择在技能文件补文字，其内容正确性由开发阶段按文档评审核对，本单红灯用例只锁提示词装配出口的可见行为。
