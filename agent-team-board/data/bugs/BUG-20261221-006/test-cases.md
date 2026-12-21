# 测试用例 — BUG-20261221-006

本单验证「未提交根第一层文档删除」在收口流程中的带回时机。修复目标（design.md 方案 A）：把带回从「合回后复验通过之后」提前到「合回后复验开始之前」，让复验读到带回后的主仓状态。用例经模拟 Agent 驱动真实 `atb` CLI（`loop next` → `claim` → `report --run` → `run receipt`、`atb worktree-cleanup`（含 `--at-current`）），Git 走内存沙盒完整执行生产收口代码；登记的关联用例进程在外部命令边界按执行时刻的真实文件状态回包——工作区里文件已删回通过、主仓还没带回回失败，与真实「断言文件不存在」的用例行为一致。

## 用例统计

- 总用例数：4，全部为本单新行为的红灯用例（开发实现修复前断言失败）；无护栏用例登记。
- EXPECT-01 复验前带回、收口一次完成：SC-01（1 例）
- EXPECT-02 复验失败带回差异不回滚：SC-02（1 例）
- EXPECT-03 「重试收口」恢复入口有效：SC-03（1 例）
- EXPECT-04 「在当前 dev 上重新复验」恢复入口有效：SC-04（1 例）
- EXPECT-05 / EXPECT-06：豁免专用用例（理由见 README 对应条目）
- 测试文件：`scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs`（bin 分区：入口为 atb CLI 命令，经 mock agent 宿主工具完整执行生产 CLI）
- 关联命令：
  - 本单用例：`node --test scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs`
  - 静态检查：`npm run lint`

### 用例影响（按被改动入口反查既有用例）

被改动的入口是 `scripts/lib/worktree.mjs` 的 `f_retryWorktreeCleanup` / `f_retryWorktreeCleanupAsync`（带回与复验的先后）。按入口标识反查全部调用它的测试文件，逐个核查：

| 测试文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| `scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs` | 不受影响 | 夹具无根文档改动（`cleanup.files` 为空），带回幂等空转；复验结论、提交与现场口径不变 |
| `scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` | 不受影响 | SC-08 有根文档改动但未登记关联用例（无复验环节），带回时点提前不改变收口后的最终状态；「本单收口」SC-03–SC-08 夹具均无根文档改动 |
| `scripts/tests/bin/agent/root-doc-closeout-req-20261213-003.test.mjs` | 不受影响 | 夹具无登记关联用例（无复验环节）；断言的是归组与带回的最终状态，与带回时点无关 |
| `scripts/tests/bin/agent/root-doc-closeout-req-20261216-001.test.mjs` | 不受影响 | 同上：已提交 / 未提交文档的归组结论与最终带回状态不变 |
| `scripts/tests/bin/agent/worktree-cleanup-cli-bug-20261218-018.test.mjs`、`worktree-cleanup-release-bug-20261204-004.test.mjs` | 不受影响 | 夹具无根文档改动，带回空转；解除 / 重试的结论口径不变 |
| `scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs` | 不受影响 | 异步孪生与同步体同步修改（同逻辑）；夹具无根文档改动 |

### 场景登记

- SCEN-01 收口主路径（report → 合回 → 合回后复验）：删除须在复验前就位，收口一次完成（对应：EXPECT-01 SC-01）
- SCEN-02 复验失败后的主仓状态：带回差异保留、不回滚（对应：EXPECT-02 SC-02）
- SCEN-03 恢复入口一「重试收口」：先幂等带回再复验，清理完成（对应：EXPECT-03 SC-03）
- SCEN-04 恢复入口二「在当前 dev 上重新复验」：dev 前进场景同样有效（对应：EXPECT-04 SC-04）
- SCEN-05 修改 / 新增类根文档带回与判定口径：既有护栏覆盖，本单不改其行为（处置：UC-01）

### 未覆盖范围

- UC-01 修改 / 新增类根文档的带回回归：由既有护栏覆盖（worktree-lifecycle SC-08、root-doc-closeout 各单），本轮不新增用例、不登记护栏。（结论：不处理——本单不改变修改 / 新增类带回行为，既有护栏已覆盖该回归风险）
- UC-02 看板后台异步孪生（`server.mjs` 的「重试收口 / 在当前 dev 上重新复验」按钮走 `i_retryWorktreeCleanupAsync`）：本组用例经 CLI 入口驱动同步孪生；异步孪生与同步体逻辑相同（源码内「两体需同步维护」约定），由开发同步修改，不单独搭页面夹具。（结论：不处理——异步孪生按「两体需同步维护」随实现同步修改，与同步体同一结论口径，无独立可观察行为差异）

## 具体用例

### EXPECT-01 复验前带回：依赖删除的关联用例一次通过

#### 正常流程

##### SC-01 上报收口在复验前带回删除，收口一次完成

前置：dev 基线含根文档 `GUIDE_en.md`；工作区删除该文件（未提交、未登记）并登记一条断言「文件不存在」的关联用例；工作区另有业务改动 `src/fix.js`。
操作：`report --run` + `run receipt` 触发收口。
预期：收口 committed；复验序列为「工作区合回前验证 → 主仓合回后复验」各一次；主仓 `GUIDE_en.md` 呈未提交删除（` D`）；dev 树里文件仍在（删除不进任何 dev 提交）；条目置为已合入；工作区目录与记录清理；dev 快进。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs",
  "method": "testCloseoutAppliesDeletionBeforeReverify"
}
```

### EXPECT-02 复验失败时带回差异保留，不回滚

#### 异常流程

##### SC-02 复验因无关原因失败后，主仓保留已带回的删除

前置：同 SC-01；关联用例进程在主仓首轮回失败（模拟与本单删除无关的瞬时失败）。
操作：`report --run` + `run receipt` 触发收口。
预期：收口 failed、现场 cleanup-pending；复验开始前主仓已完成带回（呈未提交删除，失败不回滚）；dev 树文件仍在；条目已合入；工作区目录保留可重试。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs",
  "method": "testFailedReverifyKeepsAppliedDeletion"
}
```

### EXPECT-03 「重试收口」恢复入口有效

#### 正常流程

##### SC-03 重试收口幂等带回后复验通过，清理完成

前置：SC-02 的失败现场（cleanup-pending，主仓已带删除）。
操作：`atb worktree-cleanup <ID> --json`。
预期：status committed；主仓保持未提交删除、dev 树文件仍在；工作区目录与记录清理。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs",
  "method": "testRetryCleanupRecoversDeletionDeadlock"
}
```

### EXPECT-04 「在当前 dev 上重新复验」恢复入口有效

#### 异常流程

##### SC-04 dev 前进后重新复验通过，清理完成且别人的提交不受影响

前置：SC-02 的失败现场；dev 上多一笔别人的提交（不触碰根文档）。
操作：`atb worktree-cleanup <ID> --at-current --json`。
预期：status committed、verifiedTip 为选定提交；主仓保持未提交删除；dev 树里根文档仍在、别人的提交保留；工作区目录与记录清理。

```code-ref-js
{
  "path": "scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs",
  "method": "testReverifyAtCurrentRecoversDeletionDeadlock"
}
```
