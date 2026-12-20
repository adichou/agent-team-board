# 测试用例 — BUG-20261220-001

## 用例统计

- 总数：4 项规格（SPEC-01 ～ SPEC-04），1 个新登记红灯用例（SPEC-01 → SC-01），3 项豁免专用用例（SPEC-02 ～ SPEC-04，均为护栏或修复的自然结果）。
- 文件形态：`scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs`（`.test.mjs`，本仓真实用例形态）。
- 涉及文件与方法：`scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs` 的 `testRejectionHintMentionsManifestLanguage`。
- 用例影响：本单新增 1 例；修订 1 个既有文件的夹具（BUG-20261217-017 的两例，断言不动），见「受影响清单」。
- 当前红绿结果（2026-12-20，工作区 dev 0c371cfc9，Node v22.12.0）：
  - `refine-stack-gate-bug-20261220001.test.mjs`：lint 0 错误 0 警告；1 例，有效断言红灯（`ERR_ASSERTION`，失败在预期 3——拒绝提示不含 `atb.language`）。
  - `refine-stack-mismatch-bug-2026121717.test.mjs`：夹具修订后 lint 通过；2 例全绿。
  - 上一轮写的 `testRefineDoneAcceptsJsCasesInMixedStackProject`（声明 js 的假项目应放行）已删除：014 合回后该行为已实现并有 014 自己的用例守护，留着只能是绿灯，不能登记。
- 执行命令（在本单工作区执行，需先 `npm ci`）：
  - 红灯用例：`node --test scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs`
  - lint：`npx eslint scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs --max-warnings 0`
  - 修复后需复跑的护栏：`node --test scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs`
- 入口与分区：bin 分区，经 `i_createMockAgent` 走宿主终端工具完整执行 `atb.mjs`（`refine next` / `refine done`）；ESLint 在外部命令边界承接（用仓库真实 lint 配置检查样例文件），看板数据落 lite 内存卷，Git 用真 Git。
- 假项目清单是自建的（声明 `litenvi-node` 与 `typescript` 依赖、不写 `atb` 字段、测试脚本为 `node --test` 加 `.test.mjs` 通配），不照抄本仓清单——本仓已声明 `atb.language: js`，照抄的话门槛不触发、用例只能是绿的。

## 具体用例

### EXPECT-01 没写声明的混合栈项目被拒时，提示写明 `atb.language` 声明这条出路

对应规格：SPEC-01。用例按预期行为分组，SPEC-02 ～ SPEC-04 为豁免项，列在「豁免专用用例」一节。

前置环境：Node.js 项目根 `package.json` 没有 `atb` 字段（或 `atb` 里没有 `language`），dependencies 或 devDependencies 声明了 `typescript`，项目的用例是 `.js` / `.mjs` / `.cjs` 文件。触发：`atb refine done` 本轮新登记的 `code-ref-js` 引用指向 JS 系扩展名的测试文件。预期结果：门槛照旧拒绝（退出码非 0、条目保持 accepted、可原 RUN-ID 重试），拒绝提示在原有的「点名文件 + 提示改用 .test.ts」之外，多一句说明：项目若以 JS 编写，可在 `package.json` 写 `"atb": { "language": "js" }` 显式声明，声明后同类用例不再被拒。

##### SC-01 未写声明的混合栈项目登记 mjs 用例被拒且提示写明 atb.language 出路

- 对应预期行为：EXPECT-01（规格 SPEC-01）。
- 前置数据：内存 Git 项目，清单自建（声明 `litenvi-node` 与 `typescript` 依赖、不写 `atb` 字段、test 脚本为 `node --test` 加 `.test.mjs` 通配），样例红灯用例 `scripts/tests/bin/tasks/sample.test.mjs`；条目 `test-cases.md` 用 `code-ref-js` 引用该 `.mjs` 文件。
- 操作：模拟 Agent 执行 `refine next` → 写文档 → `refine done`。
- 预期：退出码非 0（基线，自动检测判为 TS 时照旧拒绝）；输出含「样例文件 与项目源码技术栈不一致」与 `.test.ts`（基线，017 的既有提示）；输出含 `atb.language` 与 `"js"`（本单新增，当前实现不满足）。
- 独立观测：CLI 退出码、输出文本。
- 当前结果：有效断言红灯（失败在第三项）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs",
  "method": "testRejectionHintMentionsManifestLanguage"
}
```

### SPEC-02 写了 `atb.language: js` 的项目登记 JS 系用例时放行

豁免专用用例：REQ-20261218-014 的 SPEC-01 已实现并由 `scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs` 的 SC-02（`testExplicitJsAcceptsMjsCases`）守护，本单不改它，不登记新红灯。

### SPEC-03 纯 TS 项目（无声明或声明 `ts`）登记 JS 系用例仍被拒，提示点名文件并提示 `.test.ts`

豁免专用用例：BUG-20261217-017 的 EXPECT-01 / EXPECT-02 已确认并由 `scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` 的 SC-01、SC-02 守护，属护栏，不登记新红灯。该文件的夹具修订见「受影响清单」。

### SPEC-04 本仓全量测试恢复（50 例既有红灯转绿）

豁免专用用例：恢复是 014 合回加本仓声明的自然结果，没有独立的新行为可断言；由开发收口的 `npm test` 与全量测试流程验证，不设专用用例。

## 场景登记

- SCEN-01 未写声明、清单声明 `typescript` 依赖的项目登记 `.mjs` 用例被拒，提示写明 `atb.language` 出路（对应：EXPECT-01 SC-01）。
- SCEN-02 写了 `atb.language: js` 的同类项目登记 `.mjs` 用例放行并完成红灯核验（处置：UC-01）。
- SCEN-03 被拒后条目保持 accepted、可原 RUN-ID 重试；加上 js 声明后重试放行（处置：UC-02）。
- SCEN-04 显式声明 `ts` 的项目被拒时是否带声明提示（处置：UC-03）。
- SCEN-05 本仓全量测试 50 例既有红灯恢复（处置：UC-04）。

## 受影响清单

| 用例 | 文件 / 方法 | 是否受影响 | 修订与依据 |
| --- | --- | --- | --- |
| BUG-20261217-017 SC-01 TS 项目登记 mjs 用例检测不一致并拒绝 | `scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` / `testRefineDoneRejectsJsCasesInTsProject` | 受影响（夹具） | 假项目清单照抄本仓清单，继承了 014 新增的 `atb.language: js`，前提失效，修订前实测红灯。已修订夹具：复制清单后删掉 `atb` 字段，断言不动。修订依据：夹具前提是「清单声明 typescript、按依赖自动识别为 TS」，与宿主仓是否声明无关。修订后 2 例通过 |
| BUG-20261217-017 SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试 | 同上 / `testFailedDoneKeepsItemRetryable` | 受影响（夹具） | 同上 |
| REQ-20261218-014 SC-02 显式 js 时新登记 mjs 用例被接受 | `scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs` / `testExplicitJsAcceptsMjsCases` | 不受影响 | 门槛不触发，提示不出现 |
| REQ-20261218-014 SC-04 显式 ts 时新登记 mjs 用例被拒 | 同上 / `testExplicitTsRejectsMjsCases` | 提示文字追加，断言不变 | 既有断言只查点名文件与 `.test.ts`，追加一句后仍成立 |

反查依据：全仓检索「项目识别为 TypeScript」「技术栈不一致」，业务代码只有 `scripts/lib/refine-verification.mjs` 一处产出；断言这段提示的测试只有上面两个文件。其余照抄本仓清单而受 014 连带影响的用例（stack-aware-prompts SC-01～03、lang-router SC-02-01/02-03、lint-hint-stack SC-02）归 BUG-20261220-002，主仓 dev 工作区已修正夹具但尚未提交。

## 未覆盖范围

- UC-01 声明 js 后放行（处置：UC-01）（结论：不处理——014 已实现并用例守护，本单不重复登记）。
- UC-02 被拒后加 js 声明、原 RUN-ID 重试放行（处置：UC-02）（结论：不处理——拒绝发生在记账之前由 017 SC-02 守护，声明后放行由 014 SC-02 守护，两段拼起来即本场景，无新增行为）。
- UC-03 显式声明 `ts` 时是否带提示（处置：UC-03）（结论：待人工确认后再定是否补用例；本单红灯用例只锁定「没声明时带提示」）。
- UC-04 本仓 50 例既有红灯恢复（处置：UC-04）（结论：不处理——修复的自然结果，全量测试流程验证；其余夹具修订归 BUG-20261220-002）。
