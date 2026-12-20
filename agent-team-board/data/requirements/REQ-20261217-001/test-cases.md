# 测试用例 — REQ-20261217-001 接入页面全局写入检查并整改看板浏览器桥接

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

- 总数：新增 6 个具名红灯用例（SC-01×2、SC-02、SC-03、SC-04、SC-05，对应 README「规格」SPEC-01～SPEC-05），经 code-ref-js 引用块登记；实现合入前全部断言红灯（规则未接线、依赖未升级、桥接未迁移、boardPerf 仍为可写裸数组），实现合入后转绿。**再分析轮（2026-12-19，开发交回后）修订记录**：① SC-05 探针取值改为 `results[0].messages`（登记版误取返回数组，见 SC-05 用例块）；② 影响表如实修订——SC-4.1 与 REQ-20261210-001 SC-05 的镜像断言随工厂新入参补 `browserGlobalEntries`；③ REQ-20261202-002 SC-03 按 1.3.0 全局定时器禁令修订（本地别名放行口径），登记引用块与领取时记录逐字一致、不在本轮重复红灯核验。
- 文件与形态：
  - 配置接线与探针用例并入 config 分区约定守护文件（分区规则 `atb/no-undeclared-entry-in-test` 要求 config 分区测试用约定守护名，故不另建文件）：`scripts/tests/config/eslint.config.test.mjs`（SC-01 接线、SC-02、SC-03、SC-05）与 `scripts/tests/config/package.test.mjs`（SC-01 依赖版本）。
  - SPEC-04 为真实浏览器行为用例：`scripts/tests/ui/tasks/board-perf-readonly-req-20261217-001.test.mjs`（新文件，litenvi lite-browser 装配，页面内经 globalThis 读取诊断入口，测试侧只读不写——`window.boardPerf` 已被插件登记为页面只读诊断出口，测试不做写尝试）。
- 执行命令：
  - `node --test scripts/tests/config/eslint.config.test.mjs`（登记时：既有 32 例继续通过 + 本单 4 例红灯；再分析轮现状：36 例全绿，既有守卫中 SC-4.1 与 REQ-20261210-001 SC-05 已随接线镜像修订，REQ-20261202-002 SC-03 已按 1.3.0 口径修订，见下方影响表与修订记录）
  - `node --test scripts/tests/config/package.test.mjs`（既有 10 例继续通过 + 本单 1 例红灯）
  - `node --test scripts/tests/ui/tasks/board-perf-readonly-req-20261217-001.test.mjs`（本单 1 例红灯）
  - lint 校验：`npm run lint`（0 错误 0 警告）
- 规格维度对应：
  - SPEC-01（依赖接入与规则接线）：SC-01（两个用例：依赖版本 + 生效配置接线）
  - SPEC-02（页面全局登记）：SC-02
  - SPEC-03（可迁移桥接改模块导入）：SC-03
  - SPEC-04（诊断入口只读）：SC-04
  - SPEC-05（未登记调试全局被拒绝）：SC-05
- 用例影响（v2 反查口径：按被改动入口反查全部调用方）：

| 既有用例 | 文件/方法 | 是否受影响 | 核查依据与动作 |
| --- | --- | --- | --- |
| 详情耗时诊断用例组（EXPECT-04 读 window.boardPerf） | scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs | 读取面不受影响 | 该用例只读 `window.boardPerf` 数组（length / at(-1) / 字段读取），SPEC-04 只改暴露形态为只读快照，读取结果不变；实现合入后须回归本文件确认，不修订 |
| 根配置守护用例（SC-1.x～SC-4.x 等 32 例） | scripts/tests/config/eslint.config.test.mjs 既有用例 | SC-4.1 与 REQ-20261210-001 SC-05 受影响（已修订）；其余不受影响 | SPEC-01 接线是新增规则块，`createConfig()` 既有块的断言均为独立块或 presence 断言，无排他清单；但两处「工厂产出与根配置一致」的镜像断言（SC-4.1 的工厂镜像、REQ-20261210-001 SC-05 的 deepEqual 镜像）需随工厂新入参同步补 `browserGlobalEntries`，已按既有「修订」先例在镜像里取根配置接线块透传的同一份 entries（避免两处清单漂移），修订后实测全部继续通过；其余用例本轮实测继续通过 |
| REQ-20261202-002 SC-03（真实定时器探针用例） | scripts/tests/config/eslint.config.test.mjs / testRealTimerInTestReported | 受影响（已修订，依据见该单 test-cases.md「用例影响与修订」2026-12-19 行） | 本单接入的 atb-eslint-plugin 1.3.0 新增「测试文件禁直调全局定时器」检查，对该单登记时放行的合规探针二「竞赛里直调 setTimeout」「直调 setImmediate 让出」两行各报 1 条 error；修订口径：竞赛睡眠与让出改取原生定时器本地别名（规则的本地别名放行口径），放行面守护语义不变，闸门行预期改为 2 条 error。修订后该单三条登记用例全绿 |
| 清单守护用例 | scripts/tests/config/package.test.mjs 既有 10 例 | 不受影响 | 升级 devDependencies.atb-eslint-plugin 版本不改 bin/scripts/exports/锁形态断言；「清单登记与真实依赖字段一致」守护（SC-04 生态依赖锁形态）要求登记键同步改为 1.3.0——本单实现同步登记键后继续通过，本轮实测既有用例全部通过 |
| i18n / md-rich / case-ref / diff-view 相关浏览器用例 | scripts/tests/ui 下相关文件 | 不受影响 | SPEC-02 登记放行不改这些入口的读写语义，仅 doc-view.js 挂载写法从 IIFE 形参别名改为显式 window/globalThis 写入，行为不变；实现合入后按 design「验证面」抽查 |

- 场景登记说明：本单是「规则接入 + 登记整改」面条目，五个规格各对应可执行验收口径；README「背景」表的盘点即登记内容的事实依据（行号以 2026-12-19 工作区核对为准）。

## 具体用例

### SPEC-01 依赖接入与规则接线

规格原文：**SPEC-01 依赖接入与规则接线**：`package.json` 的 `devDependencies.atb-eslint-plugin` 升级到含 `atb/no-unregistered-browser-global-export` 的精确正式版本（本单按 1.3.0 接入；如后续需更高版本，同步修订本单用例），`package.json` 顶部「依赖写法登记」的 `devDependencies.atb-eslint-plugin` 行同步改为同一版本，`package-lock.json` 一起更新；根 `eslint.config.mjs` 的工厂调用传入 `browserGlobalEntries` 登记清单，使生效配置在 `scripts/web` 的 JS 与 TS 两个文件家族以 `error` 接线该规则并透传 `browserDir: 'scripts/web'` 与登记清单。

##### SC-01 依赖版本与生效配置接线

先正常流程后异常流程：依赖已升级且登记同步、生效配置 error 接线并透传 browserDir 与登记清单（正常）；依赖未升级或登记键不同步、规则未接线（异常，即当前红灯形态）。

```code-ref-js
{
  "path": "scripts/tests/config/package.test.mjs",
  "method": "test_依赖接入含页面全局写入检查的插件版本"
}
```

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC01_浏览器全局导出规则以error接线并透传登记清单"
}
```

### SPEC-02 页面全局登记

规格原文：**SPEC-02 页面全局登记**：`scripts/web` 受管源码（`*.min.js` 厂商产物除外）对页面全局的自定义接口写入仅限上表登记清单，在 `browserGlobalEntries` 按「文件 + 精确属性名 + 用途说明（含调用方）」逐条登记：`ATBI18N`（i18n.js）、`ATBMdRich`（md-rich.js）、`ATBCaseRef`（case-ref.js）、`ATBDiffView`（diff-view.js）、`ATBDocView`（doc-view.js）、`pkg_ATBBuild`（build.js）、`pkg_ATBCommands`（commands.js）、`ATBActions`（actions/bridge.mjs）、`boardPerf`（actions/http.mjs）。登记入口仅在其登记文件内放行写入；其余任何未登记写入一律由规则报错。`doc-view.js` 的 IIFE 形参别名挂载（`global.ATBDocView`）改为可静态确定的显式写法（`window.ATBDocView` / `globalThis.ATBDocView`），保证规则可见；各入口在登记文件内按现行双通道写法保留 `window.` 与 `globalThis.` 两条写入（同一属性两处写入均属同一登记属性名）。

##### SC-02 受管源码全量无未登记写入

先正常流程后异常流程：接线后全量 lint 零本规则诊断（正常）；接线缺登记项或有残留写入（异常——本用例同时以「规则已接线」前置断言排除空洞通过）。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC02_页面全局实际写入全部落在登记清单内"
}
```

### SPEC-03 可迁移桥接改模块导入

规格原文：**SPEC-03 可迁移桥接改模块导入**：`scripts/web/actions/` 目录内的 ES 模块之间不再经 `window.ATBActions` / `window.pkg_ATBCommands` / `window.pkg_ATBBuild` 互调，改为对同目录域模块的具名导入（`bridge.mjs` 自身的挂载语句除外）；经典脚本（`app.js`、`commands.js`、`build.js`、`doc-view.js`、`i18n.js`、`md-rich.js`、`case-ref.js`、`diff-view.js`）无法导入模块，经全局消费正式接线入口的用法保留。

##### SC-03 actions 域模块间不经页面全局互调

先正常流程后异常流程：模块间具名导入、仅 bridge.mjs 挂载语句经全局（正常）；模块内残留 window.ATBActions / window.pkg_ATB* 消费（异常，即当前红灯形态）；同时核对 ATBActions 挂载入口已登记。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC03_actions域模块间不经页面全局互调"
}
```

### SPEC-04 诊断入口只读

规格原文：**SPEC-04 诊断入口只读**：`window.boardPerf` 只暴露诊断记录的只读快照——以「getter 访问器 + 无 setter + 冻结快照」形态暴露在 window 上（从机制上排除 push、元素改写与整体重新赋值生效；写操作要么抛错要么落在被丢弃的副本上，口径以「写后读取不变」为准）；真实详情加载仍照常往内部记录追加，记录经全局可读，`requestId` / `requestMs` / `renderMs` 字段语义与 BUG-20261203-005 用例不变。

##### SC-04 boardPerf 只读快照暴露

先正常流程后异常流程：真实详情加载产生记录、记录可读且 requestId 契约保持、暴露形态为只读访问器 + 冻结快照（正常）；boardPerf 仍为可写裸数组、快照未冻结（异常，即当前红灯形态）。浏览器真实行为用例，页面内只读不写（插件已登记 window.boardPerf 为页面只读诊断出口，测试不做写尝试）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/board-perf-readonly-req-20261217-001.test.mjs",
  "method": "testBoardPerfGlobalExposedAsReadOnlySnapshot"
}
```

### SPEC-05 未登记调试全局被拒绝

规格原文：**SPEC-05 未登记调试全局被拒绝**：以用例证明在 `scripts/web` 下未登记的自定义全局写入会被生效配置拒绝——对虚拟探针文件（`filePath` 落在 `scripts/web` 下）执行 lint，`window.__开头的调试属性` 等未登记写入报 `atb/no-unregistered-browser-global-export` 错误；登记入口在其登记文件内的写入不报该规则错误。

##### SC-05 探针被拒绝与登记入口放行

先正常流程后异常流程：登记文件内登记属性写入零本规则诊断（正常）；scripts/web 下未登记调试全局写入被拒绝恰好一次（异常路径，当前因规则未接线而红灯）。取值写法：flat ESLint API 的 `lintText` 返回结果数组，用例取 `results[0].messages` 后再按规则名过滤（与同文件 SC-1.1 先例同口径）——登记版的探针曾误对返回数组直接取 `.messages`（恒 TypeError、红灯原因错位），开发轮已按本条修订为 `probe[0].messages` 取值，预期语义不变。

```code-ref-js
{
  "path": "scripts/tests/config/eslint.config.test.mjs",
  "method": "test_SC05_未登记调试全局被拒绝且登记入口放行"
}
```
