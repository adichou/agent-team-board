# BUG-20261216-013 用例

## 用例统计

- 总数：0。本单无新增可执行用例，登记红灯用例 0。
- 原因：本单登记的失败对象（旧发布页签 SC-08 用例与「登录等待中取消」交互）已随 REQ-20261215-004 重构从当前 dev 整体删除（证据清单见 design.md「根因分析」），当前代码上没有本单新行为可断言，不存在可登记的红灯用例；`refine done` 按无红灯用例口径（`--no-red-tests`）提交人工核对。
- 各预期行为对应：EXPECT-01 豁免专用用例（对象已移除）；EXPECT-02 豁免专用用例（既有用例不受影响，非本单新行为）。

### 用例影响核查（既有用例受影响清单）

受影响既有用例：0。核查范围与依据：

- 按「改动入口反查全部调用方」的口径核查：本单不改任何入口与代码；删除对象属于上游 REQ-20261215-004 已完成的动作。在当前 dev 上检索登录链路标识（loginOpen、doNpmLoginCancel、login-cancel）覆盖前端 `scripts/web/` 全部源码与服务端 `scripts/lib/build-publish*.mjs`，均无残留调用点。
- 逐个核对了 REQ-20261215-004 新增的替代测试文件（release-diff / release-info-tabs / release-plan-create / release-publish-auth / release-run-steps / release-stability 等 `*-req-20261215-004.test.mjs`）：均以接口驱动并等待发布运行终态（succeeded / failed / canceled 轮询断言），不存在被删 UI 的「操作后立即读 DOM 计数」断言形态，不受本单影响。
- 被删除的 `publish-npm-auth-bug-20261215-009.test.mjs` 中的其余用例（SC-01～SC-07 等）随旧发布页签一并淘汰，由 `release-publish-auth-req-20261215-004.test.mjs` 的接口契约用例承接两项携带行为（凭证失效定性、网页验证 script 启动失败分流）；测试文件删除时历史引用不保留，承接关系按 REQ-20261215-004 用例文档为准。

### 本轮执行记录

**分析轮（2026-12-16）**

- 命令：`node --test scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs`（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-013，先 `npm ci` 装齐依赖）
- 结果：2026-12-16 实跑，2 个用例全部通过（SC-AUTH-01、SC-WEB-01，fail 0，总耗时约 1.8 秒，退出码 0）。该执行仅为 EXPECT-02「既有用例不含同类脆弱断言、当前为绿」的核查证据，不是本单新行为的验证。

**开发轮复核（2026-12-17，工作区分支 atb/BUG-20261216-013，先 `npm install` 装齐依赖）**

- EXPECT-01 验收条件逐项核对成立：旧测试文件 `publish-npm-auth-bug-20261215-009.test.mjs` 在当前工作区不存在；删除提交 1d977638e（2026-12-16 14:28:58 +0800，463 行整体删除）经 git 核实存在；`scripts/web/` 全部源码与 `scripts/lib/build-publish.mjs`、`build-publish-api.mjs` 检索 loginOpen / doNpmLoginCancel / login-cancel / npmLogin 均无残留。
- 静态检查：`npm run lint`（--max-warnings 0）通过，退出码 0。
- 命令：`node --test scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs`，2 个用例全部通过（SC-AUTH-01、SC-WEB-01，fail 0，总耗时约 1.8 秒，退出码 0）。结论与分析轮一致，仍只是 EXPECT-02 的核查证据。

## 具体用例

### EXPECT-01 修复对象已随发布模块重构移除

#### 正常流程

豁免专用用例：登记时报告的用例文件与交互链路已从当前 dev 删除（删除提交 1d977638e），当前代码上无可执行断言对象；本项验收以 README 验收条件与 design.md 证据清单（git 提交核对 + 全源码检索）代替，人工可按清单复核。

### EXPECT-02 新发布流程既有用例不含同类脆弱断言

#### 正常流程

豁免专用用例：本项核查对象是 REQ-20261215-004 的既有契约用例（归属该单），其行为非本单新行为；本轮已实跑 `release-publish-auth-req-20261215-004.test.mjs` 通过（见上方执行记录），用例说明与登记见该单自身用例文档，此处不重复登记。

## 场景登记

- SCEN-01 登录等待中取消后「登录 npm」入口稳定重新可用（处置：UC-01）——登记时报告的核心场景，行为所属旧发布页签已随 REQ-20261215-004 删除，转入未覆盖范围；现状处置结论见 README「EXPECT-01 修复对象已随发布模块重构移除」。
- SCEN-02 失败用例重跑转通过的偶发时序（处置：UC-02）——现象为旧链路上的偶发竞态，当前代码无该链路；新流程契约用例以终态等待断言规避同类脆弱形态，无需再钉；既有用例核查结论见 README「EXPECT-02 新发布流程既有用例不含同类脆弱断言」。

## 未覆盖范围

- UC-01（承接 SCEN-01）旧 UI「取消登录后入口稳定恢复」行为不再覆盖：行为所属旧发布页签已随 REQ-20261215-004 删除，无法在新代码上验证；新流程失败后的重试入口已由 REQ-20261215-004 契约用例以终态等待断言覆盖。（结论：不处理——覆盖对象已随上游重构删除，本单无对应行为可验证；如人工认为需在界面层额外钉住，另行登记）
- UC-02（承接 SCEN-02）旧链路偶发时序竞态的复现性验证不再覆盖：链路已删除、现象不可在当前代码复现；登记时的日志与重跑留痕仅作历史证据。（结论：不处理——现象载体已删除，历史证据已在 README/design 归档，无再验证对象）
- UC-03 `scripts/web/i18n.js` 遗留死文案清理（「登录 npm」「去登录」「等待登录中…」等 BUG-20261215-009 词条已无代码引用，见 design.md「附带发现」）。（结论：不处理——清理涉及中英文同步与 i18n 测试，超出本单范围且无行为影响，建议人工另行登记清理）
