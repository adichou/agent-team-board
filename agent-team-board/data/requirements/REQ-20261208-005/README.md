# REQ-20261208-005 no-undef 迁入 atb-eslint-plugin 并默认开启，lite-browser 提供浏览器能力替身与观察接口，ATB 删除自有配置并修正越界的界面测试

- 状态：submitted（待人工接受）
- 创建：2026-12-08T02:58:56.402Z
- 修订：2026-12-08 分析阶段（AI）按三仓库最终实现核对接口与数量——`t_` 前缀命名、子对象清单、每例清理要求、import map 补映射（含 events）、诊断实测数字与统计口径、新增 SPEC-08。

## 描述

### 背景

REQ-20261203-002 给 `npm run lint` 打开了 ESLint 的「未定义名字」检查（规则名 `no-undef`：代码引用了一个哪里都没定义的名字就报错）。它的做法是在 ATB 自己的 `eslint.config.mjs` 里追加三段配置。

这个做法有问题。ATB 使用的公共 ESLint 插件 `atb-eslint-plugin` 才是该提供这项检查的地方：所有使用插件的项目都应该自动获得它，而不是每个项目各写一遍。ATB 只需要修掉检查报出来的问题。

ATB 自己追加的那三段配置里，有一段专门声明了 7 个「看板页面内部变量」是合法的（`state`、`f_applicationActions`、`f_renderDrawer` 等）。这段声明把一类不合格的测试写法掩盖掉了。

同时，界面测试一直在用「假动作」操作浏览器：直接读写 `navigator.clipboard`、自己往页面上挂 `window.__xxx` 临时对象冒充剪贴板和右键观察、在 `page.evaluate` 里调页面内部函数/发请求/合成点击。这些写法把「测试」和「页面内部实现」绑在一起，页面一重构测试就碎；更糟的是有些测试因此根本没有测到真实用户行为。本单同时给 `litenvi-node` 的 `lite-browser` 补上统一的「浏览器能力替身 + 观察接口」，把这些假动作收口到门面。

### 痛点

1. **公共能力放在了单个项目里。** 插件工厂 `createConfig()` 原本没有开启 `no-undef`，也没有声明任何运行环境的全局名字；其他使用插件的项目得不到这项检查。
2. **界面测试绕过了公开入口。** 界面测试应当用真实的用户操作（点击、输入）驱动页面。实测（REQ-20261208-005 分析阶段，用最终插件代码对工作区全量只读跑出的 254 条诊断、37 个文件）：`page.evaluate` 回调里出现「浏览器里不存在的名字」67 处（`state`、`f_renderDrawer` 等页面内部名字 65 条 + 测试导入的辅助模块等），`window.<页面内部属性>` 43 处，`navigator.clipboard` 直接读写 51 处；另有 `no-undef` 65 条（随页面内部名字消除）。
3. **测试用假动作代替真实交互。** 同一份诊断里：`evaluate` 内合成点击 15 处、`evaluate` 内发写请求 12 处、固定等待 1 处。这些写法绕过了真实用户操作与可观察的完成信号。
4. **测试自己往页面上放临时对象。** `window.__qaCtxPrevented`、`__atbQaTick`、`__atbSc39Seen`、`taskClipboardBoundary`、`savedTaskWrite` 等临时对象散在多个文件里，用来代替剪贴板、右键菜单、定时器等浏览器能力或记录发生的事，没有统一约定。
5. **全量测试慢。** `scripts/tests/config/eslint.config.test.mjs` 里有 5 条用例会把整个仓库重新扫一遍（约 90 秒，和其他测试抢 CPU 时实测 456 秒），而 `npm test` 的前置 lint 刚刚才扫过整个仓库、结论相同。

### 规格

**SPEC-01 `atb-eslint-plugin` 默认开启未定义名字检查**

- 插件工厂默认启用 `no-undef`，级别为 error，不需要使用方另行打开。
- 插件新增两个参数：`browserDir`（浏览器环境代码目录，ATB 传 `'scripts/web'`——该目录整目录声明浏览器内置全局 + 语言内置，其余受管 JS 声明 Node 内置全局 + 语言内置）与 `browserGlobalsInTest`（测试目录在 Node 全局外叠加浏览器全局；`uiTest` 启用时自动按 true 处理）。
- 插件自身代码在新规则下零报错（登记时实测 84 个文件 0 报错）。
- ATB 的 `eslint.config.mjs` 改完后只剩对工厂的调用：`createConfig({ hooksDir: 'hooks', skillsDir: 'skills', uiTest: { startup: 'atb serve' }, requireItemNumberInTest: true, browserDir: 'scripts/web' })`。

**SPEC-02 `litenvi-node` 的 `lite-browser` 提供浏览器能力替身和观察接口**

- `lite-browser`（`litenvi-node/lite-browser.mjs`）默认导出：承载入口 `t_open({ locale, permissions, headless })`、`t_page()`、`t_context()`、`t_close()`（旧名 `open/page/context/close` 已改名，**无别名**）；三个页面端门面驱动子对象 `t_clipboard` / `t_events` / `t_timer`（经共享页动态导入页面端模块并调用同名方法）。
- 剪贴板：`t_clipboard` 提供 `t_readText()`、`t_writeText(text)`（透传模式操作页面真实剪贴板）与 `t_mock({ text?, writeError?, readError?, writeWait? })`、`t_unmock()`、`t_calls()`（返回 `{ method, text }[]` 独立副本）、`t_reset()`、`t_pendingWrites()`、`t_releaseWrites()`。默认透传（保留页面 `execCommand` 降级等真实浏览器行为）；`t_mock()` 后为内存实现：不碰真实剪贴板、页面写入被记录、可预置内容 / 注入失败 / 挂起写入后放行。`writeWait` 闸门开启时写入调用即入账并挂起，`t_releaseWrites()` 按调用顺序放行并关闭闸门。
- 事件观察：`t_events` 提供 `t_watch(types)`、`t_unwatch()`、`t_calls()`（返回 `{ type, defaultPrevented }[]`）、`t_reset()`；监听挂在 window **冒泡阶段**（读到的 `defaultPrevented` 即页面处理结果），不冒泡的事件类型观察不到。右键是用户输入，用 Playwright 真实右键（`locator.click({ button: 'right' })`）触发，不设替身。
- 定时门面：`t_timer` 提供 `t_mock()`、`t_unmock()`、`t_tickIntervals()`、`t_fireSingalTimeout()`（既有 `lite-browser-timer` 页面模块，驱动收口到本子对象）。
- **页面端两个模块保持独立文件**：`litenvi-node/lite-browser-clipboard.mjs`（无前缀 `writeText/readText` 给页面生产代码用，`t_` 方法给测试用）与 `litenvi-node/lite-browser-events.mjs`（只有 `t_` 方法）；不合并进 `lite-browser.mjs`。Node 侧送话子对象留在 `lite-browser.mjs`。
- **页面要在浏览器里按包名加载这两个页面端模块，需要页面所在项目提供 import map 映射与同源资源服务。** ATB 现状只映射了 timer（`scripts/web/index.html` + `scripts/lib/browser-timer-resource.mjs`）；补 clipboard 与 events 两个模块的映射与资源服务属于本单 ATB 侧开发内容。
- **每条用例结束必须清理**（浏览器与页面是多条用例共享的单例，残留会漏给下一条用例）：`t_events.t_unwatch()`（停监听并清空账本）、`t_clipboard.t_unmock()`（清内容、账本、注入与挂起中的写入）、`t_timer.t_unmock()`。插件的 `atb/no-uncleanup-injection-in-test` 按「装配 ↔ 清理」配对强制检查（`t_clipboard.t_mock ↔ t_clipboard.t_unmock`、`t_events.t_watch ↔ t_events.t_unwatch`、`t_timer.t_mock ↔ t_timer.t_unmock`），清理必须在本例的 `finally` / `t.after` / `afterEach` 等清理阶段，兄弟用例或文件级 after 不算。
- 文字选区不设门面：读选区和设置选区都直接用浏览器公开接口（`window.getSelection()`、`document.createRange()`），可在 `evaluate` 里调用；现有 7 处设置或清除选区的写法保持不变。分界线是「被验证的那个交互必须真实；前置条件可以用浏览器的公开接口准备」。
- **页面的生产代码同样经门面使用剪贴板**，不再直接写 `navigator.clipboard`。`app.js` 是传统脚本、不能 `import`，所以复制能力（现为 `app.js` 约 1506 行的通用复制函数 `f_copyPlain`）移入一个业务模块（`scripts/web/actions/` 下），由该模块 `import clipboard from 'litenvi-node/lite-browser-clipboard.mjs'`，`app.js` 经 `window.ATBActions` 调用；「非安全上下文或权限被拒时降级到 `execCommand`」是页面的既定行为，移动时保持不变。`app.js` 里 6 处 `navigator.clipboard`（1509、1754、1985、2781、5750、6263 行附近，以实际代码为准）全部改掉。
- `lite-browser` 同时收编「测试代替操作页面内门面」的能力：现状 `scripts/tests/lib/browser-signals.mjs` 用字符串形式 `evaluate` 在页面里动态导入定时门面、个别测试把结果挂在 `window.__atbQaTick` 上；改经 `t_timer.*`，测试不再自己写。
- 同步模块说明文档并补用例。

**SPEC-03 `atb-eslint-plugin` 登记 `lite-browser` 的观察接口与页面只读诊断出口**

- 把 `lite-browser` 的观察接口登记进现有规则 `no-observation-data-write-in-test` 的观察来源清单，与已登记的 `t_requests()`、`t_calls()`、`t_exitCodes()`、`t_defined()` 同一口径。
- 新增「页面有意公开的只读诊断对象」登记通道，并把看板页面的 `window.boardPerf`（浏览器侧耗时诊断记录，BUG-20261203-005 的 EXPECT-04 载体）登记进去：登记后测试对它只读取放行、写入照拦（`observationMutation`）。页面不改（boardPerf 保留为浏览器内存诊断入口，不上报服务端）。
- 插件侧另补两处识别（2026-12-08 第二轮已落地，归本单授权的跨仓扩展）：页面回调规则对裸 `page` 形参的页面句柄识别（消除 helper 直收 `page` 的盲区）；`no-uncleanup-injection-in-test` 对 helper 内登记清理的按例归账。

**SPEC-04 `atb-eslint-plugin` 新增「`page.evaluate` 不得越界」的判定**

- 新规则 `atb/no-external-reference-in-page-evaluate`：`evaluate` 类回调（`page.evaluate` / `locator.evaluate` / `$eval` / `evaluateHandle`，字符串形式与无回调不检查）里只允许出现浏览器内置全局、回调自身的参数与局部变量、已登记的观察接口。
- 出现其他名字即报错，含四类消息：`unknownName`（浏览器里不存在的名字——页面内部名字 `state`、`f_renderDrawer` 等）、`outerName`（测试文件导入的辅助模块与外层变量）、`windowProperty`（`window.<非浏览器自身属性>`，防借 `window` 绕过）、`clipboardFacade`（`navigator.clipboard`，读和写都报并提示改用门面）。
- **与现有规则的分工**（README 已写）：新规则管「名字的来源」，现有规则 `no-fake-page-interactions-in-test` 管「行为的性质」（合成点击、写请求、直调 HTTP 驱动业务）。两条同时生效，`evaluate` 里合法的写法只有三类：读浏览器自身状态、用浏览器公开接口准备前置状态、读取已登记的观察接口。设置文字选区属于准备前置状态，合法；只读 `GET` fetch 与非 `click` 事件的派发是现有规则明确放行的，但 ATB 侧按本规格改为真实操作。

**SPEC-05 ATB 删除自有配置**

- 删除 `eslint.config.mjs` 里自己追加的三段 `no-undef` 配置（`f_browserSlice` / `f_nodeSlice` / `f_uiTestSlice` 与 `f_pageGlobals`），不再声明任何页面内部名字。
- 未定义名字检查完全由插件提供；ATB 保留生效配置守护用例，断言「插件工厂给出的生效配置里 `no-undef` 为 error」且根配置产出与同选项工厂产出一致。

**SPEC-06 ATB 修正报出来的测试问题**

- 「页面内部名字」改为真实界面操作加测试数据夹具（`lite-board.mjs` 的 `i_boardData()` / `i_item()` 造出特殊形态的条目），不改页面内部状态；纯内部的防御分支不强行用界面测试覆盖，在用例里写明原因并保留原断言意图的说明（逐分支结论见 test-cases.md 影响表）。
- `evaluate` 内发写请求改为对应的真实用户操作；「服务端防线 / 兜底契约」类断言（服务端拒绝、幂等、不重复执行）经**页面同源的 Playwright 请求通道**（`f.page.request.post`，与浏览器同一 socket、同一服务端上下文，请求照常入观测账本）直连真实服务端验证，不在 `evaluate` 里发请求。
- **在途 / busy 禁用期断言拆两半**（2026-12-08 所有者裁决）：真实用户无法点击禁用按钮——页面防线用 locator 断言按钮禁用（`toBeDisabled`）；服务端防线（互斥 409、幂等、不产生第二次执行）按上一条通道直连验证，原有状态码 / 错误文案 / 「没有第二次副作用」断言逐条保留。不在测试里对禁用按钮做程序化强点。
- 合成点击改为真实点击（真实点击 `locator.click`，含 aria-disabled 形态）；测试自装的 `window` 临时对象改用 `lite-browser` 的替身和观察接口。
- 页面自己挂上去的内部对象处置（2026-12-08 所有者裁决）：`window.boardPerf` 保留为只读观察出口（SPEC-03 登记通道，页面不改）；`window.ATBI18N` 的词典审计与翻译引擎往返为数据层检查，迁出界面测试改为 Node 侧直接核对数据（`scripts/web/i18n.js` 具显式 Node 契约：导入只挂 `globalThis.ATBI18N`、跳过 DOM 接线），迁移用例见 `scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs`，原界面文件保留可见结果类断言。
- 实测分布（登记时 254 条诊断 / 37 个文件，口径 = 按名字出现次数逐条计数）：`no-undef` 65、`unknownName` 67、`clipboardFacade` 51、`windowProperty` 43、`syntheticClick` 15、`fetchWrite` 12、`fixedSleep` 1。修订后全量复测（2026-12-08 第二轮末）：**0 条**。

**SPEC-07 去掉测试阶段重复的全仓扫描**

- `scripts/tests/config/eslint.config.test.mjs` 中 5 条用例的全仓扫描部分退役：`SC-1.2`、`SC-1.3` 整条退役（结论由 `npm test` 的前置 lint 保证，每天定时测试也把它单列为一个阶段）；`SC-2.1`、`SC-2.2`、`SC-3.2` 去掉全仓扫描，保留各自便宜的小片段检查。
- 以上是 REQ-20261203-002 的已确认用例，修订在完善阶段列出「受影响用例及修订依据」，人工确认后才改。

**SPEC-08 `lite-browser` 承载接口改名为 `t_`，ATB 测试辅助模块与用例同步**

- `lite-browser` 的承载入口改名 `t_open/t_page/t_context/t_close`（无旧名别名），测试辅助模块同步：`scripts/tests/lib/lite-board.mjs` 改用 `t_open(...)` 幂等复用共享实例，页面句柄按「成员名即契约」从 `t_open` 返回的共享对象上取（`shared.page` / `shared.context`）；`browser-signals.mjs` 改经 `liteBrowser.t_timer.*` 驱动定时门面，不再写字符串 `evaluate`；`i_clipboard()` 改经 `liteBrowser.t_clipboard.t_readText()`。
- **插件侧识别已补齐**（2026-12-08 第二轮落地，属所有者授权的跨仓扩展）：`test-entry-analysis.mjs` 补 `t_page/t_context`/`t_open` 返回对象成员识别；`test-page-analysis.mjs` 补裸 `page` 形参识别；`no-uncleanup-injection-in-test` 补 helper 内登记清理的按例归账。ATB 侧 lite-board 的 `shared.page` 写法与插件新识别兼容，开发阶段可保留或简化为 `t_page()`。
- 界面测试辅助入口不变：仍经 `i_openBoard`（`uiTest.startup` 为 `atb serve`）。

### 依赖顺序与落地方式

三个仓库都没有互相同步的自动机制，必须按下面的顺序做：

1. `litenvi-node`：完成 SPEC-02 并发布新版本。（本机工作区已完成、未提交）
2. `atb-eslint-plugin`：依赖上一步的新版本，完成 SPEC-01、SPEC-03、SPEC-04 并发布新版本；另需补 SPEC-08 的入口核验识别（`t_page/t_context`）。（本机工作区主体已完成；入口核验识别为待补项）
3. `agent-team-board`：升级两个依赖，完成 SPEC-05、SPEC-06、SPEC-07、SPEC-08。

`litenvi-node` 与 `atb-eslint-plugin` 两个仓库没有使用 ATB 看板，这两部分的改动不单独建条目，作为本单的前置条件在此记录。

> 登记时的理解，请人工接受时确认：前两个仓库的改动由 Agent 在各自仓库的特性分支上直接修改，只做编译与测试验证，不提交、不推送，由人工审阅后自行提交。

### 范围外

- 不全面禁用 `page.evaluate`。129 处只读用法（读文字、属性、存储）多数属于合理用法，本次不强制改为 locator 断言，也不逐条清理。
- 不给全量测试阶段加时限，不处理其他慢用例。
- 不为覆盖防御分支而给页面新增对外接口。
- `app.js` 里 6 处直接使用 `setTimeout` 与剪贴板属同类问题，但定时器不是本单主题，不纳入。

## 界面展示

**本单不涉及界面改动。** 界面上没有任何布局、控件、文案或交互变化：本单改的是三件事——测试的写法（怎么驱动页面、怎么注入和观察环境）、页面复制能力的内部实现（`navigator.clipboard` 换成经门面模块，用户看到的复制行为与降级逻辑保持不变）、ESLint 配置（检查规则归属调整）。页面渲染的 HTML、CSS、可见文案、操作流程全部维持现状，因此没有界面设计稿与 ui-demo 演示。

## 验收标准

- [ ] SPEC-01 插件默认启用 `no-undef`（error），按 `browserDir` / `browserGlobalsInTest` 声明运行环境全局；插件自身代码零报错
- [ ] SPEC-02 `lite-browser` 提供 `t_open/t_page/t_context/t_close` 与 `t_clipboard`（透传 + `t_mock` 内存实现可观察）/ `t_events`（右键等事件观察）/ `t_timer` 驱动；页面端 clipboard 与 events 两个模块独立文件，文档与用例同步
- [ ] SPEC-02 ATB 的 import map 补齐 clipboard 与 events 两个模块的映射与同源资源服务
- [ ] SPEC-02 每条用例结束清理 `t_clipboard.t_unmock` / `t_events.t_unwatch` / `t_timer.t_unmock`（配对规则强制）
- [ ] SPEC-03 `lite-browser` 观察接口登记进 `no-observation-data-write-in-test`；页面只读诊断对象登记通道就位并登记 `window.boardPerf`（页面不改，测试只读放行）
- [ ] SPEC-04 `page.evaluate` 回调出现页面内部名字、测试导入的辅助模块、`navigator.clipboard` 或借 `window` 访问页面内部属性时报错；合理读法不误报
- [ ] SPEC-02 ATB 测试代码不再直接使用 `navigator.clipboard`（`i_clipboard()` 改经门面，直接读写点全部改掉）
- [ ] SPEC-02 ATB 页面生产代码不再直接使用 `navigator.clipboard`：`app.js` 的 6 处改为经业务模块调用门面，复制功能（含 `execCommand` 降级）回归通过；`browser-signals.mjs` 不再用字符串 `evaluate` 操作页面内定时门面
- [ ] SPEC-05 ATB 删除自有三段配置，`npm run lint` 通过，保留生效配置守护用例
- [ ] SPEC-06 ATB 界面测试不再调用页面内部名字、不在 `evaluate` 里发请求或改页面，相关用例经人工确认后修订并通过
- [ ] SPEC-07 全仓扫描从测试阶段移除，受影响的 REQ-20261203-002 用例经人工确认后修订并通过
- [ ] SPEC-08 ATB 测试辅助模块同步 `t_` 命名；插件入口核验补 `t_page`/`t_context` 识别（跨仓前置）
