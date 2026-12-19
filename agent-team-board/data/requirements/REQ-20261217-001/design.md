# 设计 — REQ-20261217-001 接入页面全局写入检查并整改看板浏览器桥接

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

看板前端是经典脚本 + ES 模块混合形态，正式页面接线靠一批 `window.*` 全局挂载（盘点见 README「背景」表）。上游 atb-eslint-plugin 1.3.0 新增规则 `atb/no-unregistered-browser-global-export`（上游单 REQ-20261217-001）：浏览器源码目录里对页面全局写自定义接口，未在项目配置按「文件 + 精确属性名」登记的一律报错。本单把该规则接入本仓库并完成配套整改。

## 方案

（技术选型、接口设计、影响面）

1. **依赖接入（SPEC-01）**：按仓库依赖升级约定（package.json「//」键登记的流程）把 `atb-eslint-plugin` 从 1.2.0 升到 1.3.0（`npm install atb-eslint-plugin@1.3.0 --save-exact`），「依赖写法登记」行与 `package-lock.json` 同步；根 `eslint.config.mjs` 的 `createLayoutConfig({...})` 调用新增 `browserGlobalEntries` 选项透传登记清单。工厂 1.3.0 会在 `browserDir` 配置存在时对 JS / TS 两个文件家族各产出一块 error 规则。
2. **登记清单（SPEC-02）**：`browserGlobalEntries` 共 9 项，每项 `{ file, property, description }`，description 写明用途与调用方（内容照 README 盘点表）。`doc-view.js:93` 的 IIFE 形参别名挂载改为显式 `window.ATBDocView = …` / `globalThis.ATBDocView = …`（IIFE 实参处按浏览器/Node 环境分流，写法保证规则可静态追踪）。登记是「放行写入」，不改变这些入口的读写语义；`t_` 前缀约定本单不新增测试专用前缀入口——`boardPerf` 沿用无前缀公开诊断接口。
3. **桥接迁移（SPEC-03）**：`actions/*.mjs` 内部的 `window.ATBActions.<域>` / `window.pkg_ATB*` 消费改为对同目录域模块的具名导入。同目录模块间现无循环导入先例，若迁移中暴露真实循环依赖，优先调整依赖方向（把被依赖的纯函数下沉），不留全局暗道。经典脚本消费保留。
4. **boardPerf 只读（SPEC-04）**：`actions/http.mjs` 把记录保存在模块内部数组，`i_recordBoardPerf` 照常追加；对 `window.boardPerf` 改为定义只读访问器（`Object.defineProperty(window, 'boardPerf', { get })`，getter 返回内部记录的冻结快照副本，不提供 setter）。写操作要么抛错要么丢弃，「写后读取不变」是验收口径；BUG-20261203-005 用例的字段语义不变。注意测试侧规则（atb/no-observation-data-write-in-test）把 `window.boardPerf` 登记为页面只读诊断出口——测试只读不写，本单用例以「暴露形态 + 快照冻结」断言只读性，不在测试里做写尝试。
5. **验证面**：`npm run lint`（0 错误 0 警告）；本单 5 个新用例（见 test-cases.md，SC-01～SC-05）；回归 `scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs`（boardPerf 字段与累计语义）；`i18n` / `md-rich` / `case-ref` / `diff-view` 相关既有浏览器用例抽查（这些入口只改挂载写法，不改行为）。

**开源选型（REQ-20260909-015）**：本单不新引入开源库，只把已在依赖清单（MIT License）的 atb-eslint-plugin 升级到 1.3.0 使用其新规则，无需新建 licenses.md。

## 风险与边界

- **双通道写法**：`i18n.js` 等文件同时写 `window.X` 与 `globalThis.X`（后者供 Node 测试直测）。两条写入属同一登记属性名，均在登记文件内放行；若规则对 `globalThis` 写入按同一条目放行有歧义，以登记文件 + 属性名匹配为准（上游 SPEC-03）。
- **迁移的循环依赖**：`actions` 域模块数量多（application / app / board / items…），具名导入可能暴露既有隐式环；实现时以行为不变为准，禁止为过 lint 把模块改成运行时动态 `import()` 拿全局替身。
- **boardPerf 消费方**：既有 UI 用例直接读 `window.boardPerf` 数组（含 `.at(-1)`、`.length`、字段读取）——只读快照副本保证这些读取不变；只禁止「经全局写」。
- **不改动**：不重命名任何现有全局属性（避免牵动 index.html 加载顺序与既有用例）；不动 `*.min.js` 厂商产物；不改经典脚本的加载方式（不把 `app.js` 等改成 ES 模块，那属于更大的接线改造，超出本单范围）。
