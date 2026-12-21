# 测试用例 — BUG-20261221-009

## 用例统计

- 总数：3 项规格（EXPECT-01 ～ EXPECT-03），4 个新登记红灯用例（EXPECT-01 → SC-01；EXPECT-02 → SC-02、SC-03；EXPECT-03 → SC-04），全部为有效断言红灯（当前实现的门槛与映射规则尚未放开）。
- 文件与方法：
  - `scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs`：`testRefineDoneAcceptsMjsRedCaseWithoutTsTestFiles`（SC-01）、`testGateKeepsRejectingAndStatesBasisWithTsTestFiles`（SC-04）。
  - `scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs`：`testNoRedDeclarationPassesNumberedSpecMapping`（SC-02）、`testConflictErrorNamesBothRoutes`（SC-03）。
- 用例影响：本单新增 2 个用例文件、4 例；修订 2 个既有用例文件的假项目夹具（BUG-20261217-017 两例、BUG-20261220-001 一例，断言不动，理由见「受影响清单」）。
- 入口与分区：bin 分区（`scripts/tests/bin/tasks/`），经 `i_createMockAgent` 走宿主终端工具完整执行 `atb.mjs`（`refine next` → 写文档 → `refine done`）；看板数据与项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；node --test 在外部命令边界承接（装配断言失败 TAP 作红灯输入），ESLint 在命令边界用仓库真实 lint 配置真实检查样例文件（不伪造 lint 结果）。SC-02 全程无引用块、无外部命令核验点。
- 覆盖与未覆盖的边界（如实说明）：
  - SC-02 覆盖 EXPECT-02 的 refine done 侧（分析收尾点）；同一规格的「开发上报豁免」由开发按 design.md 定案 2 实现，开发阶段按开发侧合同自验（分析阶段无法构造「refine done 已放行」的前置状态，故不设分析侧红灯）。
  - EXPECT-03 的「显式声明分支与生成约定提示不变」是护栏，由 REQ-20261218-014 与 REQ-20261216-008 的既有用例守护，不在本单登记（见「受影响清单」与 UC-01 / UC-02）。
- 当前红绿结果（2026-12-21，工作区 atb/BUG-20261221-009 基线 000e460a0，Node v22.12.0）：
  - 4 例全部真实执行为有效断言红灯（退出码 1、诊断含 `ERR_ASSERTION`、stderr 为空）：SC-01 红在门槛拒绝（退出码非 0）；SC-02 红在映射核对「规格 EXPECT-01 没有用例引用」；SC-03 红在冲突报错缺「去掉引用块」出路；SC-04 红在报错未写明「实际存在 .ts 测试文件」判定依据（其基线断言「照旧拒绝 + atb.language 提示」当前通过）。
  - lint：上述 2 个新文件与 2 个修订夹具文件 `eslint --max-warnings 0` 0 错误 0 警告。
  - 修订夹具后的护栏：`refine-stack-mismatch-bug-2026121717.test.mjs` 2 例、`refine-stack-gate-bug-20261220001.test.mjs` 1 例全绿（夹具补真实 `.ts` 测试文件后，门槛场景继续成立）。
  - 样例红灯输入 `sample.test.mjs` 的内容已按 refine done 的 ESLint 边界（仓库真实配置工厂 + `Linter.verify`）预检通过，SC-01 修复后放行路径不会卡在样例 lint。
- 复核修订（2026-12-21，开发轮交回分析后）：SC-02 的 `refine done` 调用漏传 `--json`，断言却按 JSON 解析回执——实现落地后命令退出码 0，用例红在解析人工可读输出，属用例笔误而非业务缺陷；已给 SC-02 命令补 `--json`（与 SC-01 同形态），引用块与规格映射文字不变。修订后实跑：本单 4 例全绿、护栏 11/11 绿、lint 0 错 0 警。
- 执行命令（在本单工作区执行，需先 `npm ci`）：
  - 红灯用例：`node --test scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs`
  - lint：`npx eslint scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs --max-warnings 0`
  - 修复后需复跑的护栏：`node --test scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs`
- 假项目清单自建（声明 `litenvi-node` 与 `typescript` 依赖、不写 `atb` 字段、test 脚本为 `node --test` 加 `.test.mjs` 通配），不照抄本仓清单——本仓已声明 `atb.language: js`，照抄门槛不触发。

## 具体用例

### EXPECT-01 未声明语言且无实际 TS 测试文件的项目登记 .mjs 红灯用例放行

未声明语言且无实际 TS 测试文件的项目登记 .mjs 红灯用例放行：未声明 atb.language、清单声明 typescript 依赖、项目自身范围（不含 node_modules 等第三方依赖目录）没有 .ts 测试文件的项目，refine done 本轮新登记的 code-ref-js 引用指向 .mjs/.js/.cjs 测试文件不再被技术栈一致性门槛拒绝，照常执行 lint 与红灯核验并允许收尾与自动转入计划。

##### SC-01 未声明且无实际 TS 测试文件的项目登记 .mjs 红灯用例后 refine done 通过并转入计划

- 对应预期行为：EXPECT-01。
- 前置数据：内存 Git 项目——清单声明 `litenvi-node` 与 `typescript` 依赖、不写 `atb` 字段；项目测试文件只有 `scripts/tests/bin/tasks/sample.test.mjs`（JS 系形态，具名红灯样例，内容经仓库真实 lint 配置检查通过）；项目自身范围没有任何 `.ts` 测试文件；看板里一条 accepted 的 Bug 条目；设置 `refine.autoPlanAfterDone: true`。条目 `test-cases.md` 用 code-ref-js 引用该 `.mjs` 文件，README 按编号列出规格清单。
- 操作：模拟 Agent 执行 `refine next` → 写三份文档 → `refine done --summary`。
- 预期：done 退出码 0，回执 `result` 为 `done`；lint 与红灯核验照常执行（样例红灯由命令边界承接）；条目状态落 `planned`（自动转入计划）。当前实现被门槛拒绝（退出码非 0、报「与项目源码技术栈不一致」），本例红灯。
- 独立观测：CLI 退出码与回执 JSON、状态文件内容。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs",
  "method": "testRefineDoneAcceptsMjsRedCaseWithoutTsTestFiles"
}
```

### EXPECT-02 无红灯声明与编号规格映射允许并存且冲突报错写明出路

无红灯声明与编号规格映射允许并存且冲突报错写明出路：refine done 携带理由合规的无红灯声明且用例文档无引用块时，规格映射核对豁免「每项规格至少一个用例引用」（同编号条目、完整规格文字一致、专用用例块或有效豁免行保持）；该豁免按分析阶段登记的无红灯声明同样适用于开发上报的映射核对；引用块仍在时的冲突报错同时写明「去掉声明按常规红灯核验」与「去掉引用块按无红灯声明收尾」两条出路。

##### SC-02 无红灯声明加编号规格清单（无引用块）的 refine done 通过并留存声明

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-01 的假项目（不放置样例用例文件也可，本例无引用块）；条目 README 按编号列出规格清单，`test-cases.md` 有同编号条目、完整规格文字与 `##### SC-数字` 说明块，但**没有**任何 code-ref 引用块；设置同样开启 `refine.autoPlanAfterDone`。
- 操作：模拟 Agent 执行 `refine next` → 写文档 → `refine done --no-red-tests --reason "<理由>"`。
- 预期：done 退出码 0、回执 `result` 为 `done` 且带 `noRedTests: true`；无红灯声明按既有口径不自动转入计划（回执 `autoPlan.reason` 为 `no-red-tests`），条目保持 `accepted` 待人工核对。当前实现映射核对逐项报「规格 EXPECT-01 没有用例引用（code-ref-js / code-ref-swift）」拦下（退出码非 0），本例红灯。
- 独立观测：CLI 退出码与回执 JSON、状态文件内容。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs",
  "method": "testNoRedDeclarationPassesNumberedSpecMapping"
}
```

##### SC-03 引用块与无红灯声明冲突时，报错写明两条出路

- 对应预期行为：EXPECT-02。
- 前置数据：同 SC-01 的假项目与文档（test-cases.md 含指向 `.mjs` 样例的引用块）。
- 操作：模拟 Agent 执行 `refine next` → 写文档 → `refine done --no-red-tests --reason "<理由>"`。
- 预期：报错同时写明两条出路——「去掉声明按常规红灯核验」（基线，当前已有）与「去掉引用块按无红灯声明收尾」（本单新增，当前报错只有前一条），执行者无需两条路各试一遍。当前实现缺第二条出路，本例红灯。
- 独立观测：CLI 错误输出文本。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs",
  "method": "testConflictErrorNamesBothRoutes"
}
```

### EXPECT-03 项目实际存在 .ts 测试文件时门槛不变且报错写明判定依据

项目实际存在 .ts 测试文件时门槛不变且报错写明判定依据：未声明 atb.language、清单声明 typescript 依赖且项目自身实际存在 .ts 测试文件时，技术栈一致性门槛照旧拒绝指向 JS 系测试文件的新登记引用，拒绝提示写明判定依据是项目自身实际存在 .ts 测试文件（保留 atb.language 声明出路提示）；显式声明 js / ts 的项目判定分支与 TypeScript 生成约定提示行为不变。

##### SC-04 项目实际存在 .ts 测试文件时登记 .mjs 用例照旧被拒且报错写明判定依据

- 对应预期行为：EXPECT-03。
- 前置数据：同 SC-01 的假项目，另在项目自身范围放置一个真实 `.ts` 测试文件 `scripts/tests/bin/tasks/sample-ts.test.ts`（文件存在即可，本例在引用解析阶段被拒，不会执行它）。
- 操作：模拟 Agent 执行 `refine next` → 写文档（test-cases.md 登记 `.mjs` 引用）→ `refine done --summary`。
- 预期 1（基线）：退出码非 0，报错点名样例 `.mjs` 文件与「与项目源码技术栈不一致」（BUG-20261217-017 的检测意图保持）。
- 预期 2（基线）：报错保留 `atb.language` 声明出路提示（BUG-20261220-001 确认的行为）。
- 预期 3（红灯断言）：报错写明判定依据「项目自身实际存在 .ts 测试文件」（当前报错只有「项目识别为 TypeScript」，不说明依据），本例红灯落在这里。
- 独立观测：CLI 错误输出文本。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs",
  "method": "testGateKeepsRejectingAndStatesBasisWithTsTestFiles"
}
```

## 场景登记

- SCEN-01 未声明语言、项目自身无 .ts 测试文件的项目登记 `.mjs` 红灯用例，refine done 放行并自动转入计划（对应：EXPECT-01 SC-01）。
- SCEN-02 无红灯声明与编号规格清单（无引用块）并存，refine done 放行（对应：EXPECT-02 SC-02）。
- SCEN-03 引用块与无红灯声明冲突，报错写明两条出路（对应：EXPECT-02 SC-03）。
- SCEN-04 项目实际存在 .ts 测试文件时门槛照旧拒绝且报错写明判定依据（对应：EXPECT-03 SC-04）。
- SCEN-05 显式声明 js / ts 的项目与 TypeScript 生成约定提示行为不变（处置：UC-01）。
- SCEN-06 领取输出的 TypeScript 生成约定提示对「无 .ts 测试文件」项目仍然显示（处置：UC-02）。
- SCEN-07 改写 `.ts` 用例在未声明 TS 加载器的项目里跑不了裸 node --test（处置：UC-03）。

## 受影响清单

反查依据：全仓检索「与项目源码技术栈不一致」「技术栈不一致」，业务代码只有 `scripts/lib/refine-verification.mjs` 一处产出（引用解析阶段）；断言这段行为的测试只有下面两个文件。映射核对侧（`i_verifySpecMapping`「没有用例引用」）的断言测试此前没有专用用例（BUG-20261220-001 的条目文档未走编号规格映射核对，映射对它未生效）。

| 用例 | 文件 / 方法 | 是否受影响 | 修订与依据 |
| --- | --- | --- | --- |
| BUG-20261217-017 SC-01 TS 项目登记 mjs 用例检测不一致并拒绝 | `scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` / `testRefineDoneRejectsJsCasesInTsProject` | 受影响（夹具） | 假项目是「未声明 + 无 .ts 测试文件」形态，新判定下会放行、断言「应拒绝」转红。修订：给假项目补一个真实 `.ts` 测试文件，让「项目实际存在 .ts 测试文件」成立，门槛照旧触发；断言不动。修订依据：EXPECT-03（017 的检测意图在真用 TS 测试的项目保持） |
| BUG-20261217-017 SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试 | 同上 / `testFailedDoneKeepsItemRetryable` | 受影响（夹具） | 同上（共享同一世界装配函数，一处修订两例生效），断言不动 |
| BUG-20261220-001 SC-01 未声明的混合栈项目登记 mjs 用例被拒且提示写明 atb.language 出路 | `scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs` / `testRejectionHintMentionsManifestLanguage` | 受影响（夹具） | 同上：假项目补一个真实 `.ts` 测试文件，门槛在「未声明 + 实际存在 .ts 测试文件」场景照旧触发，声明出路提示（020-001 确认的行为）继续被断言；断言不动 |
| REQ-20261218-014 SC-01 ～ SC-08 | `scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs` | 不受影响 | 显式声明 js / ts 分支判定不变（SC-02 显式 js 放行、SC-04 显式 ts 拒绝都由声明直接决定，不看文件形态扫描） |
| REQ-20261216-008 提示词技术栈标注用例 | `scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` | 不受影响 | 领取输出的 TypeScript 生成约定提示不动（UC-02） |

## 未覆盖范围

- UC-01 显式声明 js / ts 的项目在各种组合下的登记门槛行为（处置：UC-01）（结论：不处理——REQ-20261218-014 的 SC-02 / SC-04 已实现并守护，本单不改显式声明分支的判定，无新行为可登记红灯）。
- UC-02 领取输出对「未声明 + 无 .ts 测试文件」项目仍显示 TypeScript 生成约定提示（处置：UC-02）（结论：不处理——提示是引导文字、不构成登记门槛；EXPECT-01 落地后该提示不再阻塞分析收尾，是否按项目测试文件形态调整提示文案留待有真实误导反馈再立项）。
- UC-03 未声明 TS 加载器的项目里 `.ts` 用例无法被裸 node --test 加载（处置：UC-03）（结论：不处理——EXPECT-01 落地后这类项目直接按既有 `.mjs` 形态登记红灯用例，「改写成 .ts」不再是被引导的出路；TS 加载器运行器已由 BUG-20261218-011 按声明口径打通）。
- UC-04 开发上报映射核对的无红灯豁免（EXPECT-02 的开发上报侧）（处置：UC-04）（结论：不处理——分析阶段无法构造「refine done 已按无红灯声明放行」的前置状态，红灯会先落在分析收尾点上，无法单独证明开发上报行为；由开发按 design.md 定案 2 实现并在开发阶段自验，开发侧新增用例按开发合同登记）。
