# 设计 — BUG-20261214-002 dev 已提交的 project-scope-ui-bug-20261212-004 测试文件缺 document 全局声明，干净检出 npm run lint 报 no-undef

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261212-004（编号经 `atb list` 核验真实存在：bug 类型，Agent 已完成待人工确认）
- 引入途径：该单的测试提交 ee88776d（2026-12-13）向 dev 带入 `scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs`，文件在页面回调（`page.waitForFunction` / `page.evaluate`，浏览器内执行）里使用浏览器全局 `document`，但提交时既未在 eslint.config.mjs 登记逐文件 globals，文件内也没有 `/* global */` 声明。

## 根因分析

**项目口径**（REQ-20261213-001 确立，见 eslint.config.mjs 头注释）：执行浏览器回调的测试文件实际用到哪些浏览器全局名字，就在根配置 eslint.config.mjs 为该文件登记逐文件 globals 块（如 `document: 'readonly'`）；测试目录默认全局集（实测该文件生效配置共 143 个全局）包含 `localStorage` 等常用名但不含 `document`，所以缺口只影响 `document`。

**缺口怎么来的**：20261212-004 的 UI 测试文件与 BUG-20261211-002 的 `project-scope-ui-bug-20261211-002.test.mjs` 同构装配（文件头注释写明「装配同构 project-scope-ui-bug-20261211-002.test.mjs」）。姊妹文件在 eslint.config.mjs 里有对应的逐文件 `document: 'readonly'` 登记块（第 80–85 行分组），20261212-004 新文件抄了测试写法、漏抄了配置登记这一步；用 `document` 的 `waitForFunction` 回调（第 115 行）因此被 no-undef（error）拦下。

**为什么没在收尾时被发现**：主仓工作树当时存在一份未提交的同文件本地修复（文件级 `/* global document */`），在带未提交改动的工作区里跑 lint 是通过的，缺口被本地修复掩盖，未随提交进入 dev。发现场景（REQ-20261214-002 收尾验证在干净工作区受阻）恰好是没有这份本地修复的环境。

**全仓范围核查**（步骤四调用链检查，2026-12-14 实测）：`npm run lint` 全仓仅此一条诊断，无其他「用了浏览器全局未声明」的同类缺口；同提交带入的另一测试文件 `scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs` 无浏览器全局缺口。

## 方案

修复 = 给「实际使用的全局名字」补声明。两个等价选项（行为相同：`document` 在该文件放行，no-undef 检查不变弱，README EXPECT-01 / EXPECT-02 都满足）：

- **方案 A（项目主流口径，配置登记）**：在 eslint.config.mjs 追加逐文件 globals 块，把 `scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs` 登记为 `document: 'readonly'`，与既有同型块并列。先例：BUG-20261212-009（第 36–42 行块）、REQ-20261213-001（确立口径并添加守护用例）。修改面：eslint.config.mjs 一处。
- **方案 B（文件级声明）**：在涉事测试文件头部加 `/* global document */` 注释（ESLint 标准内联声明，只作用于本文件）。主仓工作树现有那份未提交本地修复即此方案。修改面：涉事测试文件一处，不动根配置。

**取舍要点**：两者都能让本单红灯用例（对真实文件的真实引擎检查零诊断）转绿。方案 A 与仓库既有登记形态和守护口径一致、集中可查；方案 B 不动根配置，但与在途的他人未提交修复重合——若那份修复后续合入，本单取其一即可，避免重复声明。另注意：那份本地修复的注释写「沿用 BUG-20261212-009 登记口径」，而 BUG-20261212-009 的实际落点是配置登记（eslint.config.mjs 块），并非文件级注释，引用先例时以实际形态为准。最终方案由开发与人工在实现时定夺；无论选哪个，都不得改 lint 规则、忽略项，或以 eslint-disable 换通过。

**开源选型（REQ-20260909-015）**：本单为既有配置/声明缺口修复，不引入任何新依赖，不创建 licenses.md。

## 风险与边界

- 本单只补全局声明，不改测试逻辑、不改业务源码；BUG-20261212-004 两例 UI 用例的实现与转绿不属本单（该单实现未开始、预期红灯，与本单无关）。
- 主仓工作树那份未提交的同文件修复属他人进行中工作：本单实现与其的合并策略（取其一）由人工确认，不覆盖他人工作区改动。
- 验证口径：干净检出 `npm run lint` 通过；本单红灯用例（scripts/tests/config/eslint.config.test.mjs 新增 SC-01）当前红、修复后绿。

## 实施记录（复工轮，2026-12-14）

人工已在本单 hold 声明后于看板作答，本轮按作答实施：

- **方案取舍（q1，取方案 A）**：在根配置 `eslint.config.mjs` 的 `document: 'readonly'` 逐文件 globals 块（姊妹文件 `project-scope-ui-bug-20261211-002.test.mjs` 所在登记块）内追加涉事文件一行，登记形态与该块同构；按作答不加文件级 `/* global */` 注释。同时在文件列表内补一行出处注释（BUG-20261214-002，说明等待回调在页面内执行、实际使用 document），格式沿用 BUG-20261212-009 块的注释写法，不改变登记块结构。
- **主仓未提交修复的口径（q2）**：主仓工作树现存一份他人未提交的同文件本地修复（文件级 `/* global document */` 注释），本单不覆盖、不触碰该改动；若该修复日后由其作者合入 dev，届时应撤下文件级注释以避免与本单配置登记重复声明——该撤下动作不在本单范围，本单不做任何处理，仅在此与报告如实注明。
- **实施与验证结果**：修改仅 `eslint.config.mjs` 一处（追加一行文件登记 + 一行注释）。修复前 SC-01 实测红灯（`no-undef:115 'document' is not defined.`，1 error）；修复后 `node --test scripts/tests/config/eslint.config.test.mjs` 27/27 通过，`npm run lint`（`eslint . --max-warnings 0`）退出码 0、零诊断。未改任何 lint 规则、忽略项或用例，无 eslint-disable 豁免。
- **引入来源归因**：见上文「引入来源（源单）」节——BUG-20261212-004 测试提交 ee88776d 带入的测试文件漏登记 `document` 全局，本单为该缺口的配置侧补登记。
