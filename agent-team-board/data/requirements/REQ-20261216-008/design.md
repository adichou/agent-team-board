# 设计 — REQ-20261216-008 不同技术栈，生成的源文件和测试用例文件也要用对应技术栈来编写。

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

看板按项目清单识别技术栈并装配进 AI 任务提示词，但识别只认 `package.json`（Node.js）与 `Package.swift` /
Xcode 工程（Swift），不区分项目源码语言。TypeScript 项目（`package.json` 声明 `typescript` 依赖）拿到的
提示词只标「Node.js」，没有任何一句话告诉 AI「源文件写 .ts、测试用例文件写 .test.ts」，生成文件语言靠运气。
本单把 TypeScript 纳入技术栈识别，并让两路提示词（`atb refine next` 分析领取、`atb loop prompt` 开发调度）
写明对应的生成约定。

## 方案

（技术选型、接口设计、影响面）

**只改一处装配源 `scripts/lib/litenvi-policy.mjs`**（技术栈识别与提示词装配的唯一判定点），三个改动：

1. **识别（SPEC-01）**：新增私有函数 `f_manifestDeclaresTypeScript(projectRoot)`——读项目根
   `package.json`，`dependencies` 或 `devDependencies` 里声明了 `typescript` 即识别为 TypeScript 栈。
   口径与 litenvi 引入判定一致：清单声明是缺省事实源，不要求 `tsconfig.json` 存在；清单缺失或损坏按
   未声明处理（不抛错）。`f_detectStacks` 在识别出 Node 后追加 `typescript` 栈，顺序固定为
   Node → TypeScript → Swift，混合栈各栈并列、互不覆盖。
2. **标注（SPEC-01 / SPEC-03）**：`i_litenviInstructions` v2 分支的「litenvi 引入判定」行技术栈标注
   改用三栈映射表（`node→Node.js`、`typescript→TypeScript`、`swift→Swift`），未声明 `typescript`
   的项目标注与现状逐字一致（护栏用例 SC-04 锁定「全文不出现 TypeScript 字样」）。
3. **生成约定（SPEC-02）**：识别为 TypeScript 的项目（含混合栈），在指令行后追加一行约定——
   「TypeScript 生成约定：AI 生成的源文件按 TypeScript 编写（.ts 扩展名），测试用例文件用 .test.ts
   命名；测试形态与目录布局沿用 tech/node.md 既有口径，不因扩展名改变。」

**影响面与既有分工**：

- 两路公开入口（`atb refine next` / `atb loop prompt`）及 `atb loop next`、调度器、批量路线共用同一
  装配源（`i_litenviInstructions` / `i_applyLitenviPrompt`），改一处全覆盖，不逐入口改文字。
- `i_litenviRequirementResult`（litenvi 引入/移除代办草稿）行为不变：它只用 `f_detectStacks` 挑
  Node/Swift 两行指引文字，而 TypeScript 栈必然伴随 Node 栈存在，代办草稿文字不受影响。
- **技能文件 tech/node.md 不改**：README 边界约定「提示词文字以 litenvi-policy 装配为准，技能文件与
  提示词不重复展开同一内容」（沿 REQ-20261211-010 分工）；生成约定文字已由提示词装配承载，技能文件
  不再复述，避免两处文字漂移。
- 开源选型：本单为既有提示词装配逻辑的判定扩展，无外部依赖引入，不创建 licenses.md。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 看板对 `.ts` 测试文件的机器链路（发现、登记、定位展示、单条运行、关联复验、覆盖率）不在本单，
  由 REQ-20261216-009 跟踪；本单只保证提示词告知 AI 生成口径。
- 识别按清单文本判定，不校验 `typescript` 版本号，也不检查 tsconfig；「声明即标注」与 SPEC-03 边界一致。

## 实施记录（开发阶段补充）

- 改动文件：`scripts/lib/litenvi-policy.mjs`（唯一源码改动；无新增用例，分析已登记 3 个红灯用例 +
  1 个护栏用例，全部沿用）。
- 验证（v2 口径：lint + 本单关联用例，工作区根执行）：
  - 实现前红灯复核：`node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`
    → 4 例中 SC-01～SC-03 红（`ERR_ASSERTION`：标注与约定缺失）、SC-04 绿，与分析登记红绿一致。
  - 实现后同命令 → 4/4 通过；连同分析确认受影响的 9 个既有用例文件一并运行 → 97/97 通过、0 失败
    （含 v2 非 TS 世界、Swift 栈世界与 v1 无清单世界，SPEC-03 回归均维持现状）。
  - `npm run lint`（`eslint . --max-warnings 0`）→ 退出码 0，0 错误 0 警告。

