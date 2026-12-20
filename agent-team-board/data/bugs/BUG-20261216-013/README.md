# BUG-20261216-013 全量测试偶发红灯：SC-08 登录等待中取消后即时断言「登录 npm」按钮数为 0，重跑第 1 轮转通过

- 状态：accepted（AI 分析完善中）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T06:07:55.907Z

## 结论（先读这里）

登记时报告的失败对象已经不存在了。2026-12-16 14:28（北京时间）合入的 REQ-20261215-004「发布模块整体流程优化」把旧发布页签连同本 Bug 指向的内容整体删除：失败用例所在的测试文件 `scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs` 已删除，前端已无「登录 npm」按钮、登录等待面板与取消登录链路，服务端已无登录取消接口。

因此本单在当前 dev 上没有可实施的修复对象，也不登记任何红灯用例；登记时留下的「取消后按钮被刷新短暂遮蔽是否为真实产品竞态、需开发复核」的疑问，随对象移除一并消失。本单按文档归档处置收尾，结论与证据交人工核对（证据清单见 design.md「根因分析」）。

## 问题现象

以下为登记时的历史事实（当时有效，现状见上节结论）：

- 全量测试（日志 `agent-team-board/runtime/dispatch/fulltest-2026-12-16T05-59-17-544Z.log` 第 5935 行附近，被测提交 d6604d5dd）中，SC-08「登录等待中取消回到失败终态且可再次登录」（原文件 `scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs:416`）失败于第 435 行断言「取消后可再次登录」：取消后「登录 npm」按钮计数期望 1 实际 0（EXPECT-03 异常—用户取消）；同用例前两条断言（运行回到 failed 终态、版本保持已发布）已通过。
- 该轮失败用例重跑第 1 轮即转通过（调度留痕 fulltestRun.rerun.passedOnRerun）。
- 偶发、未稳定复现：该用例自 BUG-20261215-009 合回起共经历 4 轮全量（12-16 00:34 / 02:55 / 03:22 / 05:59），前 3 轮 ok、本轮首轮失败后重跑即绿——时序偶发，非确定性回归。
- 登记时原因未定位，方向推断：点「取消」后前端先置 loginOpen=false 并渲染、再 POST login-cancel 终止登录进程、随后 ensureReleaseData(true)+refresh()+render() 重渲染（`scripts/web/actions/build.mjs` doNpmLoginCancel）；失败区「登录 npm」主按钮只在 loginOpen 为假时渲染（`scripts/web/build.js:1702`），用例在取消后立即读按钮计数（f_waitFailure 只等失败告警可见，435 行即时 count 无等待）——若 refresh 取回的服务端发布数据在取消处理完成前仍带 loginOpen=true，重渲染会短暂隐藏按钮，计数读为 0。确定的脆弱点是用例 435 行无等待的即时断言。
- 合回三单（BUG-20261216-002/003/004）产品改动仅 scripts/atb.mjs、scripts/lib/batch.mjs、scripts/lib/core-base.mjs 与两个无关测试文件，不涉发布 UI 与登录链路，与本例无关联（登记时已排查）。
- 登记前已 atb list --type bug 查重，无既有 Bug 覆盖本例；按 REQ-20261215-001 口径本轮仍有 17 例保留失败、转通过不自动建单，故人工登记。

## 复现步骤

以下步骤仅在历史被测提交上可复核；当前 dev（e12f60aa8）上这些前提已不存在（测试文件与登录取消链路已删除），现象不可在当前代码上复现。

1. 准备环境与数据：检出被测提交 d6604d5dd（该提交包含旧发布页签与测试文件 `scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs`，已核实该文件在此提交存在）。
2. 从实际入口执行操作：运行该测试文件的 SC-08 用例（单跑 `node --test scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs` 或全量 `npm test`）。用例操作序列：到凭证失效失败区 → 点「登录 npm」（登录挂起等待网址）→ 点「取消」→ 立即读「登录 npm」按钮计数。
3. 记录出现问题的位置及结果：第 435 行断言「取消后可再次登录」期望按钮计数 1 实际 0，用例红灯；偶发出现（约 4 轮全量出现 1 次），失败后重跑第 1 轮即转通过。

## 预期行为

### EXPECT-01 修复对象已随发布模块重构移除（处置性结论）

登记时报告的脆弱断言与其所属旧发布页签已从当前 dev 删除，本单无代码修复动作，登记时的「产品取消时序竞态是否真实存在、需产品修复」的疑问随之失效。

验收条件（可在当前 dev 上核对，证据清单见 design.md）：

- `scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs` 在当前 dev 不存在（删除提交 1d977638e）。
- 前端 `scripts/web/`（build.js、app.js、actions/）与服务端 `scripts/lib/build-publish.mjs`、`build-publish-api.mjs` 中无登录等待、取消登录（loginOpen / doNpmLoginCancel / login-cancel）的任何代码。

### EXPECT-02 新发布流程既有用例不含同类脆弱断言，本单不修订任何用例

新发布流程的契约用例（`scripts/tests/ui/build/release-*-req-20261215-004.test.mjs` 系列）以接口驱动并等待发布运行终态（succeeded / failed / canceled 轮询），不存在被删 UI 那种「操作后立即读 DOM 计数」的断言，因此既有用例无受影响项。

验收条件：`release-publish-auth-req-20261215-004.test.mjs` 在本工作区实跑通过（本轮已执行，命令与结果记录在 test-cases.md「用例统计」）。

### 界面设计

#### 界面展示

不涉及界面改动。本单报告的旧发布页签「登录 npm」按钮、登录等待面板与取消交互已随 REQ-20261215-004 重构整体删除（见 EXPECT-01），当前 dev 上没有与本单相关的界面，无需界面演示。

## 未覆盖范围

- 旧 UI「登录等待中取消后入口稳定重新可用」这一行为不再覆盖：行为所属旧发布页签已删除，无法在新代码上验证；新发布流程失败后的重试入口已由 REQ-20261215-004 的契约用例以终态等待断言覆盖。如人工认为需要在界面层额外钉住该行为，另行登记。
- `scripts/web/i18n.js` 中 BUG-20261215-009 遗留的界面词条（「登录 npm」「去登录」「等待登录中…」等）已无代码引用，属残留死文案；不属于本单修复范围，建议另行登记清理（清理时须按中英文同步规则同步两语言并跑 i18n 相关测试）。
