# 设计 — REQ-20261208-005 no-undef 迁入 atb-eslint-plugin 并默认开启，lite-browser 提供浏览器能力替身与观察接口，ATB 删除自有配置并修正越界的界面测试

> 由分析阶段（AI，RUN-ID run-20261208-112634-8982）按三仓库最终实现核对后补全，给开发阶段直接开工用；人可随时批注。

## 背景

三个仓库分工：`litenvi-node` 提供门面（浏览器能力替身 + 观察接口），`atb-eslint-plugin` 提供规则（no-undef 默认开启、页面回调越界判定），ATB 作为使用方整改（删自有配置、修测试、补页面接线）。前两个仓库的代码**已在本机工作区改完（未提交）**，本文按其最终代码如实记录接口契约；ATB 侧的测试修订在分析阶段已完成大部分，开发阶段做页面接线、配置收敛与收尾。

**跨仓扩展授权记录**（litenvi 技能「能力缺口」条款要求）：仓库所有者在本会话明确允许在 `litenvi-node` 与 `atb-eslint-plugin` 直接实现本单需要的能力（lite-browser 门面、页面端模块、插件规则与工厂参数），不另行建上游单号。分析阶段发现的一个插件缺口（见「风险与未覆盖范围」第 1 条）同属此类授权范围，由开发阶段（或所有者）在插件仓库补齐。

## 三个仓库的最终接口契约（已读源码核对）

### litenvi-node（本机 `/Users/adichou/Documents/src/litenvi-node` 工作区，未提交）

- `scripts/lite-browser.mjs` 默认导出：`t_open({ locale, permissions, headless = true })`（幂等；同模式重复调用返回既有共享实例，异模式确定性重启）、`t_page()`、`t_context()`、`t_close()`；子对象：
  - `t_clipboard`：`t_readText()`、`t_writeText(text)`（透传模式操作页面真实剪贴板）、`t_mock({ text?, writeError?, readError?, writeWait? })`、`t_unmock()`、`t_calls()`（`{ method, text }[]` 独立副本）、`t_reset()`、`t_pendingWrites()`、`t_releaseWrites()`。驱动经共享页 `evaluate` 动态导入页面端模块；页面解析不到模块时报可定位错误（开发接线前即此形态）。
  - `t_events`：`t_watch(types)`、`t_unwatch()`、`t_calls()`（`{ type, defaultPrevented }[]`）、`t_reset()`。
  - `t_timer`：`t_mock()`、`t_unmock()`、`t_tickIntervals()`、`t_fireSingalTimeout()`。
- `scripts/lite-browser-clipboard.mjs`（页面端，独立文件）：默认导出含无前缀 `writeText(text)` / `readText()`（页面生产代码用；透传时查找 `navigator.clipboard` 原样转发）与 `t_mock / t_unmock / t_calls / t_reset / t_pendingWrites / t_releaseWrites`（测试专用）。重复 `t_mock` 是全新内存剪贴板；被替换世界的挂起写入以 AbortError 结束；`t_releaseWrites` 放行并关闭闸门。
- `scripts/lite-browser-events.mjs`（页面端，独立文件）：只有 `t_` 方法；window 冒泡阶段监听；`t_calls` 须先 `t_watch`，`t_unwatch` 后返回空账本；不冒泡的事件类型（如 focus）观察不到。
- 页面按包名加载两个页面端模块需要宿主项目提供 import map 映射与同源资源服务（ATB 侧开发项，见下）。
- `FEATURE.md` 已含 lite-browser / lite-browser-timer / lite-browser-clipboard / lite-browser-events 四节接口说明与示例（含资源服务与 import map 写法示例）。

### atb-eslint-plugin（本机 `/Users/adichou/Documents/src/atb-eslint-plugin` 工作区，未提交）

- `scripts/config.mjs` 工厂：默认启用 `no-undef`（error，三个环境块：全量基线 Node + es2025；`browserDir` 目录块浏览器 + es2025（基线块 ignores 该目录，不混 Node 全局）；测试目录块 Node ∪ 浏览器（`uiTest` 启用或 `browserGlobalsInTest: true` 时））。新增参数 `browserDir`（空串不启用）与 `browserGlobalsInTest`。
- 新规则 `scripts/rules/no-external-reference-in-page-evaluate.mjs`：evaluate 类回调（`evaluate/evaluateHandle/$eval/$$eval`，按真实页面句柄识别；字符串形式与无回调不检查）内出现 `unknownName` / `outerName` / `windowProperty` / `clipboardFacade` 即报。页面句柄识别在 `scripts/lib/test-page-analysis.mjs`（含 `f.page` 夹具成员、解构 `{ page }`、`t_page/t_context/page` 方法契约、裸 `page` 形参——2026-12-08 第二轮插件补齐）。
- `no-fake-page-interactions-in-test`：补「夹具对象 `f.page`」漏报；新增 evaluate 回调内 DOM 元素 `.click()` 报合成点击。
- `no-uncleanup-injection-in-test`（`scripts/lib/test-case-lifecycle.mjs` `f_LIFECYCLE_PAIRS`）：登记 `t_clipboard.t_mock ↔ t_clipboard.t_unmock`、`t_events.t_watch ↔ t_events.t_unwatch`、`t_timer.t_mock ↔ t_timer.t_unmock` 逐例配对，清理须在本例 `finally` / `t.after` / `afterEach` 等清理阶段（`TryStatement` 的 `finally` 与 `.finally()`、`after`/`afterEach` 均算 cleanup 阶段），兄弟用例与文件级 after 不算。
- **插件缺口已补齐**（2026-12-08 第二轮，插件子 Agent 落地于插件工作区）：`test-entry-analysis.mjs` 补 `t_page/t_context` 与 `t_open` 返回对象成员识别；页面回调规则补裸 `page` 形参识别；`no-uncleanup-injection-in-test` 补 helper 内登记清理的按例归账；新增「页面有意公开的只读诊断对象」登记通道并登记 `window.boardPerf`（`no-observation-data-write-in-test` 放行只读、写入照拦）。ATB 侧 lite-board 保留 `shared.page` 写法（与新识别兼容），开发阶段可保留或简化为 `t_page()`。

## ATB 侧实现清单（开发阶段要做的事）

1. **`eslint.config.mjs` 收敛**：删除 `f_noUndefBlock` / `f_browserSlice` / `f_nodeSlice` / `f_pageGlobals` / `f_uiTestSlice` 与追加的三段块；工厂调用加 `browserDir: 'scripts/web'`，最终形如 `createLayoutConfig({ hooksDir: 'hooks', skillsDir: 'skills', uiTest: { startup: 'atb serve' }, requireItemNumberInTest: true, browserDir: 'scripts/web' })`。改完 `npm run lint` 应 0 错 0 警（分析阶段修订后的 `scripts/tests/config/eslint.config.test.mjs` 现有 2 条红灯：SC-2.1「浏览器目录不混 Node 全局」与 SC-4.1「根配置产出与工厂产出一致」，收敛后自动转绿）。
2. **import map 补映射（含 events）**：`scripts/web/index.html` 的 import map 从仅 timer 扩为三项：`litenvi-node/lite-browser-timer.mjs`、`litenvi-node/lite-browser-clipboard.mjs`、`litenvi-node/lite-browser-events.mjs`。
3. **资源服务补两模块**：`scripts/lib/browser-timer-resource.mjs` 现仅开放 `/vendor/litenvi-node/lite-browser-timer.mjs`；按同一形态补 clipboard 与 events（`import.meta.resolve` 取真实模块文件 → 原样回源，`no-store`）。该文件的既有测试（`scripts/tests/config` 或 lib 相关守护，检索 `browser-timer-resource` 引用）同步补两路径断言。
4. **页面复制能力移入业务模块**：新建 `scripts/web/actions/` 下的复制模块（如 `clipboard.mjs`），`import clipboard from 'litenvi-node/lite-browser-clipboard.mjs'`，提供通用复制（现 `app.js:1506` `f_copyPlain` 的完整逻辑，含 `execCommand` 降级与临时文本域清理）与按调用方的包装；`app.js` 经 `window.ATBActions` 调用（桥的挂载与派发沿 `actions/bridge.mjs` 既有形态）。6 处直接调用点改法：
   - `app.js:1509`（f_copyPlain 内）→ 移入新模块；
   - `1754`（f_copyId）→ `ATBActions` 复制单号包装；
   - `1985`（f_copyDispatchText）→ 同上（保持「复制失败 toast」语义）；
   - `2781`（确认面板复制 Git 错误）→ 同上；
   - `5750`（f_cronCopyAction）→ 同上（保持「已复制」按钮回弹与手动复制框）；
   - `6263`（f_copyHash）→ 同上（保持 copied 高亮反馈）。
   行号以当前代码为准，改前重新 grep `navigator.clipboard`。页面改造后，`scripts/tests/ui/requirements/clipboard-facade-req-20261208-005.test.mjs` 等 4 个红灯文件转绿即为接线完成的回归证据。
5. **`scripts/tests/lib/lite-board.mjs`**（分析阶段已改）：`i_clipboard` 改 `browser.t_clipboard.t_readText()`；`t_open` 幂等复用 + `shared.page/shared.context` 句柄（见上方插件缺口说明，插件补齐后可改回 `t_page()`）；`timerMock` 选项装配后在同例登记 `t.after` 卸载。开发阶段核对即可，无需重写。
6. **`scripts/tests/lib/browser-signals.mjs`**（分析阶段已改）：`i_setTimerMock` / `i_tickIntervals` 改经 `liteBrowser.t_timer.*`。开发阶段核对即可。
7. **其余测试辅助与用例**：分析阶段已修订（清单与逐条依据见 test-cases.md 影响表）；开发阶段的工作是「让它们转绿」——页面接线完成后跑本单关联用例，红转绿即验收。
8. **依赖升级**：按 `package.json` 头部登记切换依赖写法（两包先发布，`--save-exact`，锁文件去本地链接），并在条目目录维护 `licenses.md`（两依赖 MIT，仓库地址见各自 package.json）。

## 分析阶段已做完 / 开发阶段还要做

**分析阶段已完成**（本工作区，未提交）：

- 条目三文档（README / design / test-cases）按最终决策补全。
- 测试辅助模块：`lite-board.mjs`（i_clipboard 经门面、t_open 复用、timerMock 同例清理）、`browser-signals.mjs`（t_timer 驱动 + `i_resetTimerMock` 清理侧）、`i18n-page-script.mjs`（页面 i18n 层 Node 契约加载，第二轮新增）。
- 既有用例修订：登记时 254 条诊断涉及的 37 个文件全部修订完毕（见 test-cases.md 影响表），`scripts/tests/config/eslint.config.test.mjs` 按 SPEC-07 退役/修订（SC-1.2、SC-1.3 删除；SC-2.1、SC-2.2、SC-3.2 去全仓扫描；SC-4.1、SC-4.2 改工厂口径；SC-1.4、SC-2.3 的分片块查找改生效配置口径；SC-3.4 的裸名边界修正——BUG-20261208-003 引入的 `f_showFile` 与死链 `showFile` 同名不同物）。
- **第二轮（2026-12-08，所有者三项裁决落实）**：
  - 决定一：`dispatch` / `requirements-batch` / `build-review-approve-busy` / `confirms` / `confirm-multi-instance` 的在途/busy 禁用期强点全部删除，拆为「页面防线 `toBeDisabled` + 服务端防线直连验证」，原状态码 / 文案 / 「无第二次副作用」断言逐条保留。直连通道用 **`f.page.request.post`**（页面同源 Playwright 请求，与浏览器同一 socket 与服务端上下文、照常入观测账本）——初版 `f.environment.http.request`（lite-http 直调面）实测会绕过 socket 观测账本与服务端命令世界（确认互斥误判、账本不计数），已全部替换，开发阶段不要再改回。
  - 决定二：核实 `perf-cmd-log` 对 `window.boardPerf` 全部为只读（`.length` / `.at(-1)` / `.map`），观测方式不改；插件登记通道落地后其诊断消除。
  - 决定三：词典审计与翻译引擎往返迁至 `scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs`（4 例，实测全绿）；`scripts/web/i18n.js` 具显式 Node 契约（只挂 `globalThis.ATBI18N`、`f_init` 由 `typeof document` 守卫），无需改页面；原界面文件删 evaluate 断言、保留可见结果断言（8.8 与 site-i18n 保留用例实测绿）。
- 新登记红灯用例：4 个新文件、5 条用例（SC-FACADE-01～05），全部实测 `not ok` 且失败信息为首条断言「页面应能按包名加载 …」（非模块异常、非驱动错误）；第二轮复测仍为断言红灯、lint 0 错 0 警、单文件 1～2 秒。
- 修订后全量 lint 复测（探针配置，`scripts/tests/**/*.test.mjs` + `scripts/tests/lib/*.mjs`，第二轮末）：**0 条诊断**。
- 全程未改 lint 规则、eslint 配置、import map、资源服务与页面生产代码。

**开发阶段还要做**：上面「ATB 侧实现清单」1–4、8（页面接线与配置收敛），加上全部修订用例的转绿验证（含 COV-DEMO-TAB-01 的「文档缺席回落」红点核对、剪贴板失败注入类用例在页面迁移后的复验）、`npm run lint` 全绿、收口。插件侧四项（入口核验识别、裸 `page` 形参、lifecycle 归账、boardPerf 登记通道）已由插件子 Agent 落地于插件工作区，随依赖升级一并验收。

## 实施记录（开发阶段，2026-12-08）

**结论先行**：ATB 侧四项开发内容全部落地——lint 配置收敛、页面 import map 与同源资源服务接线、页面复制能力移入 `scripts/web/actions/clipboard.mjs` 业务模块（app.js 六处 + build.js / commands.js 两处经典脚本同步收口）、3 条新增资源服务用例（登记于 test-cases.md）。`npm run lint` 全仓 0 错 0 警；本单关联用例除「用例修订本身走不通」的 9 个文件（清单见交回分析节）外全部转绿；完整 `npm test` 结果见文末。**依赖版本待办：litenvi-node 与 atb-eslint-plugin 的新版本尚未发布到 npm，本机靠 node_modules 软链接使用两仓工作区代码；待两个依赖发布新版本后，由人工按 package.json 头部登记的切换流程更新 ATB 的依赖版本（不要把 package.json 改成不存在的版本号）。**

### 逐文件改动要点

- `eslint.config.mjs`（SPEC-05 收敛）：删除自有 `f_noUndefBlock` / `f_browserSlice` / `f_nodeSlice` / `f_pageGlobals` / `f_uiTestSlice` 三段分块与 `globals` 导入，只保留工厂调用并加 `browserDir: 'scripts/web'`；产出与同选项工厂调用完全一致（SC-4.1 守护通过）。文件头注释同步改写（原「REQ-20261203-002 分片接线」说明已失效）。
- `scripts/web/index.html`：import map 从仅 timer 扩为三项（timer / clipboard / events），注释同步。
- `scripts/lib/browser-timer-resource.mjs`：白名单从单模块扩为三模块（`f_VENDOR_MODULES` 表：specifier → /vendor 同源路径 + import.meta.resolve 真实文件 + 模块标签）；500 故障文案按模块可定位（timer 保持原 `browser timer unavailable` 逐字不变——browser-timer.test.mjs 既有断言依赖）；导出函数更名 `i_withBrowserTimerResource` → `i_withBrowserVendorResource`（职责已不只定时器，server.mjs 两处引用同步）。文件名保留（design 清单按此文件名交待扩展）。
- `scripts/server.mjs`：仅随上面更名更新 import 与调用点，无逻辑改动。
- `scripts/web/actions/clipboard.mjs`（新建）：复制域 action——`import clipboard from 'litenvi-node/lite-browser-clipboard.mjs'`；`copyText`（门面写入失败 execCommand 降级的通用复制，原 app.js `f_copyPlain` 完整逻辑迁移，含临时文本域清理）与 `writeText`（门面直写、无降级，供自带失败语义的调用方）；以 `i_clipboardActions` 具名导出，经 bridge 挂载。生产代码不触碰任何 `t_` 接口。
- `scripts/web/actions/bridge.mjs`：挂载 `clipboard` 域到 `window.ATBActions`。
- `scripts/web/app.js`（六处直写全部收口，用户可见行为不变）：`f_copyPlain` 改为委托 `ATBActions.clipboard.copyText`（execCommand 降级随逻辑迁入新模块）；`f_copyId` / `f_copyHash` 的「写剪贴板 + 降级」块收敛为一次 `copyText` 调用（copied 高亮、按钮回弹、失败 toast 语义逐字保留）；`f_copyDispatchText` / `f_cronCopyAction` / 确认面板复制 Git 错误改经 `ATBActions.clipboard.writeText`（无降级入口的失败语义与原直写一致）；确认面板的能力探测 `navigator.clipboard?.writeText` 按规格保留看真实全局。
- `scripts/web/build.js` / `scripts/web/commands.js`（计划清单外、SPEC-02 目标范围内的补充收口）：build.js `copyText` 的实际写入改经 `ATBActions.clipboard.writeText`——**这是已确认用例 SC-BUILD-ANSWER-10 的硬性依赖**（该用例用门面 writeWait 闸门挂起页面写入，页面不经门面写则闸门挂不住、用例结构性无法通过）；commands.js 复制输出按钮同口径收口（SPEC-02「页面生产代码不再直写 navigator.clipboard」目标内、改动机械且行为等价）。两处均无降级语义变化；全页面现仅确认面板的能力探测保留对 `navigator.clipboard` 的读取（规格明示保留）。
- `scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs`（新建，3 用例已登记）：SC-RES-01 页面按包名加载两模块 + 资源原样回源（源码逐字节、MIME、no-store 经观测账本）；SC-RES-02 白名单（表外 404、穿越 404、POST 405）；SC-RES-03 依赖缺失 500 按模块可定位文案 + 恢复后回源。故障形态沿用 browser-timer.test.mjs 的卷替换口径（litenvi 依赖目录落内存卷才可构造缺失；定时器模块写回卷内，共享页周期 gate 清理配对不受影响）。
- `scripts/tests/lib/lite-board.mjs`（骨架缺陷修复，不动任何断言）：周期 gate 的按例清理钩子原实现「页面停在 about:blank、/api/health 等无 import map 文档时驱动 t_unmock 必然报解析失败」——lite-browser 契约是页面端门面实例随导航销毁，此时已无残留可清；清理前探测当前文档有无 import map，无则按已清理跳过（browser-timer、board-confirm-ledger、confirms-legacy-cache 三文件因此由红转绿）。
- `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`、`scripts/tests/bin/tasks/service-lifecycle.test.mjs`（SPEC-08 改名同步遗漏的机械修复，不动任何断言）：两个文件直接 import lite-browser 还在用改名前的 `browser.open / browser.page / browser.close`（SPEC-08 已明确无旧名别名），首例即 TypeError「browser.open is not a function」，完整套件中 5 例红；按 `t_open / t_page / t_close` 同步后各自单文件转绿（7/0、2/0）。这是分析阶段修订清单外的 SPEC-08 承接遗漏。
- `scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs`（helper 缺陷修复，不动用例体）：`f_breakClipboard` 原实现是「在预置世界之上裸 `t_mock({ writeError })`」——重复 t_mock 是全新内存剪贴板（litenvi 契约：不继承预置内容），预置内容被清空导致 SC-03/SC-07 的「原内容保留」断言必然失败；修复为先读当前内存内容、连同 writeError 一起注入（未装配过内存剪贴板时保持裸注入）。
- `scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs`（helper 缺陷修复，不动用例体）：`f_watchDefaultPrevented` 原实现返回累计账本，丢失了原版 `window.__qaCtxPrevented.splice(0)` 的「读即清」语义，SC-11 的第二段断言（同例两次右键）必然把第一段事件串进账本；修复为 t_calls 后 t_reset（对齐原语义）。

### 用例转绿核验（逐文件 `node --test`，全部实测）

绿：clipboard-facade（2/2）、right-click-events（1/1）、browser-vendor-resource（3/3，新增）、eslint.config（14/14，SC-2.1/SC-4.1 转绿）、browser-timer（3/3）、detail-copy-icon（1/1）、dev-changes-copy-icon（8/8）、copy-item-info（4/4）、req-row-actions（4/4）、item-report（2/2）、req-detail-testcase（10/10）、doc-ctx-menu-qa（10/10，helper 修复后）、busy-round-copy-prompt（8/8，helper 修复后）、i18n-dict-node（4/4）、copy-test-prompt（3/3）、confirm-copy-questions（4/4）、confirm-project-isolation（1/1）、cron-tasks-ui（9/9）、requirements-tasks（7/7）、tasks（22/22）、confirms（31/31）、retire-batch-settings（8/8）、feedback-channel（12/12）、dispatch-draft-poll-rebuild（10/10）、i18n-wiring（4/4）、publish-npm（9/9）、build-api-docs（8/8）、build-guide-doc（9/9）、build-skills-doc（12/12）、main-full-test（13/13）、confirm-multi-instance（13/13）、requirements-batch（10/10）、build-review-approve-busy（3/3）、commands（14/14）、build-answer（11/11，build.js 收口后）、serve-beta-mode（7/7，改名同步后）、service-lifecycle（2/2，改名同步后）、board-poll-inflight 第二例（完整套件中绿；单跑红——见交回分析清单第 5 条，属时序依赖的用例问题）。

红（全部为「用例修订本身走不通」，未改用例，证据见下节）：commit-hash-facade（SC-FACADE-03）、dispatch-prompt-facade（SC-FACADE-05）、doc-ctx-menu（SC-06）、drawer-tabs-row（SC-07）、board-poll-inflight（2 例）、loop-panel（SC-25）、worktree-cleanup-release（SC-26）、dispatch（SC-DISPATCH-10，时序依赖，见下）、req-ui-demo-embed-tab（COV-DEMO-TAB-01 文档缺席回落断言，核对结论见下节）。

### COV-DEMO-TAB-01「文档缺席回落基本信息」核对结论

**结论：用例问题（修订后的操作路径走不到该分支），不是业务缺陷，也不是环境装配问题。** 证据链：

1. 回落分支本身完好：`items.mjs#refreshDrawer` 的文档失效分支（`drawer.doc` 指向的文档已不在 `item.docs` → `activateDrawerTab('info')`）→ `app.js#f_activateDrawerTab` 会把 info 页签 aria-selected 置 true。同用例「标题变更刷新」（预期 5）与「updatedAt 变更文档重载」（预期 7）两条轮询链路实测绿，证明 gate 推进、轮询刷新、详情重绘整条链可用。
2. 轮询根本不会触发这次详情刷新：`board.mjs#f_fetchBoard` 只在看板签名变化时调 `refreshDrawer`，而看板签名取自 `/api/board` 载荷；`core-base.mjs#i_listItems` 只读状态 JSON 文件字段（不含 docs）——**仅删除条目目录里的 README.md 不改变 /api/board 签名**（docs 只在 `/api/item` 详情载荷里，`core.mjs#i_getItemDetail`），该轮轮询按签名剪枝，抽屉保持 README 页签，断言等了 5 秒 14 轮 aria-selected 恒为 false。
3. 失败形态与该结论一致（首条断言红在 aria-selected info=false；其后「文档缺席且页签不同时应回落占位」同因——删除文档 + 推进轮询同样触发不了抽屉刷新）。

处理建议（交回分析）：这两条「文档缺席」期望要么按未覆盖范围口径移除并保留意图说明，要么在删文档的同一轮补一处状态文件变更让轮询签名真实变化（后者仍验证同一回落分支）。

### 交回分析清单（不改用例，由主协调者走交回分析）

1. `commit-hash-facade` SC-FACADE-03：条目是 in-progress+agentCompletedAt（confirming 档），用例未切档就 `i_openItem`——默认「待接受」档下行不在列表，等行 30 秒超时；且详情「提交状态」默认收起（REQ-20261130-005），用例未点开关展开就断言 `[data-copy-hash]` 可见。**探针实测**：补齐「切 confirming 档 + 点提交状态开关」两步后全链路绿（含 40 位 hash 写入门面、读回一致）——业务链路完好，用例缺两步真实操作。
2. `dispatch-prompt-facade` SC-FACADE-05：`t_mock` 装配在 `f.page.reload()` 之前，而页面端门面模块实例随导航复位（litenvi-node lite-browser-clipboard.mjs 文件头明示契约）；reload 后 t_calls 报「需先 t_mock()」。**探针实测**：把 t_mock 挪到 reload 之后全用例绿。用例装配顺序与门面导航契约矛盾。
3. `doc-ctx-menu-bug-20261204-009` SC-06：故障改经门面 `t_mock({ writeError })` 注入后，用例没有对应的撤销步骤（finally 只撤销 execCommand 桩）；重试阶段经门面写仍被注入拒绝、走 execCommand 写进真实剪贴板，而 `i_clipboard` 读的是内存世界旧内容。同文件 -qa 的 SC-14 已有同款处理（断言前 t_unmock 回透传），本例漏了同一步。
4. `drawer-tabs-row` SC-07：「点 aria-disabled 的上一条按钮」在 Playwright 1.64.1 下不可行——click 的可操作性检查把 `aria-disabled="true"` 视为未启用（点击日志 58 次 retry「element is not enabled」后超时）。分析阶段「aria-disabled 非 disabled、locator 可真实点击」的判断与所用 Playwright 版本行为不符；真实用户路径应为键盘 ←（按钮 aria-keyshortcuts 已声明）或换一条可点击形态。
5. `board-poll-inflight-bug-20261202-003` 两例：timerMock gate 化后「放行后应恢复轮询」类断言没有再推进 gate——轮询只在 `i_tickIntervals()` 推进（design.md 风险 6 明示的 gate 契约），用例 1 放行后零推进、用例 2 只推进一次且未先 await 挂起轮次的完成（挂起轮未落定时那一拍被在途守卫跳过），计数永远停在放行前。预期需按 gate 口径补推进与落定同步。
6. `loop-panel` SC-25：改用直调面后取 `resp.text`——直调面对 JSON 回包只给 `json`（`text` 仅非 JSON 回包才有），JSON.parse(undefined) 前的 `resp.text` 为 undefined；同文件 SC-26 用的 `started.json` 口径是对的。
7. `worktree-cleanup-release-bug-20261204-004` SC-26：同上——直调面回包取 `res.text` 再 `JSON.parse`，JSON 回包下 text 缺失，SyntaxError「"undefined" is not valid JSON」。应改 `res.json.error` 口径（参照 build-api-docs 等文件的修订）。
8. `dispatch` SC-DISPATCH-10：直连重复请求的互斥断言依赖「第一次重试派生的虚拟 attempt 仍在执行中（S.current 在位）」；本环境该 attempt 很快收尾（虚拟命令无应答方），服务端走 M13 过期请求核对，回「该条目已有更新的执行记录（run-…），请刷新后对新记录操作」——同样是拒绝且不产生第二次执行（其后「运行记录数不变」断言本会通过），但文案与用例固定的 /进行中/ 不匹配。单文件实测稳定红；是否依赖全量套件里其他文件注册的命令处理器维持 attempt 存活属时序依赖，完整 npm test 结果为最终证据。

### 与本单无关的既有失败（基线对照证据）

为区分「本单引入」与「停车提交上已有的失败」，在停车提交 3f768357 的临时基线工作区（/tmp，同一 node_modules）单跑了相关文件对照：以下失败在基线上同样存在、与本单改动无关，未动它们（也不在本单修订范围）——

- `ui/build/build-edit.test.mjs` SC-BUILD-EDIT-10（基线 11/1 = 我的 worktree 11/1）：REQ-20261207-004 SPEC-05 把「删除」键迁入概况操作行（build.js 内注释明示第三位），操作行实际渲染三键，用例仍断言两键——跨条目的用例与页面不同步，归 REQ-20261207-004。
- `ui/build/build-time.test.mjs` SC-BUILD-TIME-01（基线与现树同样红）：发布列表里 `[data-ver-id=BLD-20261008-101]` 卡片缺失，种子版本（draft、items 空）不渲染，与本单无关。
- `ui/requirements/analysis-test-result-req-20261124-007.test.mjs` SC-01/02/03（基线 1/3 = 现树 1/3）：等「已接受」档 chips 超时，与本单无关。
- `ui/requirements/rail-actions-paths-req-20261204-006.test.mjs` SC-09（基线 6/1 = 现树 6/1，同例同因）、`ui/requirements/search-panel-req-20261207-002.test.mjs` SP-05（基线 10/1 = 现树 10/1）、`ui/site/site-i18n-bug-20261205-004.test.mjs` SC-BUG-004-08（基线 9/1 = 现树 9/1）：同为既有失败。
- `ui/tasks/test-loop-panel-req-20260908-024.test.mjs` 8.8：单跑两树都绿（8/0），仅完整套件运行中出现一次红——负载/顺序敏感的既有抖动。

### 完整 npm test 实测（修复齐后的最终一轮，2026-12-08）

- 命令：`npm test`（前置 lint 全仓 0 错 0 警通过）。结果：**2046 例 / 2028 过 / 18 败 / 0 取消**。
- 18 例失败的三类构成（与基线工作区对照逐例分诊）：
  1. 本单交回分析清单的 9 例（SC-FACADE-03、doc-ctx-menu SC-06、drawer-tabs-row SC-07、COV-DEMO-TAB-01、worktree-cleanup SC-26、board-poll-inflight 第一例、dispatch-prompt-facade SC-FACADE-05、dispatch SC-DISPATCH-10、loop-panel SC-25）——用例问题，见上节；
  2. 与本单无关的既有失败 8 例（SC-BUILD-EDIT-10、SC-BUILD-TIME-01、analysis-test-result SC-01/02/03、rail-actions SC-09、search-panel SP-05、site-i18n SC-BUG-004-08）——基线上同样红，见上节；
  3. 1 例挂死artifact：`bin/test/test-next-specified-branches-req-20261204-004.test.mjs` 全量中随机挂起（0% CPU，采样栈停在 fs 文件句柄 close promise 等待），挂死超过 25 分钟后被人工终止、文件按失败计；同文件单独运行 9/0 全绿、第一次全量运行中也是正常通过——既有偶发挂死，与本单改动无关（该文件与被测面本单均未触碰）。
- 对比第一次全量（2046 例 / 2030 过 / 23 败）：serve-beta-mode 3 例与 service-lifecycle 2 例（SPEC-08 改名同步遗漏）在修复后本轮转绿；test-loop-panel 8.8 与 board-poll-inflight 第二例属负载/时序抖动，本轮未复现。

### 最终验证（第二轮分析修订 9 条用例之后，2026-12-08）

上面的数字是第二轮分析之前测的。第二轮分析把 9 条用例修订转绿后，主协调者又做了下面几轮验证，结论如下。

**本单范围内全部通过。** 全仓 `npm run lint` 0 错 0 警；本单登记的 8 条用例（5 条 SC-FACADE + 3 条 SC-RES）、配置守护文件、以及两轮分析修订过的全部文件，逐个 `node --test` 全绿。之前走不通的 9 条用例所在的 8 个文件整文件通过。

**完整测试没有一次性跑完，原因是既有的间歇性挂死。** 直接跑 `npm test` 时，整套卡在 `scripts/tests/bin/test/test-concurrency-branches-req-20261204-007.test.mjs`（CPU 占用 0%，停了两个多小时后被终止，此时只跑完 492 条、全部通过）。于是改成两步跑：

- `scripts/tests/bin/test/` 目录之外的全部测试（308 个文件）：**1968 条 / 1957 过 / 11 败，4 分 25 秒**，没有挂死。
- `scripts/tests/bin/test/` 目录 9 个文件逐个运行（每个限时 120 秒）：8 个文件全绿；`test-next-specified-branches-req-20261204-004.test.mjs` 挂住，被时限终止。

**11 条失败的构成，都不属于本单：**

- 8 条是上面「与本单无关的既有失败」列出的那几条（SC-BUILD-EDIT-10、SC-BUILD-TIME-01、analysis-test-result SC-01/02/03、rail-actions SC-09、search-panel SP-05、site-i18n SC-BUG-004-08）。
- 3 条是全量负载下新出现的偶发失败，所在文件单独各跑两遍全部通过：`drawer-tabs-row` 的 SC-REQ-TABSROW-05（读到内边距为空字符串，样式未就绪）、`requirements-batch` 的 SC-REQ-BATCH-09（等批量操作菜单 5 秒超时）、`perf-cmd-log-bug-20261203-005` 的 `testBrowserDetailTimingRecordCorrelatesWithServerLogByRequestId`（断言耗时 ≥450 毫秒，实际 449.8，阈值卡得过紧）。

**挂死不是本单引入的，有对照证据。** 在本单改动之前的提交 `ba395093` 上单独跑同一个挂死文件 4 次：1 次失败、3 次挂死；在本单工作区跑 3 次：2 次通过、1 次挂死。本单没有改过 `scripts/tests/bin/test/` 下的任何文件。

**需要另行处理（不在本单范围）：** `scripts/tests/bin/test/` 下的间歇性挂死会让整套测试无限期卡住，建议单独登记缺陷；这也是「全量测试阶段没有时限」这个问题最直接的受害者。3 条负载偶发与 8 条既有失败同理，建议各自归属条目跟进。

### 遗留风险与未验证项

- `npm run lint` 全仓 0 错 0 警（收敛后两次复验）。完整 `npm test` 见文末数字；除上述既有失败与 8.8 抖动外，全量红灯与本单关联用例的红灯一一对应（上节清单），均为用例问题待交回分析，非业务实现缺陷。
- 未逐一验证的边角：`/vendor` 资源服务在生产（非测试）模式下的行为与测试一致（同一 handler，无差异路径）；确认面板复制 Git 错误的 execCommand else 分支（无 navigator.clipboard 的环境）未被任何用例覆盖，迁移前后代码逐字未动。
- SC-FACADE-01/02/03/05 与资源用例共享同一条门面链路，SC-FACADE-01/02/04 全绿已证明页面按包名加载、门面记录与读回、真实点击写入的端到端行为。
- 依赖版本待办（见本节开头）——两个上游仓库发布新版本前，ATB 的 package.json / 锁文件保持本地链接形态，合入 main 与发布前需按头部登记流程切换并核对锁文件。

## 风险与未覆盖范围

1. ~~插件入口核验缺口~~ **已消除**（插件子 Agent 落地 `t_page/t_context`/`t_open` 成员识别）；lite-board 的 `shared.page` 写法与新识别兼容，开发阶段可保留或简化为 `t_page()`。
2. ~~在途禁用强点未修订~~ **已消除**（决定一落实，见 test-cases.md 影响表）。
3. ~~页面内部诊断出口未修订~~ **已消除**（决定二/三落实；boardPerf 只读保留、i18n 迁 Node 层）。
4. **`f.environment.http.request` 与页面 socket 通道不等价（设计事实，供开发参考）**：lite-http 直调面不经过 lite-server socket 前端——请求不入观测账本、命令世界与页面链路不同（确认互斥在直调面下会误判恢复）。涉及「服务端契约直连验证」的用例一律用 `f.page.request.post`；`f.environment.http.request` 仍适用于无此依赖的直调读断言（如 CSP 头检查）。
5. ~~修订后用例的当前红态是预期~~ **已消除**：开发阶段完成接线后，第一轮登记的 TDD 红灯与全部经门面用例已转绿。
6. **`req-ui-demo-embed-tab` 的 `COV-DEMO-TAB-01` 改走轮询 gate**：`timerMock: true` 后页面轮询只在 `i_tickIntervals()` 推进，轮询触发的 `refreshDrawer` 不被 await——该用例内断言全部为 `expect.poll` / `toHave*` 自动重试形态；「文档缺席回落」两期望在第二轮分析已按「同一轮补状态文件变更让签名真实变化」修订并实测绿（见「第二轮分析」节）。

## 第二轮分析（2026-12-08，run-20261208-161252-9be9）

开发阶段完成后条目交回分析：9 条用例在实现到位的现场走不通。逐条核对开发「实施记录」证据与用例/页面代码后修订并全部实测绿（所在 8 个文件逐个 `node --test` 复核，见 test-cases.md 影响表「第二轮」标注）：

1. **SC-FACADE-03（commit-hash-facade）**：缺两步真实操作——条目 in-progress+已上报在 confirming 档而默认筛选「待接受」（未切档则行不在列表）；详情「提交状态」默认收起（REQ-20261130-005：展开才读取、收起不渲染提交号）。补「`i_lane(f, 'confirming')` + 点 `[data-commit-toggle]`」后全链路绿。
2. **SC-FACADE-05（dispatch-prompt-facade）**：`t_mock` 装配在 `reload()` 之前，而页面端门面实例随导航销毁（litenvi 契约）——reload 后 `t_calls` 报「需先 t_mock()」。装配挪到本例最后一次 reload 之后。
3. **doc-ctx-menu SC-06**：故障经门面注入后缺撤销步骤——重试阶段仍被 writeError 拒绝。重试前 `t_unmock()` 回透传（同 -qa SC-14 口径）；用例级清理仍由开例登记的 `t.after` 承担，不漏清。
4. **drawer-tabs-row SC-07**：Playwright 1.64 的可操作性检查把 `aria-disabled="true"` 视为未启用，第一轮「locator 可真实点击」判断有误。改用页面声明的真实键盘路径 `keyboard.press('ArrowLeft')`（按钮 `aria-keyshortcuts="ArrowLeft"`，全局键盘处理对边界条目不循环）断言「停留在首条」。顺带修正：未知状态条目不进任何档位列表（`laneOf` 原样返回未知值），占位断言的打开路径改经父需求抽屉「下属 Bug」data-goto 链接（唯一真实用户路径）。
5. **COV-DEMO-TAB-01「文档缺席回落」两期望**：仅删文档不改 `/api/board` 签名（docs 不进看板载荷），轮询按签名剪枝、抽屉根本不刷新。按所有者裁决的首选方向修订：删/恢复文档的同一轮各补一处状态文件变更让签名真实变化，仍验证同一回落分支；另删去「详情读取失败关闭抽屉」后多余的关闭点击。
6. **board-poll-inflight 两例**：gate 化后放行段没有再推进——放行后先 `await inFlightTick` 等挂起轮次落定（未落定就推进会被在途守卫跳过），再补一次推进使恢复轮询真实发生，然后断言。
7. **loop-panel SC-25 / 8. worktree SC-26**：lite-http 直调面 JSON 回包只给 `json` 字段（`text` 仅非 JSON 回包才有）——错误文案断言从 `text` 改 `json.error` 原文，不放宽。
9. **dispatch SC-DISPATCH-10**：重复请求的拒绝文案按首次重试派生执行的生命周期按时序出现其一（在途 → 「当前有执行进行中」；已收尾且派生更新执行记录 → M13 「已有更新的执行记录」），分析轮固定 /进行中/ 与时序耦合。改为「两种合法拒绝之一」的白名单断言（触发条件写入用例注释），「不产生第二次执行」的运行记录数断言保留——保护行为不变，未放宽为任意错误。**连跑两次稳定绿**。

另复核开发阶段对测试代码的 4 处改动（lite-board 清理跳过、busy-round `f_breakClipboard`、doc-ctx-qa `f_watchDefaultPrevented`、serve-beta/service-lifecycle 改名同步）与新增资源用例登记——全部合规、不动断言，逐项结论见 test-cases.md 影响表「开发阶段测试代码改动」节。
