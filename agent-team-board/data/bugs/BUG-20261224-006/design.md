# 设计 — BUG-20261224-006 确认并继续后合回重试再次被 ESLint 配置/受保护路径拦截挡回，确认记录不带受保护块，人工无确认合回入口

> 由 Agent 在分析阶段补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261220-004（经 `atb list` 核验存在，状态 merged）。该单实现了受保护路径拦截通道：拦截挂起时把受保护块（protectedBlock）写进**确认记录**，人工「确认合回」时以 allowProtected 重入。但它只覆盖「首次挂起就是拦截」的形态——确认记录在声明那一刻带块。重试通道（「确认并继续」触发的工作区重试合回，SPEC-03/05，经 BUG-20261210-001 的异步孪生 i_mergeBackAsync）失败时只把拦截结果写进**工作区运行记录**（worktree.mjs f_mergeBackAsync 内 rec.protectedBlock + f_saveWorktree），没有回写确认记录。于是「首次挂起原因是别的失败（lint、用例红灯），重试才撞上拦截」的条目，确认记录永远拿不到块，人工没有「确认合回」入口。首例受影响：litenvi-node 项目 BUG-20261224-001（2026-12-24 现场复现，见 README）。

## 根因分析

登记时（2026-12-24）在 dev 提交 bfb5055a4 源码上逐行核实，行号供定位、开发前请复核。

1. **确认记录创建时才有块**：`scripts/lib/confirm-store.mjs` i_declareCommitConfirm（约 177–189 行）只有当收口结果 autoCommit 自带 protectedBlock 时才把它写进确认记录——即批量/手动上报的首次合回就被拦截（REQ-20261220-004 SPEC-02）的形态。
2. **重试取放行标记只看确认记录**：`scripts/lib/confirm-store.mjs` i_confirmCommitContinue 约 845 行：`i_mergeBackAsync({ ..., ...(rec.protectedBlock ? { allowProtected: true } : {}) })`——rec 是确认记录。首次挂起不是拦截时 rec.protectedBlock 为空，重试不带 allowProtected。
3. **重试拦截的块只落工作区记录**：`scripts/lib/worktree.mjs` f_mergeBackAsync 约 2442–2454 行（同步体 f_mergeBack 约 2131–2147 行同构）：命中 f_protectedInterceptOf 时把 protectedBlock 写进工作区记录（rec.protectedBlock + f_saveWorktree）并随返回值 failed.protectedBlock 带回——但调用方（确认并继续）没有消费它。
4. **失败路径不回写确认记录**：`scripts/lib/confirm-store.mjs` 约 846–847 行只把失败原因 push 进 reasons（弹窗里那句「合回重试失败：……」），merged.protectedBlock 被丢弃；约 927–935 行的过期写回守卫合并（BUG-20260922-004，以盘上最新记录 cur 为基座展开）也不会带上内存里新产生的块。
5. **界面按确认记录出牌**：`scripts/web/app.js` 确认面板约 3053 / 3113 / 3143 / 3147 / 3158 / 3160–3162 行全部以 `d.protectedBlock`（i_confirmDetail 约 1328–1336 行序列化自确认记录）决定是否渲染受保护差异表、「确认合回」按钮与「退回修改」——确认记录无块，这些全部不出现。界面代码本身没有缺陷。

结论：缺陷是「重试拦截结果没有回写确认记录」的一处数据管道断点，不是渲染缺失。

调用链反查（步骤四，固定检查）：i_confirmCommitContinue 是「确认并继续」的唯一服务端入口（server.mjs POST /api/confirms/<ID>/(continue)，人工专属）；i_mergeBackAsync 的其余调用方（manual-closeout.mjs 的手动收口与 cron 空闲补做）把 failed.protectedBlock 经 autoCommit 上抛给 i_declareCommitConfirm——首次声明路径是通的，受影响的只有「确认并继续」重试这一条链。i_returnProtectedConfirm（退回修改）与界面渲染都以确认记录的 rec.protectedBlock 为闸——回写后这些既有入口自然可用，不需要改它们。

## 方案

**修法：重试合回因拦截失败时，把拦截结果同步回写确认记录（服务端一处，界面零改动）。**

在 i_confirmCommitContinue 的工作区重试分支（confirm-store.mjs 约 845–862 行）：

1. `merged.status !== 'committed'` 且返回值带 `merged.protectedBlock` 时，把该块写入内存中的确认记录 rec：
   `{ listPath, unparsable, files, others, at }`——files 元素保留 path / adds / dels / kind，others 为路径数组；`at` 取拦截结果的记录时间（与工作区记录同一来源），仅落账供排查，i_confirmDetail 序列化不透出、界面不渲染。
   只在「这次失败确实带了拦截块」时写入：普通失败（lint、用例红灯、依赖不一致、冲突等）merged 没有 protectedBlock，确认记录不得凭空获得块（EXPECT-01 验收）。
2. 过期写回守卫的合并（约 927–935 行，以盘上 cur 为基座）显式携带 `rec.protectedBlock`——cur 是盘上旧副本、没有这个新块，不显式带就会被 `...cur` 展开抹掉（BUG-20260922-004 的合并语义保持不变，只是新增一个显式键）。
3. 可选留痕：随 confirm-rejected 事件注明「本轮重试被受保护拦截，已把受保护改动清单写入确认记录」，让事件流能解释块是哪一轮出现的（实现时以 events 追加，不改事件结构）。

其余全部复用既有机制，不改：

- 界面：app.js 确认面板按 `d.protectedBlock` 渲染差异表、提示条、「确认合回」「退回修改」——记录带块后自动出现，不改 app.js / i18n。
- 「确认合回」重入：下一次点击时 rec.protectedBlock 已在，约 845 行自然带 allowProtected: true；成功后 SPEC-03 的留痕（约 851–861 行）读取 rec.protectedBlock.files 也自然生效（重试场景此前永远走不到这段留痕）。
- 首次即拦截的既有流程（REQ-20261220-004）：声明带块 → 确认合回重入的链路完全不动；重试中因**非受保护**原因失败时（merged 无块）不触碰 rec.protectedBlock——首次挂起记录已有的块原样保留（EXPECT-03 护栏用例守住），f_mergeBackAsync 对工作区记录 `delete rec.protectedBlock` 的既有口径（非受保护失败不留旧轮块）不回写确认记录、保持现状。
- 同步体 f_mergeBack 与异步体 i_mergeBackAsync 的拦截结构（两体同构）不在本单范围内改动——它们的返回值 contract（failed.protectedBlock）已经满足本单需要。

**开源选型（REQ-20260909-015）**：自研，无合适开源库——修复是看板自身确认闭环里的一处字段回写，不涉及可复用的通用能力，不引入依赖，不建 licenses.md。

## 实施记录（开发阶段补充，2026-12-24）

按「方案」实施完毕，另有一处实现发现与原计划（「界面零改动」）的偏差，如实记录：

1. **服务端回写（`scripts/lib/confirm-store.mjs`，按方案落地）**：`i_confirmCommitContinue` 的工作区重试分支在 `merged.status !== 'committed'` 且返回值带 `merged.protectedBlock` 时，把块（`listPath` / `unparsable` / `files` / `others` / `at`；files 逐项保留 path / adds / dels / kind）写进内存记录 rec，并追加一条 confirm-rejected 事件注明「本轮重试合回被受保护路径拦截，已把受保护改动清单写入确认记录」（事件流能解释块是哪一轮出现的）；过期写回守卫合并（以盘上 cur 为基座）显式携带 `rec.protectedBlock`——内存无块时不带键，盘上已有块（首次即拦截挂起）原样保留，非受保护失败不触碰块。普通失败返回值无块、不写记录。公共接口无增改，与「公共接口」节声明一致。
2. **界面（计划外的最小改动，红灯用例实测证明必须）**：原判断「界面零改动」有一处不成立——「确认并继续」的忙态收尾 `f_endConfirmContinue`（`scripts/web/app.js`）会把点击前的按钮文案（「确认并继续」）无条件回填到按钮上；重试拦截回写块后，面板详情重渲染出的「确认合回」按钮随即被盖回「确认并继续」，人工仍看不到确认合回入口（SC-01 首轮跑绿卡在按钮断言，差异表渲染正常）。修法：`f_endConfirmContinue` 增加可选 `keepRendered` 参数，仅在「确认未通过且最新确认记录带 protectedBlock」这一新形态（`scripts/web/actions/confirms.mjs` 失败分支）保留重渲染文案；默认仍回填忙前文案，BUG-20261204-008 SC-08 确认成功的既有即时形态（按钮文字维持原文案）经同族并行回归验证不变。无新增界面文案，i18n（scripts/web/i18n.js）无改动。
3. **验证结论**：`npm run lint` 通过（退出码 0）；本单用例 3 条全绿（SC-01、SC-02、护栏），单跑循环 5 轮全绿；同族既有用例（文件名含 confirm 的 24 个文件、`protected-paths-closeout-req-20261220-004`、`eslint-review-bug-20261224-001`，及上报影响清单点名的 refine-hold-lock、refine-next-continuation、worktree-records、batch-autocommit、confirm-multi-instance）共 158 条断言全部通过，其中首轮发现的 `confirm-foot-layout-branch-bug-20261204-008` SC-08 冲突即第 2 点的偏差来源，调整收尾口径后恢复通过。

## 公共接口

本单不改公共接口：`arch/stack-public-api.json` 清单无新增、修改或删除；不新增技术栈栈目录契约方法与 lang-router.mjs 门面导出。改动只落在 confirm-store.mjs 包内函数 i_confirmCommitContinue 的内部写回逻辑，对外行为（CLI、HTTP API 形状）不变——`GET /api/confirms/<ID>` 详情里的 protectedBlock 字段本就存在，只是重试场景此前恒为 null。

## 风险与边界

- 连续多轮拦截：重试每次撞拦截都以最新拦截结果覆盖确认记录的块（`at` 刷新）——与工作区记录「新拦截重设」口径一致；改动集在两轮之间变化时，块如实反映最新一轮。
- 块的生命周期：写入后直到确认闭环（resolved）或记录作废（解除挂起 / 退回修改）都不主动清除；非受保护的后续失败不清块——受保护文件仍在改动集里，按钮保持「确认合回」是如实状态（EXPECT-03）。
- 退回修改变为可用：重试拦截回写块后，i_returnProtectedConfirm 的闸（要求 rec.protectedBlock）自然放行——「看过差异后选择退回」对重试场景同样是合理处置，属预期行为而非副作用。
- 时序安全：块回写发生在过期写回守卫合并之前；await 期间记录被并发确认（resolved）时按既有守卫幂等返回，不复活 waiting、不丢块之外的并发留痕。
- 已知不受影响：i_verifyCommitConfirm（重新核验）不做合回、不涉及块；CLI confirm show / JSON 视图读同一 i_confirmDetail，自动一致。
