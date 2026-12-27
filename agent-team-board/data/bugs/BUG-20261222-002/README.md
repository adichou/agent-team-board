# BUG-20261222-002 REQ-20261221-005 合回后 lint 接线与文档断言不一致（3 条）

- 状态：accepted（已接受，AI 分析完善中）
- 归属：独立 Bug（引入来源见 design.md 与下方「引入来源」行）
- 引入来源：REQ-20261221-005（合回时在 eslint.config.mjs 新增「公共接口清单一致性」lint 接线块，但没有同步 eslint.config.test.mjs 里「根配置自有追加」的比较口径，两条守护用例随即失败；同一单 SPEC-06 要求的根 AGENTS.md / AGENTS_en.md 约定文字当时也没落库——这部分已由人工提交 a606bf1a2 补齐。代码级归因见 design.md「根因分析」）
- 创建：2026-12-21T18:07:21.838Z

## 问题现象

dev@9075500d6 的全量测试（日志：agent-team-board/runtime/dispatch/fulltest-2026-12-21T16-43-01-852Z.log）里有 3 条失败与本单相关，其中 2 条到当前 dev 仍然失败：

1. **SC-4.1 no-undef 接线来自插件工厂且 ATB 无自有分片**（`scripts/tests/config/eslint.config.test.mjs`）——失败。这条用例守护的约定是：根 eslint.config.mjs 的产出，在移除「点名的自有追加块」（内部库边界块、bin 守护关规则块、逐文件 globals 块、本地栈识别边界接线块）之后，必须与插件工厂（atb-eslint-plugin）同选项产出完全一致，即 ATB 除点名块外零自有追加。现在实际多出一个新块：files 限定 `scripts/lib/stack-support/**/*.mjs`、接线 `atb-local/stack-api-manifest-consistency`（REQ-20261221-005 SPEC-02 落地的）。
2. **REQ-20261210-001 SC-05 接线是唯一自有追加且公共配置不承担**（同文件）——失败。与第 1 条走同一个比较口径（同一个比较 helper），失败原因与 diff 相同。
3. **REQ-20261221-005 SC-20 根 AGENTS 中英文版写明接口变更流程约定**（`scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs`）——当时失败：根 AGENTS.md 与 AGENTS_en.md 均无「新增、修改、删除公共接口」约定文字。**已解决**：人工提交 a606bf1a2（2026-12-22，两个文件各补一行）后实测通过。

当前状态核对（2026-12-22，条目工作区 `atb/BUG-20261222-002`，基点 9f32a3f0a；涉事文件与 dev 经 git diff 核对完全一致）：`node --test scripts/tests/config/eslint.config.test.mjs` 实测 34 通过 / 2 失败，失败的正是第 1、2 条；第 3 条所在文件实测全绿。**本单剩余修复范围是第 1、2 条。**

影响：这两条失败让 `npm test` 全量结果非绿，会阻塞依赖全量测试的其他条目收口复验；同时「根配置除点名块外与工厂产出一致」的守护对真实仓库处于失效状态。

## 复现步骤

1. 准备环境：检出本仓库 dev（9f32a3f0a 及之后；涉事文件与本单工作区一致），执行 `npm install`。
2. 从真实入口执行：`node --test scripts/tests/config/eslint.config.test.mjs`。
3. 记录出现问题的位置及结果：`SC-4.1 no-undef 接线来自插件工厂且 ATB 无自有分片` 与 `REQ-20261210-001 SC-05 接线是唯一自有追加且公共配置不承担` 两条 not ok，失败消息均为「移除内部库边界、bin 守护关规则块、文件级 globals 与本地栈识别边界接线块后应与工厂产出完全一致」，diff 里 actual 多出 `files: ['scripts/lib/stack-support/**/*.mjs']` 的 atb-local 接线块（块内规则 `atb-local/stack-api-manifest-consistency`）。
4. （核对已解决部分）同一检出执行 `node --test scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs`：SC-20 应为 ok；在早于 a606bf1a2 的历史检出上该条为 not ok。

## 预期行为

修复方向（沿用同文件 REQ-20261214-014、REQ-20261218-002 两次同类修订的既定先例）：接线块本身是 REQ-20261221-005 SPEC-02 的既定设计，`eslint.config.mjs` 与工厂接线都不动；要修的是测试侧比较口径——把新接线块按先例纳入「点名的自有追加」豁免集合，并把修订依据写进用例注释与断言消息。

- **EXPECT-01 工厂比较口径涵盖公共接口清单一致性接线块（修复后两条比较用例转绿）**：`scripts/tests/config/eslint.config.test.mjs` 的自有追加豁免集合在既有四类（内部库边界块、bin 守护关规则块、逐文件 globals 块、本地栈识别边界接线块）之外，再点名排除 `atb-local/stack-api-manifest-consistency` 接线块；`SC-4.1` 与 `REQ-20261210-001 SC-05` 两条用例通过，该测试文件全绿。豁免只点名该块本身，守护强度不弱化：除点名豁免外，根配置再混入任何其他自有块仍须被同一比较拦下（当前两条红灯正是该拦截在起作用的证据）。
- **已解决部分保持绿（不设新预期编号，随验收确认）**：根 AGENTS 中英文约定文字在位（a606bf1a2），REQ-20261221-005 SC-20 保持通过；新接线块的形态守护（恰好一个块、error 级、files 覆盖 `scripts/lib/stack-support/`）由 REQ-20261221-005 SC-04 继续承担并通过，本单不重复建守护、不放宽该守护。

### 界面设计（不涉及）

#### 界面展示

不涉及界面改动。本单是 lint 配置比较口径与根文档文字的一致性修复，不涉及任何界面布局、交互或状态反馈变化，无需 ui-demo.html 演示。

## 验收说明

1. `node --test scripts/tests/config/eslint.config.test.mjs` 全部通过（修复前实测 34 通过 / 2 失败）（对应 EXPECT-01）。
2. 豁免只点名 `atb-local/stack-api-manifest-consistency` 接线块本身；其形态守护 REQ-20261221-005 SC-04（`scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs` · `testConsistencyRuleWiredAtError`）保持通过，未被放宽或删除（对应 EXPECT-01）。
3. 修订依据可回查：比较 helper 与两条涉事用例的方法级注释、断言消息写明本单编号与修订口径（比照同文件 REQ-20261214-014 / REQ-20261218-002 先例的写法）；断言与比较逻辑不放松——未点名的自有块仍会被深度比较拦下（对应 EXPECT-01）。
4. 已解决部分不回退：`node --test scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs` 全绿，SC-20 通过，AGENTS.md 与 AGENTS_en.md 的约定文字在位（对应 EXPECT-01 验收附带）。
5. `npm run lint` 保持 0 错误 0 警告；本单不引入新依赖。
