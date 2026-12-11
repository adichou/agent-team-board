# 测试用例 — BUG-20261210-005 npm 一步确定失败后无法收口（无查询入口、重试不查仓库）

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。全部用例为黑盒真实行为用例：经发布页签
> 驱动完整生产前后端（检查 → 确认 → 五步动作 → 失败后续跑），只控制 npm / git 环境边界。

## 用例统计

本条目登记 **5 例新行为红灯用例**（2026-12-11 实测，实现前有效断言红灯，非占位断言），集中在 1 个新测试文件：

| 预期行为 | 用例 | 文件与方法 |
| --- | --- | --- |
| EXPECT-01 npm 一步失败后可向仓库查询收口（不重复上传） | 2 例（SC-01、SC-02） | `scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs` 的 `testQueryEntryAfterDefiniteFailureReconciles`、`testQueryFailureTurnsPendingAndKeepsEntry` |
| EXPECT-02 重试上传前先向仓库查询同一精确版本 | 3 例（SC-03、SC-04、SC-05） | 同文件 `testRetryReconcilesWithoutUploadWhenVersionExists`、`testRetryQueriesBeforeUploadWhenVersionMissing`、`testRetryQueryFailureStaysPendingWithoutUpload` |

分区与入口：`ui/build` 分区——全部用例经 `i_openBuild` → `i_openBoard`（helper 链：`scripts/tests/lib/lite-build-util.mjs` → `scripts/tests/lib/lite-board.mjs` → `atb serve` 启动 + 共享浏览器导航 `http://127.0.0.1:{port}/?project=…`）满足 ui 入口。npm 仓库用 litenvi 内置模拟（`mgr.command('npm')` 命令钩子打桩 / 放行，`t.after` 复位）；git 远端用 `scripts/tests/lib/publish-remote.mjs` 在「git 命令」边界模拟。独立观测：npm 命令账本（`liteChildProcess.t_calls()`）、发布运行记录落盘（`agent-team-board/runtime/builds/publish-runs/<BPUB>/run.json`）、版本计划落盘（`runtime/builds/versions/<BLD>/version.json` 的 `release.confirmedAt`）。

「人工已在外部发布」的形态表达：注入首次上传让内置模拟仓库实际收到该版本、看板收到的却是明确拒绝（EOTP）——看板视角与 Bug 现场一致（仓库已有该版本而运行记为确定失败、npmPending=false），每个用例先用 `f_assertRejectedBaseline` 核对操作前基线再触发目标行为。

本轮执行命令（红灯验证与 lint）：

```
cd /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-005 && node --test scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs
cd /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-005 && npx eslint scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs --max-warnings 0
```

红灯现状（2026-12-11 实测，5/5 红、退出码 1、失败类型均为 `ERR_ASSERTION` 断言红灯）：

- SC-01 / SC-02：确定失败失败区 `[data-rel-query]` 计数 0 ≠ 1（现行只在 npmPending=true 时渲染查询入口）；
- SC-03：重试后 publish 调用 2 ≠ 1（现行重试不查仓库、直接再次上传且再次被拒）；
- SC-04：第二次上传前无 `npm view`（账本中 viewIdx=-1，现行上传前不查询）；
- SC-05：`run.npmPending` false ≠ true（现行重试查询失败路径不存在，直接再次上传并保持确定失败）。

lint 现状：`npx eslint scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs --max-warnings 0` 通过（0 错误 0 警告，未调整任何规则 / 配置 / 忽略项）。

未覆盖范围（如实说明）：待核对形态（npmPending=true）的查询收口与查询失败保留入口由既有用例 SC-NPM-05 / SC-NPM-08 覆盖（现行已绿），本单不重复登记；对账查到版本后的「发布确认落账失败」是 `f_npmReconcile` 既有异常分支，本单未单独登记；「查询版本」在途期间的重复点击防护属实现细节，依赖开发按 EXPECT-01 界面状态反馈落地后由开发用例评估。

### 既有用例影响核查（均保留、不修订）

按预期行为逐条核对了发布流相邻既有用例的输入、断言与入口，确认本单行为落地后其断言仍成立：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-NPM-03 仓库拒绝后保留已发布 | `publish-npm-req-20261127-003.test.mjs` / `testRejectNpm` | EXPECT-01 | 修复后同场景失败区会新增「查询版本」按钮；该用例断言（弹窗关闭、失败原因可见、仅一次上传、版本保持已发布）均不涉及查询入口 | 保留不修订：新增入口不改变其断言对象 | `node --test scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` |
| SC-NPM-05 / SC-NPM-08 查询失败 / 再次查询收口 | 同文件 `testQueryFailureNpm`、`testQueryTwiceNpm` | EXPECT-01 | 待核对形态（npmPending=true）行为保持现状（查询入口本就渲染） | 保留不修订：EXPECT-01 明确待核对形态沿用 SPEC-04 现状 | 同上 |
| SC-NPM-07 查询确认不存在后重试上传成功 | 同文件 `testRetryAfterMissingNpm` | EXPECT-02 | 修复后重试会在上传前多一次 `npm view`（E404）；该用例只断言 publish 次数（2）、E404 后转明确失败与最终落盘，未断言 view 次数 | 保留不修订：新增的预查不改变其任何断言 | 同上 |
| SC-NPM-01/02/04/06/09（确认、取消、超时对账、预检拦截、防重复提交） | 同文件各具名用例 | 不涉及 | 不经过「确定失败后的失败区」与「重试续跑 npm」路径 | 保留不修订：核查后确认无交集 | 同上 |
| 发布前置与五步动作类（`publish-push-req-20261201-010`、`publish-version-req-20261201-004`、`main-full-test-req-20261201-009` 等） | 各文件具名用例 | 不涉及 | EXPECT-02 明确重试仍走完整检查与二次确认、已成功步骤不重做（现状不变） | 保留不修订：本单不改变重试的步骤范围 | `node --test scripts/tests/ui/build/publish-push-req-20261201-010.test.mjs` 等 |

护栏用例不登记、不写入本清单（如「查询版本不发 publish」由 SC-01 / SC-02 / SC-05 的上传次数断言顺带覆盖）。

## 具体用例

### EXPECT-01 npm 一步失败后可向仓库查询收口（不重复上传）

- 前置：发布运行已把版本计划置为「已发布」（main、dev 推送成功），npm 一步以「仓库明确拒绝」失败结束（npmPending=false，如 401 / EOTP、E403 同版本冲突）；此时不论仓库里是否已有该版本（典型场景是用户已在外部手动发布成功）。
- 用户操作：在该版本发布页签失败区点「查询版本」。
- 预期（正常）：看板向同一仓库查询同一精确版本（`npm view <包名>@<版本> version --registry <仓库>`）——查到即把 npm 一步标为「仓库已有该版本」、运行置为发布成功（succeeded），版本计划保持「已发布」；全程不产生新的 npm publish 调用。
- 预期（异常—查询失败）：仓库查询失败（网络中断、仓库不可用等）时，运行转「npm 发布结果待核对」（npmPending=true），失败提示改为待核对并保留「查询版本」入口可再次查询；同样不产生新的上传。
- 预期（异常—确认不存在）：查询返回版本不存在（E404）时，保持明确失败与可重试状态，提示可修正后重试。
- 不可改变：「查询版本」只读（只发 view，不发 publish）；确定失败（npmPending=false）与待核对（npmPending=true）两种失败形态都必须提供查询入口——待核对形态沿用 REQ-20261127-003 SPEC-04 现状，确定失败形态是本单补齐的部分。

#### 正常流程

##### SC-01 确定失败后提供查询版本入口且查到即收口不重复上传

场景：release-demo@1.2.3 发布确认后 npm 一步被仓库明确拒绝（EOTP），模拟仓库实际已收到该版本（等同人工已在外部发布成功）；发布页签失败区点「查询版本」。实现前红灯：确定失败失败区只有「重试」，`[data-rel-query]` 计数 0≠1。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs",
  "method": "testQueryEntryAfterDefiniteFailureReconciles"
}
```

#### 异常流程

##### SC-02 确定失败后查询失败转待核对并保留再次查询入口

场景：同 SC-01 前置，点「查询版本」时注入仓库查询失败（EAI_AGAIN）。实现前红灯：同上，查询入口缺失。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs",
  "method": "testQueryFailureTurnsPendingAndKeepsEntry"
}
```

### EXPECT-02 重试上传前先向仓库查询同一精确版本

- 前置：npm 一步确定失败（npmPending=false），用户点「重试」，重新检查并再次确认。
- 预期（正常—查到即收口）：重新执行到 npm 一步时，先向同一仓库查询同一精确版本——查到即直接按「仓库已有该版本」收口（npm 一步成功、运行置为发布成功、版本计划保持已发布），不再执行 npm publish。
- 预期（正常—确认不存在）：查询确认版本不存在（E404）后，按现行流程恰好执行一次 npm publish；上传成功即收口，再次失败按明确失败展示原因。
- 预期（异常—查询失败）：重试时仓库查询失败的，按「结果待核对」处理（npmPending=true）、不执行上传，保留「查询版本」入口。依据：沿用 REQ-20261127-003 SPEC-05-2 现行原则——「确认不存在才允许重新提交；查询失败保留待核对，不再次提交」。
- 不可改变：重试仍须走完整的重新检查与二次确认，不跳过确认直接上传；已成功 / 已跳过的步骤（main 全量测试、推送、置为已发布）不重做（REQ-20261201-010 现状）。

#### 正常流程

##### SC-03 仓库已有该版本时重试先查询并直接收口不再上传

场景：同 SC-01 前置（仓库已有该版本），点「重试」→ 重新检查 → 再次确认。实现前红灯：重试不查仓库、直接再次上传（publish 调用 2≠1）且再次失败。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs",
  "method": "testRetryReconcilesWithoutUploadWhenVersionExists"
}
```

##### SC-04 仓库没有该版本时重试先查询再恰好上传一次

场景：首次上传被 E403 明确拒绝（仓库未接收），点「重试」→ 重新检查 → 再次确认（重试的上传放行模拟仓库）。实现前红灯：命令账本中第二次上传之前没有 `npm view`（viewIdx=-1，现行上传前不查询）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs",
  "method": "testRetryQueriesBeforeUploadWhenVersionMissing"
}
```

#### 异常流程

##### SC-05 重试时仓库查询失败转待核对且不重复上传

场景：首次上传被 EOTP 明确拒绝后重试，全程注入仓库查询失败（EAI_AGAIN）。实现前红灯：现行重试直接再次上传并保持确定失败（`run.npmPending` false ≠ true）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs",
  "method": "testRetryQueryFailureStaysPendingWithoutUpload"
}
```
