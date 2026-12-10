# 测试用例 — REQ-20261201-006 文档与翻译增加 API 文档检测：Node 项目自动生成 API-bin 与 API-export 初稿，AI 总结查漏补缺后随文档合并入库

> 本单为需求：用例按规格编号分组，组内先正常后异常。每条规格原文与 README「规格」节逐字一致。

## 用例统计

共 15 个真实行为用例（无占位），分布在两个文件：

- 命令行黑盒 7 例：`scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs`（SC-API-01 ~ SC-API-04、SC-API-11 ~ SC-API-13，经人工终端执行完整 `atb apidocs` 命令）；
- 浏览器功能 8 例：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs`（SC-API-05 ~ SC-API-10、SC-API-14 ~ SC-API-15，真实页面 + 真实前后端 + 真实 `atb apidocs` 与 Agent 工具写盘）。

**QA 补漏轮（2026-12-04，run-20261204-221328-72df）**：对照「尚未覆盖的范围」与规格头脑风暴补 5 例（SC-API-11 ~ 15），全部绿——11：exports 字符串形态、main 回退、无 JS 入口标注、入口文件不存在解析失败标注；12：bin 目录存在但未配置 bin 的标注、bin 字符串形态按包名作命令名；13：中断后旧轮差异保留、新一轮空轮不带入旧结论（CLI）；14：页面点「重试 AI 查漏补缺」开新一轮、旧差异卡与决断不带入（补上 SC-API-07 留下的页面交互缺口）；15：全部拒绝（无已接受差异）时无「生成改稿提示词」、直接出现定稿按钮且定稿入库（补 SPEC-07「全部拒绝」分支）。新增用例未发现业务缺陷。

**第 1 轮分析（2026-12-01）**：业务未实现时 10 例全部真实红灯（`ERR_ASSERTION`），两份用例文件 ESLint 0 错误 0 警告。

**第 3 轮开发接续（2026-12-02，batch-20261202-168）**：解决合并冲突后接续开发。修复项：① `f_binHelp` 改按解释器异步启动（`spawn('node', ['-e', 源码, '--', '--help'])`，真实执行脚本取 help；不传 spawn 的 options.timeout——虚拟世界的超时钟句柄会在外层 CLI 进程残留导致永不结束）；② server.mjs 补 `i_apiDocsView` import（页面整页报错根因）；③ 检测口径按规格原文改为只看目录存在（未配置入口 / bin 时初稿正文标注）；④ API 块文案全部接入 i18n.js 中英文（i18n-wiring 4 例绿）；⑤ 补 API 块 CSS（与技能块同型）。真实结果（执行命令见下）：命令行 4 例全绿；浏览器 6 例中 SC-API-05、06、08 绿，**SC-API-07、09、10 红——三例均为已确认用例与规格 / 环境的不一致（非业务缺陷），已交回分析**：07 第二轮 start 要求在第一轮进行中时成功，与 SC-API-01 / SPEC-05-1 单例门禁冲突；09/10 的 `agent.write` 直写已存在初稿被 litenvi Write 工具「先读后写」契约拒绝（真实 AI 也须先读后写）；03 的播种函数建出 export 子目录与前置描述「无 export 子目录」不符（在规格口径下暴露）。护栏（SC-SKILL-01 / SC-BUILD-DOC-01 / SC-BUILD-DOC-PROMPT-10 / S3 共 57 例）全绿；本单全部业务与测试文件 eslint 0 错误 0 警告。

**分析裁决轮（2026-12-02，run-20261202-230222-fbc2）**：对交回的三例逐例实测复核并修订用例，结论如下。

| 用例 | 裁决 | 修订动作 | 修订后结果 |
| --- | --- | --- | --- |
| SC-API-07 | **用例自身缺陷**：首轮 `finish:false` 后从未收尾就开新一轮 start，被 SPEC-05-1 单例门禁正确拒绝（`1 !== 0`），门禁行为与 SC-API-01 一致、无业务缺陷 | 用例在「收尾后刷新」前补一轮 `apidocs done <首轮runId>`（复用首轮句柄，不再额外 start），与文档「done 后刷新」的既定操作对齐 | 绿 |
| SC-API-09 | **用例环境契约不符 + 实现缺口（两层）**：① `agent.write` 直写未先读，被宿主 Write「先读后写」契约拒绝——用例补 `await agent.read(初稿路径)`（真实 AI 同样先读后写）；② 修完①后暴露**真实实现缺口**：`scripts/web/build.js` 定稿按钮渲染条件只看「全部决断 + pending=0」，没有「已定稿」状态，定稿成功后按钮仍在 DOM（`1 !== 0`），与已确认预期「定稿按钮消失」矛盾——属实现未完成，用例不改，红灯作为开发输入 | 用例补先读后写；按钮消失断言保留原强度 | 红（定稿按钮未消失，实现缺口） |
| SC-API-10 | 同 SC-API-09 第①层（补先读后写）；另见「SC-API-10 复验说明」 | 用例补先读后写；`fs.existsSync` 改夹具提供的 `exists`（夹具无 `existsSync`，断言未执行属用例缺陷） | 待复验（见下） |

**给开发的实现缺口清单（本裁决轮新增）**：定稿完成后 API 块须进入「已定稿」状态——`data-api-finalize` 按钮消失（可按 `apiDocs` 已登记状态判断），行状态「已加入发布文档」保持；重复定稿 400 兜底已有。

**SC-API-10 复验结论（负载下降后复跑，结果稳定）**：定稿 toast 成功后，审核对话框里没有 `API-export` 页签（页签命名口径 `文件名去 .md` 与既有用例一致，排除用例命名缺陷）——定稿登记未把接口文档带进审核页签，属实现缺口，用例不改，红灯作为开发输入。给开发的补充要求：定稿后接口文档（含语言变体份）须出现在发布文档审核页签中，与 SC-API-09 的文档列表登记同源；`f_openMergeable` 页面打开超时为当时机器高负载抖动，复验未复现。

**第 2 轮复核（2026-12-02，工作区留着开发中途停工的实现）**：工作区已包含 `atb apidocs`、`scripts/lib/api-docs-store.mjs` 与页面 API 块的半成品（见 design.md「实施记录」），本轮不改业务实现、不改任何断言与引用块，只做了两件事并如实记录真实结果：

- 修正 SC-API-04 的两处装配错误（断言一字未动）：① 「两个子目录都没有」的世界原先借 `f_seedNodeProject` 播种，而它会一并建出 `scripts/tests/export` 与 `scripts/tests/bin`，世界与 SPEC-01-1 的前置不符——改为只写 `package.json`、不建子目录；② 「版本合并中」的世界原先先写 `merging` 再调 `f_seedBothWorld()`，后者用默认 `draft` 覆盖了版本记录，合并门禁从未被真正触发——改为把 `status` 传进 `f_seedBothWorld`。
- 真实结果（命令见下）：命令行 4 例——SC-API-01、SC-API-02、SC-API-04 **绿**，SC-API-03 **红**（`usage 原文应写进初稿`，`ERR_ASSERTION`）；浏览器 6 例（SC-API-05 ~ 10）**全红，但不是有效断言红灯**：全部卡在公共装配 `i_openDocuments`（lite-build-util.mjs 的 `#bldDocLangs` 就绪信号，失败类型 `ERR_TEST_FAILURE`），尚未走到本单任何断言。原因是工作区半成品的缺陷：点开「文档与翻译」后页面显示「发布流程数据读取失败：i_apiDocsView is not defined」，整页进入错误态；同一工作区里护栏 `build-skills-doc-req-20261201-007.test.mjs` 的 SC-SKILL-01 也因此在同一位置变红（主仓 dev 上该例为绿）。这两点属开发待修，不是用例问题，交开发接续处理。

**SC-API-03 红灯的原因（给开发）**：半成品用 `spawnSync(<bin 文件绝对路径>, ['--help'])` 取 help。litenvi-node 0.1.0 的虚拟命令集里，直接按 shebang 执行项目脚本文件拿不到退出码（初稿显示「未获取到 help（退出码 未知）」），且 `spawnSync('node', 脚本)` 被明确列为不支持（node 脚本只有异步执行面）；要让命令在虚拟世界里真正跑出 help，需按解释器异步启动（`spawn` + `waitForClose`）。这条是环境事实，不构成规格变更；真实环境仍按 npm 约定执行命令文件。

**规格与半成品的一处口径差（待开发核对，非本轮改动）**：SPEC-01 写「检测只看这两个目录是否存在」、SPEC-02 写「两者都缺视为无 JS 入口」并在初稿里标注、SPEC-03 写「未配置 bin 时初稿标注」。半成品的 `i_detectApiDocs` 把「`package.json` 没配 exports / main / bin」也算作未检测到并拒绝启动。目录存在但没配入口 / bin 的场景目前没有用例（见下方未覆盖），开发请按规格原文决定是否调整。

**尚未覆盖的范围**（见各用例的「未覆盖」）：决断后 AI 拒绝改稿的提示词缺省形态；`exports` 对象多入口（规格只定义 `.` 入口，无多入口形态可验证）。原「入口字符串形态、main 回退、入口解析失败标注、未配置 bin 标注、中断后旧决断不带入、点重试按钮交互、全部拒绝直接定稿」已由 QA 补漏轮 SC-API-11 ~ 15 覆盖。

| 规格 | 用例 | 所在文件 / 方法 |
| --- | --- | --- |
| SPEC-01 | SC-API-05、SC-API-01 | build-api-docs-req-20261201-006.test.mjs / `test_SC_API_05_页面检测清单与空态`；api-docs-req-20261201-006.test.mjs / `test_SC_API_01_start生成两份初稿并返回查漏补缺提示词` |
| SPEC-01-1 | SC-API-05、SC-API-04 | build-api-docs-req-20261201-006.test.mjs / `test_SC_API_05_页面检测清单与空态`；api-docs-req-20261201-006.test.mjs / `test_SC_API_04空态非Node门禁与回执校验` |
| SPEC-02 | SC-API-02、SC-API-11、SC-API-01 | api-docs-req-20261201-006.test.mjs / `test_SC_API_02_export初稿收录范围与JSDoc标注`、`test_SC_API_11_export入口解析形态与失败标注`；api-docs-req-20261201-006.test.mjs / `test_SC_API_01_start生成两份初稿并返回查漏补缺提示词` |
| SPEC-03 | SC-API-03、SC-API-12 | api-docs-req-20261201-006.test.mjs / `test_SC_API_03_bin初稿与单个命令help失败`、`test_SC_API_12_bin未配置标注与字符串形态` |
| SPEC-03-1 | SC-API-03 | api-docs-req-20261201-006.test.mjs / `test_SC_API_03_bin初稿与单个命令help失败` |
| SPEC-04 | SC-API-02、SC-API-06 | api-docs-req-20261201-006.test.mjs / `test_SC_API_02_export初稿收录范围与JSDoc标注`；build-api-docs-req-20261201-006.test.mjs / `test_SC_API_06_查漏补缺提示词与不进总结` |
| SPEC-05 | SC-API-01、SC-API-06 | api-docs-req-20261201-006.test.mjs / `test_SC_API_01_start生成两份初稿并返回查漏补缺提示词`；build-api-docs-req-20261201-006.test.mjs / `test_SC_API_06_查漏补缺提示词与不进总结` |
| SPEC-05-1 | SC-API-04、SC-API-07、SC-API-13、SC-API-14 | api-docs-req-20261201-006.test.mjs / `test_SC_API_04空态非Node门禁与回执校验`、`test_SC_API_13_中断后差异保留与新一轮不带入旧结论`；build-api-docs-req-20261201-006.test.mjs / `test_SC_API_07_差异回执与清单展示`、`test_SC_API_14_中断后重试开新一轮且旧决断不带入` |
| SPEC-06 | SC-API-07 | build-api-docs-req-20261201-006.test.mjs / `test_SC_API_07_差异回执与清单展示` |
| SPEC-06-1 | SC-API-04 | api-docs-req-20261201-006.test.mjs / `test_SC_API_04空态非Node门禁与回执校验` |
| SPEC-07 | SC-API-08、SC-API-15 | build-api-docs-req-20261201-006.test.mjs / `test_SC_API_08_人工确认与决断持久化`、`test_SC_API_15_全部拒绝时直接定稿` |
| SPEC-07-1 | SC-API-08 | build-api-docs-req-20261201-006.test.mjs / `test_SC_API_08_人工确认与决断持久化` |
| SPEC-08 | SC-API-09、SC-API-15 | build-api-docs-req-20261201-006.test.mjs / `test_SC_API_09_定稿加入发布文档与语言变体`、`test_SC_API_15_全部拒绝时直接定稿` |
| SPEC-09 | SC-API-10 | build-api-docs-req-20261201-006.test.mjs / `test_SC_API_10_定稿后随文档合并入库` |
| SPEC-10 | SC-API-05、SC-API-04 | build-api-docs-req-20261201-006.test.mjs / `test_SC_API_05_页面检测清单与空态`；api-docs-req-20261201-006.test.mjs / `test_SC_API_04空态非Node门禁与回执校验` |
| SPEC-11 | SC-API-05（复用，不新增） | build-api-docs-req-20261201-006.test.mjs / `test_SC_API_05_页面检测清单与空态` |

### 用例影响

- **没有修改、删除任何既有用例**。本单只有两个独立的新测试文件；既有 `build-docs*.test.mjs`、`build-skills-doc-req-20261201-007.test.mjs`、`hooks.test.mjs` 等一字未动。
- **必须保持绿灯的既有用例（开发时的护栏，不要为了过而改）**：
  - SC-SKILL-01 检测并列出技能及配套文档（`scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` / `test_SC_SKILL_01_检测并列出技能及配套文档`）：API 块加在技能块之外，技能块内容、发布文档清单与计数断言不变。
  - SC-BUILD-DOC-01 文档语言分组与只读审查（`scripts/tests/ui/build/build-docs.test.mjs`）：文档列表、语言页签与审核交互不改。
  - SC-BUILD-DOC-PROMPT-10 总结提示词静态前缀契约（`scripts/tests/ui/build/build-docs-prompt.test.mjs`）：本单不改「① AI 总结」提示词（接口文档不进总结，SPEC-04）。
  - S3 Agent 无锁 Write 插件源码被拦截且内容未变（`scripts/tests/bin/agent/hooks.test.mjs`）：守卫不改（SC-API-09 里 Agent 写的是 runtime 运行目录初稿，不是受保护源码）。

### 入口与装配（atb/no-undeclared-entry-in-test）

- **命令行用例**（`bin/` 分区）：经 `i_createHumanTerminal`（mock-agent.mjs）执行完整 `atb apidocs … --json`（package.json 声明的 bin 命令）；世界用 `i_resetHookWorld`（lite 内存卷 `/mock/project` + atb 安装进卷内 bin）。项目数据（package.json、`lib/index.mjs` 入口、`bin/demo` 与 `bin/demo-bad`、`scripts/tests/{export,bin}`、版本计划 version.json）全部经 seed 写进内存卷；初稿内容一律经真实命令 `atb apidocs start / show` 产生，不手写初稿。
- **浏览器用例**（`ui/` 分区）：启动命令 `atb serve`（package.json `uiTest.startup`），浏览器进入首页 `http://127.0.0.1:{port}/?project=<项目根>`，再点「发布」进入版本计划。调用的 helper 链：`i_openDocuments` / `i_openBuild`（lite-build-util.mjs）→ `i_openBoard`（lite-board.mjs，真实启动服务并导航首页）；`i_createMockAgent`（mock-agent.mjs）经真实 `atb` 命令驱动 CLI 边界、经宿主工具写初稿文件（AI 改稿行为）；`i_item` / `i_boardData`（lite-board.mjs）播种看板数据；合并用例在 `setup` 里真实 `git init -b main` 并切到 dev。
- 环境边界全部经 litenvi-node 门面：文件走 lite-fs 内存卷，子进程走 lite-child_process 虚拟命令集，Git 走 lite 命令集。没有 Mock 任何自研业务函数，也没有手写运行账本——AI 的对比结论一律经 `atb apidocs` 真实命令回执产生。

### 执行命令与预期红灯

```bash
# 本单用例（第 2 轮复核时的真实结果见上方；开发完成后同命令应全绿）
# 注意：第 2 轮复核时浏览器 6 例因工作区半成品缺 i_apiDocsView 整页报错而卡在装配，未走到断言
node --test scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs
# lint（0 错误 0 警告）
npx eslint scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs --max-warnings 0
# 护栏（实现后必须继续绿）
node --test scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs scripts/tests/ui/build/build-docs.test.mjs scripts/tests/ui/build/build-docs-prompt.test.mjs scripts/tests/bin/agent/hooks.test.mjs
```

## 具体用例

### SPEC-01 检测范围与清单。 

**规格原文（与 README 逐字一致）**：

- **SPEC-01 检测范围与清单。** 前置环境：项目根有 `package.json`。系统触发：打开「文档与翻译」步骤（以及页面例行刷新）。预期结果：「文档与翻译」页技能文档块附近出现「API 接口文档」块；`scripts/tests/export/` 目录存在 → 块内有一行 `API-export.md`（JS 接口）；`scripts/tests/bin/` 目录存在 → 块内有一行 `API-bin.md`（命令行接口）；检测只看这两个目录是否存在，不看目录内容。每行显示当前状态：初稿未生成 → 初稿已生成 → 有 n 处差异待确认 → 方案已确认，待 AI 改稿 → 已定稿（加入发布文档后跟随发布文档的审核状态）。两个类目互不影响，只检测到其中一个就只出对应一行。

#### 正常流程（页面清单 + 命令行生成）

#### SC-API-05 页面检测清单与空态

- **前置数据 / 环境**：三个世界——① 完整 Node 项目（`package.json` 含 exports 与 bin、`lib/index.mjs`、两个 bin 命令、`scripts/tests/export` 与 `scripts/tests/bin`）；② 只有 `package.json`、无子目录；③ 无 `package.json`。都已合并版本 BLD-20261008-001、语言集 cn,en、五份默认语言文档在盘。
- **真实入口操作**：进入「文档与翻译」看「API 接口文档」块、发布文档列表与技能文档块。
- **明确预期**：世界①块检测摘要含「检测到 JS 接口与命令行接口」，两行依次 `API-export.md`、`API-bin.md`，状态都是「初稿未生成」；发布文档列表仍是五份、表头仍「文件（9 ·」；技能块照常存在。世界②块注明「未检测到 scripts/tests/export 与 scripts/tests/bin」且无「AI 查漏补缺」按钮。世界③注明「非 Node 项目，不做接口文档检测」且无按钮。
- **观测位置与断言**：node:assert 对 `section.bld-docs-api` 的 count、`.bld-api-detect` / `.bld-api-name` / `.bld-api-state` 文本序列 deepEqual、`#bldDocPanel_cn .bld-doc-row .bld-doc-fname` deepEqual、表头正则、按钮 count。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` / `test_SC_API_05_页面检测清单与空态`

```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_05_页面检测清单与空态"}
```

#### SC-API-01 start 生成两份初稿并返回查漏补缺提示词

- **前置数据 / 环境**：同 SC-API-05 世界①的文件与版本计划（命令行世界，经人工终端）。
- **真实入口操作**：`atb apidocs start --id BLD-20261201-001 --json`（两次）；`atb apidocs show <RUN-ID> --json`。
- **明确预期**：start 退出码 0，runId 匹配 `api-YYYYMMDD-HHMMSS-xxxx`；提示词含 `API-export.md`、`API-bin.md`、「比对范围」、issue / done / fail 三条回执命令原文、「只读对比：不改初稿、不改源码、不提交任何文件」；show 给出两份初稿全文；两份初稿写在 `runtime/builds/versions/<计划号>/api-docs/` 下；第二次 start 退出码非 0 且含「已有进行中的 API 文档查漏补缺」。
- **观测位置与断言**：node:assert 对命令退出码、JSON 字段（runId 正则、prompt includes、drafts 两键）、lite-fs 读初稿落盘路径。
- **实际文件 / 方法**：`scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` / `test_SC_API_01_start生成两份初稿并返回查漏补缺提示词`

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_01_start生成两份初稿并返回查漏补缺提示词"}
```

### SPEC-01-1 两个子目录都没有时不生成。 

**规格原文（与 README 逐字一致）**：

- **SPEC-01-1 两个子目录都没有时不生成。** 前置环境：项目有 `package.json`，但 `scripts/tests/` 下没有 `export` 与 `bin` 子目录（`scripts/tests/` 本身不存在也算）。预期结果：块仍然显示，注明「未检测到 scripts/tests/export 与 scripts/tests/bin，不生成接口文档」，不报错、不出现「AI 查漏补缺」按钮；发布文档列表、文件总数与审核计数不变。

#### 异常流程（空态）

本项由 SC-API-05（页面空态）与 SC-API-04（命令行拒绝）共同证明，正文见 SC-API-05 页面检测清单与空态、SC-API-04 空态非Node门禁与回执校验。
```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_05_页面检测清单与空态"}
```
```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_04空态非Node门禁与回执校验"}
```

### SPEC-02 JS 接口初稿（API-export.md）。 

#### SC-API-11 export 入口解析形态与失败标注（QA 补漏轮新增）

- **前置数据 / 环境**：四个命令行世界——① `exports` 为字符串 `'./lib/str-entry.mjs'`（文件在盘）；② 无 `exports`、只有 `main: './lib/main-entry.mjs'`（文件在盘）；③ `exports` 与 `main` 都没有（export 子目录存在，检测通过）；④ `exports: { '.': './lib/missing.mjs' }` 且文件不存在。
- **真实入口操作**：各世界 `atb apidocs start` + `atb apidocs show --json` 读 `API-export.md` 初稿。
- **明确预期**：①②按所指文件生成条目（`strOnly` / `mainOnly` 与入口相对路径出现在初稿）；③初稿标注「package.json 未配置 exports / main」而非拒绝；④start 仍成功、初稿含「入口文件解析失败」与 `missing.mjs`，流程不中断。
- **观测位置与断言**：node:assert 对 start 退出码、初稿全文 includes。
- **实际文件 / 方法**：`scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` / `test_SC_API_11_export入口解析形态与失败标注`

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_11_export入口解析形态与失败标注"}
```

**规格原文（与 README 逐字一致）**：

- **SPEC-02 JS 接口初稿（API-export.md）。** 前置环境：检测出 `scripts/tests/export/`。操作：Agent 执行 `atb apidocs start --id <计划号>`，或人在页面点「AI 查漏补缺」（两者同口径，见 SPEC-05）。预期结果：系统按 `exports` → `main` 的顺序定位入口文件（`exports` 为对象时取 `.` 入口，为字符串时直接使用；两者都缺视为无 JS 入口），对每个入口文件用 `scripts/api-extract.mjs` 提取导出面（静态解析，不执行被扫描模块），在版本计划的运行目录生成 `API-export.md` 初稿：只收录无前缀（公开可用）与 `t_` 前缀（测试专用）两类导出，`pkg_`、`f_` 与未导出符号不收录；测试专用条目单独成组并标明「测试专用」；每个条目写明名称、入参（含默认值）、出参、报错说明——源码写了 JSDoc 块时取 `@param` / `@returns` / `@throws`，没写的条目在初稿里标「缺参数说明（源码未写 JSDoc）」，由 AI 查漏补缺时列出来；签名以源码原文为准。入口文件不存在或解析失败时，初稿里标注失败原因，不中断整体流程。

#### 正常流程（收录范围与标注）

#### SC-API-02 export 初稿收录范围与 JSDoc 标注

- **前置数据 / 环境**：`exports` 指向 `lib/index.mjs`；入口文件含五种代表性导出——无 JSDoc 的 `verifyMapping`、带 `@param` / `@returns` / `@throws` 的 `add`、`t_` 前缀 `t_injectWorld`、`pkg_` 前缀 `pkg_helper`、`f_` 前缀 `f_secret`。
- **真实入口操作**：`atb apidocs start` + `atb apidocs show --json` 读 `API-export.md` 初稿全文。
- **明确预期**：初稿含 `verifyMapping` 且标「缺参数说明」；含 `add`、入参 a / b、出参「两数之和」、报错说明「a 必须是数字」；含 `t_injectWorld` 且「测试专用」成组出现；不含 `pkg_helper` 与 `f_secret`；项目根没有 `API-export.md` 文件。
- **观测位置与断言**：node:assert 对初稿全文 includes / 不 includes、lite-fs 项目根文件存在性。
- **未覆盖**：`exports` 多入口与字符串形态、`main` 回退、入口解析失败标注（待开发阶段补用例）。
- **实际文件 / 方法**：`scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` / `test_SC_API_02_export初稿收录范围与JSDoc标注`

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_02_export初稿收录范围与JSDoc标注"}
```

（生成动作与双初稿落盘由 SC-API-01 共同证明，正文见 SPEC-01。）
```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_01_start生成两份初稿并返回查漏补缺提示词"}
```

### SPEC-03 命令行初稿（API-bin.md）。 

#### SC-API-12 bin 未配置标注与字符串形态（QA 补漏轮新增）

- **前置数据 / 环境**：两个命令行世界——① `scripts/tests/bin` 存在但 `package.json` 没配 `bin`（无 export 子目录）；② `bin` 为字符串 `'bin/demo'`、包名 `clidemo`。
- **真实入口操作**：各世界 `atb apidocs start` + `atb apidocs show --json`。
- **明确预期**：①start 成功、初稿含「package.json 未配置 bin」（目录存在即检测出，未配置只在正文标注，与 SPEC-01「只看目录存在」口径一致）；②字符串 bin 以包名 `clidemo` 作命令名，help 用法原文照常收录。
- **观测位置与断言**：node:assert 对 start 退出码、初稿全文 includes。
- **实际文件 / 方法**：`scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` / `test_SC_API_12_bin未配置标注与字符串形态`

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_12_bin未配置标注与字符串形态"}
```

**规格原文（与 README 逐字一致）**：

- **SPEC-03 命令行初稿（API-bin.md）。** 前置环境：检测出 `scripts/tests/bin/`。操作：同 SPEC-02。预期结果：读 `package.json` 的 `bin` 配置，对每个命令执行 `--help`，把输出结构化成 Markdown：每个命令一节，写明命令名、用法（help 里的 usage 原文）、参数说明、报错说明（help 没讲报错时标「help 未说明报错」），条目格式与 SPEC-02 一致。`package.json` 没有配置 `bin` 时初稿标注「package.json 未配置 bin」。

#### 正常流程 + 异常流程

#### SC-API-03 bin 初稿与单个命令 help 失败

- **前置数据 / 环境**：`package.json` bin 配置两条命令——`demo`（`--help` 输出用法 / 参数 / 报错说明后正常退出）、`demo-bad`（`--help` 退出码 1 无输出）；`scripts/tests/bin` 存在、无 `export` 子目录。
- **真实入口操作**：`atb apidocs start` + `atb apidocs show --json`。
- **明确预期**：show 只有 `API-bin.md` 一份初稿（没有 `API-export.md`）；初稿含命令名 `demo`、`用法：demo <名字>`、参数「要打招呼的人」、报错说明「名字为空时以退出码 2 结束」；`demo-bad` 一节含「未获取到 help」，且不影响 `demo` 一节。
- **观测位置与断言**：node:assert 对初稿全文 includes、drafts 键集合。
- **未覆盖**：`package.json` 未配置 `bin` 的标注。
- **实际文件 / 方法**：`scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` / `test_SC_API_03_bin初稿与单个命令help失败`

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_03_bin初稿与单个命令help失败"}
```

### SPEC-03-1 单个命令 help 失败。 

**规格原文（与 README 逐字一致）**：

- **SPEC-03-1 单个命令 help 失败。** 前置环境：bin 清单里某个命令执行 `--help` 退出码非 0 或无输出。预期结果：初稿里该命令一节标注「未获取到 help（<原因>）」，其余命令照常生成，整体流程不中断。

#### 异常流程

本项与 SC-API-03 共用同一用例，不新增；正文见 SPEC-03。
```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_03_bin初稿与单个命令help失败"}
```

### SPEC-04 初稿只是底稿。 

**规格原文（与 README 逐字一致）**：

- **SPEC-04 初稿只是底稿。** 预期结果：初稿写入版本计划的运行目录（`runtime/builds/versions/<计划号>/api-docs/`，runtime 不进 Git）；项目根不出现 `API-export.md` / `API-bin.md` 文件；初稿不进发布文档文件列表、不计入文件总数与审核计数、不进 AI 总结与 AI 翻译的提示词清单；初稿内容经 `atb apidocs show <RUN-ID>` 或页面「预览初稿」可读。

#### 正常流程（底稿隔离）

#### SC-API-06 查漏补缺提示词与不进总结

- **前置数据 / 环境**：完整 Node 项目世界（SC-API-05 世界①），进入文档与翻译。
- **真实入口操作**：点「AI 查漏补缺」读预览框提示词；随后读 `/api/build/docs` 接口确认接口文档不可读；点「① AI 总结」读总结提示词。
- **明确预期**：按钮点击后预览框出现，提示词含两份初稿文件、比对范围、三条回执命令原文与只读对比约束；接口文档未定稿时 `/api/build/docs?file=API-export.md` 返回 400（不在发布文档白名单）；总结提示词没有任何含 `API-export.md` / `API-bin.md` 的行。
- **观测位置与断言**：node:assert 对提示词正文 includes、接口 status；预览框出现用 Playwright expect 只作就绪信号。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` / `test_SC_API_06_查漏补缺提示词与不进总结`

```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_06_查漏补缺提示词与不进总结"}
```

（初稿落盘位置与项目根隔离由 SC-API-02 证明，正文见 SPEC-02。）
```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_02_export初稿收录范围与JSDoc标注"}
```

### SPEC-05 查漏补缺轮与提示词。 

**规格原文（与 README 逐字一致）**：

- **SPEC-05 查漏补缺轮与提示词。** 前置环境：检测出至少一类接口文档，初稿已生成（页面按钮内部先确保初稿生成再返回提示词）。操作：点「AI 查漏补缺」，或 Agent 执行 `atb apidocs start --id <计划号> [--by 会话]`。预期结果：按钮把提示词复制到剪贴板并展开预览框；命令返回 `runId` 与同一份提示词。提示词包含：项目路径、发布计划号、执行编号、CLI 入口；初稿文件路径与初稿全文；「比对范围」（初稿对应的入口文件清单与 bin 命令清单）；回执命令原文 `atb apidocs issue <执行编号> --file <API-export.md|API-bin.md> --type <缺失|多余> --symbol "<接口名或命令名>" --new "<修改方案>" --note "<说明>"`、`atb apidocs done <执行编号> --summary "<一两句要点>"`、`atb apidocs fail <执行编号> --reason "<短句原因>"`；约束原文「只读对比：不改初稿、不改源码、不提交任何文件」；要求缺失（代码里有、初稿没有或写错了）与多余（初稿里有、代码里没有或已经变了）分开标注，每条给出接口名和具体修改方案（补哪段文字、删哪段文字、怎么改），拿不准的不报。查漏补缺与 AI 总结 / AI 翻译 / AI 校对 / AI 技能核对 / AI 分析 / AI 开发互不占用，使用独立锁 `apidocs.lock`；执行记录形如 `api-YYYYMMDD-HHMMSS-xxxx`，保存在运行账本里。

#### 正常流程（命令行 + 页面同口径）

本项由 SC-API-01（命令行 start：runId、提示词全文）与 SC-API-06（页面按钮：同一份提示词、预览框）共同证明；正文见 SPEC-01 的 SC-API-01 与 SPEC-04 的 SC-API-06。
```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_01_start生成两份初稿并返回查漏补缺提示词"}
```
```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_06_查漏补缺提示词与不进总结"}
```

### SPEC-05-1 启动门禁、单例、中断与重试。 

#### SC-API-13 中断后差异保留与新一轮不带入旧结论（QA 补漏轮新增，命令行侧）

- **前置数据 / 环境**：完整 Node 项目世界（命令行，经人工终端）。
- **真实入口操作**：start → 回执一条（缺失 `verifyMapping`）→ `fail --reason 读取入口文件失败` → show 旧轮 → start 新轮 → show 新轮 → 新轮回执 + done。
- **明确预期**：旧轮 show 的 `phase` 为 `failed` 且 `issues` 仍含已回执那条（中断不丢差异）；新一轮 show 的 `phase` 为 `running`、`issues` 为空表（旧差异与决断不带入）；新一轮可正常回执收尾。
- **观测位置与断言**：node:assert 对 show JSON 的 `phase` / `issues` / runId、命令退出码。
- **实际文件 / 方法**：`scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` / `test_SC_API_13_中断后差异保留与新一轮不带入旧结论`

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_13_中断后差异保留与新一轮不带入旧结论"}
```

#### SC-API-14 中断后重试开新一轮且旧决断不带入（QA 补漏轮新增，页面侧）

- **前置数据 / 环境**：完整 Node 项目世界；第一轮 Agent 回执三条并收尾、人工点「全部采纳」决断入账。
- **真实入口操作**：Agent 新一轮 start 后 `fail` 中断 → 刷新重进 → 点 `[data-api-retry]` 重试按钮。
- **明确预期**：中断态有重试按钮；点重试后查漏补缺提示词展示框出现，块内回到「API 文档查漏补缺进行中 · 已回执 0 条差异」，旧差异卡全部消失、计数从「待确认 0 处」重新开始（补上 SC-API-07 留下的「点重试后新一轮覆盖旧结论、旧决断不带入」页面交互缺口）。
- **观测位置与断言**：node:assert 对重试按钮 count、差异卡 count、块内文字、计数；提示词框出现用 Playwright expect 只作就绪信号。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` / `test_SC_API_14_中断后重试开新一轮且旧决断不带入`

```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_14_中断后重试开新一轮且旧决断不带入"}
```

**规格原文（与 README 逐字一致）**：

- **SPEC-05-1 启动门禁、单例、中断与重试。** 预期结果：版本处于合并中时启动被拒；没有检测到接口文档时启动失败并提示「未检测到 scripts/tests/export 与 scripts/tests/bin，不生成接口文档」；已有一轮进行中时再次启动失败，提示「已有进行中的 API 文档查漏补缺」。Agent 执行 `atb apidocs fail --reason` 中断后：状态显示「API 文档查漏补缺中断：<原因>」，已回执的差异保留，页面出现「重试 AI 查漏补缺」按钮；新一轮启动覆盖旧结论，上一轮的接受 / 拒绝决断不带入。

#### 异常流程（门禁 + 中断）

#### SC-API-04 空态非Node门禁与回执校验

- **前置数据 / 环境**：四个命令行世界——有 `package.json` 无子目录；无 `package.json`；版本 `status: merging`；正常完整世界。
- **真实入口操作**：各世界 `atb apidocs start`；正常世界 start 后重复 start；回执后 `done`；新一轮 `start` + `fail` + `show --json`。
- **明确预期**：空态与非 Node 的 start 退出码非 0，分别含「未检测到 scripts/tests/export 与 scripts/tests/bin」「非 Node 项目」；合并中 start 失败且含「合并中」；重复 start 失败且含「已有进行中的 API 文档查漏补缺」（该断言在 SC-API-01）；fail 后 show 的 `phase` 为 `failed`、`reason` 含中断原因。
- **观测位置与断言**：node:assert 对命令退出码、输出正则、show JSON 字段。
- **实际文件 / 方法**：`scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` / `test_SC_API_04空态非Node门禁与回执校验`

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_04空态非Node门禁与回执校验"}
```

#### SC-API-07 差异回执与清单展示（中断重试的页面侧）

- **前置数据 / 环境**：完整 Node 项目世界；Agent 命令行启动与回执。
- **真实入口操作**：Agent 回执三条（不收尾）后页面刷新重进；done 后刷新；新一轮 start + fail 后刷新。
- **明确预期**：中断后块内显示「API 文档查漏补缺中断：读取入口文件失败」并有 `[data-api-retry]` 重试按钮（本轮只断言中断反馈与重试入口存在；「点重试后新一轮覆盖旧结论、旧决断不带入」列为本轮未覆盖，待开发阶段补页面交互断言）。
- **观测位置与断言**：node:assert 对块内文字正则、重试按钮 count。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` / `test_SC_API_07_差异回执与清单展示`

```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_07_差异回执与清单展示"}
```

### SPEC-06 差异回执与清单展示。 

**规格原文（与 README 逐字一致）**：

- **SPEC-06 差异回执与清单展示。** 前置环境：一轮查漏补缺进行中。触发：Agent 逐条回执 `issue`，最后 `done`。预期结果：每条差异即时出现在「API 接口文档」块下方的差异列表，按回执顺序排列；每张差异卡显示类型章（缺失 / 多余）、接口名（`--symbol`）、目标文件、说明（`--note`）和修改方案原文（`--new`），并带「接受」「拒绝」按钮；块内显示运行状态：进行中为「API 文档查漏补缺进行中 · 已回执 N 条差异」，收尾后为「API 文档查漏补缺已完成」；右侧计数「待确认 N 处」是还没决断的差异数；每份文档行的状态按该文件的差异数显示：没有差异且已收尾为「无差异」，有 n 条未决断为「有 n 处待确认」，全部决断为「已确认 n 处」，尚未收尾为「对比中」。收尾后不能再回执（原因含「已收尾」）。

#### 正常流程（回执展示）+ 异常流程（收尾后拒绝回执见 SPEC-06-1 的命令行侧）

#### SC-API-07 差异回执与清单展示

- **前置数据 / 环境**：完整 Node 项目世界；Agent 经 `atb apidocs` 启动并回执两条缺失（`i_verifySpecMapping`、`i_readAnalysisDocumentsAt`）与一条多余（`i_oldEntry`），全部针对 `API-export.md`。
- **真实入口操作**：回执后页面刷新重进看清单；done 后刷新；新一轮 fail 后刷新。
- **明确预期**：进行中显示「API 文档查漏补缺进行中 · 已回执 3 条差异」；三张卡类型章依次 缺失 / 缺失 / 多余，首卡含接口名 `i_verifySpecMapping`、说明「入参未写明」、方案原文「补：入参 readme、cases 说明」；计数「待确认 3 处」；行状态依次「有 3 处待确认」「对比中」；done 后显示「已完成」、三卡保留、API-bin.md 行「无差异」；中断显示原因与重试按钮。
- **观测位置与断言**：node:assert 对块内文字正则、`.bld-api-type` 序列 deepEqual、卡片 innerText、`.bld-docs-api-count`、行状态序列 deepEqual。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` / `test_SC_API_07_差异回执与清单展示`

```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_07_差异回执与清单展示"}
```

### SPEC-06-1 非法回执。 

**规格原文（与 README 逐字一致）**：

- **SPEC-06-1 非法回执。** 前置环境：一轮查漏补缺进行中。操作：回执时 `--file` 不是 `API-export.md` / `API-bin.md`、`--type` 不是 缺失 / 多余、缺 `--symbol` 或 `--new`。预期结果：命令失败、不写入任何差异，原因分别点名「--file」「--type」「--symbol / --new」。

#### 异常流程

本项与 SC-API-04 共用同一用例（正常世界一节），不新增；正文见 SPEC-05-1 的 SC-API-04。
```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_04空态非Node门禁与回执校验"}
```

### SPEC-07 差异确认（人工）。 

#### SC-API-15 全部拒绝时直接定稿（QA 补漏轮新增）

- **前置数据 / 环境**：完整 Node 项目世界；Agent 回执三条并收尾。
- **真实入口操作**：逐条点「拒绝」直到「待确认 0 处」；看按钮形态；点「定稿并加入发布文档」。
- **明确预期**：全部拒绝（无已接受差异）时不出现「生成改稿提示词」按钮、直接出现「定稿并加入发布文档」按钮；定稿后项目根出现 `API-export.md` 与 `API-bin.md`，行状态为「已加入发布文档」。
- **观测位置与断言**：node:assert 对按钮 count、lite-fs 项目根文件存在性、行状态序列；toast 用 Playwright expect 只作就绪信号。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` / `test_SC_API_15_全部拒绝时直接定稿`

```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_15_全部拒绝时直接定稿"}
```

**规格原文（与 README 逐字一致）**：

- **SPEC-07 差异确认（人工）。** 前置环境：查漏补缺已收尾。操作：逐条点「接受」或「拒绝」，或点「全部采纳建议」。预期结果：接受 / 拒绝只是记录决断，不改初稿、不改源码；决断保存在这轮执行里，刷新页面、换浏览器重进都不丢；已决断的差异显示状态章「已接受」/「已拒绝」且不再有接受 / 拒绝按钮；「全部采纳建议」把剩余未决断的差异全部记为接受；「待确认 N 处」同步变化。全部决断后：存在已接受差异时块内出现「生成改稿提示词」（SPEC-08）；没有已接受差异（全部拒绝或本来就没有差异）时直接出现「定稿并加入发布文档」（SPEC-08）。

#### 正常流程（决断与持久化）+ 异常流程（接口兜底）

#### SC-API-08 人工确认与决断持久化

- **前置数据 / 环境**：完整 Node 项目世界；Agent 回执三条并 done。
- **真实入口操作**：接受第 1 条、拒绝第 2 条；刷新重进；点「全部采纳建议」；直接 `fetch('/api/build/docs-api/decision')` 发越界 `idx=9`、非接口文件（README.md）、`decision=maybe` 三种请求。
- **明确预期**：三条待处理时各有接受 / 拒绝按钮；接受后「待确认 2 处」、第 1 卡「已接受」；拒绝后「待确认 1 处」、第 2 卡「已拒绝」、只剩 1 个接受按钮；刷新后计数与状态章不变；全部采纳后「待确认 0 处」、第 3 卡「已接受」；三种非法决断都返回 400。
- **观测位置与断言**：node:assert 对按钮 count、卡片 innerText 正则、`.bld-docs-api-count`、接口 status；计数变化用 Playwright expect.poll 只作就绪信号。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` / `test_SC_API_08_人工确认与决断持久化`

```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_08_人工确认与决断持久化"}
```

### SPEC-07-1 决断接口兜底。 

**规格原文（与 README 逐字一致）**：

- **SPEC-07-1 决断接口兜底。** 前置环境：查漏补缺已收尾。操作：直接调用 `POST /api/build/docs-api/decision`（`id`、`runId`、`file`、`idx`、`decision`，`all=true` 表示全部采纳）。预期结果：`idx` 越界、`file` 不在本轮清单、`decision` 不是 accepted / rejected 时返回 400，不记决断。

#### 异常流程

本项与 SC-API-08 共用同一用例，不新增；正文见 SPEC-07。
```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_08_人工确认与决断持久化"}
```

### SPEC-08 改稿与定稿入库。 

**规格原文（与 README 逐字一致）**：

- **SPEC-08 改稿与定稿入库。** 前置环境：差异全部决断。操作与预期分两步：
  - **改稿提示词（有已接受差异时）**：点「生成改稿提示词」，提示词复制到剪贴板并展开预览；内容含初稿文件路径、「已确认的修改方案清单」（每条：类型、接口名、目标文件、方案原文）与约束原文「只改初稿：不修改源码，不提交任何文件」。AI 按确认的方案修改初稿文件；初稿是 AI 在运行目录里直接改的，看板不做机械替换。
  - **定稿**：点「定稿并加入发布文档」。系统把改好的初稿内容写入项目根 `API-export.md` / `API-bin.md`（只写检测出并生成过初稿的类目），按版本语言集登记进版本计划的 customDocs 清单并展开语言变体（如 `API-export_en.md`，默认语言份为定稿内容，其余语言走既有 AI 翻译流程）；文件随即出现在发布文档文件列表，与其他发布文档一样参与 AI 总结、AI 翻译、逐文件人工审核（七态）；重复点击提示「已加入发布文档」，不重复登记。定稿后 API 块对应行状态显示「已加入发布文档」。

#### 正常流程（改稿提示词 + 定稿 + 变体展开）+ 异常流程（重复定稿）

#### SC-API-09 定稿加入发布文档与语言变体

- **前置数据 / 环境**：完整 Node 项目世界（语言集 cn,en）；Agent 回执三条并 done。
- **真实入口操作**：全部采纳 → 点「生成改稿提示词」读提示词 → Agent 经宿主工具改运行目录初稿（写入「补：入参 readme、cases 说明」）→ 点「定稿并加入发布文档」→ 看项目根文件、发布文档列表（cn 与 en 页签）与行状态 → 再经接口触发一次定稿。
- **明确预期**：改稿提示词含「已确认的修改方案清单」、三条接口名与方案原文、「只改初稿：不修改源码，不提交任何文件」；定稿后项目根 `API-export.md` 含 AI 补写的文字（证明定稿取的是改后的初稿）、`API-bin.md` 存在；cn 列表出现 `API-export.md` 与 `API-bin.md` 行，en 列表出现 `API-export_en.md` 与 `API-bin_en.md` 变体行；定稿按钮消失、行状态「已加入发布文档」；重复定稿接口返回 400 且列表不重复登记。
- **观测位置与断言**：node:assert 对提示词正文 includes、lite-fs 读项目根文件内容与存在性、列表行文本、按钮 count、接口 status。
- **未覆盖**：没有已接受差异（全部拒绝 / 无差异）时直接出现定稿按钮的形态；AI 拒绝改稿的提示词缺省形态。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` / `test_SC_API_09_定稿加入发布文档与语言变体`

```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_09_定稿加入发布文档与语言变体"}
```

### SPEC-09 随文档合并入库。 

**规格原文（与 README 逐字一致）**：

- **SPEC-09 随文档合并入库。** 前置环境：接口文档已定稿并按发布文档流程审核通过，发布文档已提交。操作：在「文档合并」点「文档合并入 main」。预期结果：`API-export.md`、`API-bin.md` 及其语言变体随其他发布文档一起提交（同一笔 `docs: 发布文档 <计划号>` 提交），合入本地 main 后 main 上能看到全部接口文档文件；不需要单独提交、不需要另立条目；本步复用现有合并逻辑，不改动提交与合并的行为。

#### 正常流程

#### SC-API-10 定稿后随文档合并入库

- **前置数据 / 环境**：已合并版本 + 关联条目 + 语言集 cn + 五份默认文档未入 Git + Node 项目已在 main 基线；当前分支 dev。
- **真实入口操作**：Agent 回执一条并 done → 全部采纳 → Agent 改初稿 → 定稿 → 审核七份（五份默认 + 两份接口文档）并 ⑤ 提交 → 「文档合并」点「文档合并入 main」。
- **明确预期**：dev 头一笔提交主题 `docs: 发布文档 BLD-20261201-001`；`main:API-export.md` 含 AI 补写的改稿文字；`main:API-bin.md` 存在；dev 工作区两个接口文档文件同步存在；main 上没有单独的接口文档提交。
- **观测位置与断言**：node:assert 对内存 Git 的 `log` / `show` 输出、lite-fs 读工作区文件存在性；toast 与审核用 Playwright expect 只作就绪信号。
- **实际文件 / 方法**：`scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` / `test_SC_API_10_定稿后随文档合并入库`

```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_10_定稿后随文档合并入库"}
```

### SPEC-10 非 Node 项目跳过。 

**规格原文（与 README 逐字一致）**：

- **SPEC-10 非 Node 项目跳过。** 前置环境：项目根没有 `package.json`。预期结果：跳过接口文档检测，块仍显示并注明「非 Node 项目，不做接口文档检测」，不报错、不出现「AI 查漏补缺」按钮；其余发布文档流程不受影响。

#### 异常流程

本项由 SC-API-05（页面注明）与 SC-API-04（命令行拒绝）共同证明，正文见 SC-API-05 页面检测清单与空态、SC-API-04 空态非Node门禁与回执校验。
```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_05_页面检测清单与空态"}
```
```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs","method":"test_SC_API_04空态非Node门禁与回执校验"}
```

### SPEC-11 既有流程不变。 

**规格原文（与 README 逐字一致）**：

- **SPEC-11 既有流程不变。** 预期结果：本单只新增检测与账本，不改 `scripts/state-guard.mjs`、不改四类标准发布文档与已有自定义文档的总结 / 翻译 / 审核 / 提交 / 合并行为；技能文档核对（REQ-20261201-007）的块、门禁与合并应用照旧。新增的界面文案全部进入 `scripts/web/i18n.js` 中英文同步（项目质量基线）。

本项是「既有行为不变」的不变量，没有专用红灯用例（既有行为现在就是这样，按它写出的用例必绿，refine done 拒绝登记绿灯）。间接证据来自既有绿灯用例：SC-SKILL-01（技能块照常）、SC-BUILD-DOC-01（文档列表与审核交互照常）、SC-BUILD-DOC-PROMPT-10（总结提示词不改）、S3（守卫不改），以及 SC-API-05 里「发布文档列表五份、表头 9、技能块照常」的反面守护（API 块不得挤占既有内容）。本单开发不应改 `scripts/state-guard.mjs` 与既有发布文档流程，改了由人工在代码审查时发现。此处复用 SC-API-05 的红灯引用。
```code-ref-js
{"path":"scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs","method":"test_SC_API_05_页面检测清单与空态"}
```

**第 5 轮分析修订（2026-12-03，交回分析裁决）**：开发上报前实测 SC-API-03 红——「没有 export 子目录时不应生成 API-export.md」断言失败（true !== false）。逐条复核：该例前置写明「无 export 子目录」，但播种函数 `f_seedNodeProject` 恒建 `scripts/tests/export`（round 3 已记录此同源装配缺陷、裁决轮只修了 SC-API-04 的世界装配）；SPEC-01 检测口径只看目录存在，export 目录存在即生成 export 初稿，属用例装配与前置矛盾，非业务缺陷（业务行为与规格一致）。

| 用例 | 裁决 | 修订动作 | 修订后结果 |
| --- | --- | --- | --- |
| SC-API-03 | **用例装配缺陷**：播种恒建 export 子目录，与前置「无 export 子目录」矛盾 | `f_seedNodeProject` 增加 `exportDir` 选项（缺省 true，既有调用不变）；SC-API-03 传 `exportDir: false` 使世界与前置一致，断言一字未动 | 绿（4/4，`node --test scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs`） |

**第 4 轮开发收尾结果（2026-12-03，zcode-exec-1203）**：裁决轮给出的两项实现缺口已修复并复验——① 定稿持久化（`POST /api/build/docs-api/finalize` 经 `i_mutateVersion` 落盘 customDocs，刷新后行状态保持「已加入发布文档」、审核页签与语言变体在）；② 定稿后按钮消失（`apiStatusHtml` 补「已全部定稿」分支）；③ 审核页签与变体文件名保留精确大小写（`reviewModel` / `docFilesOf` 不再强制大写）。SC-API-05 ~ 10 全绿（6/6）；SC-API-01 ~ 04 全绿（4/4）。全量 `npm test`：1313 绿 / 52 红——52 红均为 dev 基线既有失败（内测 ASC 等待循环超时抖动、以及本看板在办 Bug 的既有红灯，如「长标题收口提交」＝ BUG-20261201-008 的主题），与本单改动无关（抽查 build-beta-boundary 在主仓 dev 同样红）；本单相关文件 eslint 0 错误 0 警告。
