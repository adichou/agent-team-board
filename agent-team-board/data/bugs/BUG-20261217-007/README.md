# BUG-20261217-007 全量测试红灯：未声明 typescript 的项目的分析提示出现 TypeScript 字样

- 状态：accepted（AI 分析完善中）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261216-009（给本仓 package.json 的 dependencies 加了 typescript 依赖；REQ-20261216-008 留下的护栏用例把本仓清单当种子项目清单照抄，且只在开关为真时追加、从不剥除，「未声明」场景从此种出「已声明」项目）
- 创建：2026-12-16T22:41:30.462Z

## 现象

全量测试里，护栏用例 SC-04「未声明typescript的项目维持现状不误标」失败，报错「未声明 typescript 项目的分析提示不应出现 TypeScript 字样」：一个按用例意图没有声明 typescript 的 v2 项目，领取 AI 分析（atb refine next）的提示词里却出现「技术栈：Node.js + TypeScript」和「TypeScript 生成约定」两段内容，开发调度提示词（atb loop prompt）同样如此。结果是没有用 TypeScript 的项目也被提示按 TypeScript 形态写源文件与用例，误导后续 AI 分析与开发。

核对结论（完善阶段补充，更正原登记）：提示词装配逻辑（`scripts/lib/litenvi-policy.mjs`）没有错——它只在项目清单声明了 typescript 时才标注。错在用例的种子装配：护栏用例的夹具照抄本仓 package.json 当种子项目清单，而本仓自 REQ-20261216-009 起自带 typescript 依赖，夹具没有把「未声明」场景的构造收归开关本身，于是场景被基础清单的演变悄悄翻转。这是测试夹具缺陷，不是产品行为回归。原登记把复现文件写成 help-no-item-ids-req-20261207-005.test.mjs，经核对该文件同轮的失败是另一件事（用法行数 113≠111），与本单无关，本节已更正。

证据：`agent-team-board/runtime/dispatch/fulltest-2026-12-16T20-13-03-977Z.log`（not ok 440）与同目录 `fulltest-2026-12-16T20-13-03-977Z-disposition.md`。

## 复现步骤

1. 准备环境：本仓（agent-team-board 仓库）检出含 REQ-20261216-009 之后的代码，package.json 的 dependencies 含 `"typescript": "5.9.3"`；依赖已安装（`npm install`）。
2. 在项目根执行 `node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`。
3. 记录出现问题的位置及结果：SC-04 失败，报错「未声明 typescript 项目的分析提示不应出现 TypeScript 字样」；失败输出的 actual 里可见「litenvi 引入判定：…（v2 模式；技术栈：Node.js + TypeScript）」与「TypeScript 生成约定：…」两行。
4. 全量 `npm test` 中同一用例同样失败（2026-12-16T20:13Z 一轮的 not ok 440）；稳定复现，不依赖时序。

## 期望行为

### EXPECT-01 夹具契约：typescript 开关唯一决定种子项目是否声明 typescript

护栏用例的种子装配（`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 的 `f_seedWorld`）恢复其注释声明的契约：开关为真时种子项目清单声明 typescript（5.9.3）；开关为假时，种子项目清单的 dependencies 与 devDependencies 都没有 typescript 键——即使基础清单（本仓 package.json）以后再自带 typescript，也不影响「未声明」场景的成立。

验收条件：`node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 全绿（4/4，含 SC-04）。

### EXPECT-02 护栏口径维持 REQ-20261216-008 原样

未声明 typescript 的 v2 项目：分析领取提示与开发调度提示词的技术栈标注为 Node.js，全文没有「TypeScript」字样。声明 typescript 的项目（含混合栈）：照旧标注 TypeScript 并写明「源文件按 TypeScript（.ts）编写、测试用例文件用 .test.ts 命名」。产品提示词装配逻辑（`scripts/lib/litenvi-policy.mjs`）不需要改动，SC-01 ～ SC-03 的断言一字不改。

验收条件：SC-04 的既有断言原样通过（技术栈标注含 Node.js、两个提示词全文 doesNotMatch /TypeScript/）；SC-01 ～ SC-03 复跑通过，证明剥除逻辑没有误伤「已声明」场景。

### EXPECT-03 无连带影响

夹具只被本文件的四个用例使用，修订只影响本文件；REQ-20261216-009 的 TypeScript 用例能力（ts-cases、ts-closeout）不受波及。

验收条件：`node --test scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs` 复跑全绿；`npm run lint` 通过（0 错误 0 警告）。

## 界面展示

不涉及界面改动。
