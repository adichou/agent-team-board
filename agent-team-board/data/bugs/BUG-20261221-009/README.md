# BUG-20261221-009 被识别为 TypeScript 但测试是 .mjs 的项目：分析阶段登记不了红灯用例，无红灯声明又与编号规格映射互斥

- 状态：accepted（AI 分析完善中）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T02:08:13.342Z

## 问题现象

项目 package.json 带 typescript 依赖但没有 atb.language 声明时，atb 把项目识别为 Node.js + TypeScript。此时分析阶段新登记的 .mjs 用例被 refine done 以「项目识别为 TypeScript」拒绝；--no-red-tests 又禁止用例引用块，与「每项编号规格须有引用」的映射核对互斥。两条 done 路线都走不通，分析只能挂起等人工定夺。这正好卡住「把项目语言声明为 JS」这类需求自身。

代码级定位（2026-12-21 分析复核，与登记时线索一致）：

- 技术栈一致性门槛在 `scripts/lib/refine-verification.mjs` 的引用解析阶段（`f_references`）：判定只看 `i_getLanguages(root)` 是否命中 ts——未声明语言时，清单声明 typescript 依赖即命中（`scripts/lib/stack-support/lang-router.mjs` 的 `f_manifestDeclaresTypeScript`），完全不看项目实际的测试文件形态。
- `--no-red-tests` 的约束在同一文件 `i_verifyRefineTests`：声明时用例文档不得有任何 code-ref 引用块。
- 「每项规格至少一个用例引用」在 `scripts/lib/refine-spec-mapping.mjs`（`i_verifySpecMapping`）：豁免行只豁免「专用用例说明块」，不豁免「用例引用」。refine done（含条目工作区路径）与开发上报（`atb report` / run receipt，经 `scripts/lib/report-spec-mapping.mjs`）两侧都执行同一映射核对。

三条规则叠加出死锁：门槛拒绝 .mjs 引用（路线 A 堵死）；改走无红灯声明必须删掉全部引用块，编号规格随即因「没有用例引用」过不了映射（路线 B 堵死）。

## 复现步骤

1. 准备一个 Node.js 项目：源码与测试都是 `.mjs`，`package.json` 的依赖里有 `typescript`，**没有** `atb.language` 声明。在项目根执行 `atb loop prompt`，确认它被判为「Node.js + TypeScript」并给出 `.test.ts` 生成约定。
2. 在该项目登记并接受一条需求（实际案例是 litenvi-node 的 REQ-20261218-002「在 package.json 显式声明 ATB 项目语言为 JS」），执行 `atb refine next` 领取分析。
3. 按 v2 口径产出红灯用例：写进既有的 `.mjs` 测试文件（实际案例是 `scripts/tests/config/package.test.mjs`，回调具名），在条目 `test-cases.md` 用 code-ref-js 引用块登记，并在 README 按编号列出规格。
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

## 预期行为

- **EXPECT-01 未声明语言、项目自身没有 .ts 测试文件时，.mjs 红灯用例登记放行**

  技术栈一致性门槛的判定从「清单是否声明 typescript 依赖」改为「项目自身实际的测试文件形态」（项目自身范围，不含 node_modules 等第三方依赖目录）：未在 package.json 声明 atb.language、清单声明 typescript 依赖、项目自身没有 .ts（含 .tsx/.mts/.cts）测试文件的项目，refine done 本轮新登记的 code-ref-js 引用指向 .mjs（.js/.cjs 同）测试文件时不再被门槛拒绝，照常执行 lint 与红灯核验并允许收尾与自动转入计划。REQ-20261218-014 落地后、声明尚未写入的那一轮分析（含后续开发上报）由此能正常走通。

- **EXPECT-02 无红灯声明与编号规格映射的组合确定，不再互斥到无法收尾**

  refine done 携带理由合规的无红灯声明且用例文档无 code-ref 引用块时，规格映射核对不再要求「每项规格至少一个用例引用」，其余要求保持（同编号条目、完整规格文字一致、条目内有专用用例说明块或有效豁免行）；分析以无红灯声明收尾的条目，开发上报（atb report 与 run receipt）的规格映射核对按同一声明豁免引用要求。用例文档仍有引用块时的冲突报错，写明两条规则的出路（见 EXPECT-02 的 SC-03），不再让执行者两条路各试一遍才发现都被锁死。

- **EXPECT-03 项目确有 .ts 测试文件时，门槛行为不变且报错说明判定依据**

  项目未声明 atb.language、清单声明 typescript 依赖且项目自身实际存在 .ts 测试文件时，技术栈一致性门槛照旧拒绝指向 JS 系测试文件的新登记引用（BUG-20261217-017 的检测意图保持）；拒绝提示写明判定依据是项目自身实际存在 .ts 测试文件，不再停留在「凭 typescript 依赖识别为 TypeScript」的说法，并保留 REQ-20261218-014 / BUG-20261220-001 确认的 atb.language 声明出路提示。显式声明 js / ts 的项目判定分支与领取输出的 TypeScript 生成约定提示行为不变。

### 界面设计

不涉及界面改动：本单只改 `refine done` 的核验判定与命令行报错文字，不改看板页面布局与控件。

#### 界面展示

不涉及界面改动。

## 规格

每项规格与用例的对应见 test-cases.md；编号与「预期行为」清单一致（EXPECT-01 ～ EXPECT-03，映射核验按编号与完整规格文字逐项对照）。

- **EXPECT-01 未声明语言且无实际 TS 测试文件的项目登记 .mjs 红灯用例放行**：未声明 atb.language、清单声明 typescript 依赖、项目自身范围（不含 node_modules 等第三方依赖目录）没有 .ts 测试文件的项目，refine done 本轮新登记的 code-ref-js 引用指向 .mjs/.js/.cjs 测试文件不再被技术栈一致性门槛拒绝，照常执行 lint 与红灯核验并允许收尾与自动转入计划。
- **EXPECT-02 无红灯声明与编号规格映射允许并存且冲突报错写明出路**：refine done 携带理由合规的无红灯声明且用例文档无引用块时，规格映射核对豁免「每项规格至少一个用例引用」（同编号条目、完整规格文字一致、专用用例块或有效豁免行保持）；该豁免按分析阶段登记的无红灯声明同样适用于开发上报的映射核对；引用块仍在时的冲突报错同时写明「去掉声明按常规红灯核验」与「去掉引用块按无红灯声明收尾」两条出路。
- **EXPECT-03 项目实际存在 .ts 测试文件时门槛不变且报错写明判定依据**：未声明 atb.language、清单声明 typescript 依赖且项目自身实际存在 .ts 测试文件时，技术栈一致性门槛照旧拒绝指向 JS 系测试文件的新登记引用，拒绝提示写明判定依据是项目自身实际存在 .ts 测试文件（保留 atb.language 声明出路提示）；显式声明 js / ts 的项目判定分支与 TypeScript 生成约定提示行为不变。

## 验收说明

1. 按「复现步骤」构造项目与条目，分析阶段登记 `.mjs` 红灯用例后 `atb refine done` 通过，条目按 `autoPlanAfterDone` 的设置转入计划（EXPECT-01，SC-01）。
2. 用例本身在开发前为红、声明写入后转绿；`refine done` 的红灯核验能对 `.mjs` 用例正确判定（EXPECT-01 的常规核验路径，SC-01 一并覆盖）。
3. 无红灯声明与编号规格映射的组合有确定结果：允许并存（EXPECT-02，SC-02），引用块仍在时的冲突报错写明两条出路（EXPECT-02，SC-03）；不再出现「两条路都走不通只能挂起」。
4. 项目确有 `.ts` 测试文件时，用例登记门槛照旧拒绝且报错写明判定依据（EXPECT-03，SC-04）；TypeScript 生成约定与显式声明分支由既有用例守护（见 test-cases.md「受影响清单」）。
5. 相关文档（atb-refine 的 v2 说明、「用例登记与上报核对」一节）写明这种项目的分析与开发做法（EXPECT-01 / EXPECT-02 的文档化部分，随本单文档组交付，见 design.md 方案）。
