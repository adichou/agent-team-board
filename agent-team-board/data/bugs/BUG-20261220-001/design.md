# 设计 — BUG-20261220-001 017 技术栈一致性门槛按 package.json typescript 依赖把本仓识别为 TS 项目，合回后全量测试 50 例既有 .mjs 用例红灯

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 一句话结论

REQ-20261218-014 合回后，「本仓被当成 TS 项目、既有 `.mjs` 用例被拒」已经解决：项目写一行 `"atb": { "language": "js" }` 就能解除，本仓已写。本单在 014 之后**只剩一处独立修法**：没写声明的同类项目被门槛拒绝时，提示只叫人改用 `.test.ts`，不提 `atb.language` 声明——在提示里补上这条出路。判定本身不改。

## 来龙去脉

1. **门槛怎么判**：BUG-20261217-017（提交 928c81dd1e，随 699de86e 合回 dev）在 AI 分析收口（`atb refine done`）的红灯核验里加了「技术栈一致性门槛」，位置在 `scripts/lib/refine-verification.mjs` 的 `f_references`。它调用 `i_getLanguages(root)`（`scripts/lib/stack-support/lang-router.mjs`），结果里含 `ts` 时，本轮新登记的用例若指向 `.js` / `.mjs` / `.cjs` 文件就拒绝。
2. **`ts` 原来怎么来**：只看 `package.json` 的 dependencies 或 devDependencies 里有没有 `typescript`。
3. **本仓为什么有 `typescript`**：自 REQ-20261216-009 起，`scripts/lib/stack-support/ts/code-parser.mjs` 在运行时 `import ts from 'typescript'`，用来解析**被管理项目**的 TS 测试源码。这是「工具支持 TS」，不是「本仓用 TS 写」。
4. **014 改了什么**（已合回 dev，收口提交 016795da5b / 3b248944d3 / cf4122ebb9）：`i_getLanguages` 先读 `package.json` 的 `atb.language` 显式声明——写 `js` 只命中 js，写 `ts` 命中 js 与 ts；没写或写错时回落原来的自动检测。本仓清单已写 `"atb": { "language": "js" }`。本单工作区已同步到含 014 的 dev（0c371cfc9）。
5. **014 之后还剩什么**：没写声明的项目仍按 `typescript` 依赖自动识别为 TS，门槛照样拒绝，提示原话是「项目识别为 TypeScript，测试用例应使用 .ts 扩展名（.test.ts 命名）」，没有 `atb.language`。本单分析时实测确认（见 test-cases.md「当前红绿结果」）。

## 为什么「没声明就被拒」不算本单要修的缺陷

- 014 的人工已确认规格写明：不修改 017 的判定口径，无声明时沿用自动检测（014 README 的 SPEC-03），并写明「无声明项目的识别结果不变，由既有用例守护」（014 design.md）。
- 仅凭 `typescript` 依赖，分不出「TS 项目」和「声明了 typescript 的 JS 项目」，两者清单形状一样。要放行后者又拒绝前者，没有可用信号；014 给的答案就是让项目自己声明。
- 所以本单不再碰判定，只补提示。上一轮挂起时提过的三个改判定的方案人工都未选用。

## 修复方案：拒绝提示补上声明出路

### 人工决定（已答，不再重复征询）

- 本单并入 REQ-20261218-014，修复以 014 落地为准；014 已合回。
- 不允许用 `--no-red-tests` 绕过红灯核验；红灯用例保持 `.mjs`。
- 017 的两例用例归本单处理，修订方向为迁移到自建假项目、断言语义不变。

### 要改的地方（交开发）

- 位置：`scripts/lib/refine-verification.mjs` 的 `f_references`，抛出「与项目源码技术栈不一致」错误的那一行。
- 改法：错误文案在现有的点名文件、提示 `.test.ts` 之后，追加一句，意思等同于「如项目以 JS 编写，可在 package.json 声明 "atb": { "language": "js" }，声明后不再拒绝」。只追加、不改写原有文字——017 与 014 的既有断言检查的是「含文件路径」「含 `.test.ts`」，追加后仍成立。
- 是否带这句提示的判定：项目没有有效显式声明时（`i_readManifestLanguage(root).declared === null`，即没写或写得非法、正在按自动检测识别为 TS）带；显式写了 `ts` 时带不带：待确认（见「设计取舍」）。`i_readManifestLanguage` 是 014 已有的包内读取口，不需要新增读取逻辑。
- 不改 `i_getLanguages`、不改 017 的拒绝条件、不改 lint 与红灯核验流程。

### 设计取舍

- **为什么只补提示不改判定**：见上一节。
- **显式声明 `ts` 时建议不带这句提示**：项目已经明说自己是 TS，再提示「可以声明成 js」是噪声；但这是文案取舍，由人工定。两种选择的用例差异只在声明 `ts` 的项目被拒时输出里有没有 `atb.language`，本单红灯用例只锁定「没声明时带提示」，不锁定这一项。
- **提示放哪**：放进现有的引用解析错误清单（`测试引用核验未通过：` 之后），和 017 的报错形态一致，一次反馈。

## 调用链核对（步骤四）

- `f_references` 的调用方是 `refine done` 的红灯核验流程（`refine-verification.mjs`），合回验证（mergeback）用同一函数，提示文字变化会一并生效，行为不变。
- `i_getLanguages` 的其他消费方：`litenvi-policy.mjs`（领取回执的技术栈标注）、`build-publish.mjs`、`case-coverage.mjs`、`cron-tasks.mjs`；`scripts/server.mjs` 的设置页识别在 014 里已改为经同一读取口。这些都不产出「技术栈不一致」提示，本单不动。
- `refine-verification.mjs` 第 255 行对 `.ts` 引用固定用裸 `node --test` 运行（不经 `i_jsTestRunnerOf` 推导），所以没有 tsx 的项目改登记 `.test.ts` 同样收不了口。这是「只改 .test.ts 不是出路」的根据；要不要让运行器推导覆盖 `.ts` 引用是另一个问题，不在本单范围（人工若需要请另登记）。
- 同一错误文案在仓库内的其他出现处只有测试与条目文档（017 的 README / design / test-cases），没有界面文案（`scripts/web/i18n.js` 不含这句），不涉及中英文同步。

## 对既有用例的影响

| 用例 | 文件 / 方法 | 影响 | 处理 |
| --- | --- | --- | --- |
| BUG-20261217-017 SC-01 TS 项目登记 mjs 用例检测不一致并拒绝 | `scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` / `testRefineDoneRejectsJsCasesInTsProject` | 夹具失效：假项目清单照抄本仓清单，继承了 014 新增的 `atb.language: js`，门槛不再命中 | 已在本单工作区修订夹具（去掉继承来的 `atb` 字段），断言不动；修复后保持通过 |
| BUG-20261217-017 SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试 | 同上 / `testFailedDoneKeepsItemRetryable` | 同上 | 同上 |
| REQ-20261218-014 SC-02 显式 js 时新登记 mjs 用例被 refine done 接受 | `scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs` / `testExplicitJsAcceptsMjsCases` | 不受影响（声明 js 时门槛不触发，提示不出现） | 修复后复跑确认 |
| REQ-20261218-014 SC-04 显式 ts 时新登记 mjs 用例被拒 | 同上 / `testExplicitTsRejectsMjsCases` | 提示文字追加一句，既有断言（点名文件、含 `.test.ts`）仍成立 | 修复后复跑确认 |

其余因门槛红灯过的用例（refine-autocommit、refine-done-reject、refine-verification、stack-aware-prompts、lang-router、lint-hint-stack 等）的夹具修订归 BUG-20261220-002，本单不重复处理。

## 风险与边界

- 提示是给人看的出路说明，不改变任何状态流转：拒绝仍发生在完成记账之前，条目保持 accepted，可原 RUN-ID 重试。
- 本单不处理「`.test.ts` 用例在没有 tsx 的项目里无法运行」。
- 提示追加后若人工选「声明 ts 也带提示」，只需去掉判定条件，不影响本单红灯用例。

## 开源选型（REQ-20260909-015）

本方案只改一处错误文案，不引入新开源库，不创建 licenses.md。
