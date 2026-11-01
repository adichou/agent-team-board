# 设计 — REQ-20261031-001 引入 ESLint 承载边界守卫：blackbox 页面黑盒禁令与 f_/pkg_ 方法隔离访问规则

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

### R2 方法隔离访问规则（三层前缀）

一条自定义规则，配置驱动：`{ packageRoots: ['litenvi-node'], filePrivate: 'f_', pkgInternal: 'pkg_' }`：

- **`f_*` 文件私有**：违规形态 = ① 跨文件 import（ImportSpecifier.imported.name 前缀判断）；
  ② 命名空间成员访问 `ns.f_x`（把「import 绑定 → 来源模块」记入 scope 归因）；③ 出现在导出面
  （`ExportNamedDeclaration` 导出名 / `ExportDefaultDeclaration` 对象字面量键）。同文件内使用放行。
- **`pkg_*` 包内协作**：违规形态 = 包外文件的 ①②③ 同上。包归属判定：import 目标 realpath 归一
  后比对 `packageRoots`（本仓消费 litenvi-node 经 `node_modules/litenvi-node` 软链，须 realpath——
  本仓 CLI 守卫已有 realpath 归一先例）；包内文件互访放行。
- **无前缀 / 原生协议名**：不检查。
- 双侧部署：litenvi-node 仓库自带同规则 lint（其仓流程提交）；本仓 config 承载消费侧检查。规则
  文件为共享单文件，litenvi 侧以相对路径引用或复制为软链（实施时按两仓协作现状定，倾向软链单一
  事实源）。

### `_` 前缀归位（litenvi-node）

残余 8 个：`_argv _ctx _enc _host _match _port _startupError _target`。逐个三选一：模块私有 →
`f_`；包内协作 → `pkg_`；误用 → 去前缀。归位后规则对「新增 `_` 前缀的导出面标识符」报错防回潮
（非导出局部 `_` 变量不拦，避免误伤解构占位等既有习惯——实施时按 litenvi 现状核对本口径）。

### R3 内部接口访问与方法注释

1. **内置规则负责导入名**：测试分区配置 `no-restricted-imports`，以导入名正则 `^_` 限制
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

`mock()` 返回公共门面、私有运行态不泄露等实际接口行为继续由现有接口契约测试验证。lint 只负责
静态访问约束，不能证明运行时对象的实际返回结构，不替代这些行为断言。

**开源选型（REQ-20260909-015）**：eslint v9（MIT）npm 引入；不 vendor；`licenses.md` 随引入
维护（库名 / 版本 / 引入方式 / License / 仓库地址）。自研两个自定义规则的理由如上（无成熟插件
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
