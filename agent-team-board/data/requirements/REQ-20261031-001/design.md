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
- **范围边界**：不搭车修改既有正则守卫的数据核验部分；不引入 Prettier / 其他插件；不改动
  PreToolUse 钩子。
