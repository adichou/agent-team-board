# 设计 — REQ-20261124-004 下线详情页「批量执行设置」的依赖与 Codex 本项模型，并在原位置增加代码检视报告摘要区

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

本单要做两件事：把详情页「批量执行设置」（条目依赖与 Codex 本项模型）整体下线，并在它原来的位置增加「代码检视报告摘要」区。背景、痛点与规格见 [README.md](./README.md)；本文只写准备怎么改、影响面和风险。

## 方案

**一句话：删除一层已经没人用、也没有实际效果的功能，再把已有的检视报告多展示一处；不新增数据、不改报告内容。**

### 1. 删除依赖与本项模型（SPEC-01 ～ SPEC-05）

- **界面**：`scripts/web/app.js` 删掉 `f_batchSettingsHtml`、`f_bindBatchSettings`、`f_bindCxItemModel`、`f_paintItemPolicy` 以及详情里的 `f_bindBatchSettings(drawer, it)` 调用；`scripts/web/actions/app.mjs` 删掉 `loadItemPolicy`、`saveDependencies`、`batchSettingsModel`、`dependencyOptionsModel` 和 `drawer` 状态里的 `deps / depsFetched / depFilter / itemModel`；`scripts/web/actions/items.mjs` 删掉 `fetchItemPolicy`、`saveItemPolicy`。`.batch-stats` 去掉「受依赖阻塞」，启动 toast 去掉「受阻 N」，`scripts/web/actions/dispatch.mjs` 删掉 `cxDepBlockedText` 与 `deps-blocked` 等待原因。
- **文案与样式**：`scripts/web/i18n.js` 删除上述界面的中英文键（两种语言同步，跑 i18n 相关测试）；`scripts/web/style.css` 删除只被这块使用的 `.dep-*`、`.cx-item-model`、`.cx-model-form`。
- **接口**：`scripts/server.mjs` 删除 `/api/item/{编号}/policy` 路由，让它落到末尾的「未知接口」404；批次接口响应里去掉 `blocked / blockedIds / blockedPending / blockedCount`。
- **AI 开发领取**：`scripts/lib/batch.mjs` 删除 `i_readPolicies / f_writePolicies / i_setDependencies / i_dependenciesOf / i_depBlocked / i_saveItemPolicyFields / i_blockedCountAtCreate`，候选不再过滤依赖；`f_waitingCommitStop` 与 next 的 stop 口径删掉「依赖受阻」分支（`blocked` 这一 stop 值随依赖消失，不会再产生）。`scripts/atb.mjs` 的 `batch create / check / summary` 输出同步去掉受阻信息。
- **派发目录初始化**：`f_ensureDispatch` 不再新建 `policies.json`，改为存在即删除（`fs.rmSync`，不存在时静默）。这是唯一一处「写」动作，只针对这一个文件名，不动目录里的其他文件。
- **Codex 自动派发**：`scripts/lib/dispatch-store.mjs` 删除 `i_depsSatisfied`、`i_loadItemModelSelection`、`i_saveItemModelSelection`；`scripts/lib/scheduler.mjs` 选单不再检查依赖、不再产生 `deps-blocked` 等待；`scripts/lib/codex-model-config.mjs` 的 `i_effectiveSelection` 去掉 item 层，只按项目设置 → 继承解析。「以新配置重试本项」保持现状：重试时传入选用的模型快照创建新尝试，不回写条目设置（现状已不回写，无需改动；设计阶段若发现回写路径再调整）。
- **使用指引**：`skills/agent-team-board/batch-execution.md` 删除「依赖与互斥」里详情页依赖设置的说明、存储清单里的 `policies.json`、「开发启动选 codex 即开启自动派发」的入口描述，并在 Codex 自动派发一节节首注明入口已隐藏（REQ-20260908-020）。

### 2. 新增「代码检视报告摘要」区（SPEC-06）

- **位置**：`renderDrawer` 的基本信息页签里，把 `${f_batchSettingsHtml(it)}` 换成 `${f_reportSummaryHtml(it)}`，放在下属 Bug 列表之后、文档页签区域之前。
- **同源渲染**：抽出一个只负责「读报告 → 画两块」的内部函数，页签的 `f_renderCoveragePane` 与摘要区共用它；摘要区把生成的节点挂到 `#reportSummary` 下，并把容器内 `data-report-*` 标记映射成 `data-summary-*`（不复用页签标记，保证既有页签用例的定位不受影响）。两处都在抽屉渲染 / 报告重新生成后重读 `dev-changes.md` 与 `coverage-report.md`，不另存数据。
- **按钮**：摘要区的「详情」「复制」「查看代码」直接调用页签现有的 `f_openDevChangesTips`、复制逻辑、`f_openUncoveredSourceDialog`，弹层挂在页面级 overlay，所以在当前页面就能打开。
- **生成入口**：未生成时摘要区渲染「尚未生成代码检视报告」+「代码检视」按钮 `[data-summary-gen]`；点击复用现有生成流程与 `reportGenBusy` 忙态集合（忙态按条目 id 存放，抽屉重建后两处按钮都按它渲染「检视中…」禁用）。区别只在收尾：从摘要区点的不切换页签，就地重读报告；从基本信息原按钮点的保持现有行为（完成后切到「代码检视」页签，SC-ITEM-REPORT-01 已覆盖）。
- **与 BUG-20261201-005 的关系**：本单只搬运、不改报告内容和弹层排法；用例按「摘要区与页签逐行一致」断言，不绑定具体排法，两单先后顺序不影响本单用例。

### 3. 测试改动（分析轮已完成）

删除 `requirements-policy.test.mjs` 与 `dispatch-model-api.test.mjs` 的条目策略用例；改写 SC-DISPATCH-19 / 21、SC-BATCH-03、SC-D02 / SC-D09；新增两个用例文件与 SC-11。逐条依据见 [test-cases.md](./test-cases.md)「既有用例影响」。

**开源选型（REQ-20260909-015）**：本单只删除代码并复用项目内已有的渲染函数，没有新引入开源库，不创建 licenses.md。

**中英文同步**：摘要区新增文案（「代码检视报告摘要」「尚未生成代码检视报告」）以中文原文为键补进 `scripts/web/i18n.js`，并跑 i18n 相关测试。

## 风险与边界

- **存量 `policies.json` 被删除后无法找回**：它是本地应用数据、不进 git，且只存这两项已下线的设置；需求提出人已确认清理（README「已确认」）。
- **旧项目里靠依赖「挡住」后续条目的用法失效**：下线后这些条目会按创建顺序被领取。README 已核对：本项目从未配置过依赖（策略文件自 9 月 6 日起为空）；其他项目若有，人工把不需要实施的条目移出计划即可。
- **「Codex 后台自动派发」入口已隐藏但存量项目可能开着**：本单删掉它的依赖检查和本项模型层，不删派发本身；项目级模型设置不变（SPEC-05-2 用例验证运行模型只取项目设置）。
- **既有页签用例不能被影响**：摘要区使用 `data-summary-*` 标记，不复制 `data-report-block` 等页签标记，避免 `locator('[data-report-block="runs"]')` 这类全局定位命中两个元素。
- **三项待确认项已于 2026-12-01 作答**（摘要区位置、页签是否保留、与 BUG-20261201-005 的先后），答复均与默认方案一致：摘要区在下属 Bug 列表之后、页签保留、先完成 BUG-20261201-005。规格与用例无需因答复改动。

## 实施记录（本轮收口核验，2026-12-01）

- 认领复用停放工作区（原实现完整保留），dev 最新提交已同步合入；SC-D02 修订后的可执行用例（补 claim 步骤、「领到的正是 B」断言）随本单收口入库。
- 验证范围与结果（litenvi 口径：lint + 本单关联用例）：
  - `npx eslint <dev..HEAD 全部改动文件 22 个>` --max-warnings 0 → 通过（零诊断）。
  - `node --test scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` → 8/8 绿。
  - `node --test scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs` → 2/2 绿。
  - `node --test scripts/tests/ui/tasks/dispatch-scheduling.test.mjs` → 8/8 绿（含 SC-DISPATCH-21、SC-11）。
  - `node --test scripts/tests/ui/batch/batch-lifecycle.test.mjs` → 7/7 绿（含 SC-BATCH-03）。
  - `node --test scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs` → 10/10 绿（含 SC-D02、SC-D09）。
  - `node --test scripts/tests/ui/tasks/dispatch-model-api.test.mjs` → 1/1 绿；`dispatch-running.test.mjs` → 2/2 绿；`scripts/tests/ui/i18n/i18n-wiring.test.mjs` → 4/4 绿（文案中英同步核验）。
- 登记 15 条用例全部通过；无新增用例（本轮只收口核验）。
