# 设计 — REQ-20261218-008 lint 规则指引按技术栈通用化，不再写死 JS

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

任务提示词的 lint 规则指引两句话目前由 `scripts/lib/eslint-policy.mjs` 的 `i_jsRuleInstructions` 提供：只判 `package.json` 存在即输出，文案写死 `eslint.config.mjs`。上游把「项目是什么栈、lint 配置在哪」收成了统一来源——[REQ-20261218-002](../REQ-20261218-002/README.md) 的语言路由与 [REQ-20261218-003](../REQ-20261218-003/README.md) 的各栈 `package-info`；两者已按人工决策（[REQ-20261218-011](../REQ-20261218-011/README.md)，已合回主分支）落地为**静态路由**口径：契约文件导出统一 i_ 前缀，`lang-router.mjs` 静态导入各栈文件并按语言 switch 分发，路由返回的栈对象方法名保持裸名，动态加载器与语言登记表删除。本单把提示词改为消费这套静态路由能力。

## 方案

- **`eslint-policy.mjs` 内部改造**：`i_jsRuleInstructions` 改名为通用方法（如 `i_lintRuleInstructions`，不带 `js` 字样），从 `./stack-support/lang-router.mjs` 导入 `i_getLanguage` 与 `i_stackOf`，装配逻辑改为：`i_getLanguage(projectRoot)` 取主栈语言名 → 空则返回 `[]`（SPEC-05）→ 经静态路由 `i_stackOf(语言名)['package-info']` 的裸名方法 `getLintConfigFile(projectRoot)` 取 lint 配置文件（不直接导入 `stack-support/<lang>/package-info.mjs` 契约文件，REQ-20261218-003 / 011 口径）→ 返回空则返回 `[]`（SPEC-04）→ 取到则按模板拼两句话（SPEC-02）。模块头注释同步改写（原「Swift 不进入本模块」的说法不再成立）。
- **提示词模板**：`<语言显示名> 项目规范（任务创建时快照）：` + `检测规则以项目 <配置文件名>（atb-eslint-plugin createConfig 工厂接线）为准；执行前先运行实际 lint，不得修改规则、配置或忽略项来消除诊断。` 语言显示名映射 js → JS、ts → TypeScript；括注逐字保留，不做实际接线检测（人工作答 q1）。JS 项目 mjs 配置时输出与现状逐字一致（回归）。
- **调用方 `litenvi-policy.mjs`**：两处调用（v1 与 v2 分支）只改导入与调用名，装配位置与拼接顺序不变；栈能力取用收在 `i_lintRuleInstructions` 内部。
- **上游依赖时序（2026-12-18 复核）**：REQ-20261218-002 已合入主分支 fix-timer（语言路由随 REQ-20261218-011 改为静态路由，识别导出 i_ 前缀）；REQ-20261218-003 已实现、待合回（三份 `package-info.mjs`、路由登记与启动门禁必选方法表已在其条目工作区完成）。本单开发在 003 合回后进行，接口签名与查找顺序以 003 README 为准；003 合回前本单红灯用例保持红灯，属预期。

## 风险与边界

- 混合项目（package.json + Package.swift）主栈为 Swift 时指路行消失：这是「按主栈判定、不回落」的直接后果（i_getLanguage 主栈顺序 swift → ts → js），不是回归；README SPEC-01 已写明。若后续要为混合项目保留各栈指引，另立条目。
- 静态路由口径（REQ-20261218-011）：栈目录契约文件不对外公开为包入口（package.json 无 exports 段），调用方与用例不直接导入契约文件取用 i_ 导出——本单红 / 绿用例全部经 `atb refine next` 领取回执断言（用例文件已落实，无需改动断言入口）；主栈 Swift 取不到 lint 配置由 swift 栈 `package-info` 的 `getLintConfigFile` 固定返回空承载（003）。
- 工厂接线括注在未接入 atb-eslint-plugin 的项目里不准确，属现状口径延续，纠正不在本单（人工作答 q1）。
- 本单不执行 lint，不解析 lint 命令 `--config`；lint 命令由 REQ-20261218-005 承担。

**开源选型（REQ-20260909-015）**：本单为既有内部模块的文案与取值来源改造，不引入新依赖；无合适开源库可替代——改动对象是 ATB 自身提示词装配逻辑，非通用能力。未使用开源库，不创建 licenses.md。

## 实施记录（2026-12-18 开发轮）

按方案落地，改动两文件（均在条目工作区，认领时系统已把工作区同步到 fix-timer，上游 002 / 003 / 011 就位）：

- `scripts/lib/eslint-policy.mjs`：`i_jsRuleInstructions` 改名为 `i_lintRuleInstructions`；改为从 `./stack-support/lang-router.mjs` 导入 `i_getLanguage` 与 `i_stackOf`，装配链为「主栈语言（空返回空数组，SPEC-05）→ 栈对象 `package-info` 组裸名方法 `getLintConfigFile`（空返回空数组，SPEC-04）→ 按模板拼两句话（SPEC-02，括注逐字保留）」；模块头注释同步改写（原「Swift 不进入本模块」不再成立）；不再直接判 `package.json` 存在，`fs` / `path` 导入随之移除。
- `scripts/lib/litenvi-policy.mjs`：导入与 v1 / v2 两处调用改用 `i_lintRuleInstructions`，装配位置与拼接顺序不变（SPEC-03）；`i_litenviInstructions` 头注释中「JS 规则指引」同步改为「lint 规则指引」。`i_applyLitenviPrompt` 的既有去重守卫未动（四个调用方传入的都是不含指路行的新拼提示词，守卫不触发，JS / TS 行为均不受影响）。

验证（v2 口径：lint + 本单关联用例）：`npm run lint` 0 错误 0 警告；`node --test scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` 实现前 4 红（SC-01～04，均为断言红灯非加载错误）3 绿（护栏 SC-05～07），实现后 7 例全绿并连续三轮复跑全绿；受影响既有用例不回归——`scripts/tests/ui/setting/litenvi-req-20261031-001.test.mjs` 5/5（含 SC-LITENVI-04，分析轮已按处置表补种 `eslint.config.mjs`）、`scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 4/4（处置表标注不受影响，实测通过）。开发未新增用例，test-cases.md 无需补登记。
