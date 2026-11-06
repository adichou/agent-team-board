# REQ-20261031-001 引入 ESLint 承载边界守卫：blackbox 页面黑盒禁令与 f_/pkg_/t_ 方法隔离访问规则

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

同时，litenvi-node 的方法隔离约定（文件私有 `f_` / 包内协作 `pkg_` / 测试专用 `t_` / 无前缀公共，原生协议名保持
原名）目前只靠头注释约定，无机器核验；皮下重构后残余 `_` 前缀标识符 8 个待归位。

### 可行性结论（登记前已核查）

**ESLint 能承载，优先复用内置规则与成熟插件，按实际缺口补充项目规则**：core 规则
（`no-restricted-imports` / `no-restricted-syntax`）可覆盖静态导入禁令与已知语法形态；
**访问边界（f_ 跨文件、pkg_ 跨包、t_ 按角色消费）与依赖来源追踪需项目规则补足**——
规则可拿 filename + config、可解析加载目标
（realpath 归一判定包归属，本仓已有 realpath 归一先例）、可用 scope manager 追踪受限绑定导入后的
全部引用（别名后仍命中）。不承诺分析无法静态求值的计算属性或任意 eval 级刻意混淆（威胁模型
下可接受）；受限边界内的不确定访问／脚本按 R4/R9/R10 报错，不静默放行。静态字符串属性
（如 `manager['_resolve']`）、可解析常量与解构属于必须覆盖的常规语法，不属于上述局限；
规则规模以完整覆盖绑定归因和访问形态为准。

### 已确认决策（2026-11-06，规则待实施）

- registry 依赖统一使用精确版本，dependencies、devDependencies、peerDependencies 与
  optionalDependencies 均不放宽为 ^/~ 等范围；禁止 latest、next 等所有 dist-tag 依赖标签。
  已认可的 file 路径属于独立的来源白名单例外，不将其伪装成 semver 精确版本。
- 本地路径按明确包名与规范化目标路径白名单管理；ATB 消费侧已认可
  `litenvi-node → file:../litenvi-node`，不整体放行本地来源。其他 git／URL 来源策略仍待确认。
- ATB 与 litenvi-node 均不强制新增 engines、packageManager、license 等元信息字段；已有字段
  仍检查格式有效性与实际兼容性，不影响既有必要字段检查、第三方许可白名单和 licenses.md 要求。
- 字段排序、依赖排序、脚本命名等风格检查可选，不作为必需合并门禁，也不自动排序。
- 已确认规则在实施交付时直接启用，不设先 warn 后 error 或存量违规长期豁免；本单交付内修正
  存量违规，保留有明确依据的合理例外，不通过排除目录或删除业务断言让检查通过。
- R5 七类测试质量约束均已确认纳入本轮必须实施范围：异步等待、禁止固定 sleep 猜测完成、
  禁止绕过实际交互、执行完整性、防吞错、有效且可诊断断言、已知临时资源登记清理。
  既有黑盒边界与 SC 要素继续必需；插件选型／适配可评估，但不能因插件不支持而暂缓检查目标，
  必要时自定义补位。插件版本、兼容性与存量清单属实施阶段的技术核验，不是待用户决定的启用政策。
- R5 进一步确认五项细化检查同属本轮必需范围：同步／异步异常断言用法、预期错误匹配、
  t.test 子测试等待、测试／hook 不混用回调和 Promise、按 Node 版本检查测试选项；与原七类
  目标一并直接启用 error 并修正存量，保留对应合法用法和静态可识别边界。

### 现成规则复用与选版（2026-11-06 补充，待实施）

| 规则／插件候选 | 可承担的检查 | 不能据此宣称覆盖的部分 |
| ---- | ---- | ---- |
| 内置 `no-restricted-imports` | `paths` / `patterns` / `importNames` / `importNamePattern` 限制静态导入及相关再导出；具名改名导入按原导出名判断 | 动态 `import()`、CommonJS 加载、默认对象成员、返回句柄和传递依赖 |
| 内置 `no-restricted-syntax` | R8 的 `ImportNamespaceSpecifier`；R6 已知标识符、字符串、模板片段及按函数范围限定的 AST 禁令 | 别名来源、拼接结果、任意跨文件语义与必需结构存在性 |
| 内置 `no-restricted-properties` | 简单且明确的对象／属性访问限制 | 对象是否来自 lite 模块、返回值及跨包权限；不能按同名属性误伤无关对象 |
| 内置 `no-unused-vars` | 完全未使用的占位导入 | 导入绑定有引用并不证明其承担了正确装配职责，R4 仍检查真实入口依赖链 |
| 内置 `no-empty`、`no-unsafe-finally` | 空块与 finally 控制流覆盖 | `no-empty` 放过只含注释的空 catch；catch 后默认成功及其他吞错形式仍需补查 |
| `eslint-plugin-import` 的 `import/no-restricted-paths`、`import/no-internal-modules` | 按解析后路径的 zones／except 约束直接依赖，以及限制包子路径 | realpath 包归属、前缀权限、createRequire 归因和本地 helper 传递依赖仍须按验收验证与补足 |
| `eslint-plugin-n` 的 `n/no-restricted-require` | 普通 CommonJS 模块加载禁令 | 当前上游实现从全局 require 追踪，不据此认定已支持 createRequire 返回的加载函数及所有别名 |
| `eslint-plugin-import` 的 `import/no-dynamic-require` | 禁止非字面量 require 路径；作为严格字面量策略候选 | 不能替代作用域归因；可解析常量可能被严格策略拒绝，不得无差别配置后误报 R9 合法常量 |
| `eslint-plugin-playwright` 的 `playwright/missing-playwright-await`、`playwright/no-wait-for-timeout`、`playwright/no-force-option` | 候选复用实现，用于 R5 已确认必需的异步等待、固定睡眠与 force 选项检查 | 本仓 node:test、fixture.page、locator 别名与自定义 helper 的识别能力逐条验证，缺口必须补齐 |
| `eslint-node-test`（配置命名空间 `node-test`） | 候选复用实现：`no-only-test` / `no-skip-test` / `no-todo-test` / `no-identical-title` / `no-constant-assertion` / `require-assertion` / `no-unawaited-rejects`，承接 R5 已确认检查目标 | 导入别名、选项、TestContext、Playwright expect 与认可断言 helper 的覆盖须验证并补齐；跨文件 SC 唯一性仍由集中守卫承担 |
| `eslint-node-test` 的五项细化规则 | `node-test/no-assert-throws-async`、`require-throws-expectation`、`no-unawaited-subtest`、`no-callback-and-promise`、`no-unknown-test-options`，承接 R5 新增的五项已确认必需检查 | 各规则须验证实际绑定与 Node 版本能力；静态不能识别任意 Promise 返回值或未知 spread，不无条件自动 await 子测试、不改变并发语义，缺口自定义补足 |
| `eslint-plugin-package-json`（配置命名空间 `package-json`） | R11 的 registry 精确版本、禁止全部 dist-tag、重复依赖及已有字段有效性；新增元信息不强制声明，排序等风格可选 | 本地来源按白名单管理，git／URL 来源政策仍待确认；不能代替项目脚本门禁、公共 API 清单、第三方许可、发布产物及 lock／安装一致性核验；不同于 `eslint-package-json`，不混用两者规则名 |

内置 `no-restricted-modules` 已废弃，新增 CommonJS 禁令优先评估 `n/no-restricted-require`，
不把旧规则作为新增首选。上述插件均为候选，不整体继承推荐配置，不因上游列有规则名就认定
本仓所有形态已覆盖；先用合法／违规对照样例验证，再记录复用项、自定义补位及未采用的插件项。
插件不适配时补足已确认检查目标，不以选型暂缓替代本轮必须交付的规则。
`missing-playwright-await` 当前文档提供 `includePageLocatorMethods` 选项，拟锁定版本是否支持
及其实际效果须验证，不把默认检查能力等同于全部页面操作均已受检。

ESLint 采用 flat config，但版本不在讨论阶段锁死。`eslint-node-test` 当前主分支文档要求
ESLint `>=10.4`，与现有 design.md 暂定 v9 存在兼容性差异；实际已发布版本、项目 Node 支持、
插件兼容性、维护状态及许可证在实施时核对，当前结论为待确认。开发阶段同步设计文档后再选版，
不因本次文档完善安装依赖或宣称 lint 已生效。自研范围按来源追踪和权限检查的真实缺口确定，
不预设“两个小规则”即可完成。

参考：[导入限制](https://eslint.org/docs/latest/rules/no-restricted-imports)、
[AST 语法限制](https://eslint.org/docs/latest/rules/no-restricted-syntax)、
[空块规则](https://eslint.org/docs/latest/rules/no-empty)、
[弃用规则说明](https://eslint.org/docs/latest/rules/no-restricted-modules)、
[目录依赖限制](https://github.com/import-js/eslint-plugin-import/blob/main/docs/rules/no-restricted-paths.md)、
[子路径限制](https://github.com/import-js/eslint-plugin-import/blob/main/docs/rules/no-internal-modules.md)、
[CommonJS 限制](https://github.com/eslint-community/eslint-plugin-n/blob/HEAD/docs/rules/no-restricted-require.md)、
[require 来源追踪实现](https://github.com/eslint-community/eslint-plugin-n/blob/HEAD/lib/util/visit-require.js)、
[动态 require 限制](https://github.com/import-js/eslint-plugin-import/blob/main/docs/rules/no-dynamic-require.md)、
[node:test 插件](https://github.com/sindresorhus/eslint-node-test)。

### 范围

- **R1 页面黑盒边界**：blackbox 目录（含 helper）禁 import 生产 action 层（静态 / 动态 / require
  全形态）、禁 `actionFixture` / `bootBoardActionEnvironment` / `fixture.evaluate` 标识符与
  `.action.` / `.exports.` 访问、禁 route 桩调用——按别名追踪归因。
- **R2 方法隔离访问规则**：`f_*` 禁跨文件 import / 命名空间成员访问 / 出现在导出面（同文件内使用
  放行）；`pkg_*` 禁跨包 import 与访问（消费侧含本仓对 litenvi-node；realpath 判定包归属）；无前缀
  公共接口与原生协议名不检；`t_*` 仅测试文件及明确认可的测试夹具可引用或调用，生产代码禁止使用，详细口径见 R9。
- **R3 内部接口访问与方法注释**：采用 ESLint 内置规则＋少量项目自定义规则，自动检查方法隔离
  约定；与 R2 的最终命名规则统一，`_` 检查用于兼容与防回潮，不作为独立访问级别；新增的 `t_` 测试专用级别按 R9 执行。

  | 检查内容 | 实现方式 |
  | ---- | ---- |
  | 测试禁止导入 `_commandContext` 等内部导出 | 内置 `no-restricted-imports` 按导入的导出名匹配 `^_`，改名导入仍检查原名 |
  | 测试禁止调用 `mgr._resolve()`、句柄的 `_runSync()` | 自定义规则识别 lite 模块导入绑定及其返回句柄，追踪成员访问与解构 |
  | 产品外的文件禁止使用内部接口 | 按调用文件与目标模块所属产品／包目录判定，沿用 realpath 归一；测试即使位于产品目录内也按测试限制检查 |
  | 方法注释必须标明“私有／内部／测试专用／外部” | 自定义规则对照导出情况、方法名及所属范围核验注释与访问级别一致 |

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
  | 禁止指定包、子路径或导出名 | `no-restricted-imports` 的 `paths` / `patterns` / `importNames` / `importNamePattern` 等配置；覆盖静态导入与再导出，改名导入仍检查原导出名；目录边界与包子路径可评估 import 插件 |
  | 禁止受限动态导入或 CommonJS 加载 | 普通 require 模块禁令优先评估 `n/no-restricted-require`；项目规则补 `ImportExpression`、require/createRequire 来源绑定及路径归一，完整口径见 R10，不全禁合法动态加载 |
  | 要求页面用例使用正确装配入口 | 自定义规则检查测试文件直接引用 `lite-board.mjs` 的公共入口，或经配置认可的业务 helper 到达该入口；`no-unused-vars` 辅助发现未用绑定，但不能代替依赖链与入口使用检查 |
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
  [CommonJS 模块限制](https://github.com/eslint-community/eslint-plugin-n/blob/HEAD/docs/rules/no-restricted-require.md)。
- **R5 Blackbox 行为边界与测试质量检查（2026-11-06 已确认本轮必须实施，尚未实施）**：以
  REQ-20261025-001 的完整生产页面／环境边界替身原则、当前迁移守卫及
  REQ-20261031-004 的 SC 注释要求为依据。除 R1/R4 的既有黑盒边界与 SC 要素外，用户已确认
  下表七类测试质量约束及后续五项细化检查全部加入本轮交付。实施时直接以 error 启用并修正存量，不设 warn 过渡，
  不整目录豁免或删除业务断言；合法例外按明确角色保留。插件只是实现候选，识别不足须自定义
  补位，不再把这些检查目标视为可暂缓的建议；此处确认需求范围，不表示规则已实际生效。

  | 检查项 | 可检查的违规或缺口 | 实现方式及适用边界 |
  | ---- | ---- | ---- |
  | 不绕过真实页面 | 直接调用 action／工厂、经 evaluate 调业务函数或改业务状态、用 HTTP 写请求代替用户操作 | 项目自定义规则追踪 fixture/page/请求绑定；seed/setup 初始化与只读请求观测按角色放行 |
  | 不替换业务结果 | page/context 路由桩、业务函数替换、覆盖 fetch/XMLHttpRequest/浏览器全局以伪造成功 | R1 扩展自定义规则；环境边界失败注入、请求闸门与已批准的 lite timer 门面放行，不禁止全部 mock |
  | 异步动作与断言被等待 | 漏 await/return 的 Playwright 操作、异步 expect、expect.poll | 优先评估复用 `playwright/missing-playwright-await` 并补齐 fixture.page、locator 别名及操作方法缺口；必须 await/return 或采用认可 Promise 聚合，合法先保存后等待放行 |
  | 不靠固定睡眠同步 | waitForTimeout、用 setTimeout 包装 sleep 猜测页面“应该完成” | 优先评估复用 `playwright/no-wait-for-timeout` 并自定义补位；使用可观察条件等待，合法 clock/timer 控制不误报 |
  | 不强行绕过交互限制 | click/fill/check 的 force:true；用 dispatchEvent/DOM click 假装证明真实点击或禁用按钮行为 | 优先评估复用 `playwright/no-force-option` 并自定义补位；合成事件用于边界输入的明确既有场景单列例外，不全禁 dispatchEvent |
  | 用例不被缩减执行 | node:test 的 only/skip/todo 方法、选项及 t.skip/t.todo；重复场景标题或 SC 编号 | 优先评估 eslint-node-test 的 no-only-test/no-skip-test/no-todo-test/no-identical-title，按实际绑定、选项与 TestContext 补缺口；跨文件 SC 唯一性保留集中守卫，运行参数过滤及实际执行数仍靠运行器核验 |
  | 不吞掉失败 | 空／只含注释的 catch、catch 后默认成功等可识别吞错、finally 中 return 等控制流覆盖断言异常 | 内置 no-empty、no-unsafe-finally 加项目规则补齐已知静态形态；预期失败断言与合法清理不误报，不宣称发现任意吞错 |
  | 存在可诊断断言 | 用例没有 assert/expect/认可断言 helper，仅 console.log；明显恒真断言、缺少断言消息 | 优先评估 eslint-node-test 的 require-assertion/no-constant-assertion/no-unawaited-rejects；项目规则补 Playwright expect、认可 helper 与按 API 签名检查的消息要求，不声称能证明断言充分性 |
  | 注释与归属完整 | 紧邻场景注释缺场景／单号，体内缺输入／预期标注；场景名与所在模块不符 | 解析 AST 与注释，按当前 SC 格式检查；来源映射、条目真实性仍由台账／集中核验承担 |
  | 临时资源登记清理 | 请求闸门没有 finally 释放、临时故障移除与资源关闭缺少登记 | 自定义检查已知 API 的 finally/t.after/统一 fixture 清理模式；共享浏览器由 fixture 收口，不要求每例 close；实际残留仍运行时检查 |

  **五项细化检查（2026-11-06 已确认，本轮必须实施）**：以下是原异步等待、执行完整性与
  可诊断断言等目标的补充，不是等待批准的新候选。优先评估 eslint-node-test 对应规则，
  按真实 node:test／node:assert 绑定及 API 签名适配；插件不足必要自定义补位，不整体套推荐配置。

  | 已确认检查 | 现成规则与必须覆盖的边界 |
  | ---- | ---- |
  | 同步／异步异常断言用法 | 优先复用 `node-test/no-assert-throws-async`：assert.throws/doesNotThrow 不接收可识别的 async 回调，异步异常／不拒绝断言使用 rejects/doesNotReject 并 await/return 或认可 Promise 聚合。检查限于静态可识别异步形态，不声称识别任意普通函数是否实际返回 Promise |
  | 必须匹配预期错误 | 优先复用 `node-test/require-throws-expectation`：assert.throws/rejects 必须校验预期错误，可用错误构造类型、含 code 等字段的验证对象、消息正则或验证函数，不能仅断言任意异常发生。按签名区分诊断字符串与错误匹配器，必要时适配 no-assert-throws-string 以补齐同一目标；合法预期失败不误报，不对 doesNotThrow/doesNotReject 强加错误匹配器 |
  | 子测试返回 Promise 必须等待 | 优先复用 `node-test/no-unawaited-subtest`：真实 TestContext 的 t.test 返回 Promise 不得丢弃，void 不算等待；合法 await、return、Promise.all 等认可聚合及先保存后统一等待放行。保持上下文和并发语义，不要求全部顶层 test 注册 await，不无条件自动 await 或自动串行化；拟选规则识别与修复行为须验证，不随意自动 fix |
  | 不混用回调与 Promise | 优先复用 `node-test/no-callback-and-promise`：测试及 hook 不得同时使用 done 回调与 async／返回 Promise 完成机制；合法单一 callback 或 Promise 风格均放行，按真实 node:test 绑定与回调参数判断，不扩展为禁止所有回调 API |
  | 测试选项必须有效 | 优先复用 `node-test/no-unknown-test-options`：按 test/suite/hook 各自允许选项及目标 Node 版本检查 timeout 等选项拼写，覆盖静态常量键；合法版本新增选项不误报。未知 spread／动态对象不能声称已完整核验，应明确静态分析缺口，不仅因存在合法 spread 就误判 |

  上述五项同样在本单交付内直接以 error 启用并修正存量，保留合法例外；静态识别边界不替代
  运行测试，也不允许因插件缺项而擅自暂缓已确认的检查目标。

  参考：[异步回调误用于同步异常断言](https://github.com/sindresorhus/eslint-node-test/blob/main/docs/rules/no-assert-throws-async.md)、
  [预期错误匹配](https://github.com/sindresorhus/eslint-node-test/blob/main/docs/rules/require-throws-expectation.md)、
  [子测试等待](https://github.com/sindresorhus/eslint-node-test/blob/main/docs/rules/no-unawaited-subtest.md)、
  [回调与 Promise 混用](https://github.com/sindresorhus/eslint-node-test/blob/main/docs/rules/no-callback-and-promise.md)、
  [未知测试选项](https://github.com/sindresorhus/eslint-node-test/blob/main/docs/rules/no-unknown-test-options.md)。

  不整体开启插件推荐配置。当前用例注册来自 `node:test`，`expect` 来自 `@playwright/test`，
  与 Playwright Test runner 并非同一结构；每条复用规则须验证能识别本仓导入、fixture 和别名。
  检查范围限于可识别 API 与可静态分析形态，不能证明任意吞错、资源泄露或断言不足均已被查出；
  运行行为测试、实际执行数与资源残留核验继续保留，静态规则不能替代它们。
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
- **R6 batch 测试迁移剥离的静态契约（REQ-20261031-004 批量任务用例重写时移出测试，随本条目落规则）**：
  批量任务 8 个用例文件按「页面/CLI 双入口业务规格」重写（REQ-20261031-004），以下源码检查从
  测试用例剥离，规则由本条目统一承载；规则落地前存在覆盖真空，落地后随 lint 常态生效。

  | 来源 | 检查内容 | 建议实现 |
  | ---- | ---- | ---- |
  | batch-delete D8 ＋ batch-queue Q5（内容重叠，合并一组） | `app.js` 禁残留标识符与文案 `queueNewBatch` / `deleteBatchById` / `data-del-batch` / `排队新批次` / `删除本批次` / `排队批次（`；前端禁引用 `/api/batch/delete`（删除仅 CLI）；`server.mjs` 禁 `const queue = batch.unfinishedBatches` 构造 | 优先用 `no-restricted-syntax` 按文件限制标识符、字符串、模板片段及已知声明构造；拼接结果等选择器无法完整表达的缺口再自定义 |
  | batch-title-removed T3 | `renderBatchDrawer` / `bindBatchDrawer` 函数体不得出现 `<h2>任务</h2>` 与 `batchClose`（大标题与关闭按钮已删，绑定一并移除） | 优先评估按函数范围限定的 AST 选择器，检查字面量与标识符；不能完整表达的部分再自定义 |
  | batch-title-removed T4（静态半部） | 防误删反向锚点：`renderDrawer` 保留 `<h2>${esc(it.title)}</h2>` 条目标题；`style.css` 保留 `.drawer-head h2` 规则；`index.html` 保留 `#runsView aria-label="任务"` 与 `#batchDrawer aria-label="任务面板"` | 反向必需规则（缺失报错）；CSS／HTML 非 JS，ESLint 之外以 stylelint／HTML 检查承载或保留一处集中静态守卫，实施时定 |

  动态面（页面无「任务」大标题、面板正常渲染）已由 REQ-20261031-004 的 blackbox 页面用例
  SC-BATCH-11 承接，不属本项。
- **R7 Blackbox 测试的生产依赖与交互边界**：对 `scripts/tests/blackbox/**/*.mjs` 的测试文件及其
  可达本地 helper 按 R4 角色配置检查。当前 Blackbox 面向浏览器页面和通过内存 Node 模拟的
  Agent 入口，终端包装器与真实 CLI／服务进程不在本轮覆盖范围。

  | 检查项 | 禁止行为 | 合法边界 |
  | ---- | ---- | ---- |
  | 生产内部模块 | 测试直接导入或经未批准 helper 访问 `scripts/lib/**`、生产 Web action／工厂等内部实现以驱动或断言业务；不得用别名、再导出、中转 helper 绕过 | 通过 `lite-board.mjs`、模拟 Agent 等明确认可的公共装配入口执行完整生产代码；装配层执行服务启动所需的生产入口按职责窄范围放行 |
  | HTTP 客户端 | 用 `node:http`、`node:https`、全局 `fetch`、第三方客户端或 helper 直接发请求触发 ATB 业务、代替页面操作；不得用动态加载、解构或调用别名绕过 | 页面正常联网、环境边界上模拟外部服务，以及经认可公共门面注入传输故障、等待响应或只读观测请求按职责放行；不得通过例外伪造业务结果 |
  | 原生子进程 | 通过 `node:child_process`、`child_process` 或其他可识别入口的 `spawn`、`exec`、`execFile`、`fork` 及其同步变体启动真实 ATB CLI／服务或其他外部命令；改名、默认／命名空间导入、require/createRequire 和 helper 中转同样受检 | 通过 `lite-child_process` 的公共接口和模拟 Agent 执行内存命令；不因禁止真实进程而禁止进程对象的只读观测 |

  简单静态导入限制可用 `no-restricted-imports` / `no-restricted-syntax`，动态加载、来源绑定、
  目标路径归一与本地 helper 依赖链由项目规则补足；规则应识别绑定和调用，不按 `fetch`、
  `spawn` 等变量名全局禁词，以免误报无关对象。`no-restricted-imports` 不覆盖动态 import，
  单靠限制模块名也不能发现所有调用路径。例外必须明确文件、角色和允许的公共能力，不得以
  blackbox 目录、`scripts/tests/lib/` 或整个包为笼统豁免。静态规则不能证明运行时没有真实
  网络／进程，也不能证明某项能力的页面和 Agent 入口均已覆盖；这些仍由运行时验证及评审承担。
  存量违规按文件登记与迁移，不以自动排除目录或删除业务断言让 lint 通过；例外、迁移状态和
  修正清单由实施阶段明确记录；已确认边界直接启用并在本单交付内修正存量，不设长期豁免
  或先 warn 后 error 的放宽期，合理的明确角色例外保留。
- **R8 禁止通配符导入**：本需求纳入 ESLint 检查的 JavaScript／ESM 文件在导入时不得使用
  `import * as name from 'module'` 命名空间通配符；应按实际使用的公共导出写具名导入
  （例如 `import { readFile } from 'node:fs'`），或在模块以默认导出提供所需接口时使用默认导入。
  此规则适用于生产代码、测试与 helper，导入来源是本地模块、Node 内置模块还是第三方包均一致；
  仅禁止通配符导入，不把导入路径匹配配置中的 `*` 或字符串内容误判为导入语句。现存违规须
  盘点并迁移，不能通过整体排除目录或关闭规则通过检查。R2/R4/R7 中针对命名空间来源的访问
  检查仍作为迁移期和绕过形态的边界保护，不视为允许新的通配符导入。
  直接采用内置 `no-restricted-syntax` 的 `ImportNamespaceSpecifier` 选择器即可承载本项，
  不为此另写规则；`const api = require('module')` 不属于通配符导入，按 R2/R9/R10 检查其
  实际接口访问权限，不因模块对象整体取得而一概禁止。
- **R9 测试专用 `t_` 接口的静态访问规则（2026-11-05 补充，待实施）**：所有 lite 组件的测试控制、故障注入及只读测试观测接口使用 `t_` 前缀；仅测试代码及认可的测试夹具可以引用或调用，生产代码禁止使用。同包不豁免生产调用，测试身份按配置中的文件路径与角色判定，不凭导入 `node:test` 或变量名判定。

  | 检查项 | 规则与边界 |
  | ---- | ---- |
  | 测试接口命名 | 检查可静态识别的对外声明与导出面：测试控制接口以 `t_` 暴露，禁止再以旧无前缀名称导出、挂载或转发；正常运行 API 保持公共名称 |
  | 生产引用与调用 | 拒绝生产文件对 `t_*` 的具名导入、改名导入、再导出、成员读取、转存、作为参数传递、解构和调用；不是只拦截 `obj.t_mock()` 这一种调用形态 |
  | 常规语法覆盖 | 点访问、静态字符串属性、可解析常量属性、可选链、默认对象、迁移期命名空间、动态导入和 require/createRequire 取得的绑定均按来源检查；命令返回句柄上的 `t_inject/t_onRun` 同样受检 |
  | 间接依赖 | 沿已认可的本地 helper 依赖链追踪；生产文件不得通过导入测试夹具或转调包装函数间接调用测试接口。生产代码正常导入同时提供公共与测试接口的 lite 模块仍合法，仅禁止访问其测试专用部分 |
  | 定义与使用分离 | 库实现文件可以定义并正确导出 `t_` 接口，包括默认门面对象的声明；定义接口不视作生产消费。无关数据键、注释、字符串与被局部同名变量遮蔽的绑定不得仅因包含 `t_` 被误报 |
  | 注释与诊断 | 注释增加“测试专用”分类，与前缀一致；违规定位实际引用位置并说明调用文件角色和目标接口。无法解析的受限访问给出明确诊断，不能静默当作合规 |

  采用 ESLint 内置规则与必要的来源追踪规则；`no-restricted-imports` 可承载静态具名导入限制，默认门面成员、返回句柄和间接依赖需项目规则补足。此处为规则方案，不表示现有项目已经安装或启用 ESLint。

  删除本轮新增的 `litenvi-node/tests/test-api.test.mjs`；不再以运行时遍历接口清单、检查方法是否存在及旧别名是否消失来承载命名和访问约束。这些静态约束由本单 ESLint 方案承接；已有文件系统、HTTP、子进程、时钟等行为测试继续保留，lint 不能证明 mock 的实际返回值、故障或清理语义。规则自身的合法／违规代码样例可以作为 ESLint 规则测试，不重建旧接口清单契约测试。

- **R10 CommonJS 与 ESM 统一边界（2026-11-06 补充，待实施）**：同一权限规则覆盖两种模块
  体系，分别识别加载／导出语法，共用角色配置、路径解析与 realpath 归一、绑定归因、返回句柄
  契约及本地 helper 依赖链，避免两套允许范围漂移。

  | 检查面 | 必须覆盖的形态与判定 |
  | ---- | ---- |
  | CommonJS 加载 | `require('x')`、`const load = require; load('x')` 及可静态识别的别名转传；`createRequire` 可来自 `node:module` 或 `module`，含导入改名与返回加载函数别名，不按变量名认定身份 |
  | 解析基准与混用 | 普通 require 使用实际模块基准，createRequire 使用其创建时指定的文件／URL 基准；按 import／require 的实际条件导出上下文解析再 realpath 归一，不假设两者总指向同一文件；覆盖 ESM 导入 CJS、CJS 动态导入 ESM 及项目 Node 版本实际支持的互通形式，不承诺任意运行时互通 |
  | 消费权限 | `require(...).t_x`、`const { t_x: alias } = require(...)`、模块对象转存、静态字符串／可解析常量属性、可选链及 lite 返回句柄，沿实际绑定执行 R2/R3/R9；生产代码不得经包装 helper 间接消费测试接口 |
  | CommonJS 导出与转发 | `exports.x = fn`、`module.exports.x = fn`、`module.exports = { ... }`、`module.exports = fn`、`module.exports = require(...)` 及可静态识别的导出对象别名／转存；结合实现来源与导出面判断，不能只检查属性名 |
  | 改名与角色 | `exports.publicName = f_private` 不得绕过文件私有导出禁令；`module.exports = { publicName: t_reset }` 不得以旧无前缀别名暴露测试接口；兼容 `_` 内部导出限制同样检查来源。库实现合法定义／以 t_ 导出测试接口、pkg_ 的合法导出及同包协作放行；pkg_ 包外消费拒绝，t_ 包外消费仍按测试角色判断 |
  | 遮蔽与无关对象 | 局部同名 require/module/exports 不自动等同 Node 加载器或导出对象；脱离 module.exports 的普通对象不凭属性名误报。`.exports` 在 CommonJS 的合法模块导出机制与 R1 受限 fixture.exports 访问按来源区分 |
  | 不确定表达式 | 在受限边界对无法静态确定目标的加载／访问报错并提示可检查写法；可解析常量按统一求值范围处理，不执行模块求值。若选用 no-dynamic-require 的严格字面量策略，限定适用角色并避免误报已允许的常量形态 |

  **文件类型与执行上下文**：lint 范围包括受检 `.mjs`、`.cjs` 和 `.js`；按真实运行方式配置
  `sourceType: module/commonjs/script`，不统一把 `.js` 当作 ESM。`scripts/web/splitter.js`
  已有浏览器 classic script／CommonJS 的 UMD 双入口，按其实际上下文处理，不因支持
  module.exports 而误判为业务边界违规。具体文件角色、例外和 Node 兼容矩阵在实施时盘点记录。

  **字符串脚本边界**：`litenvi-node/lite-cmd-node.mjs` 已使用 createRequire 与 CommonJS
  执行封装；普通 ESLint 不会自动分析 `node -e`、VM 或文件写入载荷字符串内的 JavaScript。
  对受限测试允许使用的明确命令／脚本执行入口，识别可静态取得的脚本，采用二次解析或处理器
  复用上述边界，并保留外层位置映射、脚本模块模式与加载基准；写文件后执行的载荷仅在已知
  路径与代码来源可静态关联时归因。具体入口清单与处理方式在实施时确认，不泛化解释任意字符串。
  无法分析的受限执行脚本报错并要求明确可检查形式，不能把外层 lint 通过表述为内层已受检；
  运行期生成或无法关联的代码不声称已静态证明安全。专门验证 CommonJS 加载器／命令行为的
  合法契约测试按角色明确例外，普通数据字符串与加载器实现本身不因包含 require/module.exports
  被当作违规消费，不将测试专用实现文件整目录豁免。

  参考：[ESLint 模块模式配置](https://eslint.org/docs/latest/use/configure/language-options)、
  [动态 require 规则实现及边界](https://github.com/import-js/eslint-plugin-import/blob/main/src/rules/no-dynamic-require.js)。

- **R11 package.json 静态检查（2026-11-06 补充，待实施）**：本仓受管的 package.json
  纳入同一 lint 入口，优先评估 `eslint-plugin-package-json`，使用 `package-json/` 规则命名空间；
  它与 `eslint-package-json` 是不同 npm 包，规则名与配置不得混用。为 package.json 单独配置
  与拟选版本兼容的 JSON 解析器／语言及 flat config 文件分区，不作为 JavaScript 执行，也不把
  JS core 规则直接套在 JSON 上。ESLint、Node、插件与解析依赖的兼容版本及白名单许可须核对，
  实际引入时按本单 `licenses.md` 约束登记；本节只补需求，不表示已安装或启用检查。

  | 检查内容 | 现成规则候选与适用边界 |
  | ---- | ---- |
  | 依赖版本范围 | `package-json/restrict-dependency-ranges` 按已确认政策对 dependencies/devDependencies/optionalDependencies/peerDependencies 的 registry 依赖统一要求 pin；不因包名或版本阶段放宽为 ^/~ 范围，白名单 file 来源单独处理 |
  | dist-tag | `package-json/restrict-dist-tags` 按已确认政策禁止 latest/next 等全部 dist-tag 依赖标签；规则实现须验证能表达全部标签禁令，不仅枚举两个标签 |
  | 重复依赖 | 优先评估 `package-json/unique-dependencies`，区分同一字段重复键与不合理的跨依赖组重复；合法 peer+dev 开发配套不能误报，拟选版本的支持范围与例外方式须验证 |
  | 字段有效性 | `package-json/valid-name`、`valid-version`、`valid-scripts`、`valid-type`、`valid-dependencies`、`valid-devDependencies` 及对应 optional/peer 字段规则；检查声明结构与格式，不据此证明脚本实际行为或依赖生产／测试归属正确 |
  | 新增元信息字段 | 不启用 `package-json/require-engines`、`require-license`、`require-packageManager` 等强制新增声明；ATB 与 litenvi-node 同口径，已有字段仍检查格式与兼容性，不影响既有必要字段，也不整体套推荐配置或改变模块模式 |
  | 导出与文件声明 | `package-json/valid-exports`、`valid-files` 检查相应字段，`exports-subpaths-style` 作为可选风格；字段合法不等于公共子路径边界正确、发布产物真实存在或全部导出行为已验证 |
  | 可选风格 | `package-json/order-properties`、`sort-collections`、`scripts-name-casing` 可选，不作为必需合并门禁，不自动重排文件 |

  **版本与来源策略（已确认）**：registry 直接依赖统一精确版本，覆盖四类依赖组，不按
  peer/dev/optional 或版本阶段放宽。`^9.0.5` 虽是合法 semver 范围，仍违反本项目已确认的
  精确版本政策；latest、next 等全部 dist-tag 标签均禁止。合理 peer+dev 配套不因重复出现而
  误报，但两处 registry 声明都须满足精确版本；插件不适配时补足检查，不擅自放宽该政策。
  不把固定直接依赖版本等同于全部传递依赖可复现。

  本地来源按明确包名与规范化目标路径白名单管理，ATB 消费侧已认可
  `litenvi-node → file:../litenvi-node`；该 file 来源是单独例外，不套 semver pin 规则。
  不整体启用 `no-local-dependencies`，也不因此放行任意本地路径；其他 git／URL 来源政策
  仍待确认，不从本地白名单推导其获准或被禁。白名单的实际配置与路径归一在实施时核验，
  本次不修改两仓 package.json/lock。

  **存量与跨仓边界**：实施时重新盘点当前 package.json 和实际源码引用，不固化讨论时快照中的
  重复项、包版本或依赖分组。生产／测试依赖归属需结合实际使用确认，不能凭包名自动搬移。
  合理 peer+dev 配套与认可本地依赖都要有合法对照样例；若通用规则无法准确表达例外，记录
  缺口并窄范围补充，不整份排除 package.json。litenvi-node 可共享规则，但配置、运行与修改
  按其仓库流程执行；ATB lint 不自动递归审计 node_modules 或相邻仓，也不代改两仓 manifest/lock。

  **项目专属语义**：通用字段规则无法完整检查的部分由项目规则或集中守卫承担：lint 与 npm test
  入口连接、避免脚本递归、禁止已明确不允许的绕过方式；按文件／包批准的本地来源例外；经批准
  的公共 exports 子路径清单。导出声明需与 R2/R9/R10 区分定义和消费，不能凭 t_ 前缀封禁合法
  测试接口定义。项目自身 license 字段不能证明第三方许可合规，仍需结合实际依赖元数据与条目
  licenses.md 核验。lock／安装一致性由 npm ci 等对应校验承担，不将 JSON AST lint 表述为
  已完成 lock、一切发布文件或全部运行时导出行为验证。

  **接入与诊断**：package.json 与 JS 分区共享 npm run lint、CI 和编辑器的配置事实源，避免
  CLI 与保存提示口径漂移。诊断指出文件、字段／依赖、规则及原因；候选规则先用合法／违规样例
  验证，记录候选、待确认、启用与暂缓清单。已确认规则在实施交付时直接作为错误门禁启用，
  本单交付内修正存量违规，不设长期豁免或先 warn 后 error 过渡；R5 七类质量约束与五项细化同样必需，
  可选风格不作为必需门禁。本次只完善文档，不运行自动修复、不修改 package.json/lock，
  也不引入额外发布或依赖自动更新流程。

  参考：[插件接入与 JSON 配置](https://eslint-plugin-package-json.dev/getting-started/)、
  [依赖范围策略](https://eslint-plugin-package-json.dev/rules/restrict-dependency-ranges/)、
  [重复依赖规则](https://eslint-plugin-package-json.dev/rules/unique-dependencies/)、
  [插件仓库与规则目录](https://github.com/michaelfaith/eslint-plugin-package-json)。

- **配合项**：litenvi-node 残余 `_` 前缀标识符 8 个（`_argv _ctx _enc _host _match _port
  _startupError _target`）逐个归位（文件私有 → `f_`、包内协作 → `pkg_`、误用 → 去前缀），并对新增
  `_` 前缀导出报错防回潮。
- **分工边界**：台账完整性、SHA-256 冻结、映射目标存在性属数据核验，**保留在现有守卫测试**，本单
  只替换其中"特征正则"部分（过渡期允许两者并存一轮）。
- **运行接入**：编辑器在保存或编辑时即时提示；`npm test` 执行业务测试前运行 `npm run lint`；
  CI 执行 `eslint . --max-warnings 0`，违规时失败并作为合并检查；R11 的受管 package.json
  使用同一入口与配置中的 JSON 分区，不另设可绕过的检查口径。
- **验证分工**：方法命名和访问边界由 ESLint 承接，不保留本轮新增的接口清单契约测试；`t_mock()` 返回值、故障注入与清理等运行时语义由现有行为测试验证，lint 不执行生产代码，不替代行为断言。

## 界面展示

本需求不涉及界面改动：交付为 ESLint 配置、静态规则、命令行诊断及编辑器已有 ESLint 集成提示，
不新增 ATB 页面、控件或交互流程，因此无需产品界面演示。文中页面／按钮／布局等描述均为
受检代码与测试边界的对象，R6 也只承接已有页面约束，不在本单重新设计产品界面。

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
- [ ] 方法注释缺少“私有／内部／测试专用／外部”分类，或分类与方法名、导出情况矛盾时 lint 报错
- [ ] 页面测试及可达 helper 导入旧环境／旧浏览器装配入口报错；指定库接口契约测试的合法导入放行
- [ ] 页面用例缺少正确装配依赖链，或仅添加未使用的占位导入时报错；经认可业务 helper 使用入口放行
- [ ] 错误依赖经动态导入、require/createRequire、再导出、别名或目录外本地 helper 中转仍报错；页面边界内无法静态确定目标的加载表达式报错
- [ ] 多条用例共享装配 helper 不误报；正确导入与错误导入并存仍报错，不以静态导入检查代替行为验证
- [ ] R5 七类质量约束及五项细化均在本轮实施并直接以 error 启用；完成存量适配、node:test/fixture 识别验证及合法／违规对照样例，插件不足自定义补齐，不暂缓已确认目标、不设 warn 过渡、不整目录豁免或删除业务断言
- [ ] R5 异步操作与断言必须 await/return 或使用认可 Promise 聚合；fixture.page、locator 别名、expect.poll 的已知形态受检，合法先保存后等待不误报
- [ ] R5 禁止用固定 sleep 猜测完成，合法时钟控制和可观察条件等待放行；不以禁止等待为由取消必要同步
- [ ] R5 禁止 force:true 绕过实际交互以及用合成点击冒充真实交互，明确边界输入例外保留
- [ ] R5 禁止 only/skip/todo 方法、选项与 TestContext 形态缩减执行，并执行既有重复标题／SC 完整性检查；跨文件核验、运行过滤与实际执行数仍由对应守卫和运行器承担
- [ ] R5 空／带注释空 catch、已知默认成功吞错和 finally 覆盖异常均报错；预期失败断言与合法清理不误报，不声称静态穷尽任意吞错
- [ ] R5 检查无断言、明显恒真和缺少诊断消息等已知缺口，识别 assert/expect/认可 helper；一组多断言与合法循环断言放行，不以存在断言证明其语义充分
- [ ] R5 已知临时资源、请求闸门与故障注入通过统一 fixture/t.after/finally 等机制登记清理；共享浏览器不要求每例重复 close，保留运行时残留检查，不声称静态穷尽任意泄漏
- [ ] R5 五项细化：throws/doesNotThrow 的可识别 async 回调报错，合法异步断言使用 rejects/doesNotReject 并等待；不声称识别任意函数的运行时 Promise 返回值
- [ ] R5 五项细化：throws/rejects 必须包含有效预期错误匹配器，诊断字符串不能替代错误匹配；合法类型／验证对象／消息正则／验证函数放行，不给不抛异常断言强加错误匹配器
- [ ] R5 五项细化：t.test 返回 Promise 不得丢弃，void 不能绕过；合法 await/return/Promise 聚合或先保存后统一等待通过，不要求全部顶层 test 注册 await、不自动串行化或无条件自动修复
- [ ] R5 五项细化：真实 node:test 测试与 hook 混用 done 和 async／返回 Promise 报错；合法单一 callback／Promise 风格及无关回调 API 不误报
- [ ] R5 五项细化：按 test/suite/hook 与目标 Node 版本识别未知选项和静态常量键，合法新增选项不误报；无法解析 spread 的检查缺口明确记录，不声称已完全验证
- [ ] R5 注释规则核验场景／单号／输入／预期的归属、非空内容、分组与编号；兼容多行、既有无冒号单号、单组预期及循环断言，不将占位词、字符串或其他用例注释判为合规
- [ ] R7：Blackbox 测试直接或经本地 helper 访问生产内部实现、直接以 HTTP 调用触发 ATB 业务、
      使用原生子进程启动真实命令均报错；静态／动态导入、require/createRequire、解构、别名及再导出覆盖可静态解析的形态
- [ ] R7：经认可的 lite 装配、模拟 Agent、外部服务模拟、传输故障注入与只读请求观测不误报；
      同名无关局部变量、进程对象的只读观测不误报，违规与合法例外均有对照用例
- [ ] R7：盘点现有 `blackbox/` 及可达 helper 的违规和角色例外，已确认边界直接启用并在本单交付内修正存量，不设长期豁免或先 warn 后 error；静态规则不替代行为测试、运行时隔离验证或入口覆盖评审
- [ ] R8：受检生产代码、测试和 helper 的 `import * as` 通配符导入均报错；具名导入、具名改名导入及合法默认导入不误报；存量违规完成盘点与迁移
- [ ] 规则选型形成内置／插件复用、自定义补位和暂缓清单；R8 使用内置 AST 选择器，R6 优先评估语法选择器，不把可配置禁令一律自研；不使用已废弃的 no-restricted-modules 作为新增首选
- [ ] eslint-node-test 与 Playwright 候选逐条验证本仓实际绑定、别名、选项、TestContext、断言 helper 与合法 Promise 用法；记录启用项与缺口，不整体套推荐配置，不声称规则名存在即全覆盖
- [ ] ESLint／Node／候选插件的已发布兼容版本与许可经核对，解决 eslint-node-test 当前文档 >=10.4 与原设计 v9 的差异并同步开发设计；未验证版本不作为已确定依赖
- [ ] R10：受检 .mjs/.cjs/.js 按真实 module/commonjs/script 上下文检查；UMD 双入口、普通模块对象 require 与合法局部同名绑定不误报，R8 不扩为禁止 CommonJS
- [ ] R10：require 与加载函数别名、node:module/module 的 createRequire 及其改名／返回加载函数均受检；按正确基准与 import/require 条件解析目标，软链、混用及 helper 中转不能绕过同一边界
- [ ] R10：CommonJS 消费侧的解构改名、对象转存、静态字符串／可解析常量属性、可选链及返回句柄执行相同 f_/pkg_/t_ 权限；未知受限目标报错，合法常量和无关对象不误报
- [ ] R10：exports.x、module.exports.x、对象／函数整体赋值、require 整体转发及可静态识别别名导出均受检；将 f_/_ 内部实现或 t_ 接口改名为公共键不能绕过相应限制，合法 t_ 定义导出与 pkg_ 同包协作放行
- [ ] R10：明确受检字符串脚本入口与合法契约例外；可静态取得的执行载荷二次解析并关联外层诊断与加载基准，未知受限脚本报错；普通数据字符串不误报，不以外层通过代替内层已受检
- [ ] R11：受管 package.json 通过独立 JSON 分区受检，JS 分区不误套；规则来自 eslint-plugin-package-json，不混用 eslint-package-json 的规则名，解析与插件兼容版本及许可已核对记录
- [ ] R11：四类依赖组的 registry 依赖统一精确版本，^/~ 等范围与全部 dist-tag 标签报错；精确版本合法样例通过，peer/dev/optional 或版本阶段不作为放宽理由，不以固定直接依赖声称全部传递依赖可复现
- [ ] R11：本地来源按包名与规范化目标路径白名单检查，ATB 的 litenvi-node→file:../litenvi-node 放行，其他本地路径不整体放行；git／URL 政策仍待确认；合法 peer+dev 配套不误报且两处精确版本均受检，实际重复与非法字段报错，不凭包名自动调整分组
- [ ] R11：ATB 与 litenvi-node 均不强制新增 engines/packageManager/license 等元信息，已有字段有效性与兼容性仍受检；排序／脚本命名等风格可选且不作必需门禁，不整体套推荐配置或自动排序，保留必要字段与第三方许可要求
- [ ] 已确认规则在实施交付时直接启用，本单交付内修正存量违规，不以长期豁免、先 warn 后 error、排除目录或删除业务断言通过检查；合理明确例外及候选／待确认／启用／暂缓项有记录，本轮只补文档不修改两仓 package.json/lock
- [ ] R11：exports/files 声明检查与公共 API 清单、合法 t_ 定义、发布产物和运行时导出验证分工明确；第三方许可结合实际依赖元数据与 licenses.md 核验，不以项目 license 字段或 JSON lint 代替 lock／安装一致性验证
- [ ] R11：npm run lint／npm test 门禁、CI 与编辑器共享包含 JSON 的同一配置；项目脚本递归与已禁止的绕过有检查，诊断能指出文件、字段／依赖、规则与原因；ATB 不自动递归相邻仓或 node_modules
- [ ] `npm run lint` 可独立执行；编辑器能即时提示；`npm test` 在业务测试前运行 lint，保留直接
      执行测试入口时的 spawn eslint 守卫，保持全量单闸门语义
- [ ] CI 执行 `eslint . --max-warnings 0`，存在违规或警告时检查失败，阻止合并
- [ ] R9：测试专用接口声明与注释使用 `t_`，不提供旧无前缀别名；生产文件的导入、属性读取、转存、解构、再导出和调用均报错，覆盖别名、可选链、静态字符串、动态加载、返回句柄与本地 helper 中转
- [ ] R9：认可的测试／夹具可使用 `t_`，实现文件合法定义与导出不误报，公共运行 API 及无关数据不误报；删除 `litenvi-node/tests/test-api.test.mjs`，保留实际 mock 行为测试，不将静态检查表述为运行时行为已验证
- [ ] 现有迁移守卫（台账 / SHA-256 / 映射目标）不回退，`npm test` 全绿
- [ ] 条目目录维护 `licenses.md`（eslint 及随行插件：库名 / 版本 / 引入方式 / License / 仓库地址）
