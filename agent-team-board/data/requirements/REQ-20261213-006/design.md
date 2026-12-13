# 设计 — REQ-20261213-006 定时任务中增加行覆盖率的统计，统计和对比逻辑和分支覆盖率的一样

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

看板「定时任务」到点自动跑 `npm run lint` + `npm run test:coverage`（REQ-20261209-001 两段编排），此前只从覆盖率报告「all files」行解析第二列（分支覆盖率）做基准比较与告警（REQ-20261203-003）；第一列的行覆盖率数据源已存在但没被采集。本单把行覆盖率按同样口径接入采集、摘要、基准比较与界面展示，两指标各自独立、互不影响。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单是既有 Node 解析/比较/渲染逻辑的口径扩展，纯逻辑改动，未引入任何新开源库（引用的库：无；无合适库的原因：行覆盖率列解析与分支覆盖率共用同一行文本、同一比较规则，在既有 `f_parseBranchCoverage` / `f_findCoverageBaseline` / `f_buildCoverage` 上按指标参数化即可，引入第三方库反而增加依赖）。未使用开源库，不创建 licenses.md。

**实现要点（全部在 `scripts/lib/cron-tasks.mjs`、`scripts/web/app.js`、`scripts/web/style.css`、`scripts/web/i18n.js`）：**

1. **采集（SPEC-01）**：新增 `f_parseLineCoverage(text)`——与 `f_parseBranchCoverage` 同一「all files」行，正则取第一个百分比列（`^#\s+all files\s*\|\s*([0-9]+(?:\.[0-9]+)?)`），保留两位小数；分支覆盖率仍取第二列、口径不变。两指标各自独立解析，某列解析不出按「未采集到」处理该指标、另一指标照常。
2. **落账与比较（SPEC-03）**：`f_findCoverageBaseline(runs, runId, metric)` 按指标参数化（`'branch'` / `'line'`），基准取「最近一次成功（status 为 ok）且采集到该指标」的运行，失败运行与未采集该指标的运行都跳过，按触发时间倒序向前找。`f_buildCoverage(ledger, run, branch, line)` 两列都解析不出返回 null（该轮不作基准）；单指标采集到就记该指标的值与比较结论——coverage 对象按采集结果含 `branch`/`baseline`/`alert` 与 `line`/`lineBaseline`/`lineAlert` 两组字段，行覆盖基准记 `{ runId, line }`。比较保留两位、严格低于才告警、相等不算下降；两指标比较互不影响。
3. **摘要（SPEC-02）**：`f_coverageSummaryText(coverage)` 拆出共用句式函数 `f_coverageMetricSentence(标签, 本次值, 基准值, 有基准, 告警)`，分支句照旧；采集到行覆盖率时在分支句后用「、」连接追加行覆盖率句（无基准「暂无比较基准」/ 未下降「基准 ◇%，未下降」/ 下降「较基准 ◇% 下降 ◇%，告警」）。未采集到覆盖率报告时摘要保持「本次未采集到分支覆盖率」不变（UC-02 既有口径不动）。
4. **界面行（SPEC-04）**：`f_cronCoverageHtml(run)`（摘要卡与历史展开共用）在分支覆盖率行之后按同一句式渲染行覆盖率行——说明行 `.cron-coverage-line-note`、告警行 `.cron-coverage-line-alert`，文字与摘要句一致；行覆盖率未采集到不渲染该行；历史展开读该轮自身账本字段。style.css 把两个新类并入 `.cron-coverage-note` / `.cron-coverage-alert` 同一规则，样式与分支两行一致（深浅色随既有变量）。运行视图透传口径放宽为「任一指标采集到即透传 coverage」。
5. **界面词条（SPEC-04 词条 / SPEC-05 文案）**：i18n.js EN_DYNAMIC 新增三条行覆盖率插值词条（键与分支覆盖率同构，中英文同步）；任务面板底部说明第三行与空状态提示按 README 定稿更新（中文原文即词条键，键与英文译文同步更新）。

**风险与边界**：旧账本里只有 `branch` 字段的运行（含界面种子数据）按「缺值指标不显示行覆盖行」处理（UC-01 口径）；`runs.json` 预置行覆盖率字段的历史运行可直接作为行覆盖基准。全量测试命令与两段编排不变；失败重跑轮次不采集覆盖率（沿既有口径）。

## 实施记录（开发阶段补充）

- 改动文件：`scripts/lib/cron-tasks.mjs`（解析/基准/落账/摘要）、`scripts/web/app.js`（覆盖率行渲染 + 两段中文文案）、`scripts/web/style.css`（两行覆盖率样式）、`scripts/web/i18n.js`（两条静态词条键值更新 + 三条 EN_DYNAMIC 行覆盖词条）。
- 红灯用例（分析阶段已登记并随迁既有用例）全部转绿：LC-01～LC-04 共 4 个方法（SC-01～SC-06）。
- 验证（2026-12-14，工作区内执行）：`npm run lint` 通过（0 错误 0 警告）；`node --test` 本单关联用例全部通过——cron-line-collect（2）、cron-line-baseline（2）、cron-coverage-qa（7，含随迁断言）、cron-footer 两个文件（6，含定稿随迁）、cron-coverage-duration（16）、cron-two-step-scripts（5）、cron-tasks-result 两个文件（15）、i18n-wiring + i18n-dict-node（7），合计 53 项通过 0 失败。
