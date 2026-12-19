# BUG-20261217-017 AI 分析创建用例时如果用例的技术栈和源码的技术栈不一致，ATB 需要检测并报错让 AI 更改

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T01:15:50.707Z

## 问题现象

项目清单声明了 TypeScript 依赖时，ATB 判定该项目识别为 TypeScript 技术栈，并在 AI 分析的领取回执里明确写出生成约定：「AI 生成的源文件按 TypeScript 编写（.ts 扩展名），测试用例文件用 .test.ts 命名」（REQ-20261216-008）。

但 AI 分析（refine）登记用例时如果违反了这条约定——例如源码技术栈是 TypeScript，创建的用例文件却是 `xxx.test.mjs`（`.js` / `.mjs` / `.cjs` 同理）——`atb refine done` 的红灯核验（引用解析、ESLint、真实执行红灯）照常全部通过，不会报任何「用例技术栈与源码技术栈不一致」的错误。结果是不一致的用例被原样收进条目并流入开发阶段，领取回执里的 TypeScript 生成约定形同虚设，AI 没有任何被拦下改正的机会。

用户已复现（登记人描述）：源码是 ts，创建的用例是 mjs，refine done 未报错。

## 复现步骤

1. 准备环境：一个 `package.json` 同时声明 `litenvi-node` 与 `typescript` 依赖的 Node 项目（litenvi 生效、识别为 TypeScript 技术栈），看板登记本 Bug 并由人工接受、移入计划。
2. AI 分析领取：执行 `atb refine next`，补全条目文档，并在 `test-cases.md` 用 `code-ref-js` 引用块登记一个指向 `.test.mjs` 文件的用例（该文件真实存在、回调具名、断言构造为必然失败的红灯输入），同时创建对应的 `.test.mjs` 测试文件。
3. 提交完善：执行 `atb refine done <RUN-ID> --summary "补全要点"`。
4. 观察结果：当前行为是核验通过（引用解析、lint、红灯全过），条目正常完成并转入计划，全程没有出现「用例技术栈与项目源码技术栈不一致」的报错——这就是本 Bug。

## 预期行为

- **EXPECT-01 TS 项目登记 JS 扩展名用例时 refine done 检测不一致并拒绝**

### EXPECT-01 TS 项目登记 JS 扩展名用例时 refine done 检测不一致并拒绝

项目识别为 TypeScript 技术栈（项目清单声明 `typescript` 依赖，与领取回执给出 TypeScript 生成约定的判定同源）时，AI 分析本轮新登记的 `code-ref-js` 引用块指向 JS 系扩展名（`.js` / `.mjs` / `.cjs`，按语言路由的扩展名归属口径）测试文件的，`atb refine done` 红灯核验必须拒绝完成，错误信息要点名不一致的测试文件路径，说明项目识别为 TypeScript、测试用例应使用 `.ts` 扩展名（`.test.ts` 命名），让 AI 能按提示改写用例后用原 RUN-ID 重试。检测在引用解析之后、lint 与红灯执行之前进行，拒绝时不应产生完成账本。

### EXPECT-02 拒绝后条目与运行保持可重试状态

- **EXPECT-02 拒绝后条目与运行保持可重试状态**

EXPECT-01 的拒绝发生在 `refine done` 完成记账之前：条目状态保持「已接受」（不转入计划），分析运行未收尾，AI 修正用例技术栈（改用 `.ts` 文件并更新引用块）后可用原 RUN-ID 重新执行 `refine done` 正常完成。

### 界面设计

不涉及界面改动：本单只收紧 `refine done` 的核验门槛与错误文案，不改看板页面布局与控件。

#### 界面展示

不涉及界面改动。

## 验收说明

- EXPECT-01 的可观察判定：在 TypeScript 识别的项目里执行复现步骤，`refine done` 退出码非 0，错误输出包含登记的 `.test.mjs` 文件路径与「应使用 `.ts` / `.test.ts`」的可操作提示。
- EXPECT-02 的可观察判定：拒绝后条目状态文件仍为 accepted，重新 `refine done`（换成 `.ts` 引用）可正常完成。
- 领取时已有的引用块（与领取记录逐字一致的原文）沿用既有豁免口径，不因本单新增检测被拦；非 TypeScript 识别的项目（清单未声明 `typescript`）登记 `.mjs` 用例的行为完全不变——两者为既有护栏，不在本单新登记红灯（见 test-cases.md 未覆盖范围 UC-01 / UC-02）。
