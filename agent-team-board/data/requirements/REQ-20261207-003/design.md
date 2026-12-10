# 设计 — REQ-20261207-003 人工决策面板支持加载答案（与 REQ-20261203-004 同口径）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

条目开发受阻时，看板「⚠ 待人工确认」区的人工决策侧拉面板只有「复制问题与背景」，没有「加载答案」。分析确认面板（REQ-20261203-004）已经实现同能力：复制提示词末尾带写入指令，Agent 把答复写进问题文件 `confirm-answers.md`，人工点「加载答案」一键回填。本单把这条链路接到决策面板，问题文件按本单已确认决策（README SPEC-02，提交 `f909c813`）用独立的 `hold-answers.md`，与分析面板分开、互不读取。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：无新依赖——全部复用 REQ-20261203-004 已引入的实现与文案，不引入开源库，无需 licenses.md。

### 后端（复用为主，两处小改）

1. **问题文件读取复用解析、独立文件名**：`scripts/lib/confirm-store.mjs` 的 `i_readConfirmAnswersFile(dataDir, itemId)` 按「条目 ID → 条目目录」定位 `confirm-answers.md`（需求在 `data/requirements/`、Bug 在 `data/bugs/`），解析「## 问题ID / 答复： / 补充说明：」并抛出「文件不存在 / 格式不合法」的 `AtbError`——解析逻辑与条目类型无关。按本单 SPEC-02，决策面板读的是同目录下**独立的 `hold-answers.md`**，不复用分析面板的文件名：实现时把定位与解析拆开（给读取函数加文件名参数，或在 hold 侧用同构小函数定位 `hold-answers.md` 后复用同一套解析，二选一），不复制解析逻辑，也绝不读写 `confirm-answers.md`。
2. **新端点**：`scripts/server.mjs` 增加 `POST /api/hold/<条目ID>/answers-file`，与既有 `/api/hold/<id>/answer`、`/api/hold/<id>/resume` 同命名空间，实现为调 `i_readConfirmAnswersFile` 后 200 返回（镜像既有 `/api/confirms/<id>/answers-file` 路由，约 5 行）。测试按该端点约定注入竞态闸门（SC-HL-09）。
3. **详情带路径**：`scripts/lib/hold-store.mjs` 的 `f_viewRecord` 增加 `answerFile` 字段（条目目录下 `hold-answers.md` 绝对路径；条目目录不存在时为 null，与确认面板 `f_confirmAnswerFileOf` 的兜底口径一致，但文件名按本单独立决策用 `hold-answers.md`）。确认面板把 `f_confirmAnswerFileOf` 实现为私有函数——可将其导出复用（参数化文件名），或在 hold-store 内做同构小函数，二选一，不复制解析逻辑即可。

### 前端（照确认面板同形）

1. **按钮**：`scripts/web/index.html` 决策面板按钮排「复制问题与背景」之后插入 `<button id="holdLoadAnswersBtn" class="btn hidden">加载答案</button>`；`f_setHoldPanelView` 同行补 `classList.toggle('hidden', mode !== 'form')`，与复制 / 保存按钮一起随表单态显隐。
2. **复制加尾巴**：`scripts/web/app.js` 的 `f_renderHoldQuestions` 里复制按钮处理器，`d.answerFile` 存在时按确认面板同一段文案拼 tail 传给 `f_copyPanelQuestions`（该函数已支持 tail 参数，REQ-20261203-004 预留）。
3. **加载动作**：`scripts/web/actions/holds.mjs` 的 `f_createHoldInteractionActions` 内新增 `f_loadHoldAnswers`，结构照 `confirms.mjs#confirmLoadAnswersAction`：`holdSide.busy` + `seq` 代 token 隔离迟到回包；加载 / 保存按钮短暂禁用后恢复；逐字段回填——`答复：`→`textarea[data-hq="<id>"]`、`补充说明：`→`input[data-hq-note="<id>"]`，各填各的，文件里没有该题或该项的输入框不动；成功 toast「已从问题文件加载 N 项答复，保存决策后生效」，对不上走 `holdPanelMsg('问题文件里没有与当前问题对应的答复', true)`，文件不存在 / 格式不合法 toast 服务端错误原文；只改界面显示，不发决策写请求，「未答 N/M」进度不因加载变化（仍按已保存决策算）。
4. **i18n（SPEC-04，BUG-20260912-001 同步纪律）**：`scripts/web/i18n.js` 静态键补按钮 title 新句；动态句 `'已从问题文件加载 ◇ 项答复，保存决策后生效'` 进 EN_DYNAMIC；「问题文件不存在 / 格式不合法 / 没有对应答复」三个反馈已有键（REQ-20261203-004），直接复用不改。改完跑 i18n 相关测试。

## 风险与边界

- **决策面板与分析面板文件分开（2026-12-07 修订）**：决策面板读写条目目录下独立的 `hold-answers.md`，与「待人工确认分析」面板的 `confirm-answers.md` 互不读取。原先「共用一个文件」的设计已由人工在看板批注推翻（README SPEC-02，提交 `f909c813`）：两个面板的问题 ID 都从 q1 起编，共用时上一轮留下的 q1 节会被当成这一轮 q1 的答复回填，造成串题。文件内容仍按「## 问题ID」分节，q1/Q1 大小写敏感、精确匹配（SPEC-03 / SPEC-06 口径，SC-HL-07 固化）。
- **加载不落盘**：回填只改输入框显示，不写 `runtime/holds/holds.json`、不触发保存 / 复工；「保存决策」与「必答项齐备才可复工」的既有规则不变。
- **分析确认面板行为不变**：REQ-20261203-004 的既有用例（含 SC-AF-01～08、SC-CONFIRM-COPY-01～03）是护栏，实现后须保持通过。
