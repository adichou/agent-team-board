# 测试用例 — BUG-20261217-017

## 用例统计

- 总数：2 个红灯用例（EXPECT-01 → SC-01，EXPECT-02 → SC-02），均已真实执行并确认有效断言红灯（当前实现 `refine done` 放行、退出码 0，与预期「拒绝」不符）。
- 涉及文件与方法：`scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs` 的 `testRefineDoneRejectsJsCasesInTsProject` 与 `testFailedDoneKeepsItemRetryable`。
- 用例影响：全部为本单新增（新增），无既有用例受影响——本单只在 `refine done` 核验链路新增一道门槛，未改动任何被既有用例覆盖的行为入口；已反查引用 `i_verifyRefineTests` 的测试文件（`scripts/tests/bin/tasks/` 下 swift-stack、swift-mode-routing、swift-manifest 等分析核验用例），其装配项目均未声明 `typescript` 依赖，新门槛不触发，不受影响。
- 执行命令：`node --test scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs`；lint：`npx eslint scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs --max-warnings 0`。
- 用例真实执行模拟 Agent 经宿主终端完整运行 `atb refine done`（bin 分区入口）；`node --test` 与 ESLint 在外部命令边界承接（红灯 TAP 与仓库真实 lint 配置），看板数据落 lite 内存卷、Git 用真 Git。

## 具体用例

### EXPECT-01 TS 项目新登记 JS 扩展名用例时 refine done 检测不一致并拒绝

项目识别为 TypeScript 技术栈时，本轮新登记 code-ref-js 引用指向 JS 系扩展名（.js/.mjs/.cjs）测试文件的，refine done 红灯核验拒绝完成并点名文件、提示改用 .ts（.test.ts 命名）。

##### SC-01 登记 mjs 用例 refine done 被拒绝

- 对应预期行为：EXPECT-01。
- 前置数据：内存 Git 项目，`package.json` 声明 `litenvi-node` 与 `typescript`（TS 识别），样例红灯用例 `scripts/tests/bin/tasks/sample.test.mjs`；条目 `test-cases.md` 用 `code-ref-js` 引用该 `.mjs` 文件。
- 操作：模拟 Agent 执行 `refine next` → 写文档 → `refine done`。
- 预期：退出码非 0；错误点名 `.mjs` 文件路径；错误提示改用 `.ts`。
- 独立观测：CLI 退出码与错误输出文本。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs",
  "method": "testRefineDoneRejectsJsCasesInTsProject"
}
```

### EXPECT-02 拒绝后条目与运行保持可重试状态

EXPECT-01 的拒绝发生在 refine done 完成记账之前：条目状态保持已接受（不转入计划），分析运行未收尾，AI 修正用例技术栈后可用原 RUN-ID 重新执行 refine done 正常完成。

##### SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试

- 对应预期行为：EXPECT-02。
- 前置数据：与 SC-01 同构的独立世界（互不影响）。
- 操作：首轮 `refine done` 被拒后读条目状态文件，并用原 RUN-ID 再次 `refine done`。
- 预期：条目状态仍为 `accepted`（当前实现放行后自动转 planned，断言失败）；重试输出不含「已收尾」（当前实现首轮即收尾，断言失败）。
- 独立观测：内存卷状态文件 `runtime/status/BUG-20261217-017.json` 与重试 CLI 输出。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs",
  "method": "testFailedDoneKeepsItemRetryable"
}
```

## 场景登记

- SCEN-01 TS 项目（清单声明 typescript）本轮新登记 `.mjs` 用例，refine done 拒绝并给可操作报错（对应：EXPECT-01 SC-01）。
- SCEN-02 拒绝发生在完成记账前：条目不转计划、运行未收尾、可原 RUN-ID 重试（对应：EXPECT-02 SC-02）。
- SCEN-03 领取时已有的引用块（原文逐字一致）不因新门槛被拦，检测只作用于本轮新登记集合（处置：UC-01）。
- SCEN-04 非 TypeScript 识别的项目（清单未声明 typescript）登记 `.mjs` 用例行为不变（处置：UC-02）。

## 未覆盖范围

- UC-01 「领取时已有引用块豁免」场景（处置：UC-01）（结论：不处理——豁免通路复用 REQ-20261125-004 SPEC-05 的既有「领取时已有引用只解析不核验」实现，新检测只加在本轮新登记集合解析成功之后即可天然继承，构造两轮分析场景（成功 done → 退回 → 再领取）成本高且不验证任何新逻辑，故不设专用用例；开发实现时按 design.md 方案第 4 点把检查放在新登记引用解析处即可保证）。
- UC-02 非 TS 项目回归护栏与反向场景（非 TS 项目登记 `.ts` 用例的运行器口径）（处置：UC-02）（结论：不处理——「非 TS 项目不触发」属既有行为回归护栏，护栏用例不登记；反向场景在无 tsx / 未声明运行器的项目会于红灯执行环节自然失败并报「无法核验」，已有可定位错误，不重复设槛）。
