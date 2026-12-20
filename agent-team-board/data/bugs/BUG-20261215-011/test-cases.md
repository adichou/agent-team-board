# 测试用例 — BUG-20261215-011 npm 两步验证面板形态下没有「查询版本」与「重试」入口

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。全部用例为黑盒真实行为用例：经发布页签
> 驱动完整生产前后端（检查 → 确认 → 五步动作 → 失败后续跑），只控制 npm / git 环境边界。
> 与 BUG-20261210-005（普通失败形态补查询 / 重试）的差异：本单全部用例在「两步验证面板形态」
>（npm 一步带 `otpRequired` 的确定失败）下驱动——EOTP 拒绝注入使用真实 npm 的规范错误形态
>（code EOTP 行 + 规范句，REQ-20261210-005 实测原样形态），面板才会呈现。

## 用例统计

本条目登记 **5 例新行为红灯用例**（2026-12-15 实测，实现前有效断言红灯，非占位断言），集中在 1 个新测试文件：

| 预期行为 | 用例 | 文件与方法 |
| --- | --- | --- |
| EXPECT-01 两步验证面板形态同样提供「查询版本」 | 3 例（SC-01、SC-02、SC-03） | `scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs` 的 `testOtpPanelProvidesQueryEntryAndReconciles`、`testOtpPanelQueryFailureTurnsPendingAndKeepsEntry`、`testOtpPanelQueryMissingKeepsPanelAndFlag` |
| EXPECT-02 两步验证面板形态同样提供「重试」 | 2 例（SC-04、SC-05） | 同文件 `testOtpPanelRetryReconcilesWithoutReupload`、`testOtpPanelRetryCancelReturnsEntriesAndExclusiveQuery`（SC-05 同时验证 EXPECT-03 的弹窗独占与入口恢复） |
| EXPECT-03 两个入口与验证入口互斥，不并发 | 随 SC-05 验证（不单独计例） | 同上 |

分区与入口：`ui/build` 分区——全部用例经 `i_openBuild` → `i_openBoard`（helper 链：`scripts/tests/lib/lite-build-util.mjs` → `scripts/tests/lib/lite-board.mjs` → `atb serve` 启动 + 共享浏览器导航 `http://127.0.0.1:{port}/?project=…`）满足 ui 入口。npm 仓库用 litenvi 内置模拟（`mgr.command('npm')` 命令钩子打桩 / 放行，`t.after` 复位；view 不拦截、回落内置模拟仓库——查到回版本号、查不到回 E404）；git 远端用 `scripts/tests/lib/publish-remote.mjs` 在「git 命令」边界模拟。独立观测：npm 命令账本（`liteChildProcess.t_calls()`）、发布运行记录落盘（`agent-team-board/runtime/builds/publish-runs/<BPUB>/run.json` 的 `status` / `npmPending` / `steps[npm].otpRequired`）、版本计划落盘（`runtime/builds/versions/<BLD>/version.json` 的 `release.confirmedAt`）。

「人工已在外部发布」的形态表达：注入首次上传让内置模拟仓库实际收到该版本、看板收到的却是规范 EOTP 拒绝——看板视角与 Bug 现场一致（面板呈现、仓库已有该版本而运行记为失败），每个用例先用 `f_assertPanelBaseline` 核对面板形态基线（面板呈现 + 运行 failed + `otpRequired=true` + released 完成 + 已发布落盘 + 恰好一次被拒上传）再触发目标行为。

本轮执行命令（红灯验证与 lint）：

```
cd /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-011 && node --test scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs
cd /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-011 && npx eslint scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs --max-warnings 0
```

红灯与当前状态（如实记录三个阶段）：

1. **首轮分析（run-20261215-130642-222b，实现前）**：2026-12-15 实测 5/5 红、退出码 1、失败类型均为 `ERR_ASSERTION` 断言红灯——SC-01 / SC-04 / SC-05 断言面板形态 `[data-rel-retry-publish]` 计数 0 ≠ 1（当时 `renderReleasePane` 的 `otpRequired` 分支提前返回，不渲染重试入口），SC-01 / SC-02 / SC-03 断言 `[data-rel-query]` 计数 0 ≠ 1（同分支不渲染查询入口）。本单 5 个引用块自该轮登记，路径与方法名未变。
2. **开发实现后交回分析（run-20261215-1038）**：实现已留在工作区（`otpRequired` 分支渲染兜底操作区，含 i18n 接线），其余 4 例通过；SC-05 被实测打回——用例把确认弹窗阶段的取消按钮写成 `#bldRelBack`（「返回」，只在检查未通过 / 发布失败阶段渲染），实际确认弹窗阶段的取消按钮是 `#bldRelCancel`（「取消」），点击等待超时。
3. **本轮（2026-12-15 复核）**：SC-05 控件修正为 `#bldRelCancel` 后实测 **5/5 绿**（`node --test scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs` 退出码 0，pass 5 / fail 0）；`npx eslint scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs --max-warnings 0` 通过（0 错误 0 警告，未调整任何规则 / 配置 / 忽略项）。红灯证据以上述第 1 阶段实测为准，用例断言内容未弱化。

未覆盖范围（如实说明）：浏览器验证等待中、验证码提交中的入口互斥由 REQ-20261210-005 既有用例覆盖（SC-3-01 等断言等待中面板入口禁用；该阶段运行转为执行中、页签整体切换为执行中形态，兜底入口自然不呈现，本单不重复登记）；网页验证等待被取消后的「已取消」面板形态（REQ-20261210-005 SC-7 分支）是否也要兜底入口属来源单范围，本单不覆盖、待确认；查询在途期间的按钮禁用细节属实现层（SC-05 已核弹窗独占口径），由开发按 EXPECT-03 落地后自证；验证码 / 网页验证两条验证出口本身的行为全部由 REQ-20261210-005 既有 12 例覆盖，本单不重复。

### 既有用例影响核查（均保留、不修订）

按预期行为逐条核对了发布流相邻既有用例的输入、断言与入口，确认本单行为落地后其断言仍成立。改动入口为 `scripts/web/build.js` 的 `renderReleasePane`（纯渲染层，`scripts/web/actions/build.mjs` 的 `doNpmQuery` / `retryPublish` 与后端 `i_npmReconcile` 口径不变），按被改渲染面反查全部断言发布页签失败区 DOM 的测试文件：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-1-01 / SC-2-01 / SC-5-01 / SC-5-02 / SC-6-01 / SC-7-01 / SC-8-01（EOTP 面板与两条验证出口） | `npm-otp-req-20261210-005.test.mjs` 各具名用例 | EXPECT-01 / 02 | 修复后同一现场面板下方新增两个兜底入口；这些用例断言对象是面板内验证入口、运行记录与上传账本，均不涉及面板下方是否还有按钮 | 保留不修订：新增入口不改变其任何断言 | `node --test scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` |
| SC-1-02 / SC-1-03 / SC-1-04（非规范 EOTP 形态走普通失败横幅） | 同文件三个具名用例 | EXPECT-01 / 02 | 这些形态不带 `otpRequired` 标记，不走面板分支；修复只改 `otpRequired` 分支的返回内容，普通失败分支（含其重试 / 查询入口）不动 | 保留不修订：分支范围不交集 | 同上 |
| SC-01～SC-05（普通确定失败形态的查询 / 重试） | `publish-reconcile-bug-20261210-005.test.mjs` 各具名用例 | 不涉及 | 其 EOTP 注入用非规范形态（`401 Unauthorized - OTP required`），不呈现面板、走普通失败分支；修复不触碰该分支 | 保留不修订：现场形态不交集 | `node --test scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs` |
| SC-NPM-01～09（待核对形态查询 / 重试 / 取消 / 超时对账） | `publish-npm-req-20261127-003.test.mjs` 各具名用例 | 不涉及 | 待核对形态（`npmPending=true`）的查询入口由既有 `npmPending` 分支渲染，本单不改该分支 | 保留不修订：核查后确认无交集 | `node --test scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` |
| SC-02 / SC-05 的查询失败转待核对后续 | 本文件 SC-02 落入待核对形态后，其行为（再次查询收口等）由上两行既有用例覆盖 | EXPECT-01 | 修复后从面板形态查询失败转入的待核对形态与既有待核对形态共用同一渲染分支与后端口径 | 保留不修订：口径一致，无需新增 | 同上 |

护栏用例不登记、不写入本清单（如「查询不发 publish」「重试不重做已成功步骤」分别由 SC-01～SC-04 的上传账本与推送账本断言顺带覆盖）。

## 具体用例

### EXPECT-01 两步验证面板形态同样提供「查询版本」

- 前置：npm 一步带 `otpRequired` 标记失败（两步验证面板已出现），版本计划已置为「已发布」（released 步完成、`release.confirmedAt` 落盘），运行以失败收尾、`npmPending=false`。
- 用户操作：在面板下方点「查询版本」。
- 预期（正常—仓库已有该版本）：看板向同一仓库查询同一精确版本（`npm view <包名>@<版本> version --registry <仓库>`），查到即把 npm 一步标「仓库已有该版本」、运行置为发布成功，面板消失、页签回到已发布态；不产生任何 npm publish 调用。
- 预期（异常—查询失败）：查询失败（如 EAI_AGAIN）转「npm 发布结果待核对」（`npmPending=true`），保留查询入口可再次查询，不重复提交（与 BUG-20261210-005 EXPECT-01 的查询失败口径一致）。
- 预期（异常—确认不存在）：查询返回版本不存在（E404）时，保持两步验证面板与失败状态（`otpRequired` 标记不丢），面板内两个验证入口保留、错误区如实显示查询结论——可继续走验证后上传。
- 不可改变：查询只读（只发 view，不发 publish）；后端对账出口 `i_npmReconcile` 对该形态本就可用（只要求运行空闲、配置了 npm 仓库、尚未成功），不改其口径。

#### 正常流程

##### SC-01 面板形态提供查询版本入口且查到即收口不重复上传

场景：release-demo@1.2.3 发布确认后 npm 一步以规范 EOTP 形态失败（面板呈现），模拟仓库实际已收到该版本（等同人工已在终端手动发布成功）；点面板下方「查询版本」。实现前红灯：面板形态 `[data-rel-retry-publish]` 与 `[data-rel-query]` 计数均 0≠1（现行 `otpRequired` 分支提前返回、两入口均不渲染）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs",
  "method": "testOtpPanelProvidesQueryEntryAndReconciles"
}
```

#### 异常流程

##### SC-02 面板形态查询失败转待核对并保留再次查询入口

场景：同 SC-01 前置（仓库未实际收到版本），注入仓库查询失败（EAI_AGAIN）后点面板下方「查询版本」。实现前红灯：面板形态查询入口缺失（计数 0≠1）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs",
  "method": "testOtpPanelQueryFailureTurnsPendingAndKeepsEntry"
}
```

##### SC-03 面板形态查询确认不存在时面板保留且标记不丢

场景：同 SC-02 前置，查询放行内置模拟仓库（E404，确认该版本尚未发布）。实现前红灯：面板形态查询入口缺失（计数 0≠1）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs",
  "method": "testOtpPanelQueryMissingKeepsPanelAndFlag"
}
```

### EXPECT-02 两步验证面板形态同样提供「重试」

- 前置：同 EXPECT-01（面板形态、版本已发布、运行失败收尾）。
- 用户操作：点面板下方「重试」。
- 预期（正常）：与普通失败形态一致——重新检查、再次确认后从 npm 一步继续，已成功步骤不重做（main 全量测试、写回、打包、推送不重做），上传前先向同一仓库查询同一精确版本（BUG-20261210-005 EXPECT-02 口径）：查到即直接收口不再上传；确认不存在才恰好上传一次。
- 预期（异常）：重新检查不通过或用户取消确认时，回到面板形态，运行状态、`otpRequired` 标记与已发布状态不变。
- 不可改变：重试必须经完整的重新检查与二次确认；确认弹窗开着时查询入口由弹窗独占，不在面板重复渲染（现行 `flowOpenHere` 口径）。

#### 正常流程

##### SC-04 面板形态重试先查询并直接收口不再上传

场景：同 SC-01 前置（仓库已有该版本），点面板下方「重试」→ 重新检查 → 再次确认。实现前红灯：面板形态重试入口缺失（`[data-rel-retry-publish]` 计数 0≠1）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs",
  "method": "testOtpPanelRetryReconcilesWithoutReupload"
}
```

#### 异常流程

##### SC-05 重试弹窗独占查询入口且取消后面板形态入口恢复

场景：同 SC-03 前置，点面板下方「重试」打开确认弹窗后点「取消」（`#bldRelCancel`，确认弹窗阶段的取消按钮；`#bldRelBack` 只在检查未通过 / 发布失败阶段渲染——开发实测反馈后于 2026-12-15 修正用例控件）取消。实现前红灯：面板形态重试入口缺失（计数 0≠1）。断言含 EXPECT-03 口径：弹窗打开期间页面无「查询版本」入口（弹窗独占）、取消后两兜底入口恢复且运行状态不变。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs",
  "method": "testOtpPanelRetryCancelReturnsEntriesAndExclusiveQuery"
}
```

### EXPECT-03 两个入口与验证入口互斥，不并发

- 前置：面板形态。
- 预期（正常）：浏览器验证等待中、验证码提交中、查询进行中、重试流程进行中，四种在途状态同一时刻只存在一种，其余入口禁用；新增的两个兜底入口纳入同一禁用集合——浏览器验证等待 / 验证码提交阶段运行转为执行中、页签整体切换为执行中形态，兜底入口不呈现（比禁用更强，同样满足互斥）；重试流程进行中查询入口由确认弹窗独占、不在面板重复渲染。
- 预期（异常）：在途状态被取消或结束后，入口恢复可用（SC-05 断言取消确认后两兜底入口恢复；浏览器验证等待被取消后的已取消形态属 REQ-20261210-005 SC-7 范围，本单不改其口径）。
- 不可改变：不并发两条发布进程（REQ-20261210-005 现状）；网址与验证码不落盘。
- 豁免专用用例：该预期的互斥口径由 SC-05（弹窗独占 + 取消恢复）与 REQ-20261210-005 既有用例（验证等待中入口禁用）共同覆盖，本单无需再立专用用例——新增两入口在执行中形态不呈现是渲染分支的必然结果，独立立例只会重复断言同一渲染事实。
