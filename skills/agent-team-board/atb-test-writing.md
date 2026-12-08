# ATB 测试用例编写规范

面向在本仓库编写 `scripts/tests/` 测试用例的 Agent 与人。核心思想：**完整生产代码 + 假环境边界**——不截断源码、不替换业务函数、不 monkey-patch 宿主进程；页面用例跑真实页面与生产前后端（真实 loopback socket + 共享真实浏览器），假世界只落在门面边界。

> 本文是 ATB 自身开发的专属测试规范（唯一真源，随插件与 npm 包分发）；入口见主技能 [SKILL.md](./SKILL.md) 的「TDD 开发流程」节。测试注释四要素的通用写法已抽为通用参考 [测试用例注释通用规范](../litenvi-refine/references/test-comments.md)，ATB 管理的其他仓库用那份；ATB 本体仍按本文执行，单号必填、不随通用文档「无归属可省略」放宽。使用 ATB 管理其他项目的测试规范见 [litenvi-refine](../litenvi-refine/SKILL.md) 与 [litenvi-dev](../litenvi-dev/SKILL.md)，不要混用。

所有新建、修改和自动生成的文档都要通俗易懂，不只限于用例和报告。按 [通俗文档指引](../litenvi-refine/references/plain-language.md) 先说明要验证什么、怎样操作、结果及影响，再附必要的定位信息和证据；保留真实命令、原始数据与规定格式，不能只堆术语、编号或日志。

## 流程铁律

- 改 `scripts/` 前先登记条目并认领（dev/main 受 state-guard 拦截；非 dev/main 特性分支免锁，REQ-20261008-001）。完成后 `atb report` 收口：不手工 commit、不 push、不置 done。
- TDD：先写用例跑红，再实现跑绿。**验证范围以仓库根的 `AGENTS.md` 与项目当前设置为准**（REQ-20261130-003）：开启 litenvi 的项目运行 lint 静态扫描与本单涉及的用例，无需全量；未开启的项目按仓库规则全量 `npm test` 通过。本规范不再自带一套流程规定，避免与仓库规则失同步。
- 证据口径：过程证据固化为**测试断言 + 用例执行退出码**——开启 litenvi 时为 lint 退出码与本单关联用例退出码，关闭时为全量 `npm test` 退出码（范围按上一条口径）；覆盖率统一以 `npm run test:coverage`（`node --test --experimental-test-coverage`）内置报告为准，仅作报告参考、不设强制门槛，未实测不得宣称覆盖率数字；过程输出仅留存本地临时目录调试。
- 单跑用例：`node --test scripts/tests/<area>/<用例名>.test.mjs`。单号日期段按本机时区当日动态计算，不依赖固定时区。

## 测试与静态检查的职责边界

- **业务测试验证当前规格**：通过真实入口验证可观察的行为、结果、错误反馈与状态变化；不通过读取源码、匹配函数名、字符串或指定实现写法来证明业务正确。规格要求的界面文案可以通过页面断言验证。
- **ESLint 检查架构约束**：承载循环依赖、模块依赖方向、未声明或越界的包依赖、内部接口访问、通配符导入等静态约束；规则应表达稳定的技术边界，不绑定某次业务需求的实现。
- **不把需求变更固化为源码禁令**：功能迁移、下线或界面调整，不构成永久禁止某些函数名、旧文案、接口路径、HTML 片段或变量声明形式的理由。不得因此新增 ESLint 禁词规则，也不得将同类源码检查搬回业务测试；按变更后的规格调整行为用例。
- **架构规范按可验证性选择承载方式**：场景／输入／预期格式、单号、预期编号、断言诊断消息都属于测试架构规范，必须遵守；其内容是否准确、完整、可诊断主要由本规范指导大模型编写并通过评审核对，不以关键字或编号匹配代替语义验证。循环依赖、访问越界、未使用绑定、异步等待错误等可可靠静态识别的部分由 ESLint 自动检查。
- **用例最低结构必须通过 ESLint 检查**：每个测试用例必须有紧邻且非空的方法级注释、显式且非空的用例名，每条 `assert`／`expect` 必须提供非空失败说明；缺失任一项均按 `error` 报错。文件头或其他用例的注释不能代替当前用例注释，测试框架自动生成的名称、断言库默认错误信息不能代替显式名称和失败说明。规则按真实测试与断言 API 绑定识别；注释和说明的内容是否准确、有意义，以及场景／输入／预期等详细格式仍由本规范和评审核对。现行规则为 `atb/no-missing-test-comment`（注释须紧邻非空、可要求含 REQ-/BUG- 单号）与 `atb/no-invalid-test-assertions`（断言诊断消息）。
- **测试可靠性必须通过 ESLint 强制检查**：固定睡眠、Playwright `force` 强制操作、`only`／`skip`／`todo` 测试标记均作为 ESLint 规则约束，违规按 `error` 阻断，不只依靠本规范或评审。检查覆盖测试用例及 helper 中相应 API 的调用、测试注册选项和 TestContext 操作，按真实来源识别，不能仅靠方法名禁词；假时钟步进不属于固定睡眠。当前分别由 `atb/no-fixed-sleep-in-test`、`atb/no-fake-page-interactions-in-test`、`atb/no-skip-test-exectution`（规则名沿用仓库现有拼写）承载，工厂默认以 error 启用，不设 scanPath、exceptionFiles 或断言 helper 名称白名单，后续重组配置时必须保留这些检查职责。
- **测试访问业务接口与 helper 接口的边界**：内部业务实现的字段和方法至少应标为 `i_` 包内级别，文件私有实现用 `f_` 等更严格级别；测试用例及其 helper 对被测生产模块的依赖只能使用公开接口和 `t_` 对外测试接口，禁止访问生产侧 `i_` 和 `f_`。同一项目的测试文件与 helper 之间通过 `i_` 协作；生产代码不得访问测试侧 `i_`，跨包 `i_` 同样禁止。该约束同时覆盖具名导入、默认导出对象的成员访问和返回句柄，不得通过改名、解构、再导出或 helper 中转绕过。现行规则为 `atb/no-out-of-level-access`。
- **边界检查按访问级别与来源归因**：「页面测试经公共入口驱动，不直接访问内部业务实现」通过接口访问级别控制，由 ESLint 识别真实导入来源、变量绑定及受限成员；不另设针对 `action`、`exports`、`route` 等业务名称的禁词规则。页面黑盒、接口契约、环境装配与测试辅助模块可按职责限定依赖来源，但不因此放宽上述访问级别；来源例外应限定到具体能力，避免整文件豁免其他边界。
- **访问级别首先由定义与导出范围约束**：受检实现中未导出的方法和对象绑定必须使用 `f_`，仅供定义文件内部使用；导出的方法和对象按允许的调用方声明级别：仅包内同侧代码使用的接口为 `i_`（生产侧与测试侧隔离），允许包外测试使用但禁止生产调用的接口为 `t_`，允许包外生产代码使用的接口为公开接口。测试之间可以访问测试侧 `i_`，对被测生产模块仍只能访问公开和 `t_`；同包不放宽生产/测试两侧隔离。允许范围由接口设计与显式声明确定，再由实际引用校验；不能仅因当前没有外部调用就自动认定为包内接口。现行规则为 `atb/no-wrong-access-level`（同时核验前缀、导出情况与紧邻声明注释的一致性；原规则名 `method-access-comment` 已不存在，相关职责由本规则承担）。
- **导出与访问按真实可达关系检查**：导出判断须覆盖直接导出、先定义后导出、默认导出对象、对象成员及再导出，不能只看定义节点是否写在 `export` 语句内；对象经导出可达的接口成员按其声明级别检查，不能将其误判为未导出实现。`f_` 被直接或间接暴露、未导出实现未标为 `f_`、`i_` 被跨包或测试访问、`t_` 被生产代码访问等均须由 ESLint 按 `error` 报错，不得通过别名、解构、返回句柄或中转放宽边界。
- **访问注释是级别一致性检查的一部分**：方法和对象定义处注明 `f_`「私有」、`i_`「内部」、`t_`「测试专用」、公开接口「外部」，调用处无需重复标注；检查必须覆盖声明、实际导出、调用方身份和注释是否一致，不能只验证注释是否含分类关键字。访问注释与访问边界由 `atb/no-wrong-access-level` 共同承担，并须在实际受检文件范围启用；仅注册或只核验注释不算完成。
- **清理未使用代码**：检查并删除未使用的导入绑定、变量、函数及无效表达式、不可达语句，不以改成下划线名称或虚假引用掩盖。删除前核对初始化和模块加载的副作用；函数返回值未使用不代表调用无用，必要的副作用调用与导入应保留。现行规则为 `atb/no-unused-imports`、`atb/no-unused-exports`、`atb/no-unused-file-private-codes`。
- **规则自身的测试属于行为验证**：开发 ESLint 规则时，可以输入合规／违规代码片段，断言规则是否报告及报告内容；不能以此为由在业务测试中恢复生产源码形态检查。

## 自研逻辑与第三方依赖的测试边界

- **ATB 自研逻辑必须真实执行**：CLI、服务端、页面、自研插件及其辅助模块的环境依赖显式使用 lite 组件；用例经既定公共入口驱动完整生产逻辑。不能因为代码经虚拟 Node 启动，就继续使用原生 fs 并要求框架透明接管，也不能 Mock 自研业务函数或预置关键业务步骤的最终结果。
- **按环境依赖选择第三方边界**：纯逻辑且不依赖文件、网络、数据库等外部环境的第三方库可以直接引入并真实执行，无需强制建立代理；有外部环境依赖的库需要在 ATB 等实际消费项目建立薄代理进行隔离，业务代码调用代理的公共接口，代理生产默认调用真实库，测试通过对薄代理打桩完成。桩通过测试专用的 `t_mock/t_unmock` 等接口按实际契约设置响应、错误和适用的等待场景，不替换自研业务逻辑，不向 litenvi-node 加入业务专用模拟。
- **分别验证业务行为和代理接线**：纯逻辑第三方库在业务测试中真实执行，验证本项目对实际结果的处理；依赖外部环境的库在业务测试中通过代理桩验证本项目对各种响应的处理，代理的消费侧集成核对真实包加载、配置、接口接线及必要的真实返回。不承担第三方内部实现的完整黑盒套件，也不为其内部原生 I/O 扩大隔离要求。自研 ESLint 规则仍用合法／违规输入验证自身逻辑；第三方规则按实际环境依赖选择直接执行或代理隔离。
- **不为第三方内部行为扩大测试环境**：不增加“npm 插件内部 `node:fs` 必须被自动转换为 lite-fs”这类要求，也不为此 monkey-patch 宿主内置模块、同步替换 ESM 导出或重写整条第三方依赖链。需要验证自研插件内部 I/O 时，直接修改插件使用 lite 组件；访问权限和禁止业务直调的既有规则仍然适用。
- **命令自身的契约继续验证**：虚拟 Node 的命令启动、参数、输入输出、退出和信号，以及 lite 门面、配置加载和规则装配的公共行为，仍是应验证的环境能力。不要把撤销不适用的第三方内部隔离用例，扩大成删除这些有效断言。
- **外部命令输出可以在命令边界模拟**：页面验证 ATB 如何消费 `node --test` 的结果时，可使用 `mgr.command('node').t_onRun` 提供原始 TAP、标准错误、退出码或覆盖率表，并用 Promise 闸门控制运行中状态。ATB 的命令构造、输出解析、报告保存、Git 留痕和页面展示必须真实执行；不预置 ATB API 的最终响应，也不能用该钩子跳过被测 ATB CLI。源码展示示例放入内存卷，无需真实 ESM 临时目录。此类用例不能声称实际执行了 Node 测试或测得覆盖率；Node 执行能力由 litenvi-node 的命令测试验证。
- **分发产物可以在命令边界生成**：验证「包里有什么文件、包内文档可读」时，经子进程执行的 `npm pack` / `npm install` 是 bin 分区认可的真实入口（`atb/no-undeclared-entry-in-test` 已认可，REQ-20261130-003），配合 `scripts/tests/lib/npm-atb-snapshot.mjs` 的模拟 npm 快照夹具对包文件清单与包内文档断言；npm 自身的发布行为不在常规入口覆盖范围内。

## 环境准备（litenvi-node 与 atb-eslint-plugin 依赖）

- `litenvi-node` 与 `atb-eslint-plugin` 按依赖方式经 npm 引入，写法以 `package.json` 头部「//」登记为准：开发态用 `file:../<包名>` 本地链接，发布态用精确正式版本（当前 litenvi-node 为 0.1.0）；两种写法的切换按登记说明执行（依赖包先于使用方发布、`--save-exact` 精确安装、核对锁文件无本地链接）。
- `npm install`（本仓库）即可完成依赖接入；node_modules 里的包由 npm 按锁文件装配。不要复制库源码进仓库，也不要写死某台开发机的绝对路径；来源必须在本机可解析，安装失败如实报告，不能以文字说明代替依赖接入。

## 用例文件与运行

- `npm test` 先经 `pretest` 跑 lint（`npm run lint`，`--max-warnings 0`），再执行 `node --test "scripts/tests/**/*.test.mjs"`：node:test 递归发现所有 `*.test.mjs`，**没有聚合入口脚本**（run-all / action.test.mjs 均已退役）。
- 用例先按入口类型放入 `scripts/tests/bin/<area>/`、`scripts/tests/export/<area>/`、`scripts/tests/ui/<area>/` 或 `scripts/tests/config/`，再按被测模块分组，文件命名 `<前缀>-<单号小写>.test.mjs`。例如 CLI 回执放 `bin/batch/`，公开 API 放 `export/<area>/`，真实页面放 `ui/<area>/`；目录本身不代替入口验证。纯配置守护使用 config 分区的约定文件名，实际读取登记配置并断言关键字段，不添加无关入口。Agent hook 通过 `hooksDir` 目录内 JSON 声明命令，同样放 `bin/`；配置守护沿约定名称 `hooks.test.mjs`、`codex.test.mjs`，读取真实 JSON、断言 hooks 字段并验证命令接线，不把守卫加入 npm bin 来迁就分区。
- 共享骨架与 fixtures 放 `scripts/tests/lib/`，不作为测试用例分区：`lite-board.mjs`（页面用例装配）、`mock-agent.mjs`（Agent / 人工终端模拟）、`atb-git-proxy.mjs`（git 沙盒）、`browser-signals.mjs`（页面信号门面）、`mock-apple-connect-store.mjs`（上架目标夹具）、`npm-atb-snapshot.mjs`（模拟 npm pack 包快照）、`lite-build-util.mjs`（发布模块页面装配）、`dispatch-world.mjs`（派发模块世界装配）。

入口条件统一见 [Node 测试入口与分区](../litenvi-refine/references/test-entry.md)。`no-undeclared-entry-in-test` 按每个测试文件检查，并追踪已调用的 helper。ATB 的 UI 装配经 `atb serve` 启动、导航到 `127.0.0.1:{port}/`；export 用例须导入清单公开面，读取源码或文档不能替代公开 API。分析先记录用例影响，开发不得补一个无关入口来消除报错。

## 用例文档结构与源码引用语法

`test-cases.md` 固定为两部分结构，开篇统计、随后直接列用例，不写执行流水、历史沿革与策略叙事（执行结果归 test-report.md，方案与策略归 design.md）：

需求条目按规格维度分组；Bug 条目的说明按问题现象、复现步骤、预期行为组织，用例则按预期行为分组。下文“规格维度”用于 Bug 时指对应的预期行为，每组引用其实际编号或名称；原复现步骤作为用例操作，断言验证修复后应有结果。

- **第一部分·用例统计**：第一段先统计测试用例情况——总数、各规格维度对应的用例编号/数量、涉及哪些测试文件及方法；一句话加统计表承载，并如实区分真实行为用例与 TDD 红灯（分析阶段登记、实现前必红的有效断言失败；不用 `assert.ok(false)` 占位充数）。用例影响与变更依据放在统计部分；测试文件已删除或用例迁移时，历史引用不保留，在统计段一句说明承接关系与去向。
- **第二部分·具体用例**：统计后按规格维度分组，组内先正常流程、后异常流程；每个用例一个独立小节标题（用例编号＋一句话场景，与 `test()` 注册名一致）加一个引用块，明确对应规格。不能按测试文件分组代替规格维度，跨维度用例选一个主分组并列出关联规格，统计只计一次；用例之间不再插入统计、叙事或执行记录段落。

每个方法使用独立的 `code-ref-<language>` Markdown 围栏引用真实 JS 测试方法，不复制源码正文；语言后缀指定提取源码的渲染语言，例如 `code-ref-js` 表示 JavaScript。块内为 JSON 对象：

```code-ref-js
{
  "path": "scripts/tests/lint/lint-req-20261031-001.test.mjs",
  "method": "testManagedFilesAreChecked"
}
```

- 围栏语言标识必须采用 `code-ref-<language>`，后缀非空；当前 JS 用例统一使用 `code-ref-js`。渲染器从围栏标识提取语言，不在 JSON 中保存 `language`，不按文件扩展名覆盖显式语言；该语言用于提取出的源码，而不是元数据 JSON。
- `path` 必填，使用 `/` 分隔的当前项目根目录相对文件路径，不按 Markdown 文件所在目录解析，不允许指向项目外部。
- `method` 必填且为非空字符串，指定文件内具名方法的标识符；测试回调须具名，例如 `function testManagedFilesAreChecked()`。文档不保存行号，方法移位无需修改引用，方法改名或迁移文件时同步更新对应字段。
- 每个引用块只描述一个方法。解析器依据文件的真实模块上下文构建语法树，按标识符查找方法定义，不通过执行或导入模块取方法，也不靠函数名文本或括号正则截取。允许定位函数声明、具名函数表达式、明确绑定到函数的变量以及有明确名称的对象／类方法；目标在文件内必须唯一，同名匹配多处或未找到时明确报错，不能任取第一处。
- 展示范围包含目标方法紧邻的方法级注释和完整定义。目标为 `test()` 注册的具名回调时，展示包含该回调的完整测试注册语句及其方法级注释，保留用例名、输入、各项预期和断言；不展开整份文件或相邻用例。展示与跳转所需的实际位置由解析器根据当前文件计算。
- ATB 渲染约定：识别 `code-ref-<language>` 围栏，从围栏提取语言，解析 JSON 中的 `path`／`method` 后只读加载当前文件，按语法树定位并提取上述范围，使用围栏后缀指定的语言渲染并高亮提取出的源码；未知或不受支持的语言明确显示引用错误。JSON 无效、字段或类型不符合约定、文件不存在、路径超出项目、源码解析失败、方法缺失或不唯一时均在引用块明确显示错误；不执行引用内容，也不把其他普通代码围栏当作文件读取请求。
- 这是 ATB 自定义语法；普通 Markdown 预览只展示元数据，内嵌源码展示需要 ATB 渲染器接入该约定，定义语法不代表渲染能力已经实现。

## 测试骨架（litenvi-node lite 门面）

- `litenvi-node`（独立仓库，按 npm 清单引入，当前正式版 0.1.0）：跨项目通用假世界门面——lite-fs 内存卷、lite-http / lite-server 服务与故障观测面、lite-child_process 虚拟子进程分派、lite-process 虚拟 cwd、lite-cmd-* 命令集、lite-browser 共享真实浏览器、lite-ai-agent 宿主实例。零业务语义，禁止往里加业务逻辑。
- `scripts/tests/lib/lite-board.mjs`（页面用例骨架）：`i_openBoard(t, options)` 逐例装配——先退出旧应用页面，在同源且无应用脚本的页面清空 localStorage/sessionStorage，再复位数据卷 + 视口复位 + 种子（`options.seed`，node:fs 风格写入）+ git 沙盒（`options.gitChanges`）+ 故障注入（`options.faults`；`phase: 'response'` 走 lite-server，传输层走 lite-http）+ 共享页 goto，等 `#reqView` 与首轮轮询落定后返回 fixture（`page` / `context` / `environment.fs` / `environment.http.injectFault` / `environment.git` / `environment.timers` / `requests(method, target)` 请求账本）。`PROJECT_ROOT = /mock/project`，`BOARD_ROOT = /mock/project/agent-team-board`；真实仓库根是黑名单排除——页面壳静态资源（scripts/web）与代码 mtime 探测走真实盘，业务数据全落内存卷。派发等非默认视图：在 openBoard 基础上写 sessionStorage 浏览快照后带 view 参数重进（对齐 `tasks/dispatch.test.mjs` 的 `openDispatch`）。
- `scripts/tests/lib/mock-agent.mjs`（Agent 与人工终端模拟，REQ-20261130-002 起的现行装配）：
  - `i_createMockAgent({ projectRoot, cliSource, protocol = 'zcode', hooks, env })`：经 litenvi-node 的 `initAdapter` 创建**独立宿主实例**，钩子配置在创建时传入、工具内部触发钩子。它提供两层能力：① 命令执行——Agent 经宿主终端工具发起命令（ZCode 协议用 `Bash`，Codex 协议用 `exec_command` / `write_stdin` / `apply_patch`），虚拟子进程完整执行 `scripts/atb.mjs`，零真实 OS 进程、数据操作全在已装配的内存世界；② 文件与补丁工具（ZCode 的 `Read` / `Write` / `Edit`、Codex 的 `apply_patch`）发起工具调用时按真实 `hooks/hooks.json` 的 matcher 调起 `state-guard.mjs`，退出码 2 = 拦截、0 = 放行——钩子拒绝与工具自身失败是两类结果，用例分别断言，不得混为「命令失败」。副作用落卷、可独立观测；宿主会话生命周期由夹具管理，逐例重建不串场。宿主协议本夹具不校验：未登记的协议原样交给 `initAdapter`，由 litenvi-node 在创建宿主时报错。
  - `i_createHumanTerminal({ projectRoot, cliSource })`：模拟**人在终端**操作（接受、置计划、确认完成等人工专属动作），不经过钩子——与「真实环境里 Agent 做不了这些操作」一致。
- 收口：骨架在根级 `after` 里关共享浏览器与 lite-server socket（双常驻句柄不关，测试进程不退、被按预算强杀判失败）；命令钩子与进程状态逐例用 `t.after` 复位（`atb/no-unreset-onRun-hooks-in-test`、`atb/no-unrestored-process-state-in-test` 强制）。用例间隔离 = 卷复位 + 存储清空 + 重新 goto，不得依赖上一例残留。

## 设计铁律

- **入口覆盖**：交互入口分浏览器页面、Agent 调用、终端命令三类。页面与 Agent 两类优先覆盖：通过页面操作验证用户行为；通过 `i_createMockAgent` 经宿主工具完整执行 `atb.mjs` 模拟 Agent 调用，不启动真实 CLI 进程。终端命令（REQ-20261116-001 起经 package.json bin 声明；REQ-20261126-001 起 npm pack 打包后安装）的真实 shell、符号链接启动行为不在常规入口覆盖范围内，不得声称已覆盖（该单的安装行为用例经模拟 npm 公共命令面驱动）。存在页面入口时，不能仅覆盖 Agent 调用，HTTP 调用也不能代替页面操作；跨入口流程按实际参与者驱动，例如用户在页面启动任务，模拟 Agent 领取并交回执，再回到页面核验结果。不得以预置最终结果代替关键业务流程的实际执行；因入口或隔离环境缺口无法覆盖时，明确记录未覆盖范围，不得宣称完整覆盖。
- **确定性**：假根看板计数器日期固定 20261008——单号可硬断言；页面时钟用 Playwright `page.clock` 冻结/步进（对齐 `tasks/dispatch.test.mjs`）；随机与时序经门面可控。
- **写通道仅两个**：装配期 `options.seed` 回调、被测业务自身。观测面（`fixture.requests` / `environment.fs` / `environment.git`）只读。
- **架构边界预检**：`atb/no-business-replacement-in-test`、`atb/no-test-case-imports-in-test`、`atb/no-observation-data-write-in-test`、`atb/no-unreset-onRun-hooks-in-test`、`atb/no-unrestored-process-state-in-test` 分别检查业务函数替换、测试文件依赖、观察数据修改、命令钩子复位和进程状态恢复；环境装配数据可写，登记观察接口返回的副本也只读。跨模块动态调用和未声明的分层无法完整证明，仍须按设计评审，不以 lint 通过代替行为证据。
- **独立事实源**：不只信 HTTP 响应与页面回显；用 `environment.fs` 落盘、`environment.git` 与 `fixture.requests` 互相印证。
- **等待可观察条件**：不使用固定时长睡眠猜测异步完成；等待页面状态、请求、落账等真实完成信号。测试时间本身的行为时，通过假时钟冻结或步进到目标时刻，不以真实睡眠替代。
- **渲染落定后再断言（否定断言防假通过）**：页面异步加载有占位态（如「加载中…」）时，否定断言（`toHaveCount(0)` 等「元素不存在」类）在占位空 DOM 阶段即满足而**假通过**，断言结果随之依赖断言顺序——不允许靠调整断言先后来规避。正确做法：触发加载后先等占位从 DOM 消失（Playwright `locator.waitFor({ state: 'detached' })`）再断言内容；等待只用纯等待原语，不得把自动重试的 `expect` 当等待用（占位消失是可观察条件而非被测规格，等待不冒充断言，断言全部留在用例体内，见「断言规范」节）。
- **完成点落在被断言的那块界面上**：网络回包到达、顶部状态变化，都不代表目标区域已经渲染。读文字（`innerText`）、数个数（`count()`）不会等待，读之前先等目标区域里出现要断言的内容；等待用纯等待原语（`locator.waitFor()`，或先用 `filter({ hasText })` 限定到内容出现），断言留在用例体内。典型：面板概况靠之后的轮询刷新，等到了轮询回包还要再等概况重绘。
- **过渡态先让它稳定，再去等它**：「加载中…」这类状态一闪而过，预检或请求一回来就没了。要断言过渡态，必须在触发操作**之前**就把回包用闸门扣住，且闸门不要设 `once`（同一地址可能被别的操作顺带请求，单次闸门会被占用）；闸门后装或只扣一次，等得到纯属侥幸，负载高时必失败。
- **真实点击可能带滚动**：滚轮滚动带动画，滚动没停就点击，点击前的自动对位会再滚一次，迟到的滚动事件会干扰后续断言（如「滚动即收起」的菜单）。先等滚动停稳（逐帧观察滚动位置，连续多帧不变），落点选当时在视野内的元素；不用固定睡眠等动画。
- **遵循真实交互条件**：页面操作不使用 `{ force: true }` 绕过 Playwright 的可操作性检查；检查遮挡、禁用状态和定位是否正确，再通过正常页面操作驱动。
- **完整执行与如实报告**：正式交付不得遗留 `only` 调试筛选，不得将用例标记为 `skip`／`todo` 以绕过执行或失败检查；未实现或环境受阻应另行记录原因与未覆盖范围，不能用这些标记换取 lint 或测试通过，也不计入通过或完整覆盖。

## 断言规范

- 用例是 node:test 的 `test()`，必须显式提供非空用例名，并使用文件内可唯一定位的内联具名函数回调（如 `async function testAcceptRequirement(t)`），供 code-ref 展示与运行；不得使用匿名箭头、匿名 function 或传入函数引用代替。此要求由 `no-invalid-test-definition` 强制，套件和清理 hook 不受回调命名限制。用例上方紧邻的**方法级多行注释**标注四要素——`场景：`（做什么、从哪个入口）、`输入：`、`预期：`、`单号：`（归属条目编号）；用例体内以 `// 输入：` 标记输入、断言前 `// 预期 N：` 逐条注释（对齐 `tasks/dispatch.test.mjs`、`tasks/refine-agent.test.mjs` 现有口径）。四要素的通用格式与双语言示例见 [测试用例注释通用规范](../litenvi-refine/references/test-comments.md)；本文不随通用文档放宽——ATB 本体 `scripts/tests/` 的用例单号必填。
- `输入：`按**【文件】【Git】【界面】写实值**——种子文件路径与内容、Git 仓库及状态、界面操作序列（含具体输入值与故障注入时机）；无 Git 输入则省略该段。**禁写「方法：」调用链**：实现改名即失同步。
- 每条 `assert`／`expect` 都必须带中文诊断消息，说明所验证的对象与预期，不能只写「应成功」等泛化描述；断言按关注点用空行分组（如「保存反馈 / 请求观测 / 落盘持久化 / 刷新一致性」），失败时按组定位。
- **断言直接写在用例中**：`assert`／`expect` 及其实际值、预期值、比较方式和中文诊断消息放在当前用例对应的预期分组内；不得提取到同文件局部 helper、跨文件共享 helper 或通用断言包装器中统一处理。
- **helper 只复用准备、操作与观测**：可以封装环境装配、种子准备、重复操作和数据读取，返回实际观测数据；不能在 helper 内调用 `assert`／`expect`，也不能接收预期值后返回通过／失败结果来隐藏断言逻辑。`readState`／`readItems` 等读取结果仍须在用例中显式断言。
- **允许重复断言以保证可读性**：相同断言可以在不同用例、不同预期分组中重复；每处保留对应的预期值和诊断消息，使读者在当前用例内即可理解验证内容，不为消除重复而抽取断言 helper。
- **不以 helper 调用充当验证证据**：删除「认可断言 helper」名称白名单的做法；读取数据或调用操作不算断言。静态检查可识别明确的断言封装形态，是否有有效、完整且可读的验证由本规范指导大模型并通过评审核对。
- 用例开头断言**初始基线**（如空看板），使后续「恰好一条」类计数断言有意义。
- 写操作后**读两次**：第一次验证读路径正确，第二次验证读无副作用；再以 `fixture.requests` 计数兜底查询未夹带写请求。
- 恒定不变量用显式断言表达；防回归依据（bug 单号、看似多余的写法原因）以 git 为准（单号 grep、`git log -S` 可达），**不写陷阱标记注释**。
- 文件头注释只写覆盖面与环境边界（跑什么、和哪条链路对齐），不复述本规范。

## 用例骨架

以下示例放在 `scripts/tests/ui/requirements/`，共享模块从 `../../lib/` 导入。

```js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_BOARD_ROOT, i_readState } from '../../lib/lite-board.mjs';

/**
 * 场景：页面接受需求，状态真实落账且不产生多余写请求。
 * 输入：【文件】一条 submitted 需求；【界面】需求列表点击「接受」。
 * 预期：toast 提示已接受；状态文件落 accepted；状态写请求恰好一条。
 * 单号：REQ-YYYYMMDD-NNN
 */
test('SC-XXX-01 场景一句话', async function testAcceptRequirement(t) {
  // 输入：种子一条 submitted 需求并打开看板
  const f = await i_openBoard(t, { seed(fs) {
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/REQ-20261008-001.json`,
      JSON.stringify({ id: 'REQ-20261008-001', status: 'submitted' }));
  } });
  const writes = f.requests('POST', '/api/status').length; // 初始基线
  // 预期 1：页面接受后 toast 反馈
  await f.page.getByRole('button', { name: '接受 REQ-20261008-001', exact: true }).click();
  await expect(f.page.locator('#toast'), '接受需求后应显示已接受提示').toContainText('已接受');
  // 预期 2：状态真实落盘、写请求恰好一条
  assert.equal(i_readState(f, 'REQ-20261008-001').status, 'accepted', '状态应真实落为 accepted');
  assert.equal(f.requests('POST', '/api/status').length, writes + 1, '状态写请求恰好一条');
});
```

> 骨架只示意装配与断言形态；页面选择器、种子结构与入口流程以各 area 现有用例为准（如 `ui/tasks/dispatch.test.mjs`、`ui/tasks/refine-agent.test.mjs`、`ui/batch/batch-agent.test.mjs`）。
