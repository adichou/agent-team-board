# REQ-20261216-008 不同技术栈，生成的源文件和测试用例文件也要用对应技术栈来编写。

- 状态：已接受（AI 分析中）
- 创建：2026-12-16T03:11:12.480Z

## 背景

ATB 通过「AI 分析」「AI 开发」驱动 AI 在被管理项目里生成源文件与测试用例文件。AI 写什么语言、用什么扩展名，由看板装配的任务提示词决定：

- 看板按项目清单识别技术栈（`scripts/lib/litenvi-policy.mjs`）：有 `package.json` 算 Node.js 栈、有 `Package.swift` 或 Xcode 工程算 Swift 栈，提示词按识别结果给出技术栈标注与技术栈技能文件路径（tech/node.md / tech/swift.md）。
- 技能文件 tech/node.md 只写了「沿用项目的测试框架与目录布局」，没有写明**源文件与测试用例文件的扩展名按项目实际语言**生成。

用户诉求（原始输入）：不同技术栈，生成的源文件和测试用例文件也要用对应技术栈来编写；例如 TypeScript（TS）技术栈的项目就要用 `xxx.test.ts` 作为测试用例文件。

## 痛点

1. **TypeScript 项目被当成纯 JS 项目**：技术栈识别只认 `package.json` 存在与否，不区分项目里的源码是 JavaScript 还是 TypeScript。TS 项目拿到的提示词技术栈标注只有「Node.js」，没有任何一句话告诉 AI「源文件写 .ts、测试用例文件写 .test.ts」。
2. **生成的文件语言可能与项目割裂**：AI 在 TS 项目里可能按 JS 形态生成 `.js` / `.test.mjs` 文件，或各文件语言不一致；即使 AI 凭项目自身约定写对了 `.test.ts`，提示词也没有给出稳定口径，行为靠运气。
3. **多栈并存时没有并存的表述**：混合栈项目（如 Node + Swift）的技术栈标注目前是「Node.js + Swift」并列，新增 TypeScript 识别后需要同样并存，不能互相覆盖。

## 规格

统一约定：下文「提示词」指 ATB 装配进 AI 任务提示的 litenvi 指引文字，经两个公开入口输出——`atb refine next`（AI 分析领取提示）与 `atb loop prompt`（AI 开发主调度提示词，与 `atb loop next` 单项领取共用同一装配来源）。技术栈识别以**项目清单声明为缺省事实源**（与 litenvi 引入判定同一口径），不新增任务设置开关，不要求 tsconfig.json 存在。

### 正常流程

- **SPEC-01 TypeScript 技术栈识别与技术栈标注**：v2（litenvi 测试驱动）模式下，项目根 `package.json` 的 dependencies 或 devDependencies 声明 `typescript` 依赖时，ATB 把该项目识别为「Node.js + TypeScript」技术栈：上述两路提示词的「litenvi 引入判定」行技术栈标注为含 TypeScript（现行只标 Node.js，识别后为 Node.js 与 TypeScript 并列、Swift 标注逻辑不变）。
- **SPEC-02 提示词写明对应技术栈的生成约定**：识别为 TypeScript 的项目（含混合栈中声明了 typescript 的），上述两路提示词写明生成文件约定——AI 生成的**源文件按 TypeScript 编写（.ts）**，**测试用例文件按 `.test.ts` 命名**；测试形态（node:test、具名回调）与测试目录布局沿用 tech/node.md 既有口径，不因扩展名改变。

### 异常流程

- **SPEC-03 标注边界**：仅当项目清单声明 `typescript` 时才追加 TypeScript 标注与生成约定。
  - 未声明 `typescript` 的 Node 项目（含混合 Node+Swift）：提示词不出现 TypeScript 字样，技术栈标注与现状完全一致；
  - 混合栈（Node + TypeScript + Swift）：技术栈行同时标注 TypeScript 与 Swift，各栈指引并存、互不覆盖；
  - v1 模式（未引入 litenvi）：提示词不装配技术栈指引，维持现状（v1 本就不给出 v2 技术栈文件路径）。

### 界面设计

#### 界面展示

本单不涉及界面改动：只改提示词装配文字与技术栈识别，看板无新增控件、无新增页面，不提供 ui-demo.html。

### 验收条件

- [ ] 声明 `typescript` 的 v2 项目：`atb refine next` 输出技术栈行含 TypeScript，且写明「源文件按 TypeScript（.ts）生成」「测试用例文件用 .test.ts 命名」（SPEC-01 / SPEC-02）
- [ ] 同项目 `atb loop prompt` 输出同样含 TypeScript 标注与 .ts / .test.ts 生成约定（SPEC-02）
- [ ] 混合栈项目（声明 typescript + Package.swift 声明 litenvi-swift）：技术栈行同时标注 TypeScript 与 Swift，生成约定并存（SPEC-01 / SPEC-03）
- [ ] 未声明 `typescript` 的 v2 项目：两路输出不含 TypeScript 字样，技术栈标注维持 Node.js（SPEC-03）
- [ ] 纯 JS 与 Swift 项目提示词文字与实现前完全一致（回归，SPEC-03）

## 边界与分工

- **本单只改「生成侧约定」**：技术栈识别与提示词装配（litenvi-policy 一处判定、两个入口共用）。
- **看板对 .ts 测试的机器链路不在本单**：发现、登记、定位展示、单条运行、关联复验、覆盖率等对 TypeScript 测试文件的支持由 [REQ-20261216-009](../REQ-20261216-009/README.md)（同看板条目）跟踪；本单不实现 .ts 的解析与运行。
- **技术栈接入指导文档不在本单**：如何接入一门新语言的分层与清单由 [REQ-20261216-002](../REQ-20261216-002/README.md)（同看板条目）跟踪。
- 实现时如需在技能文件 tech/node.md 补 TypeScript 生成约定段落，属本单范围（技能运行时文件随源码分发）；提示词文字以 litenvi-policy 装配为准，技能文件与提示词不重复展开同一内容（沿 REQ-20261211-010 的既有分工）。
