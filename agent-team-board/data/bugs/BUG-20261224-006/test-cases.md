# BUG-20261224-006 用例 — 合回重试被受保护拦截时确认记录带受保护块，确认合回可重入

## 用例统计

- 总数：2 条真实行为用例（全部为本单新增红灯用例）+ 1 条回归护栏用例（护栏不登记，见下）。
- 分组与对应预期行为：
  - EXPECT-01 重试被拦截失败时确认记录同步带上受保护块 → SC-01（1 条，登记红灯）
  - EXPECT-02 记录带块后「确认合回」以 allowProtected 重入并成功 → SC-02（1 条，登记红灯）
  - EXPECT-03 首次即拦截的既有流程不回归（REQ-20261220-004）→ 护栏用例（不登记；见「护栏说明」）
- 测试文件与方法：`scripts/tests/ui/tasks/confirm-retry-block-bug-20261224-006.test.mjs`，登记方法 `testRetryInterceptionWritesProtectedBlockToRecord`（SC-01）、`testConfirmMergeBackReentersWithAllowProtected`（SC-02），护栏方法 `testFirstSuspensionBlockSurvivesNonProtectedRetryFailure`。入口分区 `ui/tasks/`，经 `i_openDevelop`（真实页面 + lite 内存卷 + 真实服务端）驱动确认面板；模拟 Agent（`i_createMockAgent`）完成领取、工作区改动与上报；Git 走 lite 内存仓库；ESLint 在 npm 进程边界以官方 `Linter.verify` 真实校验工作区配置与被检文件，不伪造 lint 结论。本文件 lint 通过（0 错误 0 警告）。
- 用例场景链路（两例相同的前置装配）：认领检出工作区 → 工作区改 `eslint.config.mjs`（todo 改查 fixme）+ 新增 `src/broken.js`（带 fixme 违规）→ 上报 → 合回前验证 lint 失败、首次挂起**不带**受保护块（缺陷前提）→ 工作区修好 lint 并提交 → 看板确认面板点「确认并继续」触发重试合回 → 这一次 lint 通过、走到受保护拦截。SC-01 断言拦截结果回写确认记录与面板呈现；SC-02 推进到点「确认合回」验证 allowProtected 重入合回成功。
- 护栏说明：`testFirstSuspensionBlockSurvivesNonProtectedRetryFailure` 守护 EXPECT-03——首次即因 ESLint 配置拦截挂起的既有通道（声明即带块、确认合回重入、重试中非受保护失败不清块）现行即绿，按登记口径不登记、不写 code-ref 引用块；REQ-20261220-004 的既有用例文件（`scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`）与 BUG-20261224-001 的用例文件（`scripts/tests/ui/tasks/eslint-review-bug-20261224-001.test.mjs`）继续守护首次拦截路径。
- 红灯执行（2026-12-24，分析阶段、修复前的真实页面黑盒，dev 提交 bfb5055a4 工作区）：
  - 命令：`node --test --test-reporter=tap scripts/tests/ui/tasks/confirm-retry-block-bug-20261224-006.test.mjs`（条目工作区内执行）
  - 结果：`# tests 3 / # pass 1 / # fail 2`，退出码非 0。两条登记用例均为断言红灯（`code: 'ERR_ASSERTION'`、`failureType: 'testCodeFailure'`），非加载失败、取消或超时形态——等待受保护块出现的 poll 超时由用例捕获后以 assert 失败收口，断言消息同时给出「重试确已发生并被拦截」的旁证（核验原因里是 ESLint 拦截文案、确认记录 protectedBlock 为 null）。
  - 红灯原因与缺陷一致：重试合回真实走到「本次改动触及 ESLint 配置」拦截并被挡回，但拦截结果没有回写确认记录——确认记录 protectedBlock 始终为空，面板按钮停留「确认并继续」，人工无确认合回入口。护栏用例同轮通过（1 绿），说明缺陷只影响「先别的失败、重试才拦截」的路径，与根因分析一致。
- 用例影响（改动入口反查）：本单改动入口为 `i_confirmCommitContinue` 的工作区重试分支与失败写回合并（`scripts/lib/confirm-store.mjs`，约 845–938 行）。反查全部调用痕迹：
  - 生产侧调用点仅一处：`scripts/server.mjs` POST `/api/confirms/<ID>/continue`（人工看板入口）；CLI 无确认并继续命令，不经本入口。
  - 测试侧经该入口驱动「确认并继续」的既有用例（反查 `confirmContinueBtn` 与 continue 路由）：`confirm-runtime-traces.test.mjs`、`refine-next-continuation-bug-20261129-005`、`confirm-supplement-ledger-bug-20261127-004`、`verify-test-progress-req20261101-001`、`worktree-records-req-20261125-005`、`refine-hold-lock-bug-20261127-005`、`confirm-lock-forms-bug-20261013-001`、`confirm-task-progress-i18n-bug-20261124-003`、`confirm-foot-layout-branch-bug-20261204-008`、`confirm-scoped-tests-req-20261110-002`、`eslint-review-bug-20261224-001`、`confirms.test.mjs`、`confirm-continue-async-bug-20261210-001`、`batch-commit-confirm-continue-req-20261129-001`、`batch-autocommit.test.mjs`、`confirm-multi-instance.test.mjs` 等。
  - 影响判定：**均不受影响，全部保留不动。**依据：修复只在「重试失败且返回值带 protectedBlock」这一新形态下写确认记录——上述用例的重试要么成功（无块可写）、要么因非受保护原因失败（无块可写）、要么非工作区快照补交通道（不调合回）、要么只走核验（verify 不调合回）；唯一带块的既有入口是首次声明（`i_declareCommitConfirm`），本单不改它。受保护挂起首次声明的守护用例（`scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`）走 report 通道、不经本改动点，行为不变。仓库内没有任何既有用例构造「先别的失败挂起 → 重试被拦截」的场景——这正是本单补的两条红灯用例。

## 具体用例

### EXPECT-01 重试被拦截失败时，确认记录同步带上受保护块

合回重试因受保护路径 / ESLint 配置拦截而失败时，拦截结果同步写入确认记录：`protectedBlock` 含 `files`（受保护文件与 +/− 差异摘要）、`others`（普通改动清单）、`listPath`（内置 ESLint 判定为 null）、`unparsable`（false）。看板确认弹窗据此展示受保护差异表与「确认合回」按钮（既有渲染，按 `d.protectedBlock` 出牌）；核验原因注明被 ESLint 配置拦截；dev 仍无本单提交、条目保持开发中。拦截前的普通失败不得写入块——前置断言守住「首次挂起（lint 失败）不带块」。

##### SC-01 重试被 ESLint 配置拦截时确认记录带上受保护块

对应预期行为 EXPECT-01。输入：工作区改动集含 `eslint.config.mjs`（修改，+1 −1）与 `src/broken.js`（新增）；先以 lint 失败挂起、修好 lint 后点「确认并继续」。预期：确认记录 `protectedBlock.files` 列出 `eslint.config.mjs`（修改 +1 −1）、`others` 列出 `src/broken.js`、`listPath` 为 null、`unparsable` 为 false；核验原因含「ESLint 配置」；面板按钮变「确认合回」且出现受保护差异表；dev 无本单提交、条目保持开发中。（独立观测：`atb confirm show --json` 读确认记录 + lite git dev 日志 + 页面按钮文案与差异表渲染。）

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/confirm-retry-block-bug-20261224-006.test.mjs",
  "method": "testRetryInterceptionWritesProtectedBlockToRecord"
}
```

### EXPECT-02 记录带块后「确认合回」以 allowProtected 重入并成功

人工点「确认合回」后，重试合回以 allowProtected 重入：越过受保护拦截，其余核验照常，合回成功——条目自动置为已合入，dev 落入工作区版改动，确认记录闭环（resolved）并在条目历史留痕「确认合回受保护改动（受保护文件 ……）」。

##### SC-02 确认合回以 allowProtected 重入并成功合回

对应预期行为 EXPECT-02。输入：SC-01 场景推进到「确认记录已带受保护块、按钮已变确认合回」；点「确认合回」。预期：条目状态落 `merged`；dev 的 `eslint.config.mjs` 内容为工作区版（fixme 口径，证明确认过的改动真实进 dev）；确认记录 `state` 为 `resolved`、补交账目含合回提交；条目历史留痕含「确认合回受保护改动」并点名 `eslint.config.mjs`。（独立观测：lite 状态文件 + `git show dev:eslint.config.mjs` + 确认记录详情 + 条目历史。）

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/confirm-retry-block-bug-20261224-006.test.mjs",
  "method": "testConfirmMergeBackReentersWithAllowProtected"
}
```

### EXPECT-03 首次即拦截的既有流程不回归（REQ-20261220-004）

首次挂起就带受保护块的既有通道行为不变；确认合回重试中因非受保护原因失败时，确认记录已有的受保护块不得丢失、按钮保持「确认合回」，修好后再次点击即可成功。由护栏用例守护（不登记）。

##### SC-03 护栏：首次拦截挂起不回归、非受保护失败不丢块

对应预期行为 EXPECT-03（护栏用例，按登记口径不写 code-ref 引用块）。输入：改动集含配置改动 + 干净的 `src/broken.js`（首次挂起即拦截）；点「确认合回」前弄脏 lint（非受保护失败源）再修好。预期：首次详情即带块、按钮「确认合回」；lint 失败挡回后块保留、按钮不变、原因注明合回前验证失败；修好后重入成功、条目已合入。方法：`scripts/tests/ui/tasks/confirm-retry-block-bug-20261224-006.test.mjs` 的 `testFirstSuspensionBlockSurvivesNonProtectedRetryFailure`（红灯执行轮真实通过：1 绿）。
