# 设计 — REQ-20261101-001 测试运行中需要显示出具体的测试用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

为什么改、改成什么样，见条目 README 的「背景 / 痛点 / 规格」。本设计只回答「怎么改」。

现状链路（代码定位，开发前请再核对）：

| 环节 | 位置 | 现状 |
| --- | --- | --- |
| 测试执行 | `scripts/lib/confirm-store.mjs` `i_runProjectTestsAsync` | spawn `npm test --silent`，stdout/stderr 全量攒内存，结束时只截最后 15 行（≤2000 字符）作 `tail` 返回 |
| 阶段上报 | 同文件 `i_verifyCommitConfirm` / `i_confirmCommitContinue` 的 `onStage` | 只报 `verify/supplement/test/restore` 四个阶段名 |
| 任务账本 | `scripts/server.mjs` `f_startConfirmTask` 的 `touch` / `scripts/lib/confirm-states.mjs` | 阶段与结果落 `runtime/confirms/tasks.json`（原子写） |
| 前端展示 | `scripts/web/app.js` `f_confirmTaskHtml` + `scripts/web/actions/app.mjs` `confirmTaskModel` | 只渲染阶段条 + 「已运行 X 秒」；侧拉面板完成后渲染 `verify.test.tail` 折叠区（app.js 内 `confirm-test-tail`） |
| 轮询通道 | `/api/confirms`（列表随卡片）与 `/api/confirms/<id>/task`（观察循环约 1 秒） | 已存在，`f_confirmTaskView` 组装任务视图 |

关键事实：`npm test --silent` 经管道（spawn stdio pipe）输出的是 Node 测试运行器 TAP 13 格式，用例行形如 `ok 3 - 名称` / `not ok 4 - 名称`（嵌套子测试带缩进），已实测确认（node v22）。

## 方案

数据流一句话：**执行器解析 TAP 用例行 → 增量进度随任务账本落盘 → 既有任务轮询透出 → 卡片/面板渲染进度块；结束后用例汇总随 `verify.test` 落账。** 不新增接口、不新增轮询通道、不动状态机。

### 1. 执行器解析用例行（confirm-store.mjs）

- `i_runProjectTestsAsync` 新增可选参数 `onTestCase`（或 `onProgress`）：stdout/stderr 的 `data` 事件里按行切割（跨 chunk 缓冲半行），用宽松正则识别用例行，例如 `^\s*(not )?ok \d+ - (.+?)\s*(?:#.*)?$`；每识别一行回调一次 `{ name, ok, seq }`。
- 返回对象在既有字段（`cmd/exitCode/ok/tail/...`）之外增加 `cases`：`{ total, pass, fail, failures: [用例名] }`（由解析累计得到）。`skipped` 场景不解析、不带 `cases`。
- 解析保持**只读旁路**：正则不匹配的行一律忽略，任何解析异常不得影响子进程执行与退出码判定（try/catch 包住，失败即放弃进度）。

### 2. 任务账本带进度（server.mjs / confirm-states.mjs）

- `f_startConfirmTask` 的 `testRunner` 包装里消费 `onTestCase`：累计后 `touch({ testProgress })`，`testProgress` 形如 `{ seq, pass, fail, recent: [最近 6–8 条 {name, ok}] }`。
- **写盘节流**：tasks.json 是整文件原子写，node --test 一个用例一行、全量上千行——按间隔节流（如 ≥500ms 或每累计 N 条才 touch 一次），结束时强制 touch 一次终值，避免高频写盘。
- `f_confirmTaskView` 透出 `testProgress`；`touch` 的过期写回守卫（taskId 不符/非 running 只更新内存）原样适用，进度不复活任务。
- 落账位置全在 `runtime/confirms/`（既有 .gitignore 口径），不进 git、不写条目 status。

### 3. 核验结论保留用例汇总（confirm-store.mjs 落账 + 前端）

- `verify.test` 在 `tail` 之外落 `cases`（同执行器返回结构）。
- 卡片「最近核验」行：失败时第一条 reason 维持现状文案（语义不变）；侧拉面板在 `confirm-test-tail` 折叠区上方新增「用例汇总」行与失败用例名清单。

### 4. 前端渲染（app.js / actions/app.mjs / i18n.js / style.css）

- `confirmTaskModel` 从 `task.testProgress` 取数；`f_confirmTaskHtml` 在阶段条/状态行之后渲染进度块（计数行 + 最近用例行列表，✓/✗ 前缀，失败行 danger 色）；`testProgress` 不存在（skipped / 降级 / 旧任务）则不渲染，与现状零差异。
- 完成态：`done` 后 `testProgress` 保留终值；面板展示用例汇总（同 3）。
- 文案集中在 `scripts/web/i18n.js`，中文为键、同步 EN（既有键「测试用例 / 通过 / 失败」可复用，新增键按同规范）；样式沿用 `.confirm-task` 区主题变量，新增 `.test-progress` 等少量类。

### 影响面

- 改动文件：`scripts/lib/confirm-store.mjs`、`scripts/server.mjs`、`scripts/lib/confirm-states.mjs`（如需字段注释）、`scripts/web/app.js`、`scripts/web/actions/app.mjs`、`scripts/web/i18n.js`、`scripts/web/style.css`。
- 不改：状态机与挂起/确认语义、超时与互斥（BUG-20260922-004 / BUG-20261023-001 口径）、`/api/confirms*` 路由形状（只加字段）、`tail` 既有证据链。
- 兼容性：`testProgress` / `cases` 均为可选字段，旧任务账本与 CLI 直连调用（不传回调）不受影响；执行器进度只写 runtime。

**开源选型（REQ-20260909-015）**：自研。理由：需要的能力只是「逐行正则识别 TAP `ok/not ok` 行 + 计数透出」，约 30 行；成熟 TAP 解析库（如 tap-parser）面向完整 TAP 语义（plan/pragma/directive/yamlish），引入依赖、锁定版本与维护 licenses.md 的成本高于自研，且本项目只需宽松旁路识别（解析失败必须静默降级而不是抛错）。无引入库，不创建 licenses.md。

## 风险与边界

- **TAP 格式差异**：只认 `ok/not ok` 行是刻意宽松——spec 报告器（TTY 直跑）、junit 等非 TAP 输出自然落入 SPEC-03 降级（不显示假用例），不报错。后续若项目换 reporter（显式采用其他报告器时需按实际输出判定），正则集中一处可调。
- **写盘频率**：节流参数需在实现时以本项目全量（数百用例、约 4 分钟）实测校正；节流只影响展示及时性（规格允许 1–2 秒粒度），不影响终值。
- **内存**：现有实现本就全量攒输出字符串，进度解析为增量计数，不新增量级。
- **进度≠结论**：进度块的失败计数只做展示，核验通过与失败仍以退出码为准（SPEC-03 验收 5），实现与测试都不得让进度参与判定。
- **边界明确不做**（如需再立单）：点开单个用例看完整错误堆栈；按用例跳转源码；非 TAP 输出的进度解析。


## 本轮分析交接（2026-11-24）

本轮保留既有规格，消除“尚无可识别输出却显示通过0”的展示冲突：没有可识别行时仅保留阶段和运行秒数，首条用例到达后再展示计数。界面演示补齐此加载态。用例文件仍为4例，其中3例新行为红灯登记，1例既有降级护栏保留执行、不登记为新增行为；未删除或跳过任何测试。

本轮先在test-cases.md记录影响，再修订3例的观察落定和断言形式。两个运行中入口在真实任务响应轮询后读取卡片文本；完成态在任务done后读取面板文本，使用Node assert明确报告缺失计数，保留所有后续断言。

依赖复用现有可解析litenvi-node，未修改业务源码、依赖或共享装配。npm边界仅模拟原始输出和退出，不等同真实执行Node测试。初始npm run lint退出0，关联测试初次实跑3红1绿。重跑结果及系统核验在本节追加。日志：/tmp/refine-req20261101-001-tests.log；lint日志：/tmp/refine-req20261101-001-lint.log。

重跑关联文件退出1：4例全部执行，3例 ERR_ASSERTION 红灯、1例降级护栏通过；无取消、跳过、待办或装配失败。登记3例均为真实功能缺失（运行计数、完成后失败计数、确认入口运行计数）。本轮未测量覆盖率。


## 实施记录（AI 开发，2026-11-24，zcode-batch-135-2）

### 结论

测试运行期间，「待人工确认」卡片和侧拉面板会实时列出已经输出的用例（名称、✓ / ✗、通过和失败各多少）；测试结束后不用重跑，就能在卡片和面板里看到用例汇总和失败用例名。核验通过与失败的判定、挂起和确认流程、超时、互斥、服务重启后的恢复，都没有改——进度只用来显示。已确认的 4 个用例实现前 3 红 1 绿，实现后 4 绿；全量 lint 通过。详细命令和结果见 [test-report.md](./test-report.md)。

### 改了什么

数据的走法：测试执行器一边收输出一边认出用例行 → 进度按节奏写进任务账本 → 页面照旧每 2 秒轮询一次拿到并显示；测试结束后，用例汇总跟着核验结论一起保存。

| 文件 | 改动 |
| --- | --- |
| `scripts/lib/confirm-store.mjs` | 测试执行器 `i_runProjectTestsAsync` 多了一个可选参数 `onTestCase`（每认出一条用例回调一次），返回结果多了 `cases`（用例总数、通过数、失败数、失败用例名）。`cases` 随原有的 `verify.test` 一起保存，保存逻辑本身没动 |
| `scripts/server.mjs` | 核验 / 确认任务启动时接上 `onTestCase`，把 `{ seq, pass, fail, recent }` 作为 `testProgress` 写进任务账本（`runtime/confirms/tasks.json`，不进 git）；任务视图 `f_confirmTaskView` 原样带给前端 |
| `scripts/lib/confirm-states.mjs` | 只补了一段说明 `testProgress` 字段的注释 |
| `scripts/web/actions/app.mjs` | `confirmTaskModel` 多带一份进度数据；卡片的重绘条件加入进度，有用例到达就会重绘 |
| `scripts/web/app.js` | 任务卡里渲染「测试用例进度」块；卡片「最近核验」行下方、侧拉面板「测试输出」折叠区上方渲染「用例汇总」 |
| `scripts/web/i18n.js` | 新增 5 条中→英词条：`测试用例：`、`用例汇总：`、`通过 ◇`、`共 ◇ 个`、`另有 ◇ 个失败用例未列出`；失败计数复用已有的 `失败 ◇` |
| `scripts/web/style.css` | 进度块和汇总的样式（计数行、用例行、失败行用警示色），全部用主题变量，深浅色自动适配 |

### 哪些输出算「用例」

- 一行是 `ok 数字 - 名称` 或 `not ok 数字 - 名称` 才算用例（前面可以有缩进，嵌套的子测试也算）。其余行（TAP 版本、计划、汇总、日志、lint 报错文本等）一律忽略，所以不是这种格式的输出（例如 spec 报告器）不会显示任何用例，也不报错。
- `ok` 行计入通过，`not ok` 行计入失败，和输出流里的用例行一一对应。`# SKIP`、`# TODO` 这类标记原样留在名称里（例如「跳过用例 # SKIP 暂不执行」），能直接看出它是跳过或待办；分组（suite）自己的结论行也照输出原样计数，所以总数和 node 自带汇总里的 `# tests` 一致。跳过和待办的用例在 node 汇总里是单独计数的，这里按行形态算进「通过」。
- node 会把用例名里的 `#` 转义成 `\#`，页面显示时还原成 `#`。
- 失败用例后面的诊断块（`---` 到 `...` 之间的错误详情和堆栈）不算用例，免得堆栈里长得像用例的文本被当成一条失败用例。只有紧跟在 `not ok` 行后面的 `---` 才算诊断块开始，测试自己打印的 `---` 不会误开。
- 一条用例名最多保留 300 字；失败用例名最多保留 100 条，超出时页面写明「另有 N 个失败用例未列出」，失败计数仍是真实数字。

### 写盘节奏

任务账本是整文件读写，而 node --test 跑全量会输出上千行，所以进度不是每条都写：第一条用例立刻写（页面尽快看到进度开始），之后最多每 500 毫秒写一次，任务结束时把最终值和终态写在同一次里。进度写盘失败只会放弃进度，不影响测试执行和任务终态；任务结束后才到的输出不再产生进度，也不会让任务「复活」。

### 和设计稿不一样的地方

| 设计稿写的 | 实际做法 | 原因 |
| --- | --- | --- |
| 正则把行尾 `# …` 当指令去掉 | 名称原文保留（含 `# SKIP` 等） | 能直接看出跳过 / 待办，用例名里带 `#` 时也不会被截断 |
| 没有提失败用例名的上限 | 最多 100 条、每条 300 字 | 防止整包失败时核验账本和每 2 秒一次的轮询响应过大 |
| 完成后的汇总只写在侧拉面板 | 卡片和面板都显示 | README 规格 SPEC-02 要求卡片与侧拉面板都能看到 |
| 写盘「≥500 毫秒或每 N 条」 | 第一条立刻写，之后每 ≥500 毫秒 | 页面尽早看到第一条，同时限制写盘次数 |
| `cases` 在识别不到用例时怎么处理没有写 | 测试确实跑过就写入（可以是 0）；没跑起来或解析中途失败时不带 | 页面按「总数大于 0」决定显不显示，不会出现「通过 0 · 失败 0」 |

### 界面核验

用仓库外的临时探针驱动真实页面截图（探针不属于项目用例），截图在 `agent-team-board/runtime/dispatch/runs/run-20261124-499/visual/`：中文浅色与英文深色下的运行中卡片和面板、完成后的汇总（卡片与面板）、多失败和超长名称、没有用例时不出现任何块，以及点「重新核验」的真实流程。两点专门确认过：用例名里的 `<img …>` 只当文字显示；英文界面下用例名保持原文，不会被翻译。

### 没有覆盖到的

- 真实大规模输出下的写盘节奏没有实测（本项目全量约 4 分钟），只验证了第一条立刻写入和之后的节流逻辑。
- 「分块半行、多字节字符被截断、嵌套 TAP、诊断块」在用例文档里标为未覆盖。我用仓库外的临时脚本在真实管道上验证过这几种情况，但没有写进项目用例——开发阶段不改已确认的用例。
- 英文界面下，任务进度条的阶段名和「测试运行中」仍是中文。这是原有问题，本单没有改那两行，已另行登记 BUG-20261124-003。

### 收口时请留意：三个文件里混有别的条目的改动

本单开始前，`scripts/web/app.js`、`scripts/web/i18n.js`、`scripts/web/style.css` 已经有 BUG-20261124-001（run-20261124-498 中断后留在工作区）未提交的改动；本单也必须改这三个文件。按系统规则，这种「开始前已改、本单又动过」的文件不会被自动提交，而是列为「待人工核对」，本单另外 4 个源码文件（`confirm-store.mjs`、`server.mjs`、`confirm-states.mjs`、`actions/app.mjs`）也会一起暂扣，只有条目文档会自动提交。需要人工在「待人工确认」里核对后处理。

回执后的实际情况（2026-11-24 19:03）与上面一致：文档已提交（`3e713d82`），源码未提交。另外有一点系统规则覆盖不到、需要人工留意：**被暂扣的路径里有 3 个测试文件不是本单的**——`skill-eslint-wording-req-20261116-002.test.mjs`、`coverage-report-date-req-20261110-001.test.mjs`、`confirm-scoped-tests-req-20261110-002.test.mjs`。它们是本单运行期间其他会话新建或改写的，本单没有碰过；系统按「预留时快照 → 现在」的差异归因，分不出是谁改的，就一起暂扣了（只是暂扣，没有提交）。处理「待人工确认」时请不要把它们算作本单的测试，详见 [test-report.md](./test-report.md) 的「回执后的实际结果」。

本单在这三个文件里的改动位置如下，其余改动不是本单的：

- `app.js`：新增的 `f_confirmTestCaseRowsHtml`、`f_confirmTestCountHtml`、`f_confirmTestProgressHtml`、`f_confirmTestSummaryHtml` 四个函数，以及 `f_confirmTaskHtml`、`f_confirmCardHtml`、`f_renderConfirmForm` 里各一两行调用。
- `i18n.js`：静态词典 2 条（`测试用例：`、`用例汇总：`），动态词典 3 条（`通过 ◇`、`共 ◇ 个`、`另有 ◇ 个失败用例未列出`）。
- `style.css`：紧跟在 `.confirm-task .task-elapsed` 后面的那一段（`.test-progress` 到 `.test-summary .ts-more`）。
