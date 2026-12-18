# 设计 — BUG-20261217-007 全量测试红灯：未声明 typescript 的项目的分析提示出现 TypeScript 字样

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-009（编号经 `atb show` 核验，状态 merged）：该单让 ATB 支持发现、登记和运行 TypeScript 测试，给本仓 package.json 的 dependencies 加了 `"typescript": "5.9.3"`（提交 b50c7b29c，2026-12-16 20:50:50 +0800 合入）。
- 关联源单：REQ-20261216-008（编号经 `atb show` 核验，状态 merged）：该单实现 TypeScript 技术栈识别与提示词标注（`scripts/lib/litenvi-policy.mjs`），并留下护栏用例 SC-04（`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 的 `testNonTypeScriptProjectsKeepCurrentPrompt`）。
- 引入过程：护栏夹具 `f_seedWorld` 照抄本仓 package.json 当种子项目清单，只在 typescript 开关为真时追加声明、为假时不做任何处理。REQ-20261216-009 把 typescript 写进本仓 dependencies 后，夹具的「未声明」场景从此继承到 typescript 声明，被翻转成「已声明」项目，SC-04 转红。首次捕获：2026-12-16T20:13Z 全量测试（not ok 440）。两单实现均无过错——缺陷在夹具没有把「未声明」场景的构造权收归开关本身，对基础清单的演变没有防御。

## 根因分析

调用链（从故障现场往回追）：

1. 故障现场：SC-04 断言 `assert.doesNotMatch(refineText, /TypeScript/)` 失败，actual 里「litenvi 引入判定：…技术栈：Node.js + TypeScript」与「TypeScript 生成约定：…」两行说明提示词装配层认定种子项目声明了 typescript。
2. 提示词装配层（`scripts/lib/litenvi-policy.mjs`）：`f_manifestDeclaresTypeScript` 把项目 package.json 的 dependencies 与 devDependencies 合并后查 typescript 键，命中即并入技术栈标注并追加生成约定行；`f_detectStacks` → `i_litenviInstructions`。该层行为正确：声明了就标注，没声明就不标注，与 REQ-20261216-008 规格一致。
3. 数据源头：SC-04 用 `f_seedWorld(t, { typescript: false })` 造「未声明」项目，夹具把本仓 package.json 原样展开为种子清单，开关为假时不动依赖区。REQ-20261216-009 之前本仓清单没有 typescript，场景碰巧成立；之后 dependencies 自带 `"typescript": "5.9.3"`，场景失效。夹具对基础清单的隐式依赖是用例债：注释契约（「typescript 控制项目 package.json 是否声明 typescript 依赖」）与实现不一致。
4. 波及面核查（步骤四调用链检查）：`f_seedWorld` 只被本文件 SC-01 ～ SC-04 使用；SC-01 ～ SC-03 显式声明 typescript（开关为真），行为不受影响（复跑通过）。全测试目录检索「不应出现 TypeScript」只有 SC-04 一处护栏；其余 TypeScript 相关用例（ts-cases、ts-closeout、test-runner-selection、stack-support-doc）验证的是 REQ-20261216-009 的用例运行能力与文档口径，不依赖「本仓清单无 typescript」这一前提。产品代码无其他消费点受影响。

结论：产品提示词装配无需改动；修复对象是护栏夹具的场景构造。

## 方案

修订 `scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 的 `f_seedWorld`（分析完善阶段已直接修订，属 v2 授权的用例与测试装配修订，不是业务源码改动）：

- 开关为真：维持现状，devDependencies 追加 `typescript: '5.9.3'`（SC-01 ～ SC-03 路径不变）。
- 开关为假：显式 `delete` 种子清单 dependencies 与 devDependencies 里的 typescript 键，剥除从本仓清单继承的声明；dependencies / devDependencies 先浅拷贝再删，不改读到的本仓对象。
- 同步更新夹具注释：写明「typescript 唯一决定种子项目是否声明 typescript 依赖」的契约与 BUG-20261217-007 的教训（基础清单演变会翻转场景）。
- 产品代码（`scripts/lib/litenvi-policy.mjs` 等）零改动；SC-01 ～ SC-04 的用例名与断言零改动。

**开源选型（REQ-20260909-015）**：本单是测试夹具的数行修复，无新增依赖需求，不引入开源库（未使用开源库的条目不创建 licenses.md）。

## 风险与边界

- 修复只落在本测试文件内，夹具为文件私有（f_ 前缀），无跨文件消费者；对其他用例文件零影响。
- 若未来本仓清单再调整 typescript 的分组或版本，夹具不再受影响（剥除覆盖两个依赖分组）；若未来护栏需要覆盖「dependencies 声明」的独立场景，应给夹具新增显式参数，而不是再依赖基础清单现状。
- SC-04 属 REQ-20261216-008 的护栏用例，按登记合同不登记为本单红灯用例（护栏用例不登记）；本单分析阶段修订后该文件 4/4 全绿，开发阶段只需复核 lint 与关联用例并上报。
- 全量测试其余 55 例失败与本单无关（同轮处置明细已分类：serve 装配环境类、用例债、发布文档门禁、时间敏感偏差），不在本单范围。
