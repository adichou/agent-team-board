# 设计 — BUG-20261216-004 AI 开发调度核对把已收尾的失败运行持续判为需人工处理，且没有出口

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261212-001（AI 开发支持三个并发子代理并发开发；经 `atb show` 核验真实存在）。其 SPEC-08 交付的异常运行判定 `f_loopAbnormalRuns`（scripts/lib/batch.mjs）把 `phase === 'failed' && safeToContinue === false` 与真未收尾相位并列列为「收尾未完成的异常相位」——failed 是运行终态，这个条件一经写入永不清除，且该判定只在并发度 > 1 的核对分支生效，与事故项目（缺省并发度 3）吻合。
- 关联源单（同一缺陷链的两段，修复时一并核对）：REQ-20261201-012（去掉批次概念）移除了批次「暂停→恢复」入口，但没给 loop 世界重建失败暂停占用的解除通道；BUG-20260906-003 引入的失败暂停机制（`f_holdImplAttention`，在实施占用上标 attention）本身仍按批次口径设计。两者经 `atb show` 核验真实存在。

## 根因分析

调用链（2026-12-16 分析轮，全部经源码定位、mock 世界实测与既有用例/真实账本核对）：

1. **收尾写入终态 +（本应）暂停标记**：`i_finishRun`（scripts/lib/batch.mjs）处理 `failed` 回执时先写终态（phase=failed、safeToContinue=false、finishedAt、receipt.json、工作区停放，第 775 行 `f_saveRun` 已落盘），随后（第 799 行）对 `safeToContinue=false` 的 loop 运行调用 `f_holdImplAttention`——设计意图是把实施占用标记 `attention=true`（项目暂停）。
2. **并发模式的暂停标记实际从未生效（相邻缺陷）**：`f_holdImplAttention` 对并发位路径先经 `i_listImplSlots` 按「运行在途」过滤，而此时 run.json 相位已写成 `failed`（终态），`f_runInFlight` 判定不在途、并发位被过滤掉，`find` 落空后静默返回——attention 既没写、并发位文件也残留。分析轮在 mock 世界实测证实（失败回执后 impl.lock 不存在）。因此并发模式（缺省 3，事故项目的模式）里失败收尾后项目并不真暂停，挡住调度的只有下一条的异常核对。串行模式（并发度 = 1）无并发位，走 impl.lock 匹配分支，暂停会真实写入。
3. **核对把已收尾运行永判异常（本单主缺陷）**：`i_checkLoop`（并发度 > 1 分支）的 `f_loopAbnormalRuns`（REQ-20261212-001 SPEC-08）把 `phase === 'failed' && safeToContinue === false` 与真未收尾相位（cleanup_pending / needs_attention）并列列为「收尾未完成的异常相位」。failed 是运行终态（f_FINAL_RUN_PHASES）：有回执、有 finishedAt、工作区已停放——账本已关闭，没有任何待执行的收尾动作；该条件一经写入无任何代码路径清除（回执幂等守卫拒绝改写），核对永远 needs_attention。
4. **提示出口全是死路**：异常提示的唯一出口 `atb run receipt --result failed` 被 `i_finishRun` 的终态幂等守卫拒绝（「已有回执（failed），同一运行不得提交不同回执」），原样重放即便幂等放行也不解除标记；串行模式暂停提示（`i_implAttentionError`）指向「暂停→恢复」——该入口随 REQ-20261201-012 批次机制移除（`/api/batch/continue` 直接报「批次机制已移除」），attention 占用的解除谓词只剩批次恢复 `f_pauseBatch(batchId,false)`（批次已不存在）与旧版 confirm 挂起 `i_resumeAfterConfirm`（只认 attentionKind=confirm）——loop 运行留下的暂停无人能解除。
5. **串行模式核对漏报**：`i_checkLoop` 的串行分支不检查 `paused?.attention`——暂停真实存在、全部领取入口被拒时，核对仍报 continue（与实施入口状态矛盾），主调度无从得知项目已被暂停。
6. **面板无出口**：「强制收尾」按钮仅对在途运行渲染，接口 `i_forceCloseoutRun` 对终态运行报「已收尾，无需重复收尾」；批次恢复接口已移除。
7. **账本痕迹佐证**：主仓 `runtime/dispatch/runs/run-20261215-1045/` 中 run.json 的 `safeToContinue=true` 与 receipt.json 的 `false` 不一致——同一次收尾的两处写入应一致，说明账本在收尾后被人工改标解锁（与用户「需人工处理账本才能恢复」的处置吻合）；`f_loopAbnormalRuns` 只读 run.json，改标后该运行不再命中异常判定。这解释了事故现场，也说明手改账本是目前唯一出路。

为什么此前没暴露：异常判定分支在既有用例里零覆盖——强制收尾 UI 用例世界显式固定并发度 1（scripts/tests/lib/batch-util.mjs `f_openTask`），串行核对不调 `f_loopAbnormalRuns`，收尾后核对断言 continue 依旧成立；并发需求 REQ-20261212-001 自己的用例只覆盖上报/合回路径，没有「失败且无法确认可继续收尾」场景；串行的失败回执用例全部带 `--safe-to-continue`（不触发暂停）。

## 方案

**开源选型（REQ-20260909-015）**：本单是调度账本行为修正，无外部环境能力需求，不引入开源库。

分析侧建议的修复面（供开发实施，按 README 预期行为 EXPECT-01 ~ EXPECT-03 验收）：

1. **异常核对放开已收尾运行**（EXPECT-01，并发模式）：`f_loopAbnormalRuns` 去掉 `(r.phase === 'failed' && r.safeToContinue === false)` 条件——异常核对只保留真未收尾相位（`cleanup_pending`、`needs_attention`）与未认领预留（reserved，现有逻辑不变）。已收尾失败运行退回「历史记录」。
2. **新增解除入口**（EXPECT-03）：`atb loop resume --reason "<必填>"` 子命令（与 loop abort 对称）：人工核对失败遗留改动后解除项目暂停占用——释放 impl.lock 上 loop 运行留下的 attention 标记（谓词限定：带 attention、非 attentionKind=confirm、无 batchId 的占用），解除动作幂等（无暂停时正常结束、无副作用）。CLI 为本单合同入口；面板如需按钮由开发另行评估。
3. **串行核对如实呈现暂停**（EXPECT-02）：`i_checkLoop` 串行分支补暂停检查——`paused?.attention` 且非 confirm 类标记时与并发分支同样返回 needs_attention，提示经 `i_implAttentionError` 给出（解析为文本，不抛错）。
4. **暂停与领取提示文案重写**（EXPECT-02）：`i_implAttentionError` 非 confirm 分支改为说明暂停来源运行（runId + 条目号）与原因，指路 `atb loop resume --reason "核对结论"`；不再出现「批次 未知」「暂停→恢复」。
5. 不动：blocked / safe 失败路径、真未收尾相位核对、回执幂等守卫、并发位登记与释放逻辑、并发模式下 `f_holdImplAttention` 的现有行为（见风险与边界）。

## 风险与边界

- **不弱化「需要人工核对」的保护**：串行核对呈现暂停后，needs_attention 语义仍是「待人工处理」（人工核对后 loop resume 解除）；并发模式解除已收尾运行后，无暂停时核对如实回 continue，不会把「需要人工核对」误报成「一切正常」。`loop resume` 不设人工专属拦截（与 loop abort 同级，支持 `--by` 与原因留痕）；若需收紧为面板人工专属，另立需求讨论。
- **相邻缺陷不在本单修（建议单独登记）**：并发模式下失败回执的暂停标记实际从未生效（根因第 2 条，`f_holdImplAttention` 在相位写终态后按在途过滤并发位必然落空）。本单不改它的行为——修它意味着并发模式失败收尾从「不锁项目」变为「硬暂停项目」，属行为扩大，且与本单「解除出口缺失」主缺陷可独立交付；本单的 `atb loop resume` 与文案修正已为其备好解除出口。是否让并发模式暂停生效、何时修，由人工决定后单独登记。
- **串行核对呈现暂停对既有用例的影响**：串行模式下仅「失败且无法确认可继续」的回执会落暂停；既有串行用例的失败回执全部带 `--safe-to-continue`（不落暂停），强制收尾 UI 用例收尾后实施锁被释放、也无暂停——预期不影响现有用例（开发实施后跑相关文件验证）。
- **批次时代遗留暂停占用**（带 batchId 的 attention）仍无解除通道：属升级前存量，本单谓词明确不碰，避免误伤历史现场；如需清理另立需求。
- **已收尾账本不可复活**：loop resume 不改写任何 run.json/receipt.json；已收尾失败运行的 failed 计数与留痕保持原样（测试覆盖）。

## 实施记录（2026-12-16 开发轮）

按分析侧建议的修复面实施，四处改动：

1. **异常核对放开已收尾运行**（EXPECT-01，scripts/lib/batch.mjs `f_loopAbnormalRuns`）：去掉 `phase === 'failed' && safeToContinue === false` 条件，异常清单只保留真未收尾相位（cleanup_pending / needs_attention）；已收尾失败运行退回历史记录，不再让并发核对停在 needs_attention。
2. **新增解除入口**（EXPECT-03，scripts/lib/batch.mjs `i_loopResume` + scripts/atb.mjs `loop resume` 子命令）：人工核对遗留改动后 `atb loop resume --reason "核对结论"` 解除项目暂停——谓词限定「带 attention、非 attentionKind=confirm、无 batchId」（单一实施锁与并发位按同一谓词，复用 `f_releaseImplLockIf`）；缺 `--reason` 报错，无暂停时幂等成功、无副作用；不改写任何运行账本。用法文本与入口帮助同步补行。
3. **串行核对如实呈现暂停**（EXPECT-02，`i_checkLoop` 串行分支）：无在途运行且实施占用带非 confirm 的 attention 时返回 needs_attention，提示经 `i_implAttentionError` 取文本（与实施入口被拒说明同源）。
4. **暂停与领取提示文案重写**（EXPECT-02，scripts/lib/core-base.mjs `i_implAttentionError` 非 confirm 分支）：说明来源运行编号、条目与原因，指路 `atb loop resume --reason "核对结论"`；不再出现「批次 未知」「暂停→恢复」。领取被拒（`i_assertNoImplAttention`）与核对提示共用该文案，出口一处修正两处生效。

同步把 batch.mjs 两处仍引用旧「暂停→恢复」出口的机制注释更新为 loop resume。

**验证**（v2 口径：lint + 本单关联用例；全部在条目工作区执行）：

- `node --test scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs` → 退出码 0，5 pass / 0 fail（3 条登记用例由红灯转绿，SC-G1 / SC-G2 护栏保持绿）。
- 相邻关联用例（共用改动面：`i_checkLoop`、`i_implAttentionError`、失败收尾路径）：`dev-loop-concurrency-req-20261212-001` + `loop-next-req-20261201-012` 31 pass；`force-closeout-req-20261206-001`（UI）7 pass；`dev-loop-fulltest-bug-20261212-010` + `dev-loop-fulltest-rerun-req-20261214-007` + `dev-loop-rerun-pass-bug-req-20261215-001` + `dev-concurrency-setting-req-20261216-003` 14 pass。
- `npm run lint`（`--max-warnings 0`，全仓口径）退出码 0，0 错误 0 警告。
- 未新增用例（分析轮 3 条登记用例 + 2 条护栏已覆盖全部预期行为），用例文档无改动；未改任何 lint 规则或配置。
