# BUG-20261221-009 被识别为 TypeScript 但测试是 .mjs 的项目：分析阶段登记不了红灯用例，无红灯声明又与编号规格映射互斥

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T02:08:13.342Z

## 现象

项目 package.json 带 typescript 依赖但没有 atb.language 声明时，atb 把项目识别为 Node.js + TypeScript。此时分析阶段新登记的 .mjs 用例被 refine done 以「项目识别为 TypeScript」拒绝；--no-red-tests 又禁止用例引用块，与「每项编号规格须有引用」的映射核对互斥。两条 done 路线都走不通，分析只能挂起等人工定夺。这正好卡住「把项目语言声明为 JS」这类需求自身。

## 复现步骤

1. 准备一个 Node.js 项目：源码与测试都是 `.mjs`，`package.json` 的依赖里有 `typescript`，**没有** `atb.language` 声明。在项目根执行 `atb loop prompt`，确认它被判为「Node.js + TypeScript」并给出 `.test.ts` 生成约定。
2. 在该项目登记并接受一条需求（本例是 litenvi-node 的 REQ-20261218-002「在 package.json 显式声明 ATB 项目语言为 JS」），执行 `atb refine next` 领取分析。
3. 按 v2 口径产出红灯用例：写进既有的 `.mjs` 测试文件（本例是 `scripts/tests/config/package.test.mjs`，回调具名），在条目 `test-cases.md` 用 code-ref-js 引用块登记，并在 README 按编号列出规格。
4. 执行 `atb refine done <RUN-ID>`。**结果**：被拒，原因是项目被识别为 TypeScript，`.mjs` 引用不满足登记门槛。
5. 改走无红灯声明：`atb refine done <RUN-ID> --no-red-tests --reason "…"`。**结果**：被拒，原因是条目文档里存在用例引用块；而删掉引用块，README 的编号规格又过不了「每项规格至少一个用例引用」的映射核对。
6. 分析无法收尾，只能 `atb refine hold` 挂起，等人工作答。

## 本轮实际证据（2026-12-21，项目 litenvi-node，atb 安装版 2.0.2）

- 条目：REQ-20261218-002；分析运行 `run-20261221-095346-b7d0`。
- 现状核实：主仓与条目工作区的 `package.json` 都没有 `atb` 字段；因 `typescript` 依赖被判为「Node.js + TypeScript」。
- 分析产出：README / design / test-cases 三份文档已补全；红灯用例并入 `scripts/tests/config/package.test.mjs`，断言 `atb.language === 'js'`。工作区 `npm ci` 后实测全量 400 例只有这 1 条红，lint 0 错 0 警。
- `refine done` 两条路线的真实报错已由分析子代理留痕在条目目录；子代理另读 `refine-store` 源码确认 `--no-red-tests` 禁止引用块。
- 改用 `.ts` 用例也不可行：`refine done` 核验用例红灯时执行的是裸 `node --test`，本机 Node v22.12.0 不加载 `.ts`。
- 对照：姊妹条目 atb-eslint-plugin 的 REQ-20261218-003（同题）没有卡住，因为那个项目的 dev 上已经有 `atb.language: "js"` 声明（随 BUG-20261221-001 的提交 9195fff 进去），atb 按 JS 路由。也就是说本问题只在「声明还没落地」时出现，而这恰恰是「把项目语言声明为 JS」这类需求要做的事。
- 挂起原因原文：「两条 done 路线被系统门槛锁死：新登记 .mjs 引用被 TS 技术栈门槛拒绝，--no-red-tests 又与编号规格映射互斥，需人工定夺完成口径」。

## 期望行为

- 在「项目被识别为 TypeScript、但既有测试文件是 `.mjs`」的项目里，分析阶段登记 `.mjs` 红灯用例应当被接受，至少在项目**实际没有 `.ts` 测试文件**时不应该被技术栈门槛拒绝。判定最好看项目里真实的测试文件形态，而不只看依赖清单。
- 如果确实要走无红灯声明，不应该和「编号规格必须有引用」互相排斥到无法收尾；两条规则的适用条件需要有一个能同时满足的组合，或者给出一条明确的第三条路。
- 「支持在 package.json 显式声明 ATB 项目语言」（REQ-20261218-014，已完成）落地后，声明尚未写入的那一轮分析与开发应当能正常走通，否则这条能力对最需要它的需求自身不生效。
- 遇到这类门槛冲突时，`refine done` 的报错应直接说明冲突的两条规则和可走的出路，而不是让执行者试完两条路才发现都被锁死。

## 验收标准

1. 按上面「复现步骤」构造项目与条目，分析阶段登记 `.mjs` 红灯用例后 `atb refine done` 通过，条目按 `autoPlanAfterDone` 的设置转入计划。
2. 用例本身在开发前为红、声明写入后转绿；`refine done` 的红灯核验能对 `.mjs` 用例正确判定。
3. 无红灯声明与编号规格映射的组合有确定的结果：要么允许并存并说明如何核对，要么报错里点名冲突规则与出路；不再出现「两条路都走不通只能挂起」。
4. 项目确有 `.ts` 测试文件时，TypeScript 生成约定与用例登记门槛的行为不变。
5. 相关文档（atb-refine 的 v2 说明、「用例登记与上报核对」一节）写明这种项目的分析与开发做法。
