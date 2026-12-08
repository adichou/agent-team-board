# REQ-20261208-005 no-undef 迁入 atb-eslint-plugin 并默认开启，lite-browser 提供浏览器能力替身与观察接口，ATB 删除自有配置并修正越界的界面测试

- 状态：submitted（待人工接受）
- 创建：2026-12-08T02:58:56.402Z

## 描述

### 背景

REQ-20261203-002 给 `npm run lint` 打开了 ESLint 的「未定义名字」检查（规则名 `no-undef`：代码引用了一个哪里都没定义的名字就报错）。它的做法是在 ATB 自己的 `eslint.config.mjs` 里追加三段配置。

这个做法有问题。ATB 使用的公共 ESLint 插件 `atb-eslint-plugin` 才是该提供这项检查的地方：所有使用插件的项目都应该自动获得它，而不是每个项目各写一遍。ATB 只需要修掉检查报出来的问题。

ATB 自己追加的那三段配置里，有一段专门声明了 7 个「看板页面内部变量」是合法的（`state`、`f_applicationActions`、`f_renderDrawer` 等）。这段声明把一类不合格的测试写法掩盖掉了。

### 痛点

1. **公共能力放在了单个项目里。** 插件工厂 `createConfig()` 目前没有开启 `no-undef`，也没有声明任何运行环境的全局名字；其他使用插件的项目得不到这项检查。
2. **界面测试绕过了公开入口。** 界面测试应当用真实的用户操作（点击、输入）驱动页面。实测有 19 处（3 个文件）在 `page.evaluate` 里直接调用页面内部变量和函数，与页面内部实现绑定；另有约 13 处在 `page.evaluate` 里直接发请求、8 处在里面改页面或合成点击。按现在的规则这些都不会被发现，因为那 7 个名字被声明成了合法的。
3. **测试自己往页面上放临时对象。** 界面测试里出现约 15 个 `window.__xxx` 一类的临时对象（如 `__qaCtxPrevented`、`__atbSc39Seen`），多数只出现在 1 个文件里，用来代替剪贴板、右键菜单等浏览器能力或记录发生的事。它们没有统一约定，也没有登记。
4. **全量测试慢。** `scripts/tests/config/eslint.config.test.mjs` 里有 5 条用例会把整个仓库重新扫一遍（约 90 秒，和其他测试抢 CPU 时实测 456 秒），而 `npm test` 的前置 lint 刚刚才扫过整个仓库、结论相同。这 5 条共享同一次扫描，耗时全记在第一条 `SC-1.2` 头上，其他测试都在等它。

### 规格

**SPEC-01 `atb-eslint-plugin` 默认开启未定义名字检查**

- 插件工厂默认启用 `no-undef`，级别为 error，不需要使用方另行打开。
- 插件负责声明运行环境的全局名字：Node 环境文件声明 `process`、`Buffer` 等；浏览器环境文件声明 `window`、`document` 等。界面测试文件本身跑在 Node 里，但其中的页面回调代码跑在浏览器里，所以测试目录必须同时声明两套全局，否则读 `document` 的回调会被误报。
- 插件自身代码在新规则下零报错（登记时实测 84 个文件 0 报错）。

**SPEC-02 `litenvi-node` 的 `lite-browser` 提供浏览器能力替身和观察接口**

- 剪贴板成为 `lite-browser` 的一项环境边界门面，与 `lite-fs`、`lite-child_process` 等同一模型：测试对剪贴板的**读和写都从 `lite-browser` 的接口进入**，测试代码不再直接使用 `navigator.clipboard`。
- 默认透传：门面转给浏览器原生剪贴板，用于少量验证「页面与真实剪贴板确实接通」的用例。保留它的原因是页面有降级逻辑（`app.js:1506`：非安全上下文或权限被拒时降级到 `execCommand`），内存实现模拟不出真实浏览器的这些行为。
- 显式 `t_mock()` 后为内存剪贴板：不碰真实剪贴板，用例之间不串内容；页面写入被记录；可预置内容、注入失败或挂起。观察接口读取写入记录（次数与内容），只读，返回数据不能被测试修改，按 litenvi 其他模块的做法仅在 `t_mock()` 后可用。
- 右键与剪贴板性质不同，不设替身：右键是用户输入，用 Playwright 的真实点击完成（`locator.click({ button: 'right' })`；贴视口边角的场景用 `page.mouse.click(x, y, { button: 'right' })` 发真实右键，不再用 `dispatchEvent` 合成事件）。页面的右键菜单处理逻辑照常真实执行。
- `lite-browser` 为右键只提供**事件观察**：在页面加载时装好统一的事件记录器，观察接口读取到达 window 的事件及其 `defaultPrevented`，供测试确认「页面是否拦掉了浏览器默认菜单」。做成通用的事件观察而不是只认 `contextmenu`。测试不再自己往页面装监听器或放 `window.__qaCtxPrevented` 一类的临时对象（现状见 `scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs:86`，目前仅此 1 个文件使用）。
- 文字选区不设门面，也不要求用鼠标拖选：读选区和设置选区都直接用浏览器公开接口（`window.getSelection()`、`document.createRange()`），可在 `evaluate` 里调用。分界线是「被验证的那个交互必须真实；前置条件可以用浏览器的公开接口准备」：这些用例验证的是右键，右键必须是真实点击；选区只是把页面摆到「已选中一段文字」的前置状态，不依赖 ATB 任何内部实现。现有 7 处设置或清除选区的写法（集中在 `doc-ctx-menu-bug-20261204-009` 及其 `-qa` 两个文件）保持不变。
- 测试不再自己替换 `navigator.clipboard.writeText`，也不再通过写入来预置状态。现有集中封装的 `i_clipboard()`（`scripts/tests/lib/lite-board.mjs:300`，33 个测试文件使用）改为调用门面。
- **页面的生产代码同样经门面使用剪贴板**，不再直接写 `navigator.clipboard`。先例是 `scripts/web/actions/board.mjs:7` 的周期轮询已经改为从 `litenvi-node/lite-browser-timer.mjs` 导入；剪贴板一直是漏网的，6 处直接调用都在 `scripts/web/app.js`（1509、1754、1985、2781、5750、6263 行）。页面自己导入门面后，测试打开 `t_mock()` 时门面直接切到内存实现并记录写入，不需要替换任何浏览器全局。
- `app.js` 是传统脚本、不能使用 `import`，所以复制能力（现为 `app.js:1506` 的通用复制函数）移入一个业务模块，由该模块导入门面，`app.js` 经 `window.ATBActions` 调用。「非安全上下文或权限被拒时降级到 `execCommand`」是页面的既定行为，移动时保持不变。这 6 处属于页面生产代码改动，需有对应的回归验证。
- `lite-browser` 同时收编「测试代替操作页面内门面」的能力：现状是 `scripts/tests/lib/browser-signals.mjs:8` 用字符串形式的 `evaluate` 在页面里动态导入定时门面，个别测试还把结果挂在 `window.__atbQaTick` 上。这类操作改由 `lite-browser` 提供，测试不再自己写。
- 接口命名符合 litenvi 前缀约定（`t_` 仅测试可用）；透传模式下用例之间的内容隔离方式（导航后自动清空或用例自行复原）在 `litenvi-node` 实施时确定。
- 同步模块说明文档并补用例。

**SPEC-03 `atb-eslint-plugin` 登记 `lite-browser` 的观察接口**

- 把 `lite-browser` 的观察接口登记进现有规则 `no-observation-data-write-in-test` 的观察来源清单，与已登记的 `t_requests()`、`t_calls()`、`t_exitCodes()`、`t_defined()` 同一口径。

**SPEC-04 `atb-eslint-plugin` 新增「`page.evaluate` 不得越界」的判定**

- 界面测试里 `page.evaluate` 回调中只允许出现：浏览器内置能力（`document`、`getComputedStyle`、`sessionStorage` 等）、回调自己声明的参数和局部变量、已登记的观察接口。
- 出现其他名字即报错，包括页面内部名字（`state`、`f_renderDrawer`）和测试文件导入的辅助模块（后者在浏览器里并不存在，现在要运行时才报错）。
- 同时禁止借 `window` 访问页面内部属性，避免把 `state.x` 改写成 `window.某对象.x` 绕过。
- `evaluate` 回调里不得出现 `navigator.clipboard`，读和写都报错并提示改用 `lite-browser` 门面。统一禁止而不区分读写，是因为区分时要处理 `const c = navigator.clipboard; c.writeText()` 这类间接写法，容易漏。
- 读页面内容这类合理用法（读计算样式、滚动尺寸、焦点、存储）不受影响。用浏览器公开接口准备前置状态（如设置文字选区）同样不受影响；判断依据是「被验证的交互必须真实」，而不是「evaluate 里只能读不能写」。

**SPEC-04 与现有规则的分工**

`evaluate` 里的越界写法由两条规则各管一半，缺一不可。原因是新判定只看「名字从哪来」，看不出「这是在准备前置条件，还是在伪造被验证的行为」：`selection.addRange()`（准备前置状态，允许）和 `el.click()`（伪造被验证的点击，禁止）在它眼里都是浏览器公开接口的调用。

| 规则 | 判断什么 | 能拦住什么 | 拦不住什么 |
| --- | --- | --- | --- |
| **新判定**（SPEC-04） | 名字的来源 | 页面内部名字（`state`、`f_renderDrawer`）；测试文件导入的辅助模块；`navigator.clipboard`；借 `window` 访问页面内部属性 | 用浏览器公开接口伪造交互（`el.click()`、合成事件） |
| **现有规则** `no-fake-page-interactions-in-test` | 行为的性质 | 合成点击（`syntheticClick`）；用写请求代替交互（`fetchWriteInEvaluate`）；直接调用 HTTP 接口驱动业务（`banDirectHttp`）；伪造响应（`routeStub`） | 访问页面内部状态；名字来源问题 |

两条规则同时生效，`evaluate` 里合法的写法只有三类：读浏览器自身状态、用浏览器公开接口准备前置状态、读取已登记的观察接口。

登记时实测的现状与对应去向：

| 写法 | 处数 | 由哪条规则管 |
| --- | --- | --- |
| 调用页面内部名字 | 19 处 / 3 文件 | 新判定 |
| 改页面或合成点击 | 8 处 / 5 文件 | 现有规则 |
| 在 `evaluate` 里发请求 | 约 13 处 / 7 文件 | 现有规则 |

现有规则已经启用，但后两行现在没有报错。完善阶段要逐条核对原因（例如发的是读请求而现有选项只拦写请求，或写法没被识别），把漏掉的部分作为本单在 `atb-eslint-plugin` 侧的补齐项列出；不通过放宽任何一条规则来解决。用例按「一条越界写法至少被一条规则拦住」来写，并为上表每一行各写一条拦截用例和一条合法写法不误报的用例。

**SPEC-05 ATB 删除自有配置**

- 删除 `eslint.config.mjs` 里自己追加的三段 `no-undef` 配置，不再声明任何页面内部名字。
- 未定义名字检查完全由插件提供；ATB 侧保留一条便宜的配置守护用例，断言「插件给出的生效配置里 `no-undef` 为 error」，防止插件日后关闭规则而 ATB 不知情。

**SPEC-06 ATB 修正报出来的测试问题**

- 19 处调用页面内部变量和函数的写法，改为真实界面操作加测试数据夹具（用 `lite-board.mjs` 的 `i_boardData()` / `i_item()` 造出特殊形态的条目），不再改页面内部状态。
- 约 13 处在 `page.evaluate` 里发请求、8 处改页面或合成点击的写法，改为对应的用户操作。
- 个别用例里测试自装的 `window` 临时对象，改用 `lite-browser` 的替身和观察接口。
- 纯内部的防御分支（如 `f_renderDrawer` 开头「条目为空就返回」）不强行用界面测试覆盖，在用例里写明原因：该分支只在「条目 A 的后台轮询在条目 B 尚未加载完时触发重渲染」的时序窗口才会走到，读取失败时页面会提示并关闭抽屉、不会渲染。

**SPEC-07 去掉测试阶段重复的全仓扫描**

- `scripts/tests/config/eslint.config.test.mjs` 中 5 条用例的全仓扫描部分退役：`SC-1.2`、`SC-1.3` 整条退役（结论由 `npm test` 的前置 lint 保证，每天定时测试也把它单列为一个阶段）；`SC-2.1`、`SC-2.2`、`SC-3.2` 去掉全仓扫描，保留各自便宜的小片段检查。
- 以上是 REQ-20261203-002 的已确认用例，修订在完善阶段列出「受影响用例及修订依据」，人工确认后才改。

### 依赖顺序与落地方式

三个仓库都没有互相同步的自动机制，必须按下面的顺序做：

1. `litenvi-node`：完成 SPEC-02 并发布新版本。
2. `atb-eslint-plugin`：依赖上一步的新版本，完成 SPEC-01、SPEC-03、SPEC-04 并发布新版本。默认开启属于对使用方有影响的变更，版本号相应提升。
3. `agent-team-board`：升级两个依赖，完成 SPEC-05、SPEC-06、SPEC-07。

`litenvi-node` 与 `atb-eslint-plugin` 两个仓库没有使用 ATB 看板，这两部分的改动不单独建条目，作为本单的前置条件在此记录。

> 登记时的理解，请人工接受时确认：前两个仓库的改动由 Agent 在各自仓库的特性分支上直接修改，只做编译与测试验证，不提交、不推送，由人工审阅后自行提交。

### 范围外

- 不全面禁用 `page.evaluate`。129 处只读用法（读文字、属性、存储）多数属于合理用法，本次不强制改为 locator 断言，也不逐条清理。
- 不给全量测试阶段加时限，不处理其他慢用例。
- 不为覆盖防御分支而给页面新增对外接口。
- `app.js` 里 6 处直接使用 `setTimeout` 与剪贴板属同类问题，但定时器不是本单主题，不纳入。

## 验收标准

- [ ] SPEC-01 插件默认启用 `no-undef`（error），负责 Node 与浏览器全局声明；插件自身代码零报错
- [ ] SPEC-02 `lite-browser` 提供剪贴板门面（默认透传，`t_mock()` 后为内存实现并可观察写入记录）与右键菜单观察数据，文档与用例同步
- [ ] SPEC-03 `lite-browser` 观察接口登记进 `no-observation-data-write-in-test`
- [ ] SPEC-04 `page.evaluate` 回调出现页面内部名字、测试导入的辅助模块、`navigator.clipboard` 或借 `window` 访问页面内部属性时报错；合理读法不误报
- [ ] SPEC-02 ATB 测试代码不再直接使用 `navigator.clipboard`（含 `i_clipboard()` 与 2 个直接写入预置内容的文件），读写都经 `lite-browser`
- [ ] SPEC-02 ATB 页面生产代码不再直接使用 `navigator.clipboard`：`app.js` 的 6 处改为经业务模块调用门面，复制功能（含 `execCommand` 降级）回归通过；`browser-signals.mjs` 不再用字符串 `evaluate` 操作页面内定时门面
- [ ] SPEC-05 ATB 删除自有三段配置，`npm run lint` 通过，保留一条生效配置守护用例
- [ ] SPEC-06 ATB 界面测试不再调用页面内部名字、不在 `evaluate` 里发请求或改页面，相关用例经人工确认后修订并通过
- [ ] SPEC-07 全仓扫描从测试阶段移除，受影响的 REQ-20261203-002 用例经人工确认后修订并通过
