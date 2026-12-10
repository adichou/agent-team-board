# 测试用例 — REQ-20261203-002 启用 ESLint 未定义名字检查（no-undef），防止删除模块后遗留悬空引用

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 分析阶段（2026-12-04）只写黑盒文档用例；开发阶段（2026-12-04）已按下列用例登记可执行验证
> （code-ref-js 引用块），接线前实测 9 条配置面用例全部红灯（规则未接线、探针不报错）、
> SC-3.3 回归用例绿灯（死链当前不可达，属回归基线），接线与清理后转绿。

## 用例统计

总数：15 条，全部已登记可执行测试，按 README 的 4 条规格分组（SC-1.4 ~ SC-4.3 共 5 条为 2026-12-04 QA 第二轮头脑风暴补充）：

| 规格 | 用例编号 | 数量 | 验证点 |
| --- | --- | --- | --- |
| SPEC-01 未定义名字检查的启用与覆盖 | SC-1.1 ~ SC-1.5 | 5 | 人为错误让 lint 失败且可定位；移除后 lint 与 npm test 全过；全受管面（含 hooks/commands 通配）逐一报错；属性访问不误报、裸名必报 |
| SPEC-02 运行环境内置全局如实声明、不误报 | SC-2.1 ~ SC-2.3 | 3 | 浏览器全局、Node 全局都不误报；补采样全局（structuredClone、alert、ResizeObserver 等）无声明缺口 |
| SPEC-03 启用时查出的存量悬空引用逐个核实后修复 | SC-3.1 ~ SC-3.4 | 4 | 红态抓到 f_renderBanner；死链整体清理；看板行为回归；死链名字文本级零残留 |
| SPEC-04 接线位置先评估，改公共工厂先交人工 | SC-4.1 ~ SC-4.3 | 3 | 只改本仓库配置不动插件仓库；不豁免规则、忽略项与扫描范围；无针对 no-undef 的 eslint-disable |

可执行化落点：SC-1.1 ~ SC-2.2 与 SC-3.1 ~ SC-4.2 共 9 条集中在 `scripts/tests/config/eslint.config.test.mjs`（config 分区约定守护名固定为 `eslint.config.test.mjs`，故文件名不含单号，单号写入每例注释与用例名）；SC-3.3 在 `scripts/tests/ui/board/no-undef-cleanup-board-req-20261203-002.test.mjs`。lint 执行走 ESLint 官方入口（`new ESLint({ cwd })` 的 lintFiles / lintText / calculateConfigForFile）：真实引擎、真实根配置、真实源码树，全量扫描结果全文件共享（等价 `eslint .`，进程内执行避免在测试里递归拉起 npm）。

不可执行化的边缘及去向：SC-1.3 的「npm test 全量通过」与 pretest 门面接线在收口阶段套件内核验并记录进 test-report.md（测试内递归跑 npm test 会无限展开）；SC-3.1 的接线后清理前全仓红态输出存 design.md 实施记录（清理后现场无法自然复现，用例按其许可以「临时还原第 75 行引用」等价方式持续验证规则能抓到该名字）；SC-3.2 的三个死链名字文本级残留检索与 SC-4.1/SC-4.2 的插件仓库 git 零差异、改动 diff 无 eslint-disable，在收口阶段以 grep / git status / git diff 核验并记录。

用例影响：本单新增的是 lint 检查能力，不改变任何既有业务行为；未发现需要修改或删除的既有用例，本轮全部为新增用例。

## 具体用例

### SPEC-01 未定义名字检查的启用与覆盖

规格原文（与 README 逐字一致，供上报映射核对）：**SPEC-01 未定义名字检查的启用与覆盖**：npm run lint 对项目全部受管 JS 源码启用 ESLint 核心规则「no-undef（未定义名字）」检查，覆盖 scripts 根目录脚本、scripts/lib、scripts/web 与 scripts/tests；hooks/ 与 commands/ 目录当前没有脚本文件（只有 JSON 与 markdown），接线按目录通配生效，今后这些目录出现 JS 脚本自动纳入检查。规则查出未定义名字时 npm run lint 失败，输出包含所在文件路径、行号和「'名字' is not defined」字样，让问题在提交前被定位。

#### SC-1.1 人为引入未定义名字，lint 失败并指出文件与行号

- 前置：no-undef 检查已接线生效；工作区没有其他未预期改动。
- 操作：在 scripts/lib 下任选一个现有源码文件，临时加入一行引用确定不存在的名字的代码（例如 `const lintProbeUndefinedName = f_lintProbeNoSuchName();`），运行 `npm run lint`。
- 预期：lint 以非 0 退出码失败；输出中能看到该文件的路径、出错行号，以及「'f_lintProbeNoSuchName' is not defined」；`--max-warnings 0` 口径下该错误不被吞掉。验证后移除这行临时代码。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_1_1_人为未定义名字让lint失败并指出文件与行号"
}
```

#### SC-1.2 移除人为错误后 lint 恢复通过

- 前置：SC-1.1 的临时改动已移除，工作区无人为引入的未定义名字。
- 操作：运行 `npm run lint`。
- 预期：lint 通过（退出码 0），输出中没有任何 no-undef 报错。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_1_2_全仓lint无错误无警告"
}
```

#### SC-1.3 lint 通过前提下 npm test 全量通过

- 前置：SPEC-03 的存量清理已完成；人为错误不存在。
- 操作：运行 `npm test`（pretest 会自动先跑 lint）。
- 预期：lint 通过后全量用例通过——启用 no-undef 与清理死链不影响任何既有用例的行为。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_1_3_npm_test经pretest先过lint门面"
}
```

#### SC-1.4 全受管面探针逐一报 no-undef（含 hooks/commands 通配）

- 前置：no-undef 已接线生效；工作区没有其他未预期改动。
- 操作：把同一行悬空名字探针代码分别挂到 scripts 根目录脚本、scripts/lib、scripts/tests、scripts/web（浏览器分片）、hooks/、commands/ 六个受管面路径（不落盘，经 ESLint 真实引擎 lintText 逐面检查）。
- 预期：六个面全部触发 no-undef 且为 error 级、行号正确——hooks/ 与 commands/ 当前虽无 JS 脚本，目录通配接线对其今后出现的脚本同样生效；Node 分片配置块的 files 含 hooks/** 与 commands/**。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_1_4_全受管面探针逐一报no_undef"
}
```

#### SC-1.5 属性访问不报而裸名必报

- 前置：no-undef 已接线。
- 操作：在同一探针片段里混排属性链赋值（window.ATBActions.files）与裸悬空名字引用，挂 scripts/web 路径检查。
- 预期：诊断恰好一条、落在裸名行且为 error——属性链（键缺失属运行期问题）不被误报，裸悬空名不因属性访问在场而逃逸。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_1_5_属性访问不报而裸名必报"
}
```

### SPEC-02 运行环境内置全局如实声明、不误报

规格原文（与 README 逐字一致，供上报映射核对）：**SPEC-02 运行环境内置全局如实声明、不误报**：Node 环境文件（scripts 根目录脚本、scripts/lib、scripts/tests）声明 Node 内置全局（process、Buffer、console、setTimeout、fetch 等），浏览器环境文件（scripts/web）声明 window、document 等浏览器全局；两类内置全局在源码中的既有真实用法都不得被误报为未定义。不得为了让检查通过而关闭规则、添加忽略项（eslint-disable、ignores 等）或缩小扫描范围。

#### SC-2.1 浏览器全局不误报

- 前置：no-undef 已接线；SPEC-03 的存量清理已完成（scripts/web 无已知悬空引用）。
- 操作：先在源码中抽样确认 window、document、location、fetch、setTimeout 等真实用法存在（如 app.js 的 `window.ATBActions` 与 DOM 查询），再运行 `npm run lint`，聚焦 scripts/web 相关输出。
- 预期：scripts/web 下的文件没有任何把浏览器内置全局报成「is not defined」的输出；lint 整体通过。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_2_1_浏览器全局不误报且scripts_web零未定义名字"
}
```

#### SC-2.2 Node 全局不误报

- 前置：同 SC-2.1。
- 操作：先在源码中抽样确认 process、Buffer、console、setTimeout、fetch、URL、AbortController 等在 scripts 根目录脚本、scripts/lib、scripts/tests 中的既有真实用法，再运行 `npm run lint`，聚焦这些目录的输出。
- 预期：没有任何把 Node 内置全局报成「is not defined」的输出；lint 整体通过。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_2_2_Node全局不误报且Node侧源码零未定义名字"
}
```

#### SC-2.3 Node 与浏览器全局补采样零误报

- 前置：no-undef 已接线。
- 操作：对 SC-2.1/SC-2.2 未抽样的既有真实用法全局补采样探针：Node 侧 structuredClone、queueMicrotask、TextEncoder、URLSearchParams、Intl、WebAssembly、globalThis、crypto；浏览器侧 alert、localStorage、history、requestAnimationFrame、ResizeObserver、MutationObserver、getComputedStyle、addEventListener、Headers、performance、navigator。
- 预期：两组探针零 no-undef 诊断（声明无缺口）；配置分片的 globals 预设对补采样名单逐一声明。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_2_3_Node与浏览器全局补采样零误报"
}
```

### SPEC-03 启用时查出的存量悬空引用逐个核实后修复

规格原文（与 README 逐字一致，供上报映射核对）：**SPEC-03 启用时查出的存量悬空引用逐个核实后修复**：规则启用后立刻查出的现存问题必须逐个核实实际影响再修复，不能只删掉引用让 lint 变绿。已知问题：scripts/web/app.js 第 75 行引用了已不存在的 f_renderBanner（核实结论见 design.md：定义随 REQ-20261201-005 删除文件模块一并移除，当前调用路径不可达，属死代码遗留）。清理完成后用规则扫描全部源码，不再有指向已删除代码的引用。

#### SC-3.1 规则红态抓到存量 f_renderBanner

- 前置：no-undef 已接线；scripts/web/app.js 第 75 行的 f_renderBanner 遗留尚未清理。
- 操作：运行 `npm run lint`，保存完整报错清单作为红态证据。
- 预期：清单中包含 scripts/web/app.js 第 75 行（或行号就近漂移处）的「'f_renderBanner' is not defined」。若实现时先清理后开规则、红态无法再观察，用临时还原第 75 行引用的方式复现一次，或在开发记录中保留当时的红态输出——必须留有「规则确实能抓到该名字」的实测证据，不以推断代替。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_3_1_规则红态抓到f_renderBanner悬空引用"
}
```

#### SC-3.2 死链整体清理且全源码扫描无悬空引用

- 前置：按 design.md 的核实结论完成清理（app.js 的 renderBanner 端口项、application.mjs 的端口解构与 fileInteractionActions、get files 等死链；如某处保留，须写明理由）。
- 操作：① 全库源码检索 f_renderBanner（连同 scrollLastLayer、showFile 等死链名字的残留传递）；② 运行 `npm run lint`；③ 核对本次改动 diff 是否与 design.md 的清理清单一致。
- 预期：源码中不再有 f_renderBanner 引用；lint 通过；diff 只含清单内的死链清理与配置接线，没有以「只删第 75 行引用」的方式绕过其余死链。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_3_2_全源码扫描无指向已删除代码的引用"
}
```

#### SC-3.3 清理后看板行为回归

- 前置：SPEC-03 清理完成，npm test 全量通过。
- 操作：按 UI 用例既有入口启动看板（uiTest.startup：`atb serve`），浏览器打开首页，执行常规操作（如打开一个项目面板、切换视图）。
- 预期：页面正常加载、无控制台未定义名字报错、操作正常——清理动的是 application 装配层，不得影响现有功能。

```code-ref-js
{
  "path": "scripts/tests/ui/board/no-undef-cleanup-board-req-20261203-002.test.mjs",
  "method": "test_SC_3_3_清理死链后看板行为回归"
}
```

#### SC-3.4 死链名字在非测试源码零文本残留

- 前置：SPEC-03 清理完成。
- 操作：把收口阶段的文本级检索收编为可执行用例——对非测试源码（scripts 根、scripts/lib、scripts/web，排除 scripts/tests，文件读取走 litenvi lite-fs 门面并在用例内装配清理）逐行检索 f_renderBanner 及同链清理的 scrollLastLayer、showFile、fileInteractionActions、ATBActions.files。
- 预期：五个死链名字零命中——引擎对「解构后成 undefined 值」等形态不报（no-undef 管不到），文本级检索补上这个盲区。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_3_4_死链名字在非测试源码零文本残留"
}
```

### SPEC-04 接线位置先评估，改公共工厂先交人工

规格原文（与 README 逐字一致，供上报映射核对）：**SPEC-04 接线位置先评估，改公共工厂先交人工**：规则加在哪里由开发评估后写入 design.md；评估结论：本仓库 eslint.config.mjs 调用的 atb-eslint-plugin 公共工厂没有 no-undef 与全局声明的现成开关。接线优先复用工厂既有开关，工厂没有适用开关时在本仓库 eslint.config.mjs 内追加配置块完成；两条途径都不改 atb-eslint-plugin 插件仓库——若评估后确需修改插件公共工厂（跨仓库改动），本条目在实施前停下交人工决定，未获同意不得动插件。

#### SC-4.1 接线只落在本仓库，未动插件仓库

- 前置：实现完成。
- 操作：核对本次改动文件清单与 eslint.config.mjs 内容；核对 atb-eslint-plugin 在本次改动中无差异（包括本仓库 node_modules 安装副本与 ../atb-eslint-plugin 源仓库）。
- 预期：接线通过本仓库 eslint.config.mjs 内追加配置块（或工厂既有开关）实现，评估结论与最终位置已写入 design.md；插件仓库零改动。若出现未经人工明确同意的插件改动，即不符合本规格。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_4_1_接线落在本仓库配置_工厂保持无no_undef接线"
}
```

#### SC-4.2 不以关闭规则、忽略项或缩小扫描范围换取通过

- 前置：实现完成，lint 处于通过状态。
- 操作：检查 eslint.config.mjs 与全部源码改动：① no-undef 是否保持 error 且无 'off'/'warn' 降级、无按文件关闭；② 是否新增了 ignores、eslint-disable（针对 no-undef）或收窄检查范围的 files/忽略配置；③ scripts 根目录脚本、scripts/lib、scripts/web、scripts/tests 是否仍在受管面内。
- 预期：①②均不存在，③全部仍在检查范围内——lint 通过是「全量源码无未定义名字」的真实结果，不是豁免的结果。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_4_2_no_undef无降级无忽略且受管面全在检查范围内"
}
```

#### SC-4.3 受管源码无 no-undef 豁免注释

- 前置：实现完成，lint 处于通过状态。
- 操作：引擎不会报豁免注释本身，把收口阶段的 diff 核验收编为可执行用例——对全部受管 JS 源码（含测试，文件读取走 litenvi lite-fs 门面并在用例内装配清理）逐行做文本级扫描，查找针对 no-undef 的 eslint-disable 豁免注释。
- 预期：零条针对 no-undef 的 eslint-disable（其他规则的既有豁免不受影响）；no-undef 在配置中保持 error。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC_4_3_受管源码无no_undef豁免注释"
}
```
