# 设计 — BUG-20261216-013 全量测试偶发红灯：SC-08 登录等待中取消后即时断言「登录 npm」按钮数为 0，重跑第 1 轮转通过

> 由 Agent 在分析阶段完善（2026-12-16，AI 分析 refine-18）；人可随时批注。

## 结论

本单不做任何代码修复：登记时报告的失败对象（旧发布页签的 SC-08 用例与「登录等待中取消」交互链路）已在 BUG-20261216-013 登记之后、本单分析之前，随 REQ-20261215-004「发布模块整体流程优化」的重构从当前 dev 整体删除。本单以文档完善与结论归档收尾，不登记红灯用例，交人工核对。

## 引入来源（源单）

- 引入来源：BUG-20261215-009（编号经 `atb show` 核验真实存在，状态 merged）
- 关联方式：BUG-20261215-009 引入了失败区「登录 npm」入口、登录等待面板、取消登录链路（前端 doNpmLoginCancel、服务端 login-cancel 接口）及其用例文件 `scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs`；本 Bug 的偶发红灯就出现在该用例的 SC-08「登录等待中取消回到失败终态且可再次登录」（416 行，断言在 435 行）。该用例的即时计数断言在没有等待的情况下对渲染时序敏感，是本单报告的脆弱点。

## 根因分析

### 登记时的方向推断（历史记录，保留）

点「取消」后前端先置 loginOpen=false 并渲染、再 POST login-cancel 终止登录进程、随后 ensureReleaseData(true)+refresh()+render() 重渲染（`scripts/web/actions/build.mjs` doNpmLoginCancel）；失败区「登录 npm」主按钮只在 loginOpen 为假时渲染（`scripts/web/build.js:1702`）；用例 435 行即时 count 无等待——若 refresh 取回的服务端发布数据在取消处理完成前仍带 loginOpen=true，重渲染会短暂隐藏按钮，计数读为 0。合回三单（BUG-20261216-002/003/004）已排查与本例无关联。

### 现状核查结论（本单分析补充，对象已移除）

在当前 dev（工作区分支 atb/BUG-20261216-013，基点与 dev tip 同为 e12f60aa8）上核查，登记时的对象已随 REQ-20261215-004 重构删除：

- 测试文件：`scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs` 已被提交 1d977638e（REQ-20261215-004 的 test 提交，2026-12-16 14:28:58 +0800，463 行整体删除）删除；被测提交 d6604d5dd 上该文件存在（已用 git 核实），故历史现象真实、当前不可复现。
- 前端：`scripts/web/build.js`、`scripts/web/app.js`、`scripts/web/actions/` 全部源码中检索不到 loginOpen、doNpmLoginCancel、npmLogin、login-cancel 等登录链路标识——旧 UI 的登录入口与取消交互不再存在。
- 服务端：`scripts/lib/build-publish.mjs`、`scripts/lib/build-publish-api.mjs` 无登录等待/取消接口；新发布流程只有 config / state / from-build / run 启动 / web-auth 等接口。
- 新流程替代测试：REQ-20261215-004 新增 `scripts/tests/ui/build/release-*-req-20261215-004.test.mjs` 系列（diff、信息页签、计划创建、发布契约、运行步骤、稳定性等），其中发布契约用例把 BUG-20261215-009 的两项修复行为（凭证失效定性、网页验证 script 启动失败分流）按「沿用」口径钉在新流程接口契约上，全部以等待运行终态（succeeded / failed / canceled 轮询）断言，不含「操作后立即读 DOM 计数」的断言形态。

时间线核对：全量测试失败日志为 2026-12-16T05:59Z（北京时间 13:59，被测提交 d6604d5dd）；BUG-20261216-013 登记于 06:07Z；REQ-20261215-004 的重构提交合入于北京时间 14:28——即登记在前、对象删除在后，登记时的信息是准确的，只是随后上游重构改变了现场。

结论：登记时提出的「取消后按钮被刷新短暂遮蔽是否为真实产品竞态」无需再复核——旧 UI 已整体移除，疑问失去对象；用例侧「加等待修复」同样失去对象。调用链核查（分析四道检查的步骤四）确认当前代码无该链路的其他使用点残留。

### 附带发现（不在本单修复范围）

`scripts/web/i18n.js` 中 BUG-20261215-009 的部分界面词条（「登录 npm」「去登录」「等待登录中…」「正在等待 npm 给出登录网址…」「登录只在本机完成 npm 登录，不会上传；重试只补做 npm 一步。」等）在全源码检索中已无代码引用（`scripts/lib/build-publish.mjs` 仅注释提及），属重构遗留的死文案。清理涉及中英文同步与 i18n 测试，超出本单范围，已在 README「未覆盖范围」建议另行登记。

## 方案

不做代码改动。本单的「修复」是把上述现状结论查实并归档：

1. README 按 Bug 三段式完善（结论、问题现象、复现步骤、预期行为、界面展示、未覆盖范围），历史事实与现状结论分开陈述，不把「对象已移除」写成「已修复」。
2. test-cases.md 按预期行为分组登记核查结论与豁免理由；本单无新行为，不登记红灯用例，`refine done` 走 `--no-red-tests` 口径交人工核对。
3. 实跑新发布流程契约用例（release-publish-auth-req-20261215-004.test.mjs）作为「既有用例不受影响」的执行证据，结果记录在 test-cases.md。

**开源选型（REQ-20260909-015）**：本单无代码改动，不引入任何开源库，不创建 licenses.md。

## 实施记录（开发轮，2026-12-17）

按设计做完复核，本单维持「无代码改动」结论，开发轮只做验证与证据留痕：

1. EXPECT-01 验收条件逐项复核成立（工作区分支 atb/BUG-20261216-013，已合并 dev）：旧测试文件 `publish-npm-auth-bug-20261215-009.test.mjs` 不存在；删除提交 1d977638e（2026-12-16 14:28:58 +0800）核实存在，该提交整体删除 463 行；`scripts/web/` 全部源码与 `scripts/lib/build-publish.mjs`、`build-publish-api.mjs` 检索 loginOpen / doNpmLoginCancel / login-cancel / npmLogin 无残留——与分析轮「根因分析 › 现状核查结论」一致。
2. 静态检查 `npm run lint`（--max-warnings 0）通过，退出码 0。
3. 实跑本单关联用例 `release-publish-auth-req-20261215-004.test.mjs`：SC-AUTH-01、SC-WEB-01 两用例全部通过（fail 0，总耗时约 1.8 秒，退出码 0），作为 EXPECT-02 的执行证据；命令与结果已登记 test-cases.md「本轮执行记录 › 开发轮复核」。
4. 未新增用例、未改任何源码与 lint 规则；test-cases.md 用例统计不变（总数 0，两条预期行为均为豁免专用用例口径）。

## 风险与边界

- 本单结论依赖本地核查：全量测试日志（`agent-team-board/runtime/dispatch/fulltest-2026-12-16T05-59-17-544Z.log`）与被测提交 d6604d5dd 均为本地留存，可复核但不在 git 内共享；日志行号以当前文件内容为准。
- i18n 死文案清理已明确划出本单范围，避免借分析轮顺手改文案、打断中英文同步基线。
- 若人工希望在新发布流程界面层额外钉住「发布失败后重试入口稳定可用」的行为，应另行登记，不在本单扩大。
