# 设计 — BUG-20261221-006 未提交的根第一层文档删除要等复验通过才带回主仓，而复验正等这次删除，条目卡在已合回复验失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260923-002（开发收口恢复提交条目文档并忽略根目录文档变更）

引入说明：该需求定下「根第一层文档不随收口提交、差异原样带回看板目录保持未提交」的规则，带回动作放在工作区清理阶段。REQ-20261216-001 把规则细化为「收口三分法」，清理又必须等合回后复验通过，两者叠加后形成先后依赖：清理（带回）在复验之后，而复验读的是主仓检出目录，看不到还没带回的差异。删除比修改、新增更容易触发，因为删除只能体现在「文件不存在」，没带回前主仓里文件一定还在。

## 根因分析

登记时的核对（本仓库 dev，`scripts/lib/worktree.mjs`）：

1. **分组**：`f_groupChangedPaths` 把未提交、未登记、也未在工作分支上提交的根第一层文档路径放进 `groups.rootDocs`，不进任何提交。
2. **带回计划**：`f_mergeBack` 在快进 dev 之后，把 `groups.rootDocs` 记进 `rec.cleanup.files`，每项登记工作区侧指纹 `source` 与主仓侧指纹 `destination`；工作区里已删除的文件 `source` 为 `null`。此时主仓不被改动。
3. **带回执行**：`f_restoreCleanupFiles` 按 `cleanup.files` 把主仓改成工作区状态（`source === null` 时删除主仓文件）。它只在清理入口里、复验判定之后被调用。
4. **顺序依赖**：清理入口先执行 `f_verifyMergedWorktree`，在主仓检出目录跑合回后复验；失败即返回失败，工作区保持 `cleanup-pending`，不走到带回。「在当前 dev 上重新复验」走同一入口，结果相同。

实例佐证（atb-eslint-plugin 的 `runtime/workspaces/BUG-20261220-001.json`）：`state: cleanup-pending`，`cleanup.files` 恰为 `LICENSE.md`、`LICENSE_en.md`，两项 `source` 均为 `null`；`cleanup.verification` 记录合回前验证通过、合回后复验失败。

修改、新增类根文档同样受这个顺序影响，只是关联用例通常不直接断言文档内容，所以不显形。

## 方案（分析阶段已定：A. 复验前先带回）

候选方向对比：

- **A. 复验前先带回（选定）**：合回后复验开始之前，就把 `cleanup.files` 登记的差异（含根第一层文档删除）应用到主仓。不改变根文档归属规则，只修正带回与复验的先后；两个恢复入口也随之恢复有效。
- **B. 允许根文档删除随收口进 dev（不选）**：删除视为对产品文档全集的合规改动随 doc 组提交。与现行「根文档由人工 / 发布文档流程管理」的口径冲突（REQ-20260923-002 / REQ-20261216-001 的收口三分法），需要人工先确认放宽，本单不做。
- **C. 上报时拦截（不选）**：`report` 阶段发现未提交、未登记的根第一层文档删除时拦下并提示。没解决修改、新增类的同类顺序问题，也把本可自动处理的情况推回给人。

### 实施要点（开发照此实现）

1. **改动位置**：`scripts/lib/worktree.mjs` 的 `f_retryWorktreeCleanup` 与 `f_retryWorktreeCleanupAsync`（两体需同步维护）。把 `f_restoreCleanupFiles(root, rec)` 从「复验通过之后」提前到「复验之前」执行——具体位置在第一次 `f_assertMerged()` 之后、`rec.cleanup.verification` 复验块之前；复验块之后的原调用点删除，避免重复执行。首次合回（`f_mergeBack` / `f_mergeBackAsync` 末尾调用重试清理）、CLI 重试收口（`atb worktree-cleanup`）与看板后台重试 / 重新复验（`i_retryWorktreeCleanupAsync`）都经过这两个函数，一处修正全部入口生效。
2. **指纹核对不变**：`f_restoreCleanupFiles` 只在主仓侧与合回时一致（`destination` 指纹）且工作区侧与登记一致（`source` 指纹）时应用；已应用过（`current === source`）幂等跳过；有新改动时抛「文件有新的改动，无法安全带回」，按既有「清理待处理」口径留痕。提前执行不引入新的覆盖风险。
3. **复验失败不回滚**（README EXPECT-02）：已带回的差异保留在主仓。理由：这是清理完成后必然到达的最终状态；回滚会让文件依赖用例在下次复验时再次失败，反而制造新的抖动。重试路径没有「主仓 dirty 冲突」检查（该检查只在完整合回路径 `f_mergeBack` 里，按本单分组路径核对），带回差异不会被误判为他人改动。
4. **atCurrent 路径同口径**：「在当前 dev 上重新复验」同样先幂等带回再复验；此前首轮复验失败时差异已在主仓，此处幂等跳过。提前执行在「选定版本不包含合回提交」等复验早退场景下也可能先应用差异——这些差异终归属于主仓，且指纹核对保证只在主仓未被改动时应用，属安全前置。
5. **归组与提交规则不动**：根文档删除仍不进 dev 提交（`groups.rootDocs` 归组、`f_isRootLevelDoc` 判定口径、收口三分法全部保持）；dev 树里文件仍在，主仓保持未提交删除，由人工 / 发布文档流程处理。
6. **存量卡死条目恢复**：不需要新增恢复入口。已处于「已合回，复验失败」的存量条目（工作区停在 cleanup-pending、删除仍在工作区）点「重试收口」即先带回再复验 → 通过 → 清理完成（README EXPECT-03，SC-03 用例覆盖该形态）。

## 实施记录（开发阶段补充）

按方案 A 与上述实施要点完成，改动只在 `scripts/lib/worktree.mjs`：

- `f_retryWorktreeCleanup` 与 `f_retryWorktreeCleanupAsync`（两体同步维护）各把 `f_restoreCleanupFiles(root, rec)` 从「复验通过之后」提前到「复验之前」——位置在第一次 `f_assertMerged()`（atCurrent 形态按既有条件跳过）之后、`rec.cleanup.verification` 复验块之前，并各附 BUG-20261221-006 注释说明顺序依据；复验块之后的原调用点已删除，避免重复执行。指纹核对（`f_restoreCleanupFiles` 内部）不变，复验失败不回滚（EXPECT-02），归组与提交规则不动（根文档删除仍不进 dev 提交）。
- 未改动其他文件；无新增用例（4 条红灯用例均为分析阶段登记，已收录在条目 test-cases.md）。

验证（v2 口径，只跑 lint 与本单关联用例）：

- `npm run lint`（eslint . --max-warnings 0）：退出码 0。
- 本单用例 `node --test scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs`：4/4 通过（实现前 0/4 红灯）。
- 用例影响清单同入口既有用例 7 个文件（worktree-reverify-bug-20261129-008、worktree-lifecycle-req-20261125-005、root-doc-closeout-req-20261213-003、root-doc-closeout-req-20261216-001、worktree-cleanup-cli-bug-20261218-018、worktree-cleanup-release-bug-20261204-004、worktree-reverify-async-bug-20261202-007）：115/115 通过，无回归。

## 开源选型

本 Bug 是仓库内收口流程的顺序修正，不引入开源库（无合适库：逻辑完全依赖本仓库的 `worktree.mjs` 与 Git 调用）。

## 风险与边界

- 方案 A 改变「主仓何时出现未提交根文档差异」的时机：从「复验通过之后」提前到「合回后复验之前」。复验失败期间主仓会带着这份未提交差异，与 `state-guard`（只拦源码写入，不管主仓文档差异）和发布文档流程（人工在 dev 上处理根文档）无冲突；差异保持未提交形态，人工随时可核对或撤销。
- 复验失败后主仓保留带回的差异（不回滚，EXPECT-02）：「重试收口」路径没有按路径的冲突检查（只在完整合回路径里），带回差异按指纹幂等跳过，不会造成冲突误判；若人工在等待期间改动了主仓里的同名文件，指纹核对会以「文件有新的改动，无法安全带回」拦下，按既有清理待处理口径提示，属预期保护。
- 已处于「已合回，复验失败」的存量条目（如实例）经「重试收口」恢复（EXPECT-03），不新增入口。
- 用例影响反查结论：`f_retryWorktreeCleanup(Async)` / `f_mergeBack(Async)` 的既有用例夹具里，「根文档未提交改动」与「登记关联用例」从不同时存在（cleanup.files 为空或无复验环节），带回时点提前不改变它们的最终状态；逐文件核查清单见条目 test-cases.md「用例影响」。
