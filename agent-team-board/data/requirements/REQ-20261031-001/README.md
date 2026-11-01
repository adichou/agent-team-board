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
- **R5 Blackbox 行为边界与质量检查候选（文档讨论方案，尚未实施）**：以
  REQ-20261025-001 的完整生产页面／环境边界替身原则、当前迁移守卫及
  REQ-20261031-004 的 SC 注释要求为依据。除 R1/R4 外，还可检查以下内容；既有边界优先，
  新增质量建议经存量评估后再启用，不把候选规则自动视为已生效禁令。

  | 检查项 | 可检查的违规或缺口 | 实现方式及适用边界 |
  | ---- | ---- | ---- |
  | 不绕过真实页面 | 直接调用 action／工厂、经 evaluate 调业务函数或改业务状态、用 HTTP 写请求代替用户操作 | 项目自定义规则追踪 fixture/page/请求绑定；seed/setup 初始化与只读请求观测按角色放行 |
  | 不替换业务结果 | page/context 路由桩、业务函数替换、覆盖 fetch/XMLHttpRequest/浏览器全局以伪造成功 | R1 扩展自定义规则；环境边界失败注入、请求闸门与已批准的 lite timer 门面放行，不禁止全部 mock |
  | 异步动作与断言被等待 | 漏 await/return 的 Playwright 操作、异步 expect、expect.poll | 候选 `playwright/missing-playwright-await`，对 fixture.page、locator 别名及操作方法核验能力；合法 return、Promise.all 与先保存后等待放行 |
  | 不靠固定睡眠同步 | waitForTimeout、用 setTimeout 包装 sleep 等待页面“应该完成” | 候选 `playwright/no-wait-for-timeout` ＋ 自定义补位；使用可观察条件等待，合法 clock/timer 控制不误报 |
  | 不强行绕过交互限制 | click/fill/check 的 force:true；用 dispatchEvent/DOM click 假装证明真实点击或禁用按钮行为 | 候选 `playwright/no-force-option` ＋ 自定义检查；合成事件用于边界输入的既有场景单列例外，不全禁 dispatchEvent |
  | 用例不被缩减执行 | node:test 的 only/skip/todo 方法、选项及 t.skip/t.todo；重复场景标题或 SC 编号 | 按 node:test 实际绑定自定义检查；跨文件 SC 唯一性保留集中守卫，运行参数过滤及实际执行数仍靠运行器核验 |
  | 不吞掉失败 | 空 catch、catch 后默认成功、finally 中 return 覆盖断言异常 | 内置 no-empty、no-unsafe-finally 加项目规则；有注释的空 catch 也需补查，预期失败断言与合法清理不误报 |
  | 存在可诊断断言 | 用例没有 assert/expect/认可断言 helper，仅 console.log；明显恒真断言、缺少断言消息 | 自定义规则兼容 node:assert 与 Playwright expect；消息位置按 API 签名检查，不声称能证明断言充分性 |
  | 注释与归属完整 | 紧邻场景注释缺场景／单号，体内缺输入／预期标注；场景名与所在模块不符 | 解析 AST 与注释，按当前 SC 格式检查；来源映射、条目真实性仍由台账／集中核验承担 |
  | 临时资源登记清理 | 请求闸门没有 finally 释放、临时故障移除与资源关闭缺少登记 | 自定义检查已知 API 的 finally/t.after/统一 fixture 清理模式；共享浏览器由 fixture 收口，不要求每例 close；实际残留仍运行时检查 |

  不整体开启插件推荐配置。当前用例注册来自 `node:test`，`expect` 来自 `@playwright/test`，
  与 Playwright Test runner 并非同一结构；每条复用规则须验证能识别本仓导入、fixture 和别名。
  `no-conditional-in-test`、禁止 CSS locator／nth、限制断言数量等不自动列为本仓规范：表驱动、
  竞态流程及当前定位方式存在合法用途。

  `page/locator.evaluate()` 的只读 DOM、计算样式、布局观测、滚动，以及明确初始化阶段的
  storage 准备允许；禁止的是业务捷径与替换。字符串脚本也须解析，无法分析的脚本在受限边界
  报错并要求改为可检查形式；`browser-signals.mjs` 的公共 timer 注入按明确文件和允许门面
  单列，不作为任意脚本执行豁免。旧 VM/API 用例规范的 runCases 与体内零注释约定不搬到 SC 用例。

  参考：[Playwright 插件规则目录](https://github.com/mskelton/eslint-plugin-playwright#rules)、
  [异步等待检查](https://github.com/mskelton/eslint-plugin-playwright/blob/main/docs/rules/missing-playwright-await.md)、
  [ESLint finally 检查](https://eslint.org/docs/latest/rules/no-unsafe-finally)。

  **注释检查细化**：使用项目自定义规则，将真实 `node:test` 注册调用、回调范围与注释位置
  关联，而不是全文件搜索关键词；ESLint 的 `SourceCode` 注释 API 可以读取节点前及节点内注释。

  | 可自动检查项 | 具体口径 |
  | ---- | ---- |
  | 场景头注释 | 每个用例紧邻头注释包含非空「场景：」与至少一个格式有效的 REQ-/BUG- 单号；兼容单行及多行注释、`单号 REQ-…` 与 `单号：REQ-…`；文件头说明不能代替用例头注释 |
  | 输入标注 | 用例体内有非空「输入：」说明并位于对应输入步骤前；允许一例多段输入，不要求重复描述 helper 内部实现 |
  | 预期标注 | 预期分组前有非空「预期 N：」；采用编号时从 1 连续递增、不重复、不倒序；既有不编号「预期：」单组写法作为兼容格式配置，先盘点再决定是否统一 |
  | 注释与代码关联 | 每个预期分组包含可识别 assert/expect 或认可断言 helper；允许一组多断言和循环断言，不要求每条断言前重复注释；输入／预期区段边界由 AST 语句位置确定 |
  | 防止串用与假匹配 | 前一用例、文件头、字符串中的标记，以及嵌套独立 helper 的注释不能替当前用例满足要求；标记后仅空白或“待补充／TODO”不算有效内容 |

  上述输入／预期关联只能检查位置与已知代码形态，不能证明自然语言与实际操作、预期语义
  完全一致。中文描述是否清楚、数值是否真实、来源是否准确仍需评审；单号存在性与来源映射
  继续由集中核验承担。规则只定位缺口并给出格式提示，不自动编造场景、输入或预期。
  SC 注释与 R3 的方法访问级别注释分别检查，不能用“私有／内部／外部”标签替代场景说明。

  参考：[ESLint 注释读取 API](https://eslint.org/docs/latest/extend/custom-rules#accessing-comments)。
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
- [ ] R5 各候选完成与既有规范的对应、存量兼容性及 node:test/fixture 识别评估，记录启用项与暂缓项；启用规则具有违规与合法例外的对照用例
- [ ] R5 注释规则核验场景／单号／输入／预期的归属、非空内容、分组与编号；兼容多行、既有无冒号单号、单组预期及循环断言，不将占位词、字符串或其他用例注释判为合规
- [ ] `npm run lint` 可独立执行；编辑器能即时提示；`npm test` 在业务测试前运行 lint，保留直接
      执行测试入口时的 spawn eslint 守卫，保持全量单闸门语义
- [ ] CI 执行 `eslint . --max-warnings 0`，存在违规或警告时检查失败，阻止合并
- [ ] `mock()` 公共门面及私有运行态不泄露的接口契约测试继续通过，不以静态 lint 替代行为验证
- [ ] 现有迁移守卫（台账 / SHA-256 / 映射目标）不回退，`npm test` 全绿
- [ ] 条目目录维护 `licenses.md`（eslint 及随行插件：库名 / 版本 / 引入方式 / License / 仓库地址）
