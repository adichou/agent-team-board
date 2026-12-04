# 测试用例 — REQ-20261201-008 发布文档默认增加 GUIDE.md 教程（中英文），随文档与翻译编写审核

> 本单为需求：用例按规格编号分组，组内先正常后异常。每条规格原文与 README「规格」节逐字一致。

## 用例统计

共 7 个新用例（全部是真实行为用例，无占位）：页面用例 6 个，集中在 `scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs`；守卫用例 1 个，加在既有的 `scripts/tests/bin/agent/hooks.test.mjs` 里。当前 7 例全红（功能尚未实现），红灯都落在「清单 / 页签 / 提示词里没有 GUIDE」或「守卫拦截 GUIDE.md」这些决定性断言上，不是装配或超时问题。

> **第二轮分析复核（2026-12-01，开发撤单重排后重新领取）**：本轮无新增、无修改用例，7 条引用块均为领取时已有。复核了工作区合并 dev（含 REQ-20261201-004）后的代码事实——文档行选择器（`bldDocPanel_<lang> .bld-doc-row .bld-doc-fname`，scripts/web/build.js）、保留名错误文案（publish-flow.mjs 与 web/actions/build.mjs 各一处）、语言集应用 toast 词条（scripts/web/i18n.js）、总结提示词 `i_buildDocSummaryPrompt` 与 `README.md → CHANGELOG.md / FEATURES.md` 静态行、守卫豁免名单来源（state-guard.mjs import 同一 `i_PUBLISH_DOC_KEYS`）均与规格描述一致；两份测试文件语法检查通过。修复了 SC-GUIDE-01 / SC-GUIDE-02「实际文件 / 方法」行漏闭合的反引号（纯排版，不影响引用解析）。

| 规格 | 用例 | 所在文件 / 方法 |
| --- | --- | --- |
| SPEC-01 默认包含 | SC-GUIDE-01 | build-guide-doc-req-20261201-008.test.mjs / `test_SC_GUIDE_01_新建版本计划默认包含_GUIDE_并随语言集展开` |
| SPEC-02 教程写法进总结提示词 | SC-GUIDE-02 | 同文件 / `test_SC_GUIDE_02_总结提示词纳入教程写法与_README_互链` |
| SPEC-03-1 审核门禁计入 | SC-GUIDE-03 | 同文件 / `test_SC_GUIDE_03_审核门禁计入_GUIDE` |
| SPEC-03-2 翻译与校对纳入 | SC-GUIDE-04 | 同文件 / `test_SC_GUIDE_04_翻译与校对提示词纳入_GUIDE` |
| SPEC-03-3 文档提交包含教程 | SC-GUIDE-05 | 同文件 / `test_SC_GUIDE_05_文档提交包含_GUIDE_md` |
| SPEC-03-4 守卫放行 | S5c | hooks.test.mjs / `test_S5c_Agent_Write_根第一层_GUIDE_教程文档无锁放行` |
| SPEC-04 互链 | （关联 SC-GUIDE-02、SC-GUIDE-04） | 重复登记两条引用，不新增用例 |
| SPEC-05 存量版本不受影响 | （关联 SC-GUIDE-06 的「存量计划输入 GUIDE」部分） | 「不变」那一半由既有绿灯用例证明，见该组说明 |
| SPEC-06 保留名（06-1 / 06-2 / 06-3，含存量计划输入 GUIDE） | SC-GUIDE-06 | 同文件 / `test_SC_GUIDE_06_GUIDE_保留名拒绝自定义文档` |
| SPEC-07 配套提示文案 | （关联 SC-GUIDE-06） | 重复登记引用，不新增用例 |

### 用例影响

- **修改的既有用例文件**：只有 `scripts/tests/bin/agent/hooks.test.mjs`，动作是**新增**一条用例 S5c；既有 S1～S12 的断言、输入、预期一字未动（本机跑过：13 通过、1 红灯即新增的 S5c）。
- **没有删除任何既有用例**，也没有改任何既有断言。
- **必须保持绿灯的既有用例（开发时的护栏，不要为了过而改）**——它们验证的正是 SPEC-05「旧计划不受影响」：
  - SC-BUILD-DOC-01 文档语言分组与只读审查（`scripts/tests/ui/build/build-docs.test.mjs` / `test_SC_BUILD_DOC_01_文档语言分组与只读审查`）：英文组只有四份、无 GUIDE。
  - SC-BUILD-DOC-PROMPT-10 总结提示词静态前缀契约（`scripts/tests/ui/build/build-docs-prompt.test.mjs` / `test_SC_BUILD_DOC_PROMPT_10_总结提示词静态前缀契约`）：旧计划提示词仍含 `README.md → CHANGELOG.md / FEATURES.md`。
  - SC-BUILD-DOC-02 自定义文档名非法矩阵（build-docs.test.mjs / `test_SC_BUILD_DOC_02_自定义文档名非法矩阵`）：保留名提示文案仍是「保留名」。
  如果开发把 GUIDE 做成对所有计划生效的全局常量，这些用例会变红——那是实现违背 SPEC-05，应回头改实现，不是改用例。

### 入口与装配（atb/no-undeclared-entry-in-test）

- 页面用例放在 `ui/` 分区：启动命令 `atb serve`（package.json `uiTest.startup`），浏览器进入首页 `http://127.0.0.1:{port}/?project=<项目根>`。调用的 helper 链：`i_openBuild`（lite-build-util.mjs）→ `i_openBoard`（lite-board.mjs，真实启动服务并导航首页）；页面内再点「发布」→「＋ 新建版本」创建计划 → 进入「文档与翻译」。
- 守卫用例放在 `bin/` 分区（hooksDir `hooks` 登记的 `scripts/state-guard.mjs`）：helper 链 `i_createMockAgent` / `i_seedRootDoc` / `i_resetHookWorld`（mock-agent.mjs）按真实 `hooks.json` 调起守卫。
- 环境边界全部经 litenvi 门面：文件走 lite-fs 内存卷，Git 走 lite-child_process 的 `git` 命令；没有 Mock 任何自研业务函数，也没有预置业务步骤结果。带教程的计划一律经真实表单创建，不手写版本记录里的标记。

### 执行命令与预期红灯

```bash
# 本单页面用例（预期 6 例红灯，实现后转绿）
node --test scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs
# 本单守卫用例（预期 S5c 红灯；其余 13 例应保持通过）
node --test scripts/tests/bin/agent/hooks.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs scripts/tests/bin/agent/hooks.test.mjs --max-warnings 0
```

## 具体用例

### SPEC-01 默认包含 

**规格原文（与 README 逐字一致）**：

- **SPEC-01 默认包含。** 前置环境：项目是 Git 仓库，看板里至少有一条已完成（done）的条目，用户在发布页。操作：点「＋ 新建版本」，填写名称、版本号、勾选条目后创建。预期结果：新计划的「文档与翻译」文档清单里，每种语言都多一份教程文件——默认语言是 `GUIDE.md`，位置紧跟 `README.md` 之后、`CHANGELOG.md` 之前；其余语言是 `GUIDE_<语言>.md`（如 `GUIDE_en.md`）。GUIDE 行不标「自定义」、没有「移除」按钮，和四类标准文档一样。默认语言份初始状态是「未总结」，其余语言份是「未翻译」。表头文件总数随之增加（语言集 cn,en 时为 11：五类 × 2 + LICENSE）。把语言集从 cn,en 改成 cn,en,ja 后，自动多出 `GUIDE_ja.md`。刷新页面重进该计划，GUIDE 行仍在——「包含教程」这件事随版本计划一起保存，不是只存在页面内存里。版本记录的 `customDocs` 清单里不出现 GUIDE（它不是自定义文档，不占 20 份上限）。

#### 正常流程

#### SC-GUIDE-01 新建版本计划默认包含 GUIDE 并随语言集展开

- **前置数据 / 环境**：一个已完成需求、没有任何版本计划；项目根有五份默认语言文档。
- **真实入口操作**：发布页「＋ 新建版本」填名称、版本号 2.0.0、勾选需求后创建；进入该计划「文档与翻译」；把语言集改为 cn,en,ja 回车；刷新页面重进。
- **明确预期**：中文组六行且 GUIDE.md 紧随 README.md；英文组有 GUIDE_en.md；GUIDE 行无「自定义」标签和「移除」按钮；初始状态「未总结」/「未翻译」；表头总数 11，扩展语言集后 16 且有 GUIDE_ja.md；刷新后清单不变。
- **观测位置与断言**：node:assert 对行文件名序列做 deepEqual（`#bldDocPanel_cn .bld-doc-row .bld-doc-fname`）、对 GUIDE 行内标签计数、对表头文字正则；刷新后重复同一 deepEqual。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` / `test_SC_GUIDE_01_新建版本计划默认包含_GUIDE_并随语言集展开`

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_01_新建版本计划默认包含_GUIDE_并随语言集展开"}
```

### SPEC-02 教程写法进 AI 总结提示词 

**规格原文（与 README 逐字一致）**：

- **SPEC-02 教程写法进 AI 总结提示词。** 前置环境：带教程的版本计划，进入「文档与翻译」。操作：点「① AI 总结」看提示词；或 Agent 执行 `atb summary start --id <计划号>`。预期结果：两处提示词内容一致，且都满足：(a) 默认语言待写文档清单里有一行 `- GUIDE.md（中文 / GUIDE）`；(b) README 链接要求一行变成 `README.md → CHANGELOG.md / FEATURES.md / GUIDE.md`；(c) 写作约束里写明教程怎么写，包含这四句原文：「安装 → 第一次使用 → 常见任务」「每一步写明做什么、敲什么命令、看到什么结果」「本版实际合入的功能」「不写成功能列表」。

#### 正常流程

#### SC-GUIDE-02 总结提示词纳入教程写法与 README 互链

- **前置数据 / 环境**：带教程的新建计划（两个独立世界：一个给页面，一个给 Agent 命令行）；根目录五份默认文档在盘（LICENSE 在盘才会直接启动总结）。
- **真实入口操作**：页面：点「① AI 总结」展开提示词框读正文；Agent：`atb summary start --id <计划号> --json` 取 prompt。
- **明确预期**：两处提示词都含 `- GUIDE.md（中文 / GUIDE）`、`README.md → CHANGELOG.md / FEATURES.md / GUIDE.md`，以及「安装 → 第一次使用 → 常见任务」「每一步写明做什么、敲什么命令、看到什么结果」「本版实际合入的功能」「不写成功能列表」。
- **观测位置与断言**：node:assert 对提示词正文逐句 includes；失败信息带实际清单行，便于定位。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` / `test_SC_GUIDE_02_总结提示词纳入教程写法与_README_互链`

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_02_总结提示词纳入教程写法与_README_互链"}
```


### SPEC-03 多语言，与四类同流程

**规格原文（与 README 逐字一致）**：

- **SPEC-03 多语言，与四类同流程。** 前置环境：带教程的版本计划，语言集 cn,en。预期结果，分四个可观察点：

本规格是四个子项的汇总，不单独写用例；每个子项各自的用例引用汇总如下（正文见各子项条目）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_03_审核门禁计入_GUIDE"}
```
```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_04_翻译与校对提示词纳入_GUIDE"}
```
```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_05_文档提交包含_GUIDE_md"}
```
```code-ref-js
{"path":"scripts/tests/bin/agent/hooks.test.mjs","method":"test_S5c_Agent_Write_根第一层_GUIDE_教程文档无锁放行"}
```

### SPEC-03-1 审核门禁计入


- **SPEC-03-1 审核门禁计入。** 默认语言其余文档都已审核、只有 `GUIDE.md` 未审核时：「④ AI 翻译」和「⑤ 提交」保持禁用，翻译按钮的悬浮提示点名 `GUIDE.md`；表头显示「默认语言 5/6 已审核」。审查对话框有 GUIDE 页签，可对 `GUIDE.md` 点「通过审核」；审核后表头显示「默认语言 6/6 已审核」，「④ AI 翻译」解锁。

#### 正常流程

#### SC-GUIDE-03 审核门禁计入 GUIDE

- **前置数据 / 环境**：带教程的新建计划；根目录六份默认文档在盘（含 GUIDE.md）。
- **真实入口操作**：打开「审查」确认有 GUIDE 页签并关闭；逐文件审核 README / CHANGELOG / FEATURES / AGENTS / LICENSE（不审 GUIDE）；看翻译、提交按钮与表头；再审核 GUIDE.md。
- **明确预期**：审查对话框有 GUIDE 页签；五份审核后翻译、提交仍 aria-disabled，翻译按钮 title 点名 `GUIDE.md`；审核 GUIDE 后翻译解锁，表头「默认语言 6/6 已审核」。
- **观测位置与断言**：node:assert 对页签 count、按钮 aria-disabled 属性、title 正则、表头正则。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` / `test_SC_GUIDE_03_审核门禁计入_GUIDE`

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_03_审核门禁计入_GUIDE"}
```

#### 异常流程

本规格的异常面（GUIDE 未审核时门禁不放行、缺口点名）已在 SC-GUIDE-03 内覆盖；旧计划对 `GUIDE.md` 发起审核 / 保存请求被当作「非发布文档文件」拒绝是现有行为，不属于本单新行为，不新登记。

### SPEC-03-2 翻译与校对纳入

- **SPEC-03-2 翻译与校对纳入。** 默认语言六份全部审核后，「④ AI 翻译」的提示词（页面展示框和 Agent 的 `atb translate start`）里有一行 `- GUIDE.md → GUIDE_en.md（English / GUIDE）`，README 链接要求变成 `README_en.md → CHANGELOG_en.md / FEATURES_en.md / GUIDE_en.md`；Agent 的 `atb docscheck start` 校对提示词清单里有 `- GUIDE.md（中文 / GUIDE）`。

#### 正常流程

#### SC-GUIDE-04 翻译与校对提示词纳入 GUIDE

- **前置数据 / 环境**：带教程的新建计划（页面、Agent 各一个世界）；六份默认文档在盘并全部审核。
- **真实入口操作**：页面：点「④ AI 翻译」展开提示词框；Agent：`atb translate start` 与 `atb docscheck start`。
- **明确预期**：翻译提示词含 `- GUIDE.md → GUIDE_en.md（English / GUIDE）` 与 `README_en.md → CHANGELOG_en.md / FEATURES_en.md / GUIDE_en.md`；校对提示词清单含 `- GUIDE.md（中文 / GUIDE）`。
- **观测位置与断言**：node:assert 对三份提示词正文 includes；失败信息列出实际目标行 / 清单行。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` / `test_SC_GUIDE_04_翻译与校对提示词纳入_GUIDE`

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_04_翻译与校对提示词纳入_GUIDE"}
```

### SPEC-03-3 文档提交包含教程

- **SPEC-03-3 文档提交包含教程。** 全部审核后点「⑤ 提交」，提示「文档已提交」，提交的内容里有 `GUIDE.md`，且不夹带 `scripts/` 等源码目录。

#### 正常流程

#### SC-GUIDE-05 文档提交包含 GUIDE.md

- **前置数据 / 环境**：内存 Git 仓库：main 上有一个基线提交，切到 dev；带教程的新建计划；语言集改为仅 cn；六份默认文档在盘。
- **真实入口操作**：逐文件审核六份文档；点「⑤ 提交」；等提示「文档已提交」；`git ls-tree -r --name-only HEAD`。
- **明确预期**：提交树里有 GUIDE.md 和 README.md，没有任何 `scripts/` 路径。
- **观测位置与断言**：node:assert 对 ls-tree 路径列表；toast 文本用 Playwright expect 只作就绪信号。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` / `test_SC_GUIDE_05_文档提交包含_GUIDE_md`

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_05_文档提交包含_GUIDE_md"}
```

### SPEC-03-4 守卫放行

- **SPEC-03-4 守卫放行。** Agent（无认领锁）写项目根的 `GUIDE.md` 或 `GUIDE_en.md`，仓库守卫放行、写入生效，口径与 README 等根第一层发布文档相同。

#### 正常流程

#### S5c Agent Write 根第一层 GUIDE 教程文档无锁放行

- **前置数据 / 环境**：守卫夹具的临时插件根里播种 GUIDE.md 与 GUIDE_en.md；没有认领锁。
- **真实入口操作**：模拟 Agent 先 read 再 write 两份文件（真实 hooks.json → state-guard.mjs）。
- **明确预期**：两次写入都不被拦截，文件内容变成新写入的正文。
- **观测位置与断言**：node:assert 对 `blocked === false` 与写后文件内容。
- **实际文件 / 方法**：`scripts/tests/bin/agent/hooks.test.mjs` / `test_S5c_Agent_Write_根第一层_GUIDE_教程文档无锁放行`

```code-ref-js
{"path":"scripts/tests/bin/agent/hooks.test.mjs","method":"test_S5c_Agent_Write_根第一层_GUIDE_教程文档无锁放行"}
```

### SPEC-04 互链 

**规格原文（与 README 逐字一致）**：

- **SPEC-04 互链。** 前置环境：带教程的版本计划。操作：查看「① AI 总结」和「④ AI 翻译」提示词。预期结果：两份提示词的 README 链接要求都把 GUIDE 列进去（总结：`README.md → CHANGELOG.md / FEATURES.md / GUIDE.md`；翻译：`README_en.md → CHANGELOG_en.md / FEATURES_en.md / GUIDE_en.md`），即 AI 写出的 README 必须有指向同语言 GUIDE 的真实链接。FEATURES 的功能条目链接到 GUIDE 对应教程属于**建议**，提示词可以提一句，不作为验收项。

#### 正常流程

本规格由两个已登记用例共同证明，不重复登记引用：总结提示词的 README 链接行由 **SC-GUIDE-02** 断言，翻译提示词的 README 链接行由 **SC-GUIDE-04** 断言（两个用例同时服务 SPEC-02 / SPEC-03-2，此处重复登记引用，不新增用例）。FEATURES 链接 GUIDE 在规格里是建议，不设用例。

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_02_总结提示词纳入教程写法与_README_互链"}
```
```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_04_翻译与校对提示词纳入_GUIDE"}
```


### SPEC-05 存量版本不受影响 

**规格原文（与 README 逐字一致）**：

- **SPEC-05 存量版本不受影响。** 前置环境：本需求上线前就已存在的版本计划（记录里没有「包含教程」标记）。预期结果：文档清单、审查页签、提交门禁和现在完全一样，没有 GUIDE 行；「① AI 总结」提示词与现在逐字一致（清单里没有 GUIDE，README 链接要求仍是 `README.md → CHANGELOG.md / FEATURES.md`）。旧计划**不能**补 GUIDE：GUIDE 对所有计划都是保留名，在「＋ 添加文档」里输入 `GUIDE` 会被拒绝（见 SPEC-06-3），不会变成教程；要给旧版本配教程，请新建版本计划。

#### 正常流程

本项分两半。「旧计划不含 GUIDE、提示词不变」这一半是产品**现在就成立**的行为，本单没有改变它，按当前实现写出的用例会是绿灯，refine done 拒绝登记绿灯引用，也不能为了造红灯去改旧计划的种子或断言；它由以下既有绿灯用例证明，开发实现后必须继续通过：

- SC-BUILD-DOC-01 文档语言分组与只读审查——`scripts/tests/ui/build/build-docs.test.mjs` / `test_SC_BUILD_DOC_01_文档语言分组与只读审查`：存量计划英文组只有四份文档、没有 GUIDE。
- SC-BUILD-DOC-PROMPT-10 总结提示词静态前缀契约——`scripts/tests/ui/build/build-docs-prompt.test.mjs` / `test_SC_BUILD_DOC_PROMPT_10_总结提示词静态前缀契约`：存量计划总结提示词仍含 `README.md → CHANGELOG.md / FEATURES.md`，且静态前缀跨计划逐字一致。
- SC-BUILD-DOC-11 五步操作条与审核门禁——build-docs.test.mjs / `test_SC_BUILD_DOC_11_五步操作条与审核门禁`：存量计划五份默认文档审核完即解锁。

「旧计划输入 `GUIDE` 被按保留名拒绝、清单不出现 GUIDE 行」这一半是本单新行为（人工第 1 轮作答 B），由 SC-GUIDE-06 断言，引用如下（用例同时服务 SPEC-06，此处重复登记引用，不新增用例）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_06_GUIDE_保留名拒绝自定义文档"}
```


### SPEC-06 保留名

#### SC-GUIDE-07 带教程计划服务端兜底拒绝保留名 GUIDE（第二轮 QA 头脑风暴新增）

- **前置数据 / 环境**：经真实表单新建的带教程计划（不需要根目录文档）。
- **真实入口操作**：绕过页面直接调 `POST /api/build/docs/custom`（`op=add`），`name` 分别为 `GUIDE`、`GUIDE_en`。
- **明确预期**：两次都返回 400、文案含「保留名」且点名 `GUIDE`；`customDocs` 前后一致（始终为空）；清单里仍只有一份标准 `GUIDE.md`、不出现 `GUIDE_en.md`。
- **观测位置与断言**：node:assert 对接口 status 与 error 文案、`i_versionFile` 读取 `customDocs` deepEqual、清单行 count。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` / `test_SC_GUIDE_07_带教程计划服务端兜底拒绝保留名_GUIDE`

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_07_带教程计划服务端兜底拒绝保留名_GUIDE"}
```

#### SC-GUIDE-08 自定义文档与教程共存且语言集往返后清单一致（第二轮 QA 头脑风暴新增）

- **前置数据 / 环境**：经真实表单新建的带教程计划（默认语言集 cn,en）。
- **真实入口操作**：「＋ 添加文档」输入 `MIGRATION`；语言集 cn,en → cn,en,ja → 缩回 cn,en。
- **明确预期**：MIGRATION 以自定义身份入清单（带自定义标识 / 移除按钮）、`customDocs` 只登记 `MIGRATION` 不含 `GUIDE`；扩语言集后 `GUIDE_ja.md` 与 `MIGRATION_ja.md` 都展开；缩回后日文页签收起、`GUIDE_ja.md` 消失，而 `GUIDE.md` / `GUIDE_en.md` / `MIGRATION.md` 保持原位；往返后 `customDocs` 不变，表头总数 13（中文 7 + 英文 6）。
- **观测位置与断言**：node:assert 对行文件名序列 deepEqual / includes、GUIDE 行与自定义行标签计数、`customDocs` deepEqual、表头正则。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` / `test_SC_GUIDE_08_自定义文档与教程共存且语言集往返后清单一致`

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_08_自定义文档与教程共存且语言集往返后清单一致"}
```

#### SC-GUIDE-09 审核缺口与计数刷新后保持（第二轮 QA 头脑风暴新增）

- **前置数据 / 环境**：带教程的新建计划，根目录六份默认文档在盘（含 GUIDE.md）。
- **真实入口操作**：只审核五份默认文档（不审 GUIDE）→ 刷新页面重进该计划文档步骤 → 审核 `GUIDE.md`。
- **明确预期**：刷新后表头显示「默认语言 5/6 已审核」、翻译 / 提交仍禁用且翻译缺口提示点名 `GUIDE.md`（审核进度随版本计划持久化）；审核 GUIDE 后表头「默认语言 6/6 已审核」、翻译解锁，其它文档无需重审。
- **观测位置与断言**：node:assert 对表头正则（5/6、6/6）、翻译 / 提交按钮 aria-disabled、翻译按钮 title 正则。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` / `test_SC_GUIDE_09_审核缺口与计数刷新后保持`

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_09_审核缺口与计数刷新后保持"}
```

**规格原文（与 README 逐字一致）**：

- **SPEC-06 保留名。** 前置环境：任意版本计划，用户在「文档与翻译」点「＋ 添加文档」。操作与预期结果：

本规格是三个子项的汇总，全部由 SC-GUIDE-06 一个用例证明（用例正文见 SPEC-06-1）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_06_GUIDE_保留名拒绝自定义文档"}
```

### SPEC-06-1 语言后缀形态一律拒绝

- **SPEC-06-1 语言后缀形态一律拒绝。** 输入 `GUIDE_en.md`、`GUIDE_fr` 这类「GUIDE + 语言后缀」的名字，提示含「保留名」且点名 `GUIDE`，不发送保存请求。

#### 异常流程

#### SC-GUIDE-06 GUIDE 保留名拒绝自定义文档

- **前置数据 / 环境**：一个存量计划（lite-build-util 默认种子，无 GUIDE）；另一个带教程的新建计划。
- **真实入口操作**：存量计划「＋ 添加文档」依次输入 `GUIDE_en.md`、`guide.md`、`GUIDE`；在页面里直接 `fetch('/api/build/docs/custom', {op:'add', name:'GUIDE'})`；带教程的计划里输入 `GUIDE`。
- **明确预期**：存量计划三次输入（`GUIDE_en.md`、`guide.md`、`GUIDE`）都提示「保留名」且点名 GUIDE、零保存请求、清单里不出现 GUIDE 行；接口返回 400 且文案含「保留名」，`customDocs` 前后一致；带教程计划不再多出 GUIDE 行、零保存请求，且 `customDocs` 里没有 GUIDE。
- **观测位置与断言**：前端校验是点击后同步生效，所以点击返回即用 node:assert 断言错误节点数量与文字；接口用 node:assert 断言 status 与 error 文案；版本记录用 `i_versionFile` 读取后 deepEqual。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` / `test_SC_GUIDE_06_GUIDE_保留名拒绝自定义文档`

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_06_GUIDE_保留名拒绝自定义文档"}
```

### SPEC-06-2 已含教程的计划不能再加一份

- **SPEC-06-2 已含教程的计划不能再加一份。** 在带教程的计划里输入 `GUIDE`，被拒绝并显示含 `GUIDE` 的错误；清单里仍只有一份 `GUIDE.md`，不发送保存请求。

#### 异常流程

由 SC-GUIDE-06 的「预期 3」断言（用例正文见 SPEC-06-1，此处重复登记引用）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_06_GUIDE_保留名拒绝自定义文档"}
```

### SPEC-06-3 服务端兜底

- **SPEC-06-3 服务端兜底。** 绕过页面直接调用接口 `POST /api/build/docs/custom`（`op=add`，`name=GUIDE`），返回 400，错误文案含「保留名」，版本记录的 `customDocs` 清单不变。存量计划（记录里没有「包含教程」标记）同样按保留名拒绝：页面输入 `GUIDE` 提示含「保留名」且点名 `GUIDE`、零保存请求、清单里不出现 GUIDE 行；接口 `op=add`、`name=GUIDE` 同样返回 400。

#### 异常流程

由 SC-GUIDE-06 的「预期 1b / 预期 2」断言（用例正文见 SPEC-06-1，此处重复登记引用）。

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_06_GUIDE_保留名拒绝自定义文档"}
```

### SPEC-07 配套提示文案 

**规格原文（与 README 逐字一致）**：

- **SPEC-07 配套提示文案。** 前置环境：带教程的版本计划。预期结果：语言集应用成功后的提示（现为「文档清单 4 类 × N 语言 + LICENSE 单文件」）如实反映包含教程；自定义文档命名错误的保留名列表（现为「README / CHANGELOG / FEATURES / AGENTS / LICENSE 及 _语言 后缀为保留名」）把 GUIDE 算进去。界面文案改动需中英文同步。本项为配套修订，不单独写用例，由 SPEC-06 的 SC-GUIDE-06 错误文案断言覆盖。

**未登记引用。** 原因：本项是配套修订，没有独立的新行为；语言集应用成功的 toast 与保留名提示的括号列表都是界面文案，单独为它们造红灯等于为文案而文案。由 SC-GUIDE-06 的错误文案断言（`/保留名/` 且点名 `GUIDE`）覆盖，引用如下（不新增用例）；中英文同步由项目的 i18n 既有测试守护。开发实现时按规格原文同步两处文案即可。

```code-ref-js
{"path":"scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs","method":"test_SC_GUIDE_06_GUIDE_保留名拒绝自定义文档"}
```


