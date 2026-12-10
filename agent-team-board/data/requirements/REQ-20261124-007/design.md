# 设计 — REQ-20261124-007 AI 分析完成上报后，在需求基本信息面板中要显示最近一次 test-cases.md 用例的执行情况

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

AI 分析（refine）完成上报时，系统会核验 `test-cases.md` 里登记的用例（真实 lint、真实运行、必须全部红灯），
但核验结论只留在运行账本里，人打开需求详情看不到。本单把「最近一次成功上报的用例执行情况」带到需求
详情的「基本信息」面板，帮助人在排计划和开发前判断用例有没有运行、跑了几条。

## 方案

沿既有链路做最小增量，不新建数据通道（无新增开源库，复用现有账本与详情接口）：

1. **核验器留下证据**（scripts/lib/refine-verification.mjs）：`i_verifyRefineTests` 常规核验通过时，
   返回 `{ analysisTests: { executed, expectedRed } }`（登记并实际执行、且全部预期红灯的用例数；
   门槛语义不变）。声明无红灯仍返回 `{ noRedTests: true, reason }`；项目未启用 litenvi-node 时返回空
   对象——即「无可核实证据」。
2. **落运行账本**（scripts/lib/refine-store.mjs）：done 回执既有 `Object.assign(run, declaration)` 把证据
   并入 `runtime/refine/runs/<runId>/run.json`，无需新表。新增只读查询 `i_latestAnalysisTestResult(dataDir,
   itemId)`：取该条目最近一次 phase=done 的运行——有证据返回执行计数与完成时间，声明无红灯返回声明与
   原因，都没有返回 null（显示空态，不按当前文档反推历史）；失败 / 取消 / 在途轮次不参与选择，读取
   不改写账本、不运行测试。
3. **详情接口透出**（scripts/server.mjs）：GET `/api/item/<id>` 附加 `analysisTestResult` 字段。
4. **基本信息整行展示**（scripts/web/app.js + style.css）：灰色信息网格底部新增只读整行「AI 开发前的
   用例执行情况」——执行显示「已执行 N 条 · 预期红灯 N 条 · 完成时间」，声明显示「未执行 · 已声明无红灯
   用例」加原始原因，无记录显示灰字「暂无分析用例执行记录」。需求恒显该行（无记录为空态）；Bug 仅在
   有记录时显示。整行占满网格、窄栏自动换行，样式沿用 meta-grid 既有标签、字号与边框。
5. **中英文同步**（scripts/web/i18n.js）：标签、声明结论、空态入静态词典；「已执行 ◇ 条 · 预期红灯 ◇ 条」
   入 EN_DYNAMIC 插值词典。完成时间与声明原因为数据，不翻译。

## 风险与边界

- 只影响需求 / Bug 详情读取链路（附加一个只读字段与一行展示），不改状态机、不占认领锁、不触发测试。
- 历史账本（本单之前完成的完善运行）没有 `analysisTests` 证据，如实显示「暂无分析用例执行记录」，
  不补写、不反推。
- 声明原因与时间为上报留存的原始数据，界面原文展示；读取失败沿用详情既有错误反馈与重开操作。
