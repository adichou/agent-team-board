# 测试用例 — REQ-20261207-003 人工决策面板支持加载答案（与 REQ-20261203-004 同口径）

## 用例统计

### 开发轮补登记与实测（2026-12-08，开发收口）

**补登记 SC-10（SPEC-07）**：分析轮未给 SPEC-07（再次声明并入上一次未答复问题）登记可执行用例，
修订记录注明「专用红灯用例随开发实现补登记」。开发轮按约补登记 **SC-10**（同文件
`test_SC_10_再次声明并入上一次未答复问题`）：播种活动中的第一轮声明（q1 未答复但已存草稿补充说明、
q2 已答复），经真实 CLI 入口 `atb hold declare`（lite 世界异步 spawn，与 Agent 复工受阻声明同一条
命令链路）声明第二轮两问，断言面板问题清单合并旧题并顺延重号（q1/q2 新问题、q3 旧题文字原样 +
草稿补充说明随题并入 + 答复框为空）且进度为「未答 3/3」。实现前实测红灯（声明被旧逻辑以
「已有待人工决策声明」拒绝，退出码 1），实现后转绿。总数由 9 例增为 **10 例**。

**开发轮实测**（litenvi 范围：lint + 本单及关联用例）：

- 本单 10 例：`node --test scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs` →
  **10 通过，0 失败**（SC-01～SC-09 红灯全部转绿；SC-10 补登记红灯转绿）。
- 关联回归：confirm*/confirms*/hold*/refine-hold*/refine-check-hold*/dispatch-scheduling +
  requirements-holds + i18n-wiring 合跑 → **146 通过，0 失败**（含 REQ-20261203-004 既有
  SC-AF 系列护栏、SC-HOLD-COPY-01 复制护栏、holds 既有保存 / 忙态行为）。
- lint：`npx eslint`（改动 6 文件，--max-warnings 0）→ 0 错误 0 警告。

实现落点：hold-store.mjs（f_viewRecord 附 answerFile 绝对路径、新增 i_readHoldAnswersFile 解析
hold-answers.md、i_declareHold 按 SPEC-07 并入上轮未答旧题并顺延重号，合并后整体受问题数上限约束）；
server.mjs（POST /api/hold/<id>/answers-file）；holds.mjs（fetchHoldAnswersFile 数据壳 +
loadHoldAnswers 交互动作：各回各框、缺项不动、面板代 token 隔离迟到回包、加载不占保存忙标志——
关闭面板守卫不被加载卡住）；app.js（按钮显隐 / 复制尾巴 / 加载绑定 / 渲染复位按钮禁用态）；
index.html（按钮排新增「加载答案」）；i18n.js（按钮 title 与文件缺失反馈 EN 静态键 +
「已从问题文件加载 ◇ 项答复，保存决策后生效」EN_DYNAMIC）。

共 10 例，集中在同一个浏览器黑盒测试文件：

`node --test scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs`

| 规格 | 用例 | 文件/方法 | 当前红灯 |
| --- | --- | --- | --- |
| SPEC-01 / SPEC-02 | SC-01 | 同上文件 · test_SC_01_复制提示词追加写入指令与问题文件绝对路径 | 剪贴板提示词缺「直接写入问题文件」指令与 hold-answers.md 绝对路径（原固定格式基线断言当前均通过） |
| SPEC-01（书写格式与末尾追加） | SC-02 | 同上文件 · test_SC_02_追加指令含书写格式说明且位于原格式末尾 | 提示词缺「## 问题ID」等书写格式要素 |
| SPEC-03 | SC-03 | 同上文件 · test_SC_03_加载答案按钮回填决策答复且不落盘 | 决策面板无「加载答案」按钮（count 0 ≠ 1） |
| SPEC-03（各回各框 / 缺项不动 / 未知题） | SC-04 | 同上文件 · test_SC_04_答复与补充说明各回各框且缺项保持不动 | 同上：面板无「加载答案」按钮 |
| SPEC-03（迟到回包竞态） | SC-09 | 同上文件 · test_SC_09_迟到加载响应不回填重开的面板 | 同上：面板无「加载答案」按钮 |
| SPEC-04 | SC-08 | 同上文件 · test_SC_08_英文界面加载答案按钮文案同步 | 英文界面无 Load answers 按钮（count 0 ≠ 1） |
| SPEC-05 | SC-05 | 同上文件 · test_SC_05_问题文件不存在时反馈明确且表单不变 | 面板无「加载答案」按钮（count 0 ≠ 1） |
| SPEC-05（格式不合法分支） | SC-06 | 同上文件 · test_SC_06_问题文件格式不合法时反馈明确且表单不变 | 同上：面板无「加载答案」按钮 |
| SPEC-06 | SC-07 | 同上文件 · test_SC_07_题目对不上时提示没有对应答复 | 同上：面板无「加载答案」按钮 |
| SPEC-07（开发轮补登记） | SC-10 | 同上文件 · test_SC_10_再次声明并入上一次未答复问题 | 再次声明被旧逻辑拒绝（「已有待人工决策声明」，退出码 1），无法形成合并清单 |

实测记录（2026-12-07，工作区 `atb/REQ-20261207-003`）：上述命令 9 例全红、全部为断言失败（无跳过、无装配错误），总耗时约 2.8 秒；lint（`npx eslint scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs`）0 错误 0 警告。黑盒口径与 REQ-20261203-004 一致：真实页面 + 生产前后端（lite 链），只观察剪贴板、页面与文件系统，问题文件经内存文件系统播种 / 读取，不 Mock 自研业务。

复测记录（2026-12-07 第二轮复审，最新 dev `f909c813`）：条目停放在工作区期间 dev 又合入多单改动（BUG-20261207-001 用例保护第三方对照、BUG-20261207-002 守卫放行判定修正、REQ-20261126-002 需求/Bug 反馈渠道、BUG-20261204-005 定时测试）。为核实红灯在最新 dev 上仍然成立，把本套件拷入 dev `f909c813` 的临时 detached 检出实跑：9 例仍全红、全部为断言失败（SC-01 缺「直接写入问题文件」指令且原固定格式基线断言通过；SC-02 缺「## 问题ID」格式要素；SC-03～09 决策面板无「加载答案」按钮，count 0 ≠ 1），无跳过、无装配错误，总耗时约 3.7 秒；lint 0 错误 0 警告。护栏 `confirm-copy-questions-req-20261128-002.test.mjs`（含修订后的 SC-HOLD-COPY-01）同检出实跑 4/4 通过。测试 helper（`scripts/tests/lib/lite-board.mjs`、`req-selectors.mjs`）在分叉点至 `f909c813` 之间无改动。

**复审结论（2026-12-07 第二轮）**：以批判视角对照最新 dev 复核后，规格与用例均无需修订，本轮只更新本节实测记录。依据如下：

1. **规格与 dev 现状无冲突**：今日新合入的改动都不触及本单行为面——REQ-20261126-002 反馈渠道只改反馈面板（`fbBanner` / `fbCopy` / `fbForm`，`scripts/web/app.js`、`index.html`、`i18n.js` 各新增数行，`server.mjs` 新增 `GET /api/feedback/text`），与人工决策面板无交集；BUG-20261207-001 / BUG-20261207-002 是上报核验与命令守卫的工程改动，不影响看板界面行为。
2. **design.md 引用的现状约定逐项核实仍准确**：`i_readConfirmAnswersFile(dataDir, itemId)` 在 `scripts/lib/confirm-store.mjs`（解析「## 问题ID / 答复： / 补充说明：」，文件缺失 / 解析不出答复时抛 `AtbError`，与条目类型无关）；`f_confirmAnswerFileOf` 为同文件私有函数；hold 路由 `POST /api/hold/<id>/(answer|resume|cancel)` 在 `scripts/server.mjs`，`/api/confirms/<id>/answers-file` 路由同在——新端点 `/api/hold/<id>/answers-file` 沿同命名空间、且不被既有正则误配；`f_viewRecord` 在 `scripts/lib/hold-store.mjs`、现无 `answerFile` 字段（与本单待开发状态一致）；前端 `f_setHoldPanelView` / `f_renderHoldQuestions` / `f_copyPanelQuestions(…, tail = null)`（确认面板已传 tail、决策面板未传）/ `confirmLoadAnswersAction` / `f_createHoldInteractionActions`、按钮排 `holdCopyQuestionsBtn｜holdPanelCancel｜holdPanelSave` 与反馈区 `#holdPanelMsg`、输入框选择器 `textarea[data-hq]` / `input[data-hq-note]` 均与设计描述相符；「问题文件不存在 / 格式不合法 / 没有对应答复」三条反馈文案键已在 `scripts/web/i18n.js`（REQ-20261203-004 遗留，可直接复用），本单只需新增按钮 title 与「保存决策后生效」成功动态句。
3. **用例覆盖对照同类已验收口径无缺验**：SC-08 英文用例只断言按钮文案与可点，与 REQ-20261203-004 已验收的 SC-AF-04 同口径（反馈文案的中英完备由 i18n 机制测试与 EN_DYNAMIC 登记保障）；「处理中短暂禁用」不单独立例、由 SC-05～07 可重试覆盖，已在未覆盖范围如实声明。README「待确认」两节（问题文件沿用 `confirm-answers.md`、补充说明各回各框）属已给默认值的人工确认项，不阻塞规格与用例，维持原状待看板批注。

**修订记录（2026-12-07 第三轮，开发交回）**：开发认领后核对 README（提交 `f909c813`，2026-12-07 人工在看板批注落定）发现：问题文件已定为该条目目录下**独立的 `hold-answers.md`**（Bug 条目在 `data/bugs/` 下），与分析确认面板的 `confirm-answers.md` 分开、互不读取——理由是两个面板的问题 ID 都从 q1 起编，共用一份文件时上一轮留下的 q1 节会被当成这一轮 q1 的答复回填（串题）。但本轮之前的用例与文档仍按被推翻的旧共用决策书写：若按用例实现，加载永远读不到播种文件、回填全部失败。这是**用例落后于已确认规格的缺陷，不是规格缺陷**，开发按 `return-analysis` 交回分析。本轮按已确认规格修订播种与期望路径，**9 例红灯性质不变**（红灯本质仍是功能未实现：无「加载答案」按钮、无追加指令），不修改任何断言逻辑、不放宽断言、不增删用例：

1. **测试文件播种/期望路径**（`hold-answer-file-req-20261207-003.test.mjs`）：`f_ANSWER_FILE` 常量由 `…/confirm-answers.md` 改为 `…/hold-answers.md`，第 16 行注释与 SC-01 的场景说明、SPEC-02 断言注释同步改路径。SC-05 不播种文件、不受路径影响，其「问题文件不存在」反馈文案断言不变。
2. **test-cases.md**：SPEC-02 段规格原文改为 README 现行文字（hold-answers.md 独立文件口径）；SC-01 的 SPEC-02 断言说明改为 `…/REQ-20261001-001/hold-answers.md`；用例统计表 SC-01 行红灯说明同步改路径。
3. **SPEC-01 规格原文同步**：`f909c813` 同一批注还在 SPEC-01 里补了「（整份覆盖，只写当前这批问题，不追加、不保留旧题）」，用例文档引文一并同步（不涉及任何断言改动；SC-02 的书写格式与末尾追加断言不变）。
4. **design.md**：「与确认面板共用问题文件」等旧共用口径改为独立 `hold-answers.md`（含 q1 串题理由）；分析面板 `i_readConfirmAnswersFile` 现状描述保留。
5. **ui-demo.html**：演示里的问题文件名与提示词预览路径由 `confirm-answers.md` 改为 `hold-answers.md`，「共用同一文件」说明改为「与分析面板分开」。
6. **SPEC-07 条目补登记说明**：SPEC-07（再次声明时并入上一次未答复的问题）是开发期间人工批注新增的规格（提交 `7e404e8a` 随第二轮收口入库），此前用例文档无该条目。本条目现阶段引用 SC-01（复制提示词，其输入即合并后清单的可见面）并声明豁免专用用例：专用红灯用例应在开发实现该行为时补登记（本轮任务边界仅为文件路径口径修订）。

**受影响用例**：SC-01（SPEC-02 断言路径说明）；SC-03 / SC-04 / SC-06 / SC-07 / SC-09（播种路径经 `f_ANSWER_FILE` 改为 hold-answers.md，断言语句零改动）；SC-05（无文件播种，不受影响，反馈文案断言不变）；SC-02 / SC-08（不涉及问题文件路径，零改动）。修订依据：README SPEC-02 与「待确认」节（`f909c813`）为已确认规格，用例按规格对齐。

**本轮复验（2026-12-07 第三轮，工作区 `atb/REQ-20261207-003`，litenvi 范围：lint + 本单关联用例）**：

1. `node --test scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs` → 9 例全红、全部为 `AssertionError` 断言失败（无跳过、无装配错误），总耗时约 3.9 秒。失败摘要：SC-01「提示词应包含『直接写入问题文件』指令」（剪贴板实际全文仍为原固定格式）；SC-02「指令应说明『## 问题ID』标题格式」；SC-03～07、SC-09「人工决策面板表单态应提供一个『加载答案』按钮」（count 0 ≠ 1）；SC-08「英文界面应显示英文的『加载答案』按钮」（count 0 ≠ 1）。红灯本质与修订前一致——功能未实现，9 例无一转绿。
2. 护栏 `node --test scripts/tests/ui/tasks/confirm-copy-questions-req-20261128-002.test.mjs`（含 SC-HOLD-COPY-01）→ 4/4 通过，约 2.8 秒。
3. `npx eslint scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs --max-warnings 0` → 0 错误 0 警告（退出码 0）。

**用例影响（受影响的既有用例，已按规则先行修订）**：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-HOLD-COPY-01 人工决策面板复制原因与决策项 | scripts/tests/ui/tasks/confirm-copy-questions-req-20261128-002.test.mjs · test_SC_HOLD_COPY_01_人工决策面板复制原因与决策项 | SPEC-01 要求决策面板复制全文在原固定格式**末尾追加**写入指令 | 剪贴板断言原为「整串相等」，实现后追加尾巴必然打破整串相等 | 「整串相等」改「包含原固定格式全文」（原文逐行、按原顺序保留在断言里，未放宽任何原有内容）；追加指令与路径的断言由本单 SC-01 承担 | `node --test scripts/tests/ui/tasks/confirm-copy-questions-req-20261128-002.test.mjs`（修订后 4/4 通过） |

其余相关既有用例核查后不受影响、不改：SC-CONFIRM-COPY-01～03（分析面板复制，REQ-20261203-004 已改「包含」口径，本单不动分析面板行为）、SC-AF-01～08（分析面板加载答案，行为不变，是本单护栏）、requirements-holds.test.mjs / hold-panel-isolation.test.mjs（决策面板既有保存 / 忙态行为，本单不触碰）。本套件为 ui 入口（lite 浏览器首跳看板页，经 `/api/health` 就绪后打开），helper 链：lite-board（i_openReqBoard / i_seedHold / i_clipboard）+ req-selectors。

**开发须对齐的测试约定**（与 REQ-20261203-004 同口径推导，实现如不一致请同步修订用例并在报告说明）：

1. 加载按钮 id 按 `#holdLoadAnswersBtn`（决策面板按钮排「复制问题与背景」右侧）。
2. 加载读取通道按 `POST /api/hold/<条目ID>/answers-file`（复用 `/api/hold/<id>/answer`、`/api/hold/<id>/resume` 同命名空间；SC-09 竞态闸门按此路径注入）。
3. 反馈通道：成功与「文件不存在 / 格式不合法」走 toast，「题目对不上」走面板反馈区 `#holdPanelMsg`（与确认面板同形）。
4. 问题文件按 SPEC-02 独立文件口径：播种与断言路径均为条目主仓数据目录下的 `hold-answers.md`（需求 `data/requirements/<条目ID>/`、Bug `data/bugs/<条目ID>/`），**不读分析面板的 `confirm-answers.md`**（SC-01 断言路径、SC-03/04/06/07/09 播种均按此）。

未覆盖范围：按钮处理中短暂禁用的时长无独立断言（与确认面板同口径，禁用后恢复由 SC-05～07 的「可重试」覆盖）；Bug 条目 `data/bugs/` 路径推导由同一实现函数覆盖，未单独立例。

## 具体用例

### SPEC-01 复制提示词加入写入指令

规格原文（README 同文）：**SPEC-01 复制提示词加入写入指令**：在「人工决策」面板点「复制问题与背景」后，剪贴板全文在现有固定格式（标题、背景、逐题问题与当前答复）末尾追加一段固定指令，要求 Agent 把每个问题的答复直接写入问题文件（整份覆盖，只写当前这批问题，不追加、不保留旧题），并写明问题文件的绝对路径（见 SPEC-02）与书写格式（每题一节：`## <问题ID>`，其下`答复：`一行，必要时`补充说明：`一行）。原有固定格式内容与取值口径不变。

#### 正常流程

##### SC-01 复制提示词追加写入指令与问题文件绝对路径

前置数据为带已保存 q1 答复的受阻记录、q2 输入未保存文字；点击复制后剪贴板保留原固定格式且末尾含指令；当前红灯——提示词缺「直接写入问题文件」指令（失败信息带实际剪贴板全文）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_01_复制提示词追加写入指令与问题文件绝对路径"}
```

##### SC-02 追加指令含书写格式说明且位于原格式末尾

指令段含书写格式三要素（`## 问题ID`、`答复：`、`补充说明：`），且指令位于原固定格式（标题 / 受阻原因 / 逐题答复）之后、全文以格式说明行收尾；当前红灯——提示词缺「## 问题ID」等格式要素。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_02_追加指令含书写格式说明且位于原格式末尾"}
```

### SPEC-02 问题文件路径

规格原文（README 同文）：**SPEC-02 问题文件路径**：问题文件固定为该条目主仓数据目录下的 `hold-answers.md`（`<项目根>/agent-team-board/data/requirements/<条目ID>/hold-answers.md`，Bug 条目在 `data/bugs/` 下），与「待人工确认分析」面板用的 `confirm-answers.md` 分开，两个面板互不读取对方的文件。面板里展示和提示词里写的都是绝对路径。

##### SC-01 复制提示词追加写入指令与问题文件绝对路径（SPEC-02 断言同例覆盖）

SC-01 同时覆盖本规格：断言剪贴板包含 `/mock/project/agent-team-board/data/requirements/REQ-20261001-001/hold-answers.md` 绝对路径（决策面板独立文件，与分析面板 `confirm-answers.md` 分开）；当前红灯——提示词不含该路径。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_01_复制提示词追加写入指令与问题文件绝对路径"}
```

### SPEC-03 加载答案按钮与回填

规格原文（README 同文）：**SPEC-03 加载答案按钮与回填**：人工决策面板表单态提供「加载答案」按钮。点击后读取问题文件并按问题 ID（q1、q2 …）解析：`答复：`填入该题的「人工答复」输入框，`补充说明：`填入该题的「补充说明」输入框；文件里没有该题或该项时，对应输入框保持不动。回填只改界面显示，不写决策记录；仍需人工点「保存决策」才落盘，复工仍按原有「必答项全部填了才可用」的规则判断。

#### 正常流程

##### SC-03 加载答案按钮回填决策答复且不落盘

播种合法问题文件后点「加载答案」，q1 / q2 答复框回填文件答复，holds.json 仍为 null、除 answers-file 读取通道外无写请求；当前红灯——面板没有「加载答案」按钮（count 0 ≠ 1）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_03_加载答案按钮回填决策答复且不落盘"}
```

##### SC-04 答复与补充说明各回各框且缺项保持不动

文件中 q1 有答复与补充说明、q2 仅答复、q9 为面板不存在的问题：q1 两框均被文件内容替换（未保存文字不保留）、q2 补充说明框保持不动、q9 不产生回填；成功反馈计 2 项并说明保存决策后生效，「未答 2/2」进度不因加载变化，受阻记录不变；当前红灯——面板没有「加载答案」按钮。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_04_答复与补充说明各回各框且缺项保持不动"}
```

#### 异常流程（竞态）

##### SC-09 迟到加载响应不回填重开的面板

answers-file 响应经闸门挂起，点击加载后立即关闭并重开面板，放行迟到响应——旧回包不回填重开面板、无忙态残留；新面板再次点击加载可正常回填且不写决策记录（面板代 token 隔离）；当前红灯——面板没有「加载答案」按钮。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_09_迟到加载响应不回填重开的面板"}
```

### SPEC-04 界面文案中英同步

规格原文（README 同文）：**SPEC-04 界面文案中英同步**：本单新增的界面文案（按钮说明、加载成功 / 失败反馈）在 `scripts/web/i18n.js` 同步中文与英文，与 REQ-20261203-004 的既有文案保持一致。

#### 正常流程

##### SC-08 英文界面加载答案按钮文案同步

关闭面板切英文再重开，应出现恰一个「Load answers」按钮且可点（按钮 id 不随语言变化）；当前红灯——英文界面无该按钮（count 0 ≠ 1）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_08_英文界面加载答案按钮文案同步"}
```

### SPEC-05 问题文件不存在或无法解析

规格原文（README 同文）：**SPEC-05 问题文件不存在或无法解析**：点击「加载答案」时若问题文件不存在，或内容解析不出任何问题答复，面板给出明确反馈（文件不存在 / 格式不合法），表单内容保持原状，不写决策记录；按钮恢复可点可重试。

#### 异常流程

##### SC-05 问题文件不存在时反馈明确且表单不变

不播种问题文件，q1 预置手工草稿后点「加载答案」，反馈提到问题文件不存在、输入与受阻记录不变、按钮可重试；当前红灯——面板没有「加载答案」按钮（count 0 ≠ 1）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_05_问题文件不存在时反馈明确且表单不变"}
```

##### SC-06 问题文件格式不合法时反馈明确且表单不变

播种不含任何「## 问题ID / 答复：」节的文本文件，点击加载反馈提到格式不合法（区别于文件缺失）、表单与受阻记录不变、按钮可重试；当前红灯——面板没有「加载答案」按钮。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_06_问题文件格式不合法时反馈明确且表单不变"}
```

### SPEC-06 文件里的题目与当前问题对不上

规格原文（README 同文）：**SPEC-06 文件里的题目与当前问题对不上**：问题文件里没有任何一题的 ID 与当前决策问题匹配时，面板提示「问题文件里没有与当前问题对应的答复」，输入框不动。

#### 异常流程

##### SC-07 题目对不上时提示没有对应答复

播种仅含面板不存在问题（q9）的问题文件，q1 预置手工草稿后点「加载答案」，面板反馈「问题文件里没有与当前问题对应的答复」（区别于文件缺失 / 格式不合法）、输入与受阻记录不变、按钮可重试；当前红灯——面板没有「加载答案」按钮。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_07_题目对不上时提示没有对应答复"}
```

### SPEC-07 再次声明时并入上一次未答复的问题

规格原文（README 同文）：**SPEC-07 再次声明时并入上一次未答复的问题**：同一条目再次声明人工决策时（Agent 用 `hold declare`，或人工在看板补登记），如果上一次声明里还有没答复的问题，看板自动把这些旧题并进这一次的问题清单，排在本次新问题之后。面板、复制提示词和「加载答案」看到的都是合并后的清单，Agent 整份覆盖 `hold-answers.md` 时写的就是全部未答复问题，不会漏题。旧题已保存的草稿答复与补充说明一并带过来。上一次的问题已全部答复时不并入任何旧题，行为与现在相同。

本规格是开发阶段（2026-12-07）人工在看板批注新增的（随第二轮收口提交 `7e404e8a` 入库），此前用例文档没有这一条目。本轮由开发按 `return-analysis` 交回，任务边界只是把 SPEC-02 的问题文件路径对齐到已确认规格，因此暂无本规格的专用可执行用例；合并后清单在复制提示词里的可见面（逐题问题与当前答复）暂由 SC-01 的既有断言覆盖（SC-01 当前红灯源于「加载答案」功能未实现，与 SPEC-07 的实现与否无关）。

豁免专用用例（已由开发轮补登记为 SC-10，见「用例统计 · 开发轮补登记」）：SPEC-07 为开发期间新增规格，
分析轮按开发交回范围只修订 SPEC-02 文件路径口径；专用红灯用例 SC-10 已随开发实现补登记并实测跑红后
转绿——覆盖旧题并入清单、顺延重号、草稿补充说明随题带过来、进度按合并清单计算；「上一次已全部答复时
不并入」为既有拒绝行为（提示请先复工或作废），不在本轮用例面内。

##### SC-10 再次声明并入上一次未答复问题（开发轮补登记）

经真实 CLI 入口 `atb hold declare`（lite 世界异步 spawn）在「上轮有未答题」现场声明第二轮两问，
断言合并清单与草稿随题（详见「用例统计 · 开发轮补登记与实测」）。实现前红灯：声明被旧逻辑以
「已有待人工决策声明」拒绝（退出码 1）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/hold-answer-file-req-20261207-003.test.mjs","method":"test_SC_10_再次声明并入上一次未答复问题"}
```
