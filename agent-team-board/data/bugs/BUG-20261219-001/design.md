# 设计 — BUG-20261219-001 CLI 合回后版本计划仍显示旧的未稳定判定

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261215-004（版本稳定性与发布检查需求，已核实存在、状态 merged）。该单定义了稳定性重判定的触发面（SPEC-10：网页状态流转、新建条目、新建版本计划、服务启动后首次读取），未覆盖 CLI 合回落账通路；CLI 合回不走网页接口，旧判定因此无人刷新。REQ-20261215-003（「已合入」独立状态，已核实存在、状态 merged）把合回落账改为 CLI 侧直接置状态（`i_markItemMerged`），使该缺口以「已合入条目仍被点名为未稳定原因」的形态暴露。

## 根因分析

把合回落账与稳定性判定的完整调用链核对如下（步骤四：上下文调用链）：

**条目被置为已合入的入口（写入侧）**——都直接写状态文件，不经网页状态流转接口：

1. `scripts/lib/worktree.mjs` `f_writeMergeLedger`（工作区合回落账）→ `i_markItemMerged`。覆盖：上报收口即合回（batch.mjs 回执处理）、`loop mergeback` 串行合回、`run autocommit` 重试合回、确认补交——同步 `f_mergeBack` 与异步孪生 `f_mergeBackAsync`（服务端确认任务 / cron 空闲补做用）两条实现都走这里。
2. `scripts/lib/git-flow.mjs` `f_writeAutoCommitLedger`（快照归因收口落账）→ `i_markItemMerged`。覆盖手工 /dev 无工作区的自动提交路径。
3. `scripts/lib/merged-status.mjs` `i_migrateLegacyMergedItems`（启动存量迁移）→ `i_markItemMerged`。

**稳定性重判定的触发面（判定侧）**——`scripts/server.mjs`：网页状态流转接口、新建条目接口、版本计划创建接口、定时发布创建、服务启动 sweep、读取 `/api/build/state` 时的 `i_backfillVersionStability`（`release-stability.mjs`：**仅当 `stability` 字段缺失才补判定**，已有旧判定原样跳过）。

结论：两列调用链没有任何交点——CLI 合回落账后没有任何一路触发重判定；读取兜底又只补「缺失」不纠「陈旧」，旧判定就一直留存。三条已合入入口中，1、2 是本单要接线的缺口（合回落账成功后重判定）；3（启动迁移）在服务启动路径上，紧随其后的启动 sweep（server.mjs 启动流程）已兜底补判定，无需单独接线。异步孪生 `f_mergeBackAsync` 在服务进程内执行，与同步体同一契约接线（落账成功后重判定），不另立条目。

## 方案

人工已确认口径（refine 挂起问题 q1 答复，原文要点）：

1. CLI 合回已成功时仍返回合回成功，稳定性写入失败交由下一次读取补判定自愈，不设专项重试入口——代码已实际合回 dev，若因展示层判定失败报「合回失败」会误导重复合回。
2. CLI 成功后仅即时刷新当前发布计划关联版本的稳定性，其余未发布版本靠读取时补判定更新，不做全量主动刷新。

落地方案（对应 README EXPECT-01～04）：

1. **合回落账成功后重判定**：在两处合回落账成功点之后接线——工作区合回 `scripts/lib/worktree.mjs`（`f_writeMergeLedger` 落账后，同步 `f_mergeBack` 与异步孪生 `f_mergeBackAsync` 同口径）与快照归因收口 `scripts/lib/git-flow.mjs`（`f_writeAutoCommitLedger` 完整落账分支），对项目内**未发布**版本计划重新判定稳定性并落盘（复用 `release-stability.mjs` 的既有判定；已发布版本既有口径不参与）。范围即「当前发布计划关联版本」：常规项目同一时刻只有一个未发布计划，多个未发布计划时逐份判定同一份项目级结论，不新造常驻全量机制。
2. **失败不回传合回**：重判定与落盘（含从不稳定变稳定时的发布检查需求创建）整体 try/catch，失败只 `console.warn` 留日志，不改变合回返回值、不回滚落账；接线点放在合回落账之后、不影响合回前的验证与快进。
3. **读取补判定自愈**：`/api/build/state` 读取路径从「仅缺 stability 才补」改为「与当前条目状态不一致（含缺失）时重新判定并落盘」；判定一致时不写盘（`stability.at`、版本记录 `updatedAt` 保持原值，读取不产生额外业务写入）。写入失败时按既有读取口径留日志、不阻塞读取。
4. **发布检查需求幂等**：创建仍走既有 `checkReqs` 留痕与序号统计（`f_lastCheckSeq` + 1）；判定一致时不触发、合回重试幂等跳过时不触发，同一转换只创建一条。

**开源选型（REQ-20260909-015）**：本单是内部数据层触发面调整，无外部能力需求，不引入开源库（无合适库的原因：纯自有模块接线，开源库不提供看板业务判定机制）。不创建 licenses.md。

## 实施记录（开发轮补充）

落地上有一处与上文「落地方案」不同的实现方式，和一处为满足 README 预期而必须顺带修的既有缺口，如实记录：

1. **接线方式：注册注入，不是静态 import**。稳定性判定模块（release-stability.mjs）已经依赖合回提交模块（git-flow.mjs），如果合回落账模块反过来直接 import 稳定性判定，会形成循环依赖——本仓库的既有纪律是不成环，用「注册注入」（core.mjs 对 batch.mjs 的同款做法）。因此实际落地为四段：共享内核 merged-status.mjs 提供「合回后钩子」登记与触发通道（i_registerPostMergeHook / i_runPostMergeHooks）；worktree.mjs（f_writeMergeLedger）与 git-flow.mjs（f_writeAutoCommitLedger 完整落账分支）在「条目真实置为已合入」之后触发钩子（幂等跳过不触发，合回失败不到这里，天然满足「合回失败不触发」）；release-stability.mjs 提供 i_registerMergeStabilityRefreshOnMerged（钩子内容就是对未发布版本全量重判，失败只留警告）；atb.mjs 与 server.mjs 两个真实入口装载时登记，保证 CLI 与看板服务的全部合回通路（上报收口即合回、loop mergeback、run autocommit 重试、确认补交、cron 空闲补做）都生效。启动存量迁移按原方案不触发钩子（启动 sweep 兜底）。
2. **顺带修复：已成功合回的运行重试 `run autocommit` 不再误报失败（batch.mjs i_retryAutoCommit）**。工作区合回成功、清理完成后，运行账本里残留的工作区路径会让重试入口误以为工作区还在，去对已删除的目录合回并报「工作区不存在或已失效，无法合回」（failed）。README EXPECT-04 与 SC-04 明确预期这种重试「幂等跳过（skipped），不重复落账」，因此把「已合回并删除（state=merged）」的运行改走快照归因的幂等跳过路径。这是本单验收路径上的既有行为缺口，不是新功能。
3. **读取自愈按「先算后比」实现**：i_backfillVersionStability 先按当前条目状态算出判定，与落盘比对——一致就原样返回零写入（SC-07 护栏：stability.at 与版本记录 updatedAt 保持原值）；缺失按「首次观察」口径补判（稳定照旧触发第 1 次发布检查需求）；陈旧按普通重判（从不稳定变稳定触发下一条）。

## 风险与边界

- **发布检查需求创建时序**：创建（含在 dev 上留痕提交）发生在合回落账之后；创建失败只留警告，不影响合回结果与判定落盘的其余部分。
- **合回失败不触发**：重判定挂在「落账成功（条目置已合入）」之后；合回失败（未落账、条目未合入）不判定，避免把未合入状态误判为稳定。
- **多个未发布计划**：逐份判定同一项目级结论；个别计划判定失败不影响其余计划（沿用 `i_sweepVersionStability` 的单版本不阻断口径）。
- **已发布版本**：既有口径固化判定与条目清单，本单不触碰。
- **读取性能与写放大**：读取补判定先计算后比对，仅在结果不一致或缺失时写盘；`/api/build/state` 是高频读取，一致路径零写入。
