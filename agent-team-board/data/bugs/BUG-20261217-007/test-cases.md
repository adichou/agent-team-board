# 测试用例 — BUG-20261217-007

## 用例统计

- **本单新登记红灯用例：0 条**。本单不引入新产品行为：提示词装配逻辑（`scripts/lib/litenvi-policy.mjs`）经核对正确无误，修复对象是既有护栏用例的种子装配（测试环境装配），按 v2「规格影响既有用例时直接修订受影响用例」的口径在分析阶段修订，不留给开发阶段。护栏用例按登记合同不登记为红灯用例，因此本单走 `--no-red-tests`，本文档不含 code-ref-js 引用块。
- **受影响既有用例（REQ-20261216-008 留下的护栏及其同文件用例，共 4 条，全部修订核查过）**：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-04 未声明typescript的项目维持现状不误标 | `scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` · `testNonTypeScriptProjectsKeepCurrentPrompt` | 对应 EXPECT-01 / EXPECT-02，预期文字不变（护栏口径本就如此） | 输入受影响：`typescript: false` 场景从本仓清单继承了 typescript 声明，实际测成「已声明」项目 | 修改夹具 `f_seedWorld`：开关为假时显式剥除 dependencies / devDependencies 的 typescript 键；用例本体与断言零改动。原因见 design.md 根因分析 | `node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` |
| SC-01 TS项目分析领取提示标注TypeScript并写明生成约定 | 同上文件 · `testRefineNextAnnotatesTypeScriptStack` | 无变化（对应 EXPECT-02 的「已声明」面） | 无：开关为真路径不改；夹具公共段增加的浅拷贝对其透明 | 保留；复跑核查剥除逻辑未误伤「已声明」场景 | 同上（复跑通过） |
| SC-02 TS项目开发调度提示词写明同一生成约定 | 同上文件 · `testLoopPromptStatesTypeScriptConventions` | 无变化 | 无：同上 | 保留；复跑核查 | 同上（复跑通过） |
| SC-03 混合栈项目技术栈标注并存且生成约定并存 | 同上文件 · `testMixedStackAnnotationCoexists` | 无变化 | 无：同上 | 保留；复跑核查 | 同上（复跑通过） |

- **核查过、确认不受影响的关联用例**：`ts-cases-req-20261216-009.test.mjs`（5 例）与 `ts-closeout-req-20261216-009.test.mjs`（1 例）验证 TypeScript 用例的发现、登记与运行，不依赖「本仓清单无 typescript」前提，复跑全绿；`test-runner-selection-req-20261203-001` 与 `stack-support-doc-req-20261216-002` 检索确认无「未声明即应无 TypeScript 字样」类断言。全测试目录检索「不应出现 TypeScript」仅 SC-04 一处。
- **验证记录（2026-12-17，本单工作区）**：
  - 修订前：`node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` → 4 例中 SC-04 失败（`未声明 typescript 项目的分析提示不应出现 TypeScript 字样`），其余 3 例通过——与本单现象一致。
  - 修订后：同命令 → **4/4 全绿**；`node --test scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs` → **6/6 全绿**；`npm run lint` → 通过（0 错误 0 警告，退出码 0）。
- **未覆盖范围**：本仓 package.json 的 typescript 分组归属（dependencies 是否应改为 devDependencies）属 REQ-20261216-009 的选型，不在本单范围；全量测试同轮其余失败（serve 装配环境类、既有用例债、发布文档门禁、时间敏感偏差，见 fulltest-2026-12-16T20-13-03-977Z-disposition.md）与本单无关，各自另有归属。

## 具体用例

以下三组对应 README 的预期行为编号；验证全部经由上方修订后的既有护栏用例与复跑记录完成，不再另造用例（护栏用例不登记，本单亦无新产品行为可写红灯）。

### EXPECT-01 夹具契约：typescript 开关唯一决定种子项目是否声明 typescript

#### 正常流程

##### SC-01 开关为假时种子清单不含 typescript（既有护栏用例承载）

- 对应预期：EXPECT-01。
- 前置：本仓 package.json dependencies 含 `"typescript": "5.9.3"`（REQ-20261216-009 合入后的真实清单，即真实的「基础清单带依赖」形状）。
- 入口与操作：`node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`；夹具以 `typescript: false` 装配种子项目后执行 `atb refine next` 与 `atb loop prompt`。
- 预期：种子清单两个依赖分组均无 typescript 键（经夹具显式剥除）；提示词技术栈标注为 Node.js。
- 独立观测：两个公开入口的命令输出原文（SC-04 断言 `doesNotMatch /TypeScript/`、技术栈行含 Node.js）。
- 实际文件/方法：`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` · `testNonTypeScriptProjectsKeepCurrentPrompt`（修订后的夹具 `f_seedWorld`）。

### EXPECT-02 护栏口径维持 REQ-20261216-008 原样

#### 正常流程

##### SC-02 未声明项目提示无 TypeScript 字样、已声明项目照旧标注（既有护栏用例承载）

- 对应预期：EXPECT-02。
- 输入与操作：同 SC-01 的执行入口；另含 SC-01 ～ SC-03（`typescript: true` 与混合栈场景）复跑。
- 预期：SC-04 断言原样通过（分析提示与调度提示词全文无 TypeScript 字样、标注 Node.js）；SC-01 ～ SC-03 复跑通过（标注 TypeScript、写明 .ts 与 .test.ts 约定），证明修订无误伤。
- 实际文件/方法：同上文件的 `testNonTypeScriptProjectsKeepCurrentPrompt`、`testRefineNextAnnotatesTypeScriptStack`、`testLoopPromptStatesTypeScriptConventions`、`testMixedStackAnnotationCoexists`。

#### 异常流程

##### SC-03 基础清单演变不再翻转场景（夹具防御性核查，随 SC-01 一并验证）

- 对应预期：EXPECT-01 的「即使基础清单以后再自带 typescript 也不影响」：夹具每次运行都从真实本仓清单出发剥除，天然覆盖「基础清单已带依赖」这一异常形态（本次事故即该形态）。
- 实际文件/方法：同 SC-01。

### EXPECT-03 无连带影响

##### SC-04 关联 TypeScript 用例复跑全绿（回归核查记录）

- 对应预期：EXPECT-03。
- 操作与结果：`node --test scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs` → 6/6 通过；`npm run lint` → 0 错误 0 警告。
- 说明：本组为回归核查记录，无新增用例文件。
