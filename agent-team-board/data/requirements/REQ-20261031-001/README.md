# REQ-20261031-001 引入 ESLint 承载边界守卫：blackbox 页面黑盒禁令与 f_/pkg_ 方法隔离访问规则

- 状态：submitted（待人工接受）
- 创建：2026-10-31T08:16:08.908Z

## 描述

### 背景与动机

blackbox 页面黑盒边界目前由守卫测试内的**源文本正则**扫描承载（`blackbox-migration-req-20261025-001.test.mjs`），
四类已知逃逸向量：① 动态 `import()` 不带 `from` 不被匹配；② 字符串拼接 / 别名引用绕过特征词；
③ 经 `lib/` helper 中转（扫描只覆盖 blackbox 目录）；④ 守卫只随整套测试运行，单跑用例文件不触发。
正则绊线对"无意漂移"有效，但静态表达能力已到顶——需要 AST 级工具。

可以用 ESLint 检查测试的依赖来源：禁止指定包／子路径／导出名主要用内置规则；要求使用正确
装配入口、解析动态导入及检查 helper 中转依赖则用项目自定义规则。检查按测试类型配置，具体
口径见下方 R4；不能仅凭文件中出现一个正确的 import 就判定整份用例符合测试边界。

同时，litenvi-node 的方法隔离约定（文件私有 `f_` / 包内协作 `pkg_` / 无前缀公共，原生协议名保持
原名）目前只靠头注释约定，无机器核验；皮下重构后残余 `_` 前缀标识符 8 个待归位。

### 可行性结论（登记前已核查）

**ESLint 能承载，且两类需求都需要少量自定义规则**：core 规则（`no-restricted-imports` /
`no-restricted-syntax`）可覆盖 import 禁令与标识符/调用形态；**访问边界（f_ 跨文件、pkg_ 跨包）
超出 core 能力，需少量项目自定义规则实现**——规则可拿 filename + config、可解析 import 目标
（realpath 归一判定包归属，本仓已有 realpath 归一先例）、可用 scope manager 追踪受限绑定导入后的
全部引用（别名后仍命中）。残余局限与正则同类：计算属性 / eval 级刻意混淆不可静态拦截（威胁模型
下可接受）。静态字符串属性访问（如 `manager['_resolve']`）与解构属于必须覆盖的常规语法，
不属于上述局限；规则规模以完整覆盖绑定归因和访问形态为准。

### 范围

- **R1 页面黑盒边界**：blackbox 目录（含 helper）禁 import 生产 action 层（静态 / 动态 / require
  全形态）、禁 `actionFixture` / `bootBoardActionEnvironment` / `fixture.evaluate` 标识符与
  `.action.` / `.exports.` 访问、禁 route 桩调用——按别名追踪归因。
- **R2 方法隔离访问规则**：`f_*` 禁跨文件 import / 命名空间成员访问 / 出现在导出面（同文件内使用
  放行）；`pkg_*` 禁跨包 import 与访问（消费侧含本仓对 litenvi-node；realpath 判定包归属）；无前缀
  公共接口与原生协议名不检。
- **R3 内部接口访问与方法注释**：采用 ESLint 内置规则＋少量项目自定义规则，自动检查方法隔离
  约定；与 R2 的最终命名规则统一，`_` 检查用于兼容与防回潮，不新增第四类访问级别。

  | 检查内容 | 实现方式 |
  | ---- | ---- |
  | 测试禁止导入 `_commandContext` 等内部导出 | 内置 `no-restricted-imports` 按导入的导出名匹配 `^_`，改名导入仍检查原名 |
  | 测试禁止调用 `mgr._resolve()`、句柄的 `_runSync()` | 自定义规则识别 lite 模块导入绑定及其返回句柄，追踪成员访问与解构 |
  | 产品外的文件禁止使用内部接口 | 按调用文件与目标模块所属产品／包目录判定，沿用 realpath 归一；测试即使位于产品目录内也按测试限制检查 |
  | 方法注释必须标明“私有／内部／外部” | 自定义规则对照导出情况、方法名及所属范围核验注释与访问级别一致 |

  内置导入规则不能单独覆盖默认导出对象上的方法访问。自定义检查须追踪导入绑定，处理改名、
  别名、解构与字符串属性访问，覆盖 lite 模块返回的句柄；不得把无关对象的 `_xxx` 属性一起报错。
  例如以下三种测试写法均须报错：

  ```javascript
  import manager from '../lite-cmd-mgr.mjs';

  manager._resolve('git');
  manager['_resolve']('git');
  const { _resolve: resolve } = manager;
  ```

  参考：[ESLint 导入限制规则](https://eslint.org/docs/latest/rules/no-restricted-imports)、
  [自定义规则文档](https://eslint.org/docs/latest/extend/custom-rules)。
- **R4 测试依赖来源检查**：按页面用例、装配 helper、库接口契约测试等角色分别配置允许、禁止
  与必需入口，不给全部测试套一份包白名单。

  | 检查目标 | 规则与边界 |
  | ---- | ---- |
  | 禁止指定包、子路径或导出名 | `no-restricted-imports` 的 `paths` / `patterns` / `importNames` 等配置；覆盖静态导入与再导出，改名导入仍检查原导出名 |
  | 禁止动态导入或 CommonJS 加载 | 自定义规则检查 `ImportExpression` 及 `require` / `createRequire` 的加载绑定；内置 `no-restricted-imports` 只检查静态导入与再导出，不能独自覆盖这些形态 |
  | 要求页面用例使用正确装配入口 | 自定义规则检查测试文件直接引用 `lite-board.mjs` 的公共入口，或经配置认可的业务 helper 到达该入口；检查导入绑定的使用，不能用未使用的占位导入满足要求 |
  | 防止 helper 中转旧链 | 从页面测试及装配 helper 出发解析本仓本地依赖图，覆盖 `scripts/tests/lib/` 等目录中的可达 helper，并对解析后的目标路径作 realpath 归一；仅对 blackbox 文件逐文件 lint 不会自动完成此检查 |

  页面测试及其可达装配 helper 禁止导入旧 `litenvi-node/environment.mjs`、
  `litenvi-node/playwright.mjs` 装配入口及生产 `scripts/web/actions/**`；当前 lite 装配 helper
  合法的服务端生产入口导入按其角色配置放行。库接口契约测试如
  `static-constraints-req-20261031-004.test.mjs` 对 `environment.mjs` 的导入应显式放行，不全仓封禁。
  原设计中宽泛的 `litenvi-node/*` 允许范围改为按角色列出实际使用的公共子路径；未列入的路径
  报错并提示允许入口。检查只遍历本仓可达 helper，不递归审计第三方依赖的实现。

  默认检查单位是测试文件与其依赖链，允许多个 `test()` 共享装配 helper，不要求每条 `test()`
  重复导入同一包。导入绑定被使用仍不能证明每条用例运行时实际执行了装配或正确使用 mock，
  这部分保留行为测试。页面边界内无法静态确定目标的加载表达式报错，提示改为明确路径；包别名、
  相对路径与再导出不得改变目标判定。同一文件加载未批准的包，即使另有正确入口，也应报错。

  参考：[ESLint 按文件配置](https://eslint.org/docs/latest/use/configure/configuration-files)、
  [CommonJS 模块限制](https://eslint.org/docs/latest/rules/no-restricted-modules)。
- **配合项**：litenvi-node 残余 `_` 前缀标识符 8 个（`_argv _ctx _enc _host _match _port
  _startupError _target`）逐个归位（文件私有 → `f_`、包内协作 → `pkg_`、误用 → 去前缀），并对新增
  `_` 前缀导出报错防回潮。
- **分工边界**：台账完整性、SHA-256 冻结、映射目标存在性属数据核验，**保留在现有守卫测试**，本单
  只替换其中"特征正则"部分（过渡期允许两者并存一轮）。
- **运行接入**：编辑器在保存或编辑时即时提示；`npm test` 执行业务测试前运行 `npm run lint`；
  CI 执行 `eslint . --max-warnings 0`，违规时失败并作为合并检查。
- **接口契约分工**：`mock()` 是否返回公共门面、是否意外暴露私有运行态，继续由现有接口契约测试
  验证；ESLint 负责静态访问约束，契约测试负责实际返回行为，两者互补。

## 验收标准

- [ ] blackbox 目录任一 `.mjs`（含 helper）以静态 / 动态 / require 任一形态 import 生产 action
      层，lint 报错
- [ ] `actionFixture` / `bootBoardActionEnvironment` / `fixture.evaluate` 标识符、`.action.` /
      `.exports.` 成员访问、route 桩调用在 blackbox 报错，且**经本地变量别名后的引用仍命中**
- [ ] `f_*`：跨文件 import、命名空间成员访问、出现在导出面（具名导出 / default 导出对象键）均报
      错；同文件内使用不报
- [ ] `pkg_*`：包外 import / 访问报错（含本仓消费 litenvi-node 的真实软链路径）；同包内互访放行
- [ ] litenvi-node 残余 `_` 前缀标识符归位完成，且新增 `_` 前缀导出被 lint 拦截（防回潮）
- [ ] 测试导入 `_commandContext` 等内部导出报错，改名导入不能绕过；默认导出对象与 lite 返回
      句柄上的内部访问（含别名、解构、字符串属性）均报错，无关对象不误报
- [ ] 产品外文件访问内部接口报错，产品内合法协作按 R2 放行；测试文件仍执行更严格的测试禁令
- [ ] 方法注释缺少“私有／内部／外部”分类，或分类与方法名、导出情况矛盾时 lint 报错
- [ ] 页面测试及可达 helper 导入旧环境／旧浏览器装配入口报错；指定库接口契约测试的合法导入放行
- [ ] 页面用例缺少正确装配依赖链，或仅添加未使用的占位导入时报错；经认可业务 helper 使用入口放行
- [ ] 错误依赖经动态导入、require/createRequire、再导出、别名或目录外本地 helper 中转仍报错；页面边界内无法静态确定目标的加载表达式报错
- [ ] 多条用例共享装配 helper 不误报；正确导入与错误导入并存仍报错，不以静态导入检查代替行为验证
- [ ] `npm run lint` 可独立执行；编辑器能即时提示；`npm test` 在业务测试前运行 lint，保留直接
      执行测试入口时的 spawn eslint 守卫，保持全量单闸门语义
- [ ] CI 执行 `eslint . --max-warnings 0`，存在违规或警告时检查失败，阻止合并
- [ ] `mock()` 公共门面及私有运行态不泄露的接口契约测试继续通过，不以静态 lint 替代行为验证
- [ ] 现有迁移守卫（台账 / SHA-256 / 映射目标）不回退，`npm test` 全绿
- [ ] 条目目录维护 `licenses.md`（eslint 及随行插件：库名 / 版本 / 引入方式 / License / 仓库地址）
