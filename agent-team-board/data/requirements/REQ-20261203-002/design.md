# 设计 — REQ-20261203-002 启用 ESLint 未定义名字检查（no-undef），防止删除模块后遗留悬空引用

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

（2026-12-04 手工分析补齐。当天看板 AI 分析 loop 停摆，本节全部结论来自对仓库现状的只读核实，未改任何源码或配置。）

连续两次同类缺陷说明这不是个别疏漏，而是检查能力缺口：

- BUG-20261202-031（已核实存在，状态 done）：删除发布模块后，server.mjs 里残留悬空的 ReleaseConflictError 引用，版本类接口的业务报错全部变成 500。
- BUG-20261203-007（已核实存在，状态 done）：release-apple.mjs 拆出 beta-apple.mjs 时漏搬 2 个常量（DEFAULT_APP_REPO、ASC_CONFIG_PATH）和 2 个文件私有函数（f_runTool、f_derToJwsRaw），内测推送一发起就报「DEFAULT_APP_REPO is not defined」。该单设计文档明确记录：模块顶层没执行到这些名字，import 不报错、lint 也不报——因为项目 lint 未开未定义变量检查。

共同根因：模块删除或搬移留下悬空引用 → import 阶段不报错、lint 阶段不报错（项目 lint 未启用 no-undef）→ 直到运行到那条路径才炸。现在还有第三个实例在场：scripts/web/app.js 第 75 行引用已不存在的 f_renderBanner（核实结论见下文「存量 f_renderBanner 问题的核实结论」）。

现状证据（只读核实，2026-12-04）：

- lint 入口：package.json 的 `lint` script 为 `eslint . --max-warnings 0`，`pretest` 先跑 lint——lint 失败会连带挡住 npm test。
- 配置接线：eslint.config.mjs 调用 atb-eslint-plugin 的公共工厂（`atb-eslint-plugin/config.mjs` 的 createConfig，仓库布局契约 v2）产出 flat config；文件内还导出了项目自己的 createConfig()，供内存夹具装配同一套配置。
- 工厂开关：插件是本地依赖 `file:../atb-eslint-plugin`，源码在 ../atb-eslint-plugin/scripts。工厂 createConfig 只支持十个参数（testDir、libDir、depsDir、buildToolDir、packageJsonPath、hooksDir、skillsDir、uiTest、deniedModules、requireItemNumberInTest），传入未知参数直接抛 TypeError；插件源码与全部规则文件里没有任何 no-undef 接线，工厂产出的 languageOptions 只有 ecmaVersion，没有 globals 声明。
- 基线实测：2026-12-04 在本仓库运行 npm run lint 通过——f_renderBanner 悬空引用在场而 lint 不报，规则缺口属实。
- 可复用依赖：globals@17.14.0 已在 devDependencies（环境全局预设库，ESLint 官方文档声明 browser / node 全局的标准搭配）；eslint 为 9.39.4。

## 方案草案

最终实现由开发定，以下给出分析核实到的评估依据与候选方式。

### 工厂开关评估结论

atb-eslint-plugin 公共工厂**没有** no-undef 与全局声明的现成开关（见背景证据）：参数清单里没有任何相关项，未知参数会被工厂拒绝，插件源码里搜不到 no-undef。「优先用工厂既有开关」这条路没有现成落点；不改插件的可行接线只剩在本仓库配置里追加配置块。若要走「给工厂加开关」的路，属跨仓库改动，见「风险与边界」。

### 接线方式候选

- **候选 A（推荐）：本仓库配置内追加配置块。** 在 eslint.config.mjs 的项目内 createConfig() 里，把工厂返回的 flat config 数组与追加块按序拼接（flat config 是数组，按序合并、后者补充前者）。追加块按运行环境分片：scripts/web 下的文件（经典脚本与 actions/*.mjs 模块都在浏览器运行）声明浏览器全局；其余受管 JS（scripts 根目录脚本、scripts/lib、scripts/tests，目录通配自然覆盖 hooks/、commands/ 下今后出现的脚本）声明 Node 全局。规则统一 `no-undef: 'error'`。全局名单用既有 globals 包的 browser / node 预设（必要时并入 es 系列预设补齐较新的内置对象），以实际 lint 结果为准增补，不新增依赖。追加块放进项目内 createConfig() 而不是绕过它另写，是为了让内存夹具、磁盘配置和 scripts/tests/config/eslint.config.test.mjs 守护测试取到的配置同源。
- **候选 B：给 atb-eslint-plugin 工厂加开关**（如「环境全局声明」参数，由工厂产出 no-undef 块）。所有接入项目受益，但插件是独立仓库，属跨仓库改动——必须先交人工决定；若人工同意，应在插件仓库立条目交付后，本条目再切换到开关接线。

### 浏览器全局环境声明方式

- scripts/web 下两类文件都在浏览器运行：index.html 直挂的经典脚本（app.js、commands.js、build.js、doc-view.js、i18n.js 等）与 actions/*.mjs ES module（经 bridge.mjs 挂到 window.ATBActions）。两者用同一组浏览器全局（globals.browser 一类预设）。
- no-undef 只管「裸名字未定义」，属性访问不在管辖内：window.ATBActions.files 这类链式属性既不会被误报，也不会被查出（files 键缺失是运行期问题，不归本规则管）。
- doc-view.js 里的 `global` 是 IIFE 形参（实参 `typeof window !== 'undefined' ? window : globalThis`），不是未定义名字，不受影响。
- 若个别 web 纯逻辑文件同时被 Node 侧引入并使用全局，以实跑 lint 结果为准对该文件细化声明；不为此关闭规则或加忽略。

### 存量 f_renderBanner 问题的核实结论

（以下全部为 2026-12-04 只读核实的事实。）

- 引用点：scripts/web/app.js 第 75 行 `renderBanner: (...args) => f_renderBanner(...args)`——app.js 把显示能力以端口表传给 application action。
- 定义点：全仓库（scripts、hooks、commands）没有任何 f_renderBanner 定义。git 历史确认 `function f_renderBanner` 随提交 3d417870（REQ-20261201-005：删除已隐藏的讨论、文件、营销、发布、增长数据各模块）一并删除；同一提交删除了 scripts/web/banner.js 与 scripts/web/actions/files.mjs，并从 scripts/web/actions/bridge.mjs 第 20 行的 window.ATBActions 挂载表里移除了 files 键。
- 调用链追迹：app.js:75 端口 → scripts/web/actions/application.mjs 第 19 行从端口解构 renderBanner → 只在 application.mjs 第 128-135 行的 fileInteractionActions() 里转发给 window.ATBActions.files.createFilesActions（连同 scrollLastLayer、showFile——这两个名字 app.js 也已不再提供，解构后是 undefined 值而非未定义名字，no-undef 管不到）→ bridge.mjs 挂载表已无 files 键，window.ATBActions.files 是 undefined → application.mjs 第 435 行的 `get files()` 是这条链的唯一入口，而全 web 目录检索不到该 getter 的任何读取方。
- 结论：f_renderBanner 是悬空引用，但**当前调用路径不可达**——没有代码读 files getter，即使有也会先在 window.ATBActions.files.createFilesActions 处 TypeError。今天不影响运行，属于删模块后的死代码遗留；一旦将来有人恢复 files 域接线，它就会复现成 BUG-20261203-007 同款的运行期故障。
- 修复思路（最终由开发定）：按「文件模块已被 REQ-20261201-005 有意删除」的事实做**整链清理**，而不是把函数补回来。清理对象：app.js:75 的 renderBanner 端口项、application.mjs 端口解构里的 renderBanner（连同已无来源的 scrollLastLayer、showFile）、fileInteractionActions() 与 get files()。动手前全库检索确认无隐藏消费方，清理后靠既有 unused 类规则与 npm test 回归兜底。启用规则后若红态清单里还有 f_renderBanner 之外的悬空名字（本次分析未做全库推演，无法预列），按同一原则逐个核实处理：能删则删整链、该补则按原行为补，不得只删引用消报错。

### 开源选型（REQ-20260909-015）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

本单结论：不新增开源库。使用仓库既有 devDependencies——eslint 9.39.4（no-undef 是它的核心规则）与 globals 17.14.0（环境全局预设，MIT）；无新增依赖登记，无需更新 licenses.md。

## 风险与边界

- **误报风险**：全局声明不全或环境分片划错（例如漏声明 Node 全局、把测试目录错挂浏览器环境）会让 lint 大面积误报，把真实问题淹没。对策：按目录环境分片、用 globals 预设全集起步；接线后立刻全量 lint 逐条消化——缺声明的补声明，真悬空的进 SPEC-03 流程核实。全程不得关闭规则、加 ignores / eslint-disable 或收窄 files 范围来消音（这是 SPEC-02 / SPEC-04 的硬约束，与 `--max-warnings 0` 的既有口径一致）。
- **存量暴露面**：启用后红态清单可能超出 f_renderBanner 一处（含测试目录里的历史遗留），修复面可能超出本单预期。处理顺序是先列全清单、逐个核实、再统一修复，避免边开规则边打地鼠。
- **跨仓库边界**：本条目不改 ../atb-eslint-plugin 与 node_modules 内的插件副本；「给工厂加开关」必须在人工明确同意后另立条目实施，本条目等待其交付后再切换接线。
- **配置守护一致性**：scripts/tests/config/eslint.config.test.mjs 真实加载根配置并断言关键块（现有断言用 some/find，追加块不影响其通过）；接线追加块后应在该守护测试同步补一条对 no-undef 块的断言（开发阶段完成），防止配置日后被无声回退。
- **范围约束**：不改任何业务行为（SPEC-03 死链清理除外）、不引入新检查工具、不调整其他 lint 规则；npm test 全量必须继续通过。

## 实施记录（2026-12-04 开发阶段补齐）

### 接线结论（SPEC-04 落地）

按方案草案候选 A 实施：**全部接线落在本仓库 eslint.config.mjs 的 createConfig() 返回数组上**，工厂产出数组在前、追加块在后拼接（flat config 按序合并）。atb-eslint-plugin 仓库零改动（收口时以 `git -C ../atb-eslint-plugin status --porcelain` 为空、`node_modules/atb-eslint-plugin` 符号链接直指源仓库共同佐证）；工厂源码不含 no-undef 一词，由用例 SC-4.1 持续断言。

### 实际追加的分片块（eslint.config.mjs）

追加三个 `no-undef: 'error'` flat config 块，全局名单用既有 devDependencies 的 globals 17.14.0 预设，不新增依赖：

1. **浏览器分片** `scripts/web/**/*.js|mjs|cjs` → `globals.browser + globals.es2025`（es2025 补齐 Promise、Map、Symbol 等语言内置对象，与工厂 `ecmaVersion: 'latest'` 对齐）。
2. **Node 分片** `*.js|mjs|cjs`（仓库根，含 eslint.config.mjs）、`scripts/*.js|mjs|cjs`（scripts 根目录脚本）、`scripts/lib/**`、`scripts/tests/**`、`hooks/**`、`commands/**`（目录通配，今后出现 JS 脚本自动纳入）→ `globals.node + globals.es2025`。
3. **UI 用例页面片段分片**（接线全量消化时按实际红态增补，SPEC-02「项目自定义全局按现状声明」授权）：`scripts/tests/ui/**` 与两个页面夹具 helper `scripts/tests/lib/lite-board.mjs`、`scripts/tests/lib/req-selectors.mjs` → Node 全局 + 浏览器全局 + es2025 + 看板页面自定义全局。原因：UI 用例在 `page.evaluate` / `waitForFunction` 回调里写**页面环境**代码（document、window、getComputedStyle、requestAnimationFrame、DOM Node 等 254 处既有真实用法），这些回调执行在浏览器里而非 Node 里，按 Node-only 声明会全部误报；页面自定义全局按 scripts/web 现状核实后如实声明——app.js 顶层 binding：`state`（app.js:158）、`f_applicationActions`（:5）、`f_renderDrawer`（:2491）、`f_activateDrawerTab`（:2624）、`f_showUiDemoLoading/Frame/Failed`（:5692/:5698/:6648）。

未使用任何 eslint-disable、ignores、规则降级或范围收窄（SC-4.2 用例持续断言）；扫描范围与接线前完全一致（全部受管 JS 都有 no-undef error 生效，SC-4.1 用例对四类受管面逐点断言）。

### 接线后、清理前的真实红态存证（SC-3.1）

接线完成、死链未清理时运行 `npm run lint` 的真实输出（当年现场，直接留痕）：

```
/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-002/scripts/web/app.js
  75:32  error  'f_renderBanner' is not defined  no-undef

✖ 1 problem (1 error, 0 warnings)
```

首轮全量红态（仅浏览器/Node 两分片、UI 片段分片未增补时）共 255 errors：其中 254 处为上述 evaluate 页面片段与页面自定义全局的误报（95 document、40 state、38 window、37 getComputedStyle、15 f_applicationActions、10 requestAnimationFrame、6 f_renderDrawer、4 Node、2 location、3 f_showUiDemo*、1 f_activateDrawerTab、1 DataTransfer），逐一核实全部属于页面环境真实用法，按分片增补消化；真正悬空的只有 f_renderBanner 这 1 处——与 design 核实结论一致，未发现 f_renderBanner 之外的新悬空引用。

### 死链清理（SPEC-03 落地）

按 design 核实结论整链清理，四处置点与全库检索（f_renderBanner / scrollLastLayer / showFile / fileInteractionActions / ATBActions.files 均零残留，仅测试文件注释与 SC-3.1 复现串提及）：

1. `scripts/web/app.js` 原 75 行：`renderBanner: (...args) => f_renderBanner(...args)` 端口项——删除。
2. `scripts/web/actions/application.mjs` 端口解构：`renderBanner, scrollLastLayer, showFile`（已无来源的三个名字）——删除。
3. `scripts/web/actions/application.mjs` `fileInteractionActions()`（window.ATBActions.files.createFilesActions 中转）——整个函数删除。
4. `scripts/web/actions/application.mjs` 返回对象 `get files()`（该链唯一入口，全库无读取方）——删除。

清理范围外、已核实但按授权不动刀的两处（留待后续单独立项）：`saveFileSnapshot()`（application.mjs，原仅供 fileInteractionActions 调用，现仅剩返回对象属性这一处引用且全库无消费方；不在 design 清理清单内，lint 未判其无用，保留）与 `initFileBoard`（application.mjs 端口解构后转发给 app action，但 app.js 未提供、app.mjs 亦未消费，属死值转发而非未定义名字，no-undef 管不到）。改动 diff 与本清单一致，未以「只删第 75 行引用」绕过其余死链（SC-3.2 用例断言）。

### 用例可执行化与验证

10 条用例全部登记可执行测试（见 test-cases.md 统计与 code-ref-js）：9 条配置面集中在 `scripts/tests/config/eslint.config.test.mjs`（config 分区约定守护名固定，文件名不含单号，单号在每例注释与用例名），lint 检查经 ESLint 官方入口（`new ESLint({ cwd })` 的 lintFiles / lintText / calculateConfigForFile，真实引擎、真实根配置、真实源码树，全量扫描全文件共享）；SC-3.3 看板回归在 `scripts/tests/ui/board/no-undef-cleanup-board-req-20261203-002.test.mjs`。接线前 9 条配置面用例实测全红（规则未接线）、SC-3.3 绿（死链不可达的回归基线）；接线与清理后 10 条全绿。SC-1.3 的 npm test 全量、SC-3.2 的死名文本检索、SC-4.1/SC-4.2 的插件仓库 git 零差异与 diff 无 eslint-disable 等套件外边缘在收口时核验（见 test-report.md）。
