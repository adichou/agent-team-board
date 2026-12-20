# 设计 — BUG-20261217-017 AI 分析创建用例时如果用例的技术栈和源码的技术栈不一致，ATB 需要检测并报错让 AI 更改

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-008（经 `atb list` 核验真实存在，merged）。该单引入「TypeScript 生成约定」——识别为 TS 的项目在领取回执写明「AI 生成的源文件按 TypeScript 编写（.ts 扩展名），测试用例文件用 .test.ts 命名」，但只是提示词约定，`refine done` 红灯核验没有随之收紧，AI 违反约定登记 `.mjs` 用例时一路放行。

## 根因分析

`scripts/lib/refine-verification.mjs` 的 `i_verifyRefineTests`（refine done 红灯核验入口）只做四件事：解析引用块（`f_references` → `f_resolveBlock`）、ESLint、按运行器真实执行红灯、汇总用例数。整条链路没有任何一处对照「项目技术栈」与「登记用例文件扩展名」：

1. 项目技术栈识别已收敛在 `scripts/lib/stack-support/lang-router.mjs`：`i_getLanguages(root)` 按清单声明返回命中语言（清单声明 `typescript` → 同时命中 `js` 与 `ts`），`i_languageOfFilePath(rel)` 按扩展名归属语言（`.ts/.tsx/.mts/.cts` → ts，其余 → js）。这两个现成口径就是「源码技术栈」与「用例技术栈」的判定事实源，本单无需新造识别逻辑。
2. 引用解析层（`case-source.mjs` 的 `i_resolveCaseRef`）刻意兼容「code-ref-js 围栏指向 .ts 文件」（SPEC-06），反过来 JS 扩展名文件也不会被质疑——解析层只管定位方法，不管栈约定，这是合理分层；缺的检查应放在核验门槛层。
3. 领取时已有的引用块在 `f_references` 里按原文逐字匹配提前返回（REQ-20261125-004 SPEC-05），只解析不核验——新检测只要加在「本轮新登记引用」的解析成功之后，豁免口径天然继承，无需额外开关。

调用链核对（固定检查步骤四）：`i_verifyRefineTests` 的消费方只有 `refine-store.mjs` 的 refine done 完成核验（带工作区与不带工作区两条路径都汇到这里）；开发上报侧的登记检查（`case-registration` / `report-spec-mapping`）是另一条链路，本单不动（见未覆盖范围）。

## 方案

在 `i_verifyRefineTests` 的引用解析阶段（`f_references` 收集本轮新登记引用处）加一道技术栈一致性门槛：

1. **触发条件**：`i_getLanguages(root)` 包含 `ts`（即项目清单声明 `typescript` 依赖，与 `litenvi-policy.mjs` 给领取回执写 TypeScript 生成约定的判定完全同源，含混合栈项目）。
2. **检测对象**：本轮新登记、解析成功的 JS 围栏引用块；`i_languageOfFilePath(引用 path)` 归属为 `js`（`.js/.mjs/.cjs` 等）即判定不一致。`.ts` 系扩展名与 Swift 引用不受影响。
3. **报错形态**：并入现有引用解析错误清单一次反馈（`测试引用核验未通过：`），文案点名文件路径并写明「项目识别为 TypeScript，测试用例应使用 .ts 扩展名（.test.ts 命名）」，AI 按提示改写后原 RUN-ID 重试。
4. **检查时机**：解析之后、lint 与红灯执行之前——拒绝发生在任何核验执行之前，与 EXPECT-02「不产生完成账本、可原 RUN-ID 重试」一致。

**开源选型（REQ-20260909-015）**：无需引入新开源库——栈识别与扩展名归属全部复用项目内现成的 `lang-router` 口径，无自研新算法，也不涉及第三方依赖变更，不创建 licenses.md。

## 风险与边界

- **本项目（agent-team-board 本体）自身识别为 TS 栈**：清单声明 `typescript` 依赖，新口径生效后，本仓库后续分析轮新登记 `.mjs` 用例会被拒。这是约定的本意（领取回执已要求 `.test.ts`），但本仓库现状是 484 个既有测试全部 `.test.mjs` 且测试基建（npm test 通配、lint 解析）不认识 `.ts`——存量引用按「领取时已有」豁免不受影响，新增用例的落地形态（`.ts` 用例的可运行与 lint 装配）由执行时的运行器推导（BUG-20261218-011）与后续条目承接，不在本单展开。
- **反向场景**（未识别 TS 的项目登记 `.ts` 用例）不检测：`.ts` 用例在无 tsx / 未声明运行器的项目会在红灯执行环节自然失败并报「无法核验」，已有可定位错误，不重复设槛（见 test-cases.md UC-02）。
- **开发上报侧不设同类检测**：Bug 现象与约定都指向 AI 分析创建用例的场景；开发阶段新增用例走 report 登记核对链路，若也要检测属范围扩大，需另行登记（见 test-cases.md UC-01）。
