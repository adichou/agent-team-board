# 设计 — REQ-20261031-001 引入 ESLint 承载边界守卫：blackbox 页面黑盒禁令与 f_/pkg_/t_ 方法隔离访问规则

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

现状与动机见 README（正则绊线四类逃逸向量、方法隔离约定无机器核验、litenvi-node 残余 `_` 前缀
8 个标识符）。可行性结论：ESLint 可承载；import 禁令与形态禁令可由 core 规则覆盖，跨文件 / 跨包
访问边界需少量自定义规则，规模以绑定追踪、句柄归因及误报控制所需实现为准。

## 方案

### 技术选型

- ESLint v9 flat config（`eslint.config.mjs`），以 devDependency 引入；MIT，REQ-20260909-015
  白名单内，不 vendor。`licenses.md` 随引入创建。
- 自定义规则为本地文件（`scripts/tests/lib/eslint-rules/*.mjs` 或顶层 `lint-rules/`，实施时定），
  属本仓自研——自研理由（三选一）：现有开源插件无「按前缀的跨文件 / 跨包访问归因」能力
  （`eslint-plugin-import` 只做路径级，`id-match` 只做命名风格，均不做绑定归因），引入成本高于
  自研两个小规则。

### R1 页面黑盒边界（blackbox 分区）

配置分区（flat config `files: ['scripts/tests/blackbox/**/*.mjs']`）：

1. **import 全形态禁令**（自定义规则或 `no-restricted-imports` + 自定义补位）：禁
   `ImportDeclaration` / `ExportNamed/AllDeclaration` / `ImportExpression`（动态 import）/
   `CallExpression[callee.name='require']` 目标解析到 `scripts/web/actions/**`。与正则的本质差异：
   动态 import 与书写形式无关，AST 节点级命中。
2. **标识符与形态禁令**（`no-restricted-syntax` 选择器）：
   - 标识符 `actionFixture` / `bootBoardActionEnvironment` / `fixture.evaluate`；
   - `MemberExpression[property.name=/^(action|exports)$/]`（`.action.` / `.exports.`）；
   - `CallExpression[callee.property.name='route']`（route 桩）。
3. **别名归因**（自定义规则）：对受限 import 建立的本地绑定做 scope 追踪，其后的任何引用（含解构、
   再赋值后调用）报错——堵「`const c = await import(...); c.xxx()`」向量。
4. blackbox 依赖来源按下方 R4 分角色配置，不再用 `litenvi-node/*` 或 `../lib/` 整体放行；
   可达本地 helper 同样检查目标归属与禁用入口，防止中转绕过。

### R2 方法隔离访问规则（含测试专用前缀）

一条自定义规则，配置驱动：`{ packageRoots: ['litenvi-node'], filePrivate: 'f_', pkgInternal: 'pkg_', testOnly: 't_' }`：

- **`f_*` 文件私有**：违规形态 = ① 跨文件 import（ImportSpecifier.imported.name 前缀判断）；
  ② 命名空间成员访问 `ns.f_x`（把「import 绑定 → 来源模块」记入 scope 归因）；③ 出现在导出面
  （`ExportNamedDeclaration` 导出名 / `ExportDefaultDeclaration` 对象字面量键）。同文件内使用放行。
- **`pkg_*` 包内协作**：违规形态 = 包外文件的 ①②③ 同上。包归属判定：import 目标 realpath 归一
  后比对 `packageRoots`（本仓消费 litenvi-node 经 `node_modules/litenvi-node` 软链，须 realpath——
  本仓 CLI 守卫已有 realpath 归一先例）；包内文件互访放行。
- **`t_*` 测试专用**：按 R9 配置测试与生产文件角色；仅测试和认可夹具可消费，生产调用不因位于库内而豁免，库实现中的合法定义与导出放行。
- **无前缀 / 原生协议名**：不检查。
- 双侧部署：litenvi-node 仓库自带同规则 lint（其仓流程提交）；本仓 config 承载消费侧检查。规则
  文件为共享单文件，litenvi 侧以相对路径引用或复制为软链（实施时按两仓协作现状定，倾向软链单一
  事实源）。

### `_` 前缀归位（litenvi-node）

残余 8 个：`_argv _ctx _enc _host _match _port _startupError _target`。逐个三选一：模块私有 →
`f_`；包内协作 → `pkg_`；误用 → 去前缀。归位后规则对「新增 `_` 前缀的导出面标识符」报错防回潮
（非导出局部 `_` 变量不拦，避免误伤解构占位等既有习惯——实施时按 litenvi 现状核对本口径）。

### R3 内部接口访问与方法注释

接口应采用的级别以当前实际引用关系为依据：仅定义文件内使用为 `f_`，同包生产或工具跨文件调用为 `pkg_`，仅测试跨文件调用为 `t_`，跨包生产或工具调用为公开接口。先归因实际调用方，再校验接口定义、导出和注释；不能只检查调用是否满足已有前缀而忽略级别声明过宽。SC-LINT-ROLE-059 新增四类独立快照的正反对照，当前真实跑红，尚无相应分级推断实现；不包含 `pkg_` 级别变更流程。

1. **内置规则负责导入名**：所有受管 JavaScript 共用配置启用 `no-restricted-imports`，生产、工具和测试代码统一以导入名正则 `^_` 限制
   `_commandContext` 等内部导出；检查原始导出名，不能通过 `as` 改名绕过。`f_` / `pkg_` 的
   正式边界继续按 R2 检查。动态导入、命名空间与默认导出对象访问由自定义规则补位。
2. **自定义规则负责访问归因**：从 lite 模块的默认／具名／命名空间导入建立来源绑定，利用 AST
   与作用域跟踪本地别名、解构及返回句柄。例如 `manager._resolve()`、
   `manager['_resolve']()`、`const { _resolve: resolve } = manager` 及句柄 `_runSync()` 均须
   命中；局部同名变量遮蔽导入绑定时按实际作用域判断。返回值来源按 lite 公共 API 契约传播，
   不对任意同名方法或无关对象的 `_xxx` 属性一概报错。
3. **目录边界**：调用文件与目标模块路径 realpath 归一后，按配置中的产品／包根目录确定归属。
   产品外访问内部接口报错；同产品内按 `f_` 文件私有、`pkg_` 包内协作规则放行合法调用。测试
   文件单独识别，即使处于包根目录内，也禁止依赖上述内部导出及内部句柄方法。
4. **方法注释分类**：受检 lite 模块的方法定义及对外导出的方法须在关联注释中标明“私有／内部／
   外部”。`f_*` 对应私有、`pkg_*` 对应内部，公共 API 对应外部；兼容期 `_` 方法按其实际作用域
   分类并遵守归位要求。保留原名的原生协议方法按真实职责分类。缺失、分类矛盾及私有方法出现在
   导出面均报错；同一实现的引用不要求重复添加注释。

规则实现参考 [no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports)
及 [ESLint 自定义规则与作用域 API](https://eslint.org/docs/latest/extend/custom-rules)。内置规则
处理可直接表达的限制，自定义规则集中处理默认对象、句柄、目录边界与注释语义。

### R4 测试依赖来源检查

规则按 `files` 分区与文件角色配置：页面用例、lite 装配 helper、业务 helper、库接口契约测试。
配置维护每类文件允许的包／子路径、禁用目标、必需入口及明确的例外文件；本仓当前尚未安装
ESLint，本节是实施方案，不表示规则已生效。

1. **禁止导入**：用 `no-restricted-imports` 检查静态 import、带来源的再导出及受限导出名。
   内置规则不覆盖动态 import；自定义规则补 `ImportExpression`、`require`、`createRequire`
   返回的加载函数，并按作用域解析绑定，避免把局部同名函数误当成模块加载。
2. **目标归一**：解析包子路径、本仓相对路径及配置支持的别名，再 realpath 归一判定目标；
   同一禁用入口换写法仍报错。页面边界内无法静态确定目标的加载表达式报错并提示明确路径，
   不把未知目标静默当成合法依赖。
3. **本地依赖链**：自定义检查从页面测试与装配 helper 出发，遍历本仓可达 helper 的 import、
   再导出及可解析加载表达式，含 blackbox 目录外的 `scripts/tests/lib/`；用已访问集合处理循环
   依赖。ESLint 默认逐文件检查不会自动分析依赖图。检查止于第三方包边界，不递归检查其实现。
4. **必需装配入口**：页面测试文件须直接使用 `lite-board.mjs` 公共入口，或使用配置认可且最终
   连接该入口的业务 helper。检查来源绑定及引用，未使用的占位 import 不能满足要求；已有正确
   导入也不能抵消其他错误导入。不要求每条 `test()` 重复 import，也不把“存在引用”当作运行时
   每条用例实际装配成功的证明，运行行为继续由测试验证。
5. **角色例外**：页面测试及其可达装配 helper 禁止旧 `litenvi-node/environment.mjs`、
   `litenvi-node/playwright.mjs` 与生产 action 层；lite 装配 helper 对生产服务端入口的合法导入
   单独允许。`static-constraints-req-20261031-004.test.mjs` 等库接口契约测试可按明确文件配置
   导入 `environment.mjs` 验证其公共契约。其余 litenvi-node 公共子路径按角色列举，不整体放行。

实施时为错误消息给出违规目标、来源文件和允许入口；缺失依赖链指出需使用的装配入口。
规则名称与实现文件数量在实现时按职责确定，不受前文“两个小规则”的初步估算约束。

参考：[静态导入限制](https://eslint.org/docs/latest/rules/no-restricted-imports)、
[按文件配置](https://eslint.org/docs/latest/use/configure/configuration-files)、
[自定义规则](https://eslint.org/docs/latest/extend/custom-rules)。

### R7 Blackbox 生产依赖与交互边界

在 R4 的文件角色与依赖图上增加三类受限来源：生产内部模块、HTTP 客户端、原生子进程。
页面／Agent 测试不得借内部业务函数、直接 HTTP 请求或真实进程驱动 ATB；模拟 Agent 通过
`lite-child_process` 执行内存 Node，页面由已认可的 lite 夹具装配。实际网络／进程隔离和
产品入口覆盖仍由运行时检查及评审验证，不以 lint 成功宣称覆盖完整。

静态导入可优先使用 ESLint 内置限制；自定义规则基于作用域追踪静态／动态加载、
`require` / `createRequire`、默认及命名空间导入、解构和别名，关联本地 helper 与真实目标。
HTTP 规则需区分直接调用 ATB、外部服务模拟、故障注入与只读观测；子进程规则识别
`spawn`、`exec`、`execFile`、`fork` 及同步变体，不禁止读取子进程结果。若无法可靠识别
运行时动态目标，按 R4 的明确路径要求处理，不把不确定形态静默视作合规。

对既有服务启动夹具和公共模拟设施按文件、职责及公共 API 配置窄例外；不以整个目录或包
整体豁免。实施时先盘点 `blackbox/` 与可达 helper 的存量违规，登记迁移及收紧安排，并为
每条规则提供违规、合法使用、别名和同名局部对象的反例。不能用 lint 替代真实行为测试，
也不能通过删除业务断言或整目录排除消除存量违规。

### R8 禁止通配符导入

对本需求纳入 lint 的生产代码、测试及 helper 检查 ESM `ImportDeclaration` 中的
`ImportNamespaceSpecifier`，对 `import * as name from 'module'` 报错并提示改为按需具名
导入；模块实际提供默认导出时可使用默认导入。具名导入、具名改名导入、合法默认导入、
模块路径和普通字符串中的星号均不属于通配符导入。规则按语法节点判断，不以源码全文正则
匹配。先盘点受检范围内的存量用法并在落地时完成迁移，不靠整目录排除或禁用规则消除违规。
原有 R2/R4/R7 的命名空间和别名来源检查继续覆盖迁移期及其他可解析访问形态。

### R9 测试专用 API 的 ESLint 方案（2026-11-05，待实施）

1. 文件角色由 flat config 的路径和明确的夹具清单决定。ATB 的 `scripts/tests/**`、litenvi-node 的 `tests/**` 及其认可夹具按测试角色处理；其余文件按生产角色处理。不能靠文件中出现 `test()` 或导入测试框架来取得豁免。
2. 复用 R2/R4 的绑定与路径归因，覆盖静态／动态导入、require/createRequire、改名、默认对象、迁移期命名空间、局部别名、解构、静态字符串属性、可解析常量和可选链。追踪 `mgr.command(...)` 等已知 API 的返回句柄，识别其 `t_inject/t_onRun`。读取函数后转存、传参和再导出同样属于引用，无须等到直接调用才报错。
3. 生产代码可以使用 lite 模块的正常运行 API，不能因为模块同时导出 `t_*` 就封禁整份模块；生产经测试 helper 间接访问 `t_*` 也不得放行。复用本地依赖图，避免通过中转规避。对无法解析的受限访问提示明确路径或属性，不执行被测模块来求值，也不宣称支持任意运行时表达式。
4. 对外测试控制接口的命名及注释由静态规则核验。支持实现文件中的 `t_` 函数／方法声明、默认对象配置及具名导出，禁止对外暴露旧无前缀别名。接口定义与消费分开处理，库实现可以提供测试接口；无关对象、原生协议字段、注释和普通字符串不按前缀全局禁词。
5. 删除 `litenvi-node/tests/test-api.test.mjs`，不继续维护运行时接口枚举契约。将合法／违规样例固化为 ESLint 规则测试；现有 `t_mock/t_unmock` 生命周期、HTTP 故障、文件系统、进程与时钟行为用例保留。lint 只验证可静态分析的声明与访问边界，不能证明运行时对象结构或返回值。
6. 实施时核对项目 Node 版本、ESLint 维护状态与插件兼容性，再选择版本并按既有流程补 `licenses.md`。本次仅补充需求、方案和验收用例，不安装依赖、不增加 lint 配置、不宣称规则已生效。

### R5 Blackbox 规则候选与落地评估

完整候选矩阵见 README R5。本轮仅补充方案与评估用例，不安装依赖、不改生产或测试源码。
规则分成既有黑盒边界的 AST 落地，以及异步等待、固定睡眠、失败传播等新增质量建议；后者须
先做存量评估，不能将现有合法场景批量报错后靠关闭规则或删断言解决。

实施顺序建议：

1. 先落 R1/R4，并扩展页面调用来源归因：禁止业务函数捷径、业务状态赋值、路由伪造成功；
   明确 seed/setup、只读观测与失败注入的允许范围。
2. 核验 `eslint-plugin-playwright` 中 missing-playwright-await、no-wait-for-timeout、
   no-force-option 的可复用性，逐条配置，不整体继承 recommended。当前 runner 是 node:test，
   需测试具名／默认／改名导入、fixture.page、locator 别名、expect.poll、return、Promise.all
   与先保存 Promise 后等待；操作方法检测选项以拟锁定版本实际支持为准。
3. node:test 专属用例执行完整性自定义处理：识别 test/describe 的 only、skip、todo 变体、
   options 及 TestContext 跳过；同文件重名检查可 lint，跨文件 SC 唯一性和迁移映射仍归集中守卫。
4. 断言／注释检查识别真实绑定：node:assert/strict 的默认与具名导入、Playwright expect 及
   配置认可的断言 helper。不能只因出现名为 assert/expect 的变量就放行；也不能把 helper 内的
   合法断言判为空用例。按 API 位置核验消息，语法性恒真检查不能代替有效业务预期评审。
5. 清理模式只对已知公共 API 检查：如 Promise.withResolvers 闸门在 finally 释放，移除函数
   登记到 t.after 或统一 fixture 清理。资源是否实际释放、时序是否正确由运行时收尾继续核验。

evaluate 检查按执行上下文分类，不以成员名一刀切：允许 DOM/样式观测、滚动与初始化存储；
禁止调用页面业务入口、改业务容器和替换浏览器全局。函数回调与字符串脚本分别解析，模板
插值可静态分析时展开检查；受限边界内不能分析时报错。browser-signals 的门面注入采用
文件＋允许公共 API 的窄例外，不能仅凭文件名放行任意脚本。dispatchEvent 边界输入同样按
场景配置，不能用合成点击断言“禁用按钮吞掉真实点击”。

内置 no-empty 可拦无注释空块，不能完整发现吞错；项目规则还要处理带注释的空 catch、
Promise.catch 空回调和将失败改写为成功的已知模式。no-unsafe-finally 防止 finally 控制流
覆盖先前失败；合法 assert.rejects/throws、预期失败捕获及必要清理须有反例保证不误报。

规范来源以当前 SC 页面测试为准：REQ-20261025-001、迁移守卫、REQ-20261031-004 的注释
要求。旧 VM/API 测试 skill 的 runCases/体内零注释规则不作为 Blackbox 检查项。
布局是否符合预期、每次写后重读是否充分、竞态覆盖是否完整、分支覆盖率是否达标及无资源残留
均不以 lint 结论代替实际测试；保持 SHA-256、台账与映射守卫职责。

如采用 Playwright 插件，应通过 npm 引入、锁定与 ESLint v9 兼容的版本，在 licenses.md 维护
版本／License／仓库信息；本轮仅选型候选，未安装或验证插件运行。

参考：[插件规则目录](https://github.com/mskelton/eslint-plugin-playwright#rules)、
[异步等待规则](https://github.com/mskelton/eslint-plugin-playwright/blob/main/docs/rules/missing-playwright-await.md)、
[no-empty](https://eslint.org/docs/latest/rules/no-empty)、
[no-unsafe-finally](https://eslint.org/docs/latest/rules/no-unsafe-finally)。

### R5 注释规则的实现口径

项目规则暂称 `atb/blackbox-case-comments`，检查内容见 README 的注释细化表；名称为方案，
尚无实现。通过 scope 确认 node:test 的 test/it 及改名导入，按真实注册调用取得用例回调范围。
使用 `context.sourceCode.getCommentsBefore()` / `getCommentsInside()` 配合 token、range、loc
将注释归属到头注释、输入区段和预期分组；注释虽非 AST 节点，ESLint 提供专门读取接口。

- 头注释取紧邻注册语句的注释组，允许空行但不跨越代码语句；注释可换行，不规定物理单行。
  多个来源单号合法，校验编号格式与非空场景，不在规则内接入看板状态。
- 体内标记按回调范围和所属语句块关联，过滤字符串、其他用例与嵌套独立 helper 的注释；
  注释标签后应有实际说明，空白和配置列明的占位词不通过。作用域跟踪避免同名普通 test 函数误报。
- 按输入／预期标记与 AST 语句位置分段，预期段内须有认可断言；允许取值语句、await、分支或
  循环包裹断言及一组多断言。静态结构关联不等同于证明每条控制流都执行断言。
- 编号预期从 1 顺序递增；单组不编号形式按兼容配置处理，不能把循环运行次数当编号缺口。
  输入可多次出现。旧 VM 用例四要素集中头注释、runCases 和体内零注释格式不作为 SC 规则。
- 诊断指出文件、SC 编号、缺失字段或错误编号；场景/输入/预期不提供自动补写 fix，避免生成
  表面合规而没有真实含义的注释。引用真实性、中文表达质量及语义一致性保留评审与集中核验。

参考：[ESLint 注释 API](https://eslint.org/docs/latest/extend/custom-rules#accessing-comments)。

### 接入与闸门

- `npm run lint` 独立可跑；编辑器通过 ESLint 集成在编辑或保存时即时显示违规。
- `npm test` 在业务测试执行前运行 `npm run lint`（可用 npm `pretest`）；保留测试入口中的
  spawn eslint 守卫（按本仓 run-all 单文件预算语义），覆盖直接调用测试入口的场景。共享同一套
  lint 配置，避免不同入口检查口径漂移。
- CI 执行 `eslint . --max-warnings 0`，任何违规或警告均使检查失败，并接入合并必需检查。
- PreToolUse 钩子接入不在本单范围（另行评估）。

### 分工边界

现有守卫测试中的台账完整性 / SHA-256 冻结 / 映射目标存在性为**数据核验**，保留不动；仅「特征
正则」部分过渡期与 lint 并存一轮，确认 lint 稳定后删除正则段（守卫测试同步更新并在条目留痕）。

本轮新增的 `litenvi-node/tests/test-api.test.mjs` 删除，接口命名与访问权限交由 R9 的 ESLint 规则承接。`t_mock()` 返回值、故障与清理等实际行为继续由既有行为用例验证；lint 不执行生产代码，也不能证明运行时对象的实际返回结构。

**开源选型（REQ-20260909-015）**：ESLint（MIT）按实施时兼容性与维护状态选版，经 npm 引入；不 vendor；`licenses.md` 随引入
维护（库名 / 版本 / 引入方式 / License / 仓库地址）。自研必要的自定义规则，理由如上（无成熟插件
覆盖前缀访问归因）。

## 风险与边界

- **静态共性局限**：计算属性（`m['f_' + 'x']`）、`eval` / `new Function` 级刻意混淆不可拦截——
  与正则同限，威胁模型（自家 Agent + 人工，防漂移不防对抗）下接受；lint 报错消息写明此边界。
- **误报风险**：`.action.` / `.exports.` 的成员名在页面代码中可能合法出现（如 CSS 类名不含点、但
  对象属性恰好叫 action/exports）——R1 的成员规则限定在 blackbox 分区并按受限绑定归因，不全局
  禁词；实施时以现有全量 blackbox 文件跑零误报为验收线。
- **realpath 与平台**：macOS 开发机软链归一已验证；若未来跨平台（大小写 / 硬链接），包归属判定
  退化策略为比对 package.json name 字段兜底。
- **跨仓协作**：litenvi-node 侧 config / 规则引用 / `_` 归位改动随其仓库流程提交，不随本仓收口；
  本单验收含消费侧检查即可，litenvi 侧自行全绿。
- **性能**：lint 全仓成本以 flat config 分区收敛（blackbox 分区 + 全局 import 分区），单轮秒级，
  不进测试热路径。
- **范围边界**：不搭车修改既有正则守卫的数据核验部分；不引入 Prettier；Playwright lint 插件
  仅作为 R5 评估候选，按兼容性和许可核验后决定引入，不加入无关插件；不改动
  PreToolUse 钩子。

## ESLint 原生 ESM 加载

lite-cmd-eslint 移除同步迷你加载器、import/export 改写、eval/new Function、sourceURL 补丁及隐式 node:fs 注入。通过公开异步 spawn/execFile 执行，配置和规则源码留在真实排除目录，await import 交由 Node 处理模块解析、顶层 await、动态绑定和原始覆盖率位置；受检输入及规则的运行数据仍在内存卷。spawnSync 明确返回退出码 2 并提示改用异步入口，不保留近似 ESM 兜底。

根 eslint.config.mjs 导出 createConfig(projectRoot)，默认导出仍为真实仓库配置；测试用真实 .mjs 配置调用工厂传入各自的内存项目根，避免通过源码字符串替换伪造 import.meta。native-eslint-fixture.mjs 只准备临时配置源码、调用公开命令并返回观测，不封装断言；内存中的配置副本仅用于 ROLE-001 将配置文件作为受检输入，不参与模块加载。三处自研文件访问（attributions、test-sources、manifest-sources）改为显式导入 lite-fs，生产默认透传，测试读取内存运行数据。

验证包括原生 ESM 的多行 import、再导出、顶层 await、模块身份和动态绑定、命令参数/退出码、配置等待时的取消，以及真实 V8 未覆盖行锚点。额外比较 prefix-boundary 的 classify、scopeOf、originPackage 原始函数字符偏移与 V8 raw coverage，要求逐字偏移一致；不能仅以目录出现或栈帧行号正确认定覆盖率映射正确。依赖模块保留 Node 原生缓存，不承诺内存卷重置会重新执行已加载模块。


## 2026-11-10 实施补充：项目级 litenvi 策略

- 用户授权直接开发、不另行登记，并将本次变更归入 REQ-20261031-001；已用 `atb claim` 认领。
- `runtime/tasks/settings.json` 新增严格布尔 `litenvi.enabled`，默认 false。沿现有任务设置 API 局部合并，不联动 quality、MEIT、自动计划等已有设置。
- `scripts/lib/litenvi-policy.mjs` 从目标根目录识别 package.json、Package.swift、*.xcodeproj / *.xcworkspace，统一生成分析和开发指令。依赖由 AI 在目标项目执行接入，保存开关不安装软件，也不写死开发机库路径。
- 关闭时直接返回原提示词；开启时解除分析「仅补文档」的范围限制，要求引入库、可执行 Blackbox 用例和 test-cases.md 映射。Node 通过 lite 门面控制环境；Swift 通过 SwiftPM 产品和相应协议、工厂及视图测试入口。
- 分析主调度与领取结果共用冻结指令；开发主调度、批次专属 worker-spec、后台开发及续接提示词都带本单测试目标。批次规范落在本批次目录，不污染默认 worker-spec。原任务不因随后开关变化改写策略。
- 本次不新增第三方依赖；复用既有 litenvi-node 环境和页面测试骨架，无额外 licenses.md 条目。
- 验证通过页面操作保存、读取并切换项目，Agent 经 mock-agent CLI 创建和领取任务；不使用源码扫描代替行为验证。现有自动计划用例的说明定位限定到所属控件，适应新增设置行。
- 仓库在开工前已有大量未提交改动，app.js、actions/app.mjs、i18n.js 为混合文件；依系统认领快照归因，无法安全自动提交的整文件须保留待人工核对，不能将前置改动静默并入本次提交。


## 2026-11-10 补充：明确无需全量测试

用户明确要求在开启 litenvi 时补上「无需运行全量用例」。开发策略的共用指令现直接写明：开启 litenvi 配置后，只运行 lint 静态扫描和本需求或 Bug 所涉及的测试用例，无需运行全量用例。该句随主调度、开发执行规范和续接策略共用；关闭时不注入。同步中英文 AGENTS 的条件例外，避免与默认全量规则冲突。新增页面与 Agent CLI 行为用例先红后绿，同时验证关闭时不获得该例外。


## 2026-11-10 补充：规格影响分析与开发验证完整性

在共用 litenvi 策略中，分析新增「先说明受影响用例与修订原因，再直接修改可执行用例」要求；开发新增禁止以删改用例、放宽断言或调整 lint 规则/配置等手段换取通过的硬约束。移除开发阶段自行补齐用例的旧指令，改为先交回分析修订；开启时改写 worker-spec 与后台开发原来的「补用例跑红」步骤，关闭仍保持原提示词。

两项新增验收通过真实设置页开启、Agent CLI 创建并领取任务，核验分析主调度/领取指令以及开发主调度/实际 worker-spec。中英文 AGENTS 同步条件约束，仍按根文档规则保留工作区；未修改 ESLint 规则或配置，未删减既有断言。


## 2026-11-10 补充：litenvi 分阶段技能

- 按 skill-creator 创建 skills/litenvi-refine 与 skills/litenvi-dev，分别包含 SKILL.md、宿主 UI 元数据；分析技能的 references/node.md 与 references/swift.md 按技术栈读取，不强制加载无关分支。技能只在目标项目已开启 litenvi 时适用，不能因已安装而自行改项目配置。
- 分析技能承担规格映射、受影响用例说明、可执行测试与装配、实际运行及交接；开发技能保持已确认用例和 lint 规则，发现用例问题先交回分析。Swift 参考明确生命周期、TaskLauncher drain、identifier、NavigationLink 覆盖边界和真实 UI 自动化授权，不假定 ut-swift 在所有机器可用；当前环境可用时先读取。
- 共用策略按阶段加入技能名和基于 import.meta.url 解析的当前插件绝对路径，不依赖宿主技能列表或硬编码个人工作区。主技能和 /dev 命令增加模式路由，关闭时保留原工作流。
- 插件的 Codex/ZCode manifest 已将 ./skills 设为技能根，无需新增 manifest 字段。本机依 skill-ops 将 ~/AISkills/litenvi-* 链接到仓库技能，~/.zcode/skills/litenvi-* 链接到对应 ~/.codex/skills/litenvi-*；现有入口不覆盖。经链接读取时先解析真实路径，保证同插件的相对资源可达。
- 新增一条页面/Agent CLI 集成用例先红后绿：验证两阶段的主调度和领取规范引用各自可读的文件，关闭不新增引用。文档结构由官方 quick_validate 校验，参考链接、UI 元数据和本机链接另行检查；未调用模型进行独立代理前向评估，不把结构校验当作未来代理必然遵循规则的证明。


## 2026-11-10 补充：纯逻辑第三方库可以直接使用

按用户明确修订，第三方库不再一律要求薄代理：不依赖文件、网络、数据库等外部环境的纯逻辑库可以直接引入并在业务测试中真实执行；有上述外部环境依赖的库，在本项目建立薄代理隔离，测试对代理打桩，生产默认调用真实库。同步 refine/dev 技能、Node 参考、ATB 测试规范及本单相关策略文字，移除「第三方真实集成只验证加载、配置及接线」对纯逻辑库的不当限制；不替换自研业务逻辑的约束不变。

本轮仅修改指引与文档，未改变运行时代码、现有测试、lint 规则或依赖。使用技能结构校验、相关既有技能回归、lint 与语义复核验证，不新增仅匹配文档关键词的测试。


## 2026-11-10 补充：Blackbox 断言覆盖维度

按用户要求扩展 litenvi-refine 的「编写并运行 Blackbox 用例」章节，增加断言链、12 类适用维度与独立观测表、三个组合场景和断言实际执行约束。明确不能只断言接口返回；页面、状态与持久化/副作用应相互印证，预期值不能由被测算法自身生成。继续保留纯逻辑库直接执行、环境依赖库通过本项目代理打桩的边界。

本轮仅改技能与条目说明，不修改测试代码或 lint 规则；通过技能结构校验、既有相关回归、lint 和语义复核验证，未新增文档关键词匹配测试，也未将文档校验声称为业务行为已覆盖。


## 2026-11-10 补充：背景—痛点—规格驱动分析

- 更新 litenvi-refine 与共用分析提示词，先整理用户背景、痛点，再从确认事实推导正常流程和异常流程；无法确认的信息通过既有 refine hold 问题持久化/人工答复/续跑机制获取，不新增另一套状态或引导 UI，也不自动调用模型补造用户意图。
- 规格中的界面调整要求设计与可交互演示；用例在规格与设计后生成，先说明影响、再直接修订。用例文档先统计、再按规格维度分组，正常流程先于异常流程，跨维度引用不重复计数。
- 原完整性检查只读取旧版顶层描述/验收等标题，三段式会误报旧标题缺失且漏掉规格内的界面展示。新增结构适配器：仅识别到背景、痛点、规格三个主段时使用新判定，索引其嵌套标题供 UI 门槛使用；旧文档继续走原逻辑。缺失内容不算完整，Bug 标题的 UI 探测保留；内容是否忠实于用户、规格是否充分仍由分析和人工审查，不以标题存在代替语义质量。
- SC-LITENVI-SCOPE-05/06 先红后绿，验证实际任务指令、新旧正文兼容、三段缺失提示、嵌套演示拒绝/补齐后的真实账本及 accepted 状态不被代理改动。工具写入用现有 mock-agent，并用 sourceDirectories 只开放其私有临时守卫源码，业务数据仍在内存卷。
- 本单用例文档保留 80 个唯一文件/方法引用，重组为 8 个规格维度，执行记录原文迁入测试报告；未删减或弱化旧用例。三条新增缺失反馈同步英文词典。


## 2026-11-10 补充：持久化断言包含分布式缓存

按用户要求扩展 litenvi-refine 的「持久化与重新读取」维度：根据实际缓存策略核对缓存与持久层一致性、失效/回填、TTL、跨实例读写、迟到回填与旧值覆盖；观测缓存键、命名空间、值、版本、TTL 及独立账本，不仅看代理返回。区分持久化成功与缓存成功、正常缓存回填与额外业务写入；最终一致性按约定收敛，不强加立即一致，时间通过受控时钟/闸门推进。分布式缓存依赖外部环境，通过本项目薄代理打桩验证。

本轮仅修改技能与说明，未改用例、业务实现或 lint 规则，不新增文档关键词测试。


## 2026-11-10 补充：Blackbox 指引面向通用项目

按用户要求删除 litenvi-refine 中「项目切换时旧响应迟到」的 ATB 特定组合示例。异步竞态和隔离维度改为依据产品实际业务边界选用；保存成功/失败示例也改为业务实际入口、适用状态与未参与操作的数据，避免默认所有产品都有多项目切换、界面或相同草稿/忙态。保留通用的迟到响应和隔离验证能力，不强制不存在的场景。

本轮仅修改技能与记录，未修改运行时代码、测试或 lint 规则。


## 2026-11-10 补充：通用技能、界面一致性与框架能力缺口

保留两个技能的名称以兼容现有调用，正文分别安排通用指导和仅在开启 litenvi 后执行的附加指导。同步更新技能列表中的简介以及主技能、开发命令的阅读入口。未开启时仍采用项目原有的依赖、工具和检查范围，本轮不改变运行时提示词生成逻辑。

开发技能要求复用项目统一组件和样式，覆盖所有控件及正常、加载、禁用、错误等适用状态，并检查项目支持的主题和实际渲染。截图中次要按钮遗漏样式的问题用于说明检查范围，本轮没有修改该按钮的实现。

分析技能先用当前版本的公开接口确认能力缺口，区分接线错误和真实缺失。缺失时准备上游需求、引导用户提出并等待能力可用；复验后重新分析当前需求。开发遇到同类问题也先交回分析。用户对某项本地扩展的明确批准只适用于该具体范围，不允许顺带降低测试或 lint 标准。

四类文档的写法集中在一份通俗文档指引，由两个技能引用：先说明读者需要判断的事情，再提供定位信息和原始证据。测试报告与覆盖率报告分别如实说明执行结果和测量范围，不把编译、未执行或高覆盖率等同于行为正确。


## 2026-11-10 补充：/dev 强制读取通用开发指导

将开发命令中的“可采用”改为必须先读取开发技能，并同步主技能入口。读取之后再判断 litenvi 配置：通用要求始终遵守，专属要求仅在开启时执行。本轮只修改命令与技能文档，不改变关闭模式时的运行时提示词生成逻辑。
