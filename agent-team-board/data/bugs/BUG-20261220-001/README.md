# BUG-20261220-001 017 技术栈一致性门槛按 package.json typescript 依赖把本仓识别为 TS 项目，合回后全量测试 50 例既有 .mjs 用例红灯

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-19T17:23:28.682Z

## 问题现象

AI 分析收口（`atb refine done`）在登记红灯用例时有一道「技术栈一致性门槛」，由 BUG-20261217-017 引入：只要项目被识别为含 TypeScript，本轮新登记的用例如果指向 `.js` / `.mjs` / `.cjs` 测试文件，就直接拒绝，提示改用 `.test.ts`。

「项目含 TypeScript」原来是凭一件事判定的：`package.json` 里声明了 `typescript` 依赖。但声明这个依赖不一定代表项目自己用 TS 写。本仓（agent-team-board）就是这种情况：声明 `typescript` 是为了让 TS 测试源码解析器在运行时能 `import` 它，用来管理别人的 TS 项目；本仓自己的源码和用例全是 `.mjs`。门槛把这类项目一律当成 TS 项目，带来两个后果：

1. **本仓既有用例被误拒**：017 合回 dev 后，全量测试 50 例既有 `.mjs` 用例红灯（证据：主仓 `agent-team-board/runtime/dispatch/fulltest-2026-12-19T17-21-40-315Z.log`）。
2. **拒绝提示把人引向走不通的路**：提示只说「应使用 .ts 扩展名」。可是这类项目按提示改成 `.test.ts` 之后，门槛对 `.ts` 引用固定用裸 `node --test` 运行，没有 tsx、Node 版本不带类型剥离的项目根本加载不了 `.ts`，分析同样收不了口。提示没有告诉用户真正的出路是在清单里显式声明项目语言。

### 2026-12-20 现状（REQ-20261218-014 已合回 dev 后）

REQ-20261218-014（收口提交 016795da5b / 3b248944d3 / cf4122ebb9）已合回 dev，项目可以在根 `package.json` 写 `"atb": { "language": "js" }` 显式声明自己是 JS 项目；本仓清单已加上这条声明。实测结果：

- **已恢复**：本仓新登记的 `.mjs` 用例不再被拒；原先 50 例红灯已恢复（证据：主仓 `agent-team-board/runtime/dispatch/fulltest-2026-12-20T05-48-47-813Z.log` 与同目录 `fulltest-disposition-req-20261218-014.md`）。
- **仍存在**：没写声明的同类项目（清单声明 `typescript` 依赖、用例是 `.mjs`、没有 `atb` 字段）登记 `.mjs` 用例时，门槛照样拒绝，提示照样只有「应使用 .ts 扩展名」这一句，不提 `atb.language` 声明。本单分析时实测，拒绝输出原文是：

  ```
  测试引用核验未通过：
  测试文件 scripts/tests/bin/tasks/sample.test.mjs 与项目源码技术栈不一致：项目识别为 TypeScript，测试用例应使用 .ts 扩展名（.test.ts 命名）
  ```

为什么会这样、算不算缺陷：014 的人工已确认规格写明「不修改 017 的判定口径」「无声明时沿用自动检测」（014 README 的 SPEC-03），而仅凭 `typescript` 依赖分不出「TS 项目」和「声明了 typescript 的 JS 项目」——两者在清单上长得一模一样。所以**「没声明就被拒」本身是 014 确认过的设计，本单不再改**；本单剩下的缺陷是**拒绝时不告诉用户出路**，让一个只要加一行声明就能解决的问题，被引导去改 `.test.ts`。

## 修复方向（人工已决定，2026-12-20 复核不变）

- 本单并入并依赖 REQ-20261218-014，014 已合回，本仓清单已声明 js。
- 不允许用 `--no-red-tests` 绕过红灯核验；红灯用例保持 `.test.mjs`。
- 与 BUG-20261220-002 的分工：本单管门槛行为本身（拒绝提示）和 BUG-20261217-017 的两例用例；其余被连带影响的既有用例的恢复与核对归 002。

## 复现步骤

1. 准备环境：任一含 014 与 017 的 ATB 版本（本仓 dev 分支 0c371cfc9 及之后），`npm ci` 装好依赖。
2. 准备一个**没写声明**的混合栈项目：根 `package.json` 的 dependencies 里有 `litenvi-node` 与 `typescript`，没有 `atb` 字段，测试脚本用 `node --test` 跑 `.test.mjs`；看板里有一条已被人工接受的 Bug 条目。
3. AI 分析领取：执行 `atb refine next --by refine-1`，在条目 `test-cases.md` 用 `code-ref-js` 引用块登记一个指向 `.test.mjs` 文件、回调具名、lint 通过、断言必然失败的用例。
4. 提交完善：执行 `atb refine done <RUN-ID> --summary "..."`。
5. 观察结果（当前行为）：退出码非 0，输出「…与项目源码技术栈不一致：项目识别为 TypeScript，测试用例应使用 .ts 扩展名（.test.ts 命名）」。整段输出里没有 `atb.language`，用户不知道可以声明项目语言。
6. 在该项目 `package.json` 加上 `"atb": { "language": "js" }` 后用同一 RUN-ID 重试：`refine done` 放行，照常跑 lint 与红灯核验（这一步现在已经合理，由 014 的用例守护）。

## 预期行为

- **EXPECT-01 没写声明的混合栈项目被拒时，提示写明 `atb.language` 声明这条出路**

### EXPECT-01 没写声明的混合栈项目被拒时，提示写明 `atb.language` 声明这条出路

未在 `package.json` 声明 `atb.language`、清单声明 `typescript` 依赖、以 JS 系扩展名（`.js` / `.mjs` / `.cjs`）测试文件为用例形态的项目，`refine done` 新登记 `code-ref-js` 引用指向 JS 系测试文件被技术栈一致性门槛拒绝时，拒绝提示在点名文件、提示改用 `.test.ts` 的同时，写明项目可在 `package.json` 用 `"atb": { "language": "js" }` 显式声明为 JS 项目来解除拒绝。

验收口径：

- 拒绝本身保持不变：退出码非 0，点名不一致的文件，提示改用 `.test.ts`（017 的既有断言不动）。
- 新增：同一条拒绝提示里出现 `atb.language` 与 `"js"`，说明可以声明项目语言。
- 写了 `"atb": { "language": "js" }` 的项目登记 `.mjs` 用例照常通过（已由 014 实现并有用例守护，本单不重复登记）。
- 显式声明 `ts` 的项目被拒时是否也带这句提示：待确认（本单建议不带——项目已明确说自己是 TS，再提示改声明没有意义；见「待人工确认」）。

### 界面设计

不涉及界面改动：本单只改命令行拒绝提示的文字，不改看板页面布局与控件。

#### 界面展示

不涉及界面改动。

## 规格

本节是本单在 014 合回后的完整范围，每项规格与用例的对应见 test-cases.md。

| 编号 | 规格 |
| --- | --- |
| SPEC-01 | 未写声明的混合栈项目被拒时提示写明声明出路（见下） |
| SPEC-02 | 写了 `atb.language: js` 的项目登记 JS 系用例时放行（014 已实现，豁免专用用例） |
| SPEC-03 | 纯 TS 项目（无声明或声明 `ts`）登记 JS 系用例仍被拒，提示点名文件并提示 `.test.ts`（017 已实现，豁免专用用例） |
| SPEC-04 | 本仓全量测试恢复（50 例既有红灯转绿，豁免专用用例） |

### SPEC-01 未写声明的混合栈项目被拒时提示写明声明出路

前置环境：Node.js 项目根 `package.json` 没有 `atb` 字段（或 `atb` 里没有 `language`），dependencies 或 devDependencies 声明了 `typescript`，项目的用例是 `.js` / `.mjs` / `.cjs` 文件。触发：`atb refine done` 本轮新登记的 `code-ref-js` 引用指向 JS 系扩展名的测试文件。预期结果：门槛照旧拒绝（退出码非 0、条目保持 accepted、可原 RUN-ID 重试），拒绝提示在原有的「点名文件 + 提示改用 .test.ts」之外，多一句说明：项目若以 JS 编写，可在 `package.json` 写 `"atb": { "language": "js" }` 显式声明，声明后同类用例不再被拒。

### SPEC-02 写了 `atb.language: js` 的项目登记 JS 系用例时放行

豁免专用用例：这是 REQ-20261218-014 的 SPEC-01 已经实现并由其用例 `scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs` 的 SC-02（`testExplicitJsAcceptsMjsCases`）守护的行为，本单不改它，不重复登记红灯。

### SPEC-03 纯 TS 项目登记 JS 系用例仍被拒

豁免专用用例：这是 BUG-20261217-017 的 EXPECT-01 / EXPECT-02 已确认并由 `scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` 的 SC-01、SC-02 守护的行为，属护栏，不登记新红灯。本单对它的动作只有一处夹具修订（见 test-cases.md「受影响清单」），断言不动。

### SPEC-04 本仓全量测试恢复

豁免专用用例：50 例既有红灯恢复是 014 合回加本仓声明的自然结果，没有独立的新行为可断言；由开发收口的 `npm test` 与全量测试流程验证，不设专用用例。当前状态见「问题现象 › 2026-12-20 现状」。

## 验收说明

- EXPECT-01 的可观察判定：按「复现步骤」操作，`refine done` 输出同时含样例文件路径、`.test.ts`、`atb.language` 与 `"js"`。
- BUG-20261217-017 的两例用例在本单修复后保持通过（夹具修订已在本单工作区完成）。
- REQ-20261218-014 的用例 `manifest-language-req-20261218-014.test.mjs` 在本单修复后保持通过（本单只追加提示文字，不改判定）。

## 待人工确认

- 显式声明 `"atb": { "language": "ts" }` 的项目登记 `.mjs` 用例被拒时，要不要也带这句声明提示：待确认。本单建议不带，理由见 design.md「设计取舍」。
- 014 的 README 把「本仓既有用例恢复绿灯」交给两张 Bug 单验收；恢复的事实已由全量测试日志证明，但那 50 例里除 017 两例之外的夹具修订归 BUG-20261220-002，本单不重复处理：分工是否认可，待确认。

### 已答复（留痕）

- 上一轮挂起时提的三选一方案（①移除本仓 typescript 依赖——不可行；②门槛改为「引用文件语言命中即放行」——等于关掉 017；③TS 识别改用 tsconfig.json 等信号——影响面最大）人工未选用，改为并入 REQ-20261218-014。
- 人工答复（条目目录 confirm-answers.md q1）：014 已合回、本仓已声明 js；红灯用例必须自建假项目清单（带 typescript 依赖、不带 atb.language），不照抄本仓清单；017 两例失败归本单范围，修订方向为迁移到自建假项目、断言语义不变。
