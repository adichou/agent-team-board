# 设计 — REQ-20261203-004 待人工确认分析的复制问题和背景按钮生成的提示词中，加入让 Agent 直接写入问题文件，界面增加“加载答案”的按钮从问题文件中直接加载答案

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

**开源选型（REQ-20260909-015）**：无合适开源库（本单是对看板既有确认面板与后端确认接口的小步扩展，全部为项目内既有模式的复用），未引入新依赖，未创建 licenses.md。

### 数据与后端

- **问题文件路径（SPEC-02）**：`confirm-store.mjs` 新增私有 `f_confirmAnswerFileOf(dataDir, itemId)`——经既有 `i_resolveItemDir` 解析条目目录（REQ 在 `data/requirements/`、BUG 在 `data/bugs/`，含嵌套 Bug），返回 `<项目根>/agent-team-board/data/<requirements|bugs>/<条目ID>/confirm-answers.md` 绝对路径；条目目录不存在返回 null。分析形态视图（`f_viewRecord`）新增 `answerFile` 字段随 `/api/confirms` 清单与详情下发，前端复制提示词直接使用该绝对路径。
- **读取解析（SPEC-03 / SPEC-05）**：`confirm-store.mjs` 新增导出 `i_readConfirmAnswersFile(dataDir, itemId)`：读文件（缺失 → 报「问题文件不存在」）、按行解析（`## 问题ID` 开节，`答复：` 与 `补充说明：` 取值；解析不出任何答复 → 报「格式不合法」），返回 `{ ok, itemId, file, answers: { <问题ID>: { answer, note } } }`。只读文件、不写确认记录。
- **接口**：`server.mjs` 新增 `POST /api/confirms/<ID>/answers-file`（只读语义的文件读取，不属于人工专属的 answer/verify/keep/continue 写接口），成功 200、缺失 / 格式错经 AtbError → 400（error 文案前端直接提示）。

### 前端

- **复制追加指令（SPEC-01）**：`app.js` 的 `f_copyPanelQuestions` 增加可选拖尾参数；仅分析确认面板复制时追加三行固定指令（写入要求、问题文件绝对路径、书写格式）。决策（hold）面板不传该参数，原格式逐字不变。
- **加载答案按钮（SPEC-03）**：分析面板尾区「复制问题与背景」与「关闭」之间新增 `#confirmLoadAnswersBtn`（沿用 `.btn` 统一样式）。点击 → confirms 域 action `confirmLoadAnswersAction` → POST answers-file → 按问题 ID 回填 `[data-cq]` 输入框（答复优先；无答复时以补充说明兜底）并 toast「已从问题文件加载 N 项答复，保存草稿或确认并继续后生效」；失败 toast 服务端原因、表单与确认记录不动、按钮恢复可重试。面板代 token（seq）隔离迟到回包，与既有面板动作同一口径。
- **文案中英同步（SPEC-04）**：`i18n.js` 静态词条补按钮文字、标题提示与两条失败反馈；带数字的成功反馈走 EN_DYNAMIC 插值。

## 风险与边界

- 加载只改界面显示，落盘仍由「保存草稿 / 确认并继续」承担（confirms.json 内容不变）；不做自动确认，必答校验与指纹核验不变。
- 范围外：hold 面板复制按钮不改（SC-HOLD-COPY-01 保持整串相等断言并通过）；分析面板既有 SC-CONFIRM-COPY-01～03 因「整串相等」与「末尾追加」规格冲突，按用例影响修订为「包含原固定格式全文」（依据见 test-cases.md 修订依据节）。
- 测试助手 `lite-board.mjs` 的 `f.requests(method)` 补缺省匹配全部与条目 `url` 字段（SC-AF-01／02 的观察契约需要），不改任何断言。
