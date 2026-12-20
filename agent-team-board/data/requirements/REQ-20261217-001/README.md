# REQ-20261217-001 接入页面全局写入检查并整改看板浏览器桥接

- 状态：submitted（待人工接受）
- 创建：2026-12-17T01:33:16.482Z

## 描述

上游依赖为 atb-eslint-plugin 的 REQ-20261217-001（规则 atb/no-unregistered-browser-global-export，已随 atb-eslint-plugin 1.3.0 发布）。本单在 Status Board 看板仓库接入该规则：升级依赖、按「文件 + 精确属性名」登记看板页面的正式全局接线入口、把可以改成模块导入的桥接改掉，并把诊断入口 boardPerf 收敛为只读副本。使用包含该规则的版本后验收。

## 背景

看板前端 `scripts/web` 是「经典脚本 + ES 模块」混合形态：`index.html` 直接加载 `app.js`、`commands.js`、`build.js`、`i18n.js`、`md-rich.js`、`case-ref.js`、`diff-view.js`、`doc-view.js` 等经典脚本（无法用 `import`，只能经页面全局互通），另有 `actions/bridge.mjs` 以 ES 模块把各域业务 action 挂到 `window.ATBActions` 供经典脚本委托。这批全局挂载就是看板的正式页面接线。

现状盘点（2026-12-19 在工作区逐文件核对）：

| 全局属性 | 写入文件（行号） | 写法 | 主要消费方 |
| --- | --- | --- | --- |
| `ATBI18N` | `scripts/web/i18n.js:3946-3947` | `window.ATBI18N` + `globalThis.ATBI18N`（双通道，globalThis 供 Node 测试直测） | `build.js`、`md-rich.js`、`case-ref.js`、`actions/build.mjs` |
| `ATBMdRich` | `scripts/web/md-rich.js:237-238` | `window.ATBMdRich` + `globalThis.ATBMdRich` | `app.js`（globalThis 可选链调用 enhance） |
| `ATBCaseRef` | `scripts/web/case-ref.js:570-571` | `window.ATBCaseRef` + `globalThis.ATBCaseRef` | `app.js`（globalThis 可选链调用） |
| `ATBDiffView` | `scripts/web/diff-view.js:319-320` | `window.ATBDiffView` + `globalThis.ATBDiffView` | `app.js`、`build.js` |
| `ATBDocView` | `scripts/web/doc-view.js:93` | `global.ATBDocView`（IIFE 形参 `global`，实参为 `typeof window !== 'undefined' ? window : globalThis`——写法经条件表达式别名，规则不可静态追踪） | `app.js` |
| `pkg_ATBBuild` | `scripts/web/build.js:1476` | `window.pkg_ATBBuild` | `app.js`、`actions/board.mjs`、`actions/app.mjs` |
| `pkg_ATBCommands` | `scripts/web/commands.js:404` | `window.pkg_ATBCommands` | `app.js`、`actions/app.mjs` |
| `ATBActions` | `scripts/web/actions/bridge.mjs:22` | `window.ATBActions = { … }`（对象字面量聚合 15 个域） | `app.js`、`commands.js`、`build.js`、`doc-view.js`，以及 `actions/*.mjs`（holds、items、tasks、settings、board、app 等模块内部互调也经全局） |
| `boardPerf` | `scripts/web/actions/http.mjs:60` | `window.boardPerf = window.boardPerf || []` 再 `.push`（可变数组） | 浏览器测试（`scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs`）与人工 devtools 排障 |

厂商压缩产物（`gitgraph.umd.min.js` 写 `GitgraphJS`、`mermaid.min.js` 写 `fastdomPromised` 等）属于 ESLint 工厂的 `*.min.js` 内置忽略范围，不在受检与登记之列。

## 痛点

- 检测缺失：在 `scripts/web` 里随手把调试对象挂上 `window`（未登记的调试全局）没有任何拦截，任何人都可以开出绕过模块边界的暗道；等上游规则接入前，这类写入静态检查完全看不到。
- 消费混乱：`actions/*.mjs` 本身是 ES 模块，模块之间却经 `window.ATBActions` 互调（如 `items.mjs`、`holds.mjs`、`tasks.mjs`、`settings.mjs`），本可直接具名导入的桥接也走了全局，放大了全局面的面积。
- 诊断入口可写：`window.boardPerf` 是裸可变数组，任何页面代码（或控制台误操作）都能往里写任意内容、清空或覆盖记录，诊断数据不可信。
- 登记缺失：正式接线入口没有集中按「文件 + 属性名 + 用途」登记，正式接线与临时暗道无法区分。

## 规格

- **SPEC-01 依赖接入与规则接线**：`package.json` 的 `devDependencies.atb-eslint-plugin` 升级到含 `atb/no-unregistered-browser-global-export` 的精确正式版本（本单按 1.3.0 接入；如后续需更高版本，同步修订本单用例），`package.json` 顶部「依赖写法登记」的 `devDependencies.atb-eslint-plugin` 行同步改为同一版本，`package-lock.json` 一起更新；根 `eslint.config.mjs` 的工厂调用传入 `browserGlobalEntries` 登记清单，使生效配置在 `scripts/web` 的 JS 与 TS 两个文件家族以 `error` 接线该规则并透传 `browserDir: 'scripts/web'` 与登记清单。
- **SPEC-02 页面全局登记**：`scripts/web` 受管源码（`*.min.js` 厂商产物除外）对页面全局的自定义接口写入仅限上表登记清单，在 `browserGlobalEntries` 按「文件 + 精确属性名 + 用途说明（含调用方）」逐条登记：`ATBI18N`（i18n.js）、`ATBMdRich`（md-rich.js）、`ATBCaseRef`（case-ref.js）、`ATBDiffView`（diff-view.js）、`ATBDocView`（doc-view.js）、`pkg_ATBBuild`（build.js）、`pkg_ATBCommands`（commands.js）、`ATBActions`（actions/bridge.mjs）、`boardPerf`（actions/http.mjs）。登记入口仅在其登记文件内放行写入；其余任何未登记写入一律由规则报错。`doc-view.js` 的 IIFE 形参别名挂载（`global.ATBDocView`）改为可静态确定的显式写法（`window.ATBDocView` / `globalThis.ATBDocView`），保证规则可见；各入口在登记文件内按现行双通道写法保留 `window.` 与 `globalThis.` 两条写入（同一属性两处写入均属同一登记属性名）。
- **SPEC-03 可迁移桥接改模块导入**：`scripts/web/actions/` 目录内的 ES 模块之间不再经 `window.ATBActions` / `window.pkg_ATBCommands` / `window.pkg_ATBBuild` 互调，改为对同目录域模块的具名导入（`bridge.mjs` 自身的挂载语句除外）；经典脚本（`app.js`、`commands.js`、`build.js`、`doc-view.js`、`i18n.js`、`md-rich.js`、`case-ref.js`、`diff-view.js`）无法导入模块，经全局消费正式接线入口的用法保留。
- **SPEC-04 诊断入口只读**：`window.boardPerf` 只暴露诊断记录的只读快照——以「getter 访问器 + 无 setter + 冻结快照」形态暴露在 window 上（从机制上排除 push、元素改写与整体重新赋值生效；写操作要么抛错要么落在被丢弃的副本上，口径以「写后读取不变」为准）；真实详情加载仍照常往内部记录追加，记录经全局可读，`requestId` / `requestMs` / `renderMs` 字段语义与 BUG-20261203-005 用例不变。
- **SPEC-05 未登记调试全局被拒绝**：以用例证明在 `scripts/web` 下未登记的自定义全局写入会被生效配置拒绝——对虚拟探针文件（`filePath` 落在 `scripts/web` 下）执行 lint，`window.__开头的调试属性` 等未登记写入报 `atb/no-unregistered-browser-global-export` 错误；登记入口在其登记文件内的写入不报该规则错误。

## 界面展示

本单不涉及界面改动：接入的是 ESLint 静态检查规则、依赖版本与登记清单；代码整改只改「全局挂载方式与模块导入方式」，不改页面布局、控件与交互；`boardPerf` 是 devtools 诊断入口，不是界面元素，其只读语义不影响任何用户可见状态。全部整改以 lint 结果、既有浏览器用例（BUG-20261203-005 详情耗时用例等）与本单用例验证，因此不提供 `ui-demo.html` 演示。

## 验收标准

- [ ] 生效配置在 `scripts/web` 的 JS 与 TS 文件家族以 error 接线 `atb/no-unregistered-browser-global-export`，依赖为含该规则的 atb-eslint-plugin 精确版本，写法登记同步。
- [ ] `browserGlobalEntries` 覆盖上表全部正式接线入口（文件 + 属性名 + 用途与调用方），`scripts/web` 受管源码 lint 全量通过（0 错误 0 警告），无未登记写入残留。
- [ ] `actions/*.mjs` 模块间不再经 `window.ATBActions` / `window.pkg_ATB*` 互调（`bridge.mjs` 挂载语句除外）。
- [ ] `window.boardPerf` 只读：写操作不影响后续读取，真实详情加载记录照常累计（BUG-20261203-005 既有用例不回归）。
- [ ] 探针用例证明 `scripts/web` 下未登记调试全局写入被规则拒绝、登记入口在登记文件内放行。
- [ ] `npm run lint` 与本单关联用例（含 `scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` 回归）通过。
