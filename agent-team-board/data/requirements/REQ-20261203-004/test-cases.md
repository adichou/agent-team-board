# 测试用例 — REQ-20261203-004 待人工确认分析的复制问题和背景按钮生成的提示词中，加入让 Agent 直接写入问题文件，界面增加“加载答案”的按钮从问题文件中直接加载答案

## 用例统计

共 8 例：SC-AF-01～04 为分析阶段登记的红灯用例（功能实现后转绿），SC-AF-05～08 为 QA 测试轮（REQ-20261203-004）补充的路径分支用例（功能实现后登记，直接绿灯），集中在同一个浏览器黑盒测试文件：

`node --test scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs`

| 规格 | 用例 | 文件/方法 | 预期红灯 |
| --- | --- | --- | --- |
| SPEC-01 / SPEC-02 | SC-AF-01 | 同上文件 · test_SC_AF_01_复制提示词包含写入问题文件指令与绝对路径 | 剪贴板提示词缺「直接写入问题文件」指令与 confirm-answers.md 绝对路径（其余基线断言当前均通过） |
| SPEC-03 | SC-AF-02 | 同上文件 · test_SC_AF_02_加载答案按钮回填文件答复且不落盘 | 面板无「加载答案」按钮（count 0 ≠ 1） |
| SPEC-04 | SC-AF-04 | 同上文件 · test_SC_AF_04_英文界面加载答案按钮文案同步 | 英文界面无 Load answers 按钮（count 0 ≠ 1） |
| SPEC-05 | SC-AF-03 | 同上文件 · test_SC_AF_03_问题文件缺失时反馈明确且表单不变 | 面板无「加载答案」按钮（count 0 ≠ 1） |
| SPEC-05（格式不合法分支） | SC-AF-05 | 同上文件 · test_SC_AF_05_问题文件格式不合法时反馈明确且表单不变 | QA 补充：实现后登记，直接绿灯 |
| SPEC-03（补充说明兜底 / 未知问题 ID） | SC-AF-06 | 同上文件 · test_SC_AF_06_补充说明兜底回填且未知问题ID不回填 | QA 补充：实现后登记，直接绿灯 |
| SPEC-01（书写格式与末尾追加） | SC-AF-07 | 同上文件 · test_SC_AF_07_追加指令含书写格式说明且位于原格式末尾 | QA 补充：实现后登记，直接绿灯 |
| SPEC-03（迟到回包竞态） | SC-AF-08 | 同上文件 · test_SC_AF_08_迟到加载响应不回填重开的面板 | QA 补充：实现后登记，直接绿灯 |

用例影响：本单新增 SC-AF-01～04 四例；另按下方「修订依据」修改既有 `confirm-copy-questions-req-20261128-002.test.mjs` 的 SC-CONFIRM-COPY-01～03 三例（「整串相等」改「包含原固定格式全文」，未放宽任何原有内容），SC-HOLD-COPY-01 与既有失败反馈用例不改。该套件覆盖复制的原有格式与失败反馈，是本单的护栏旁证；SPEC-01 要求原格式不变，开发实现后须保持该套件通过。SPEC-05 的「格式不合法」分支与 SC-AF-03 同路径，实现后随 SC-AF-03 扩展断言覆盖（文件存在但解析不出答案的场景依赖按钮先存在，本轮无法先行红灯，已在用例预期中写明）。

**修订依据（REQ-20261203-004 开发阶段，受影响既有用例）**：SC-CONFIRM-COPY-01／02／03 三个用例原来断言分析面板剪贴板「整串相等」。SPEC-01 规定复制全文必须在原固定格式**末尾追加**写入指令——「整串相等」与本规格在实现后不可能同时成立（开发时实测三条用例红灯，差异恰为追加的指令段）。按分析登记的用例影响修订这三个用例：把「整串相等」改为「包含原固定格式全文」（原文逐行、按原顺序保留在断言里，原有标题／背景／选项／答复与顺序断言全部保留，未放宽任何内容），追加指令与路径的断言由本单 SC-AF-01 承担。SC-HOLD-COPY-01（决策面板）范围外不改，仍为整串相等并保持通过。另：开发过程中发现共享测试助手 `scripts/tests/lib/lite-board.mjs` 的 `f.requests(method)` 在缺省 target 且存在请求记录时崩溃（`target.test` 读 undefined）、账本条目无 `url` 字段——SC-AF-01／02 按缺省调用清点写请求并按 `url` 过滤，故为助手补上「缺省匹配全部」与「条目补 url = path + query」，不涉及任何用例断言变化。

未覆盖范围：加载答案的处理态（disabled）时长无独立断言；Bug 条目（data/bugs/）路径推导由同一实现函数覆盖，未单独立例。

## 具体用例

### QA 补充用例（SC-AF-05～08，QA 测试轮登记）

SC-AF-05（SPEC-05 格式不合法分支，分析轮已预告实现后扩展）：问题文件存在但不含任何「## 问题ID / 答复：」节，点击加载反馈明确提示格式不合法，表单与确认记录保持原状，按钮可重试。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs","method":"test_SC_AF_05_问题文件格式不合法时反馈明确且表单不变"}
```

SC-AF-06（SPEC-03 分支）：文件中 Q1 仅有补充说明无答复时以补充说明兜底回填并替换未保存草稿；面板不存在的 Q9 不产生回填；成功反馈计数只算匹配题；确认记录不落盘。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs","method":"test_SC_AF_06_补充说明兜底回填且未知问题ID不回填"}
```

SC-AF-07（SPEC-01 分支）：追加指令包含书写格式三要素（`## 问题ID`、`答复：`、`补充说明：`），且指令位于原固定格式（标题 / 背景 / 逐题答复）之后、全文以格式说明行收尾。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs","method":"test_SC_AF_07_追加指令含书写格式说明且位于原格式末尾"}
```

SC-AF-08（SPEC-03 竞态分支）：answers-file 响应经闸门挂起，点击加载后立即关闭并重开面板，放行迟到响应——旧回包不回填重开面板、无忙态残留；新面板再次点击加载可正常回填（面板代 token 隔离与可重试）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs","method":"test_SC_AF_08_迟到加载响应不回填重开的面板"}
```

### SPEC-01 提示词加入写入指令

规格原文（README 同文）：**SPEC-01 提示词加入写入指令**：在「待人工确认分析」面板（分析确认侧拉面板）点击「复制问题与背景」后，剪贴板全文在现有固定格式（标题、背景、逐题选项与当前答复）末尾追加一段固定指令，要求 Agent 把每个问题的答复直接写入问题文件；指令中写明问题文件的绝对路径（见 SPEC-02）与书写格式（每题一节：`## <问题ID>`，其下`答复：`一行，必要时`补充说明：`一行）。原固定格式内容与其取值口径不变（背景取确认记录，答复取输入框当前显示值）。

SC-AF-01：前置数据为带背景与 Q1 草稿答复的确认记录、Q2 输入未保存文字；点击复制后剪贴板保留原固定格式且包含指令；当前红灯——提示词缺指令与路径。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs","method":"test_SC_AF_01_复制提示词包含写入问题文件指令与绝对路径"}
```

### SPEC-02 问题文件路径

规格原文（README 同文）：**SPEC-02 问题文件路径**：问题文件固定为该条目在主仓数据目录下的 `confirm-answers.md`，即 `<项目根>/agent-team-board/data/requirements/<条目ID>/confirm-answers.md`（Bug 条目在 `data/bugs/` 下）。面板里展示和提示词里写的都是绝对路径。

SC-AF-01 同时覆盖本规格：断言剪贴板包含 `/mock/project/agent-team-board/data/requirements/REQ-20261008-001/confirm-answers.md` 绝对路径；当前红灯——提示词不含该路径。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs","method":"test_SC_AF_01_复制提示词包含写入问题文件指令与绝对路径"}
```

### SPEC-03 加载答案按钮与回填

规格原文（README 同文）：**SPEC-03 加载答案按钮与回填**：分析确认面板表单态提供「加载答案」按钮。点击后由后端读取问题文件并按问题 ID 解析，把每题的答复与补充说明回填到面板对应输入框（未保存的文字按文件内容替换）。回填只改界面显示，不写确认记录；仍需人工点「保存草稿」或「确认并继续」才落盘。

SC-AF-02：播种合法问题文件后点「加载答案」，Q1 / Q2 输入框回填文件答复，confirms.json 仍为 null；当前红灯——面板没有「加载答案」按钮（count 0 ≠ 1），回填断言待实现后生效。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs","method":"test_SC_AF_02_加载答案按钮回填文件答复且不落盘"}
```

### SPEC-04 界面文案中英同步

规格原文（README 同文）：**SPEC-04 界面文案中英同步**：本单新增的界面文案（加载答案按钮文字、加载成功 / 失败反馈）按项目规则在 `scripts/web/i18n.js` 同步中文与英文，界面语言切换后立即生效。

SC-AF-04：关闭面板切英文再重开，应出现恰一个「Load answers」按钮且可点；当前红灯——按钮不存在（count 0 ≠ 1）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs","method":"test_SC_AF_04_英文界面加载答案按钮文案同步"}
```

### SPEC-05 问题文件不存在或无法解析

规格原文（README 同文）：**SPEC-05 问题文件不存在或无法解析**：点击「加载答案」时若问题文件不存在，或内容解析不出任何问题 ID，面板给出明确反馈（说明文件不存在或格式不合法），表单内容保持原状，不写确认记录；复制与加载按钮仍可重试。

SC-AF-03：不播种问题文件，Q1 预置手工草稿后点「加载答案」，反馈提到问题文件缺失、表单与确认记录不变、按钮可重试；当前红灯——面板没有「加载答案」按钮（count 0 ≠ 1）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-answer-file-req-20261203-004.test.mjs","method":"test_SC_AF_03_问题文件缺失时反馈明确且表单不变"}
```
