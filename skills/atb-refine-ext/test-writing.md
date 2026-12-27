# ATB 测试约定（本体专属）

面向在 agent-team-board 本体仓库编写 `scripts/tests/` 测试用例的 Agent 与人。核心思想：**完整生产代码 + 假环境边界**——不截断源码、不替换业务函数、不 monkey-patch 宿主进程；页面用例跑真实页面与生产前后端（真实 loopback socket + 共享真实浏览器），假世界只落在门面边界。

> 本文是本仓库扩展技能（atb-refine-ext）的项目专属约定，随仓库进 Git、不随插件与 npm 包分发。测试设计的通用原则见 [测试写作通用参考](../references/test-writing.md)，注释四要素见 [测试用例注释通用规范](../references/test-comments.md)，入口条件见 [Node 测试入口与分区](../references/test-entry.md)——本仓库同样执行，本文不重复；ATB 本体额外要求「单号必填」，不随通用文档「无归属可省略」放宽。行文通俗要求见 [通俗文档指引](../references/plain-language.md)。用例文档结构与 code-ref 引用语法见 [atb-refine 的 core](../atb-refine/core.md)。

所有新建、修改和自动生成的文档都要通俗易懂；按 [通俗文档指引](../references/plain-language.md) 先说明要验证什么、怎样操作、结果及影响，再附必要的定位信息和证据；保留真实命令、原始数据与规定格式，不能只堆术语、编号或日志。

## 验证与证据口径

- 改 `scripts/` 前先登记条目并认领（dev/main 受 state-guard 拦截；非 dev/main 特性分支免锁，REQ-20261008-001）。完成后 `atb report` 收口：不手工 commit、不 push、不置 done。
- 证据口径：过程证据固化为**测试断言 + 用例执行退出码**——开启 litenvi 时为 lint 退出码与本单关联用例退出码，关闭时为全量 `npm test` 退出码；覆盖率统一以 `npm run test:coverage`（`node --test --experimental-test-coverage`）内置报告为准，仅作报告参考、不设强制门槛，未实测不得宣称覆盖率数字；过程输出仅留存本地临时目录调试。
- 单跑用例：`node --test scripts/tests/<area>/<用例名>.test.mjs`。单号日期段按本机时区当日动态计算，不依赖固定时区。

## 测试与静态检查的分工（本仓库落地口径）

测试只测**用户可见的业务规格**、ESLint 承载架构约束这条通用分工见 [测试写作通用参考](../references/test-writing.md) 与 [Node 测试入口与分区](../references/test-entry.md)；本节只写本仓库的落地口径：

- **不把需求变更固化为源码禁令**：功能迁移、下线或界面调整，不构成永久禁止某些函数名、旧文案、接口路径、HTML 片段或变量声明形式的理由。不得因此新增 ESLint 禁词规则，也不得将同类源码检查搬回业务测试；按变更后的规格调整行为用例。
- **架构规范按可验证性选择承载方式**：场景／输入／预期格式、单号、预期编号、断言诊断消息都属于测试架构规范，必须遵守；其内容是否准确、完整、可诊断主要由本规范指导大模型编写并通过评审核对，不以关键字或编号匹配代替语义验证。循环依赖、访问越界、未使用绑定、异步等待错误等可可靠静态识别的部分由 ESLint 自动检查。
- **用例最低结构必须通过 ESLint 检查**：每个测试用例必须有紧邻且非空的方法级注释、显式且非空的用例名（具名回调），每条 `assert`／`expect` 必须提供非空失败说明；缺失任一项均按 `error` 报错。文件头或其他用例的注释不能代替当前用例注释，测试框架自动生成的名称、断言库默认错误信息不能代替显式名称和失败说明。规则按真实测试与断言 API 绑定识别；注释和说明的内容是否准确、有意义，以及场景／输入／预期等详细格式仍由本规范和评审核对。现行规则为 `atb/no-missing-test-comment`（注释须紧邻非空、可要求含 REQ-/BUG- 单号）与 `atb/no-invalid-test-assertions`（断言诊断消息）。
- **测试可靠性必须通过 ESLint 强制检查**：固定睡眠、Playwright `force` 强制操作、`only`／`skip`／`todo` 测试标记均作为 ESLint 规则约束，违规按 `error` 阻断，不只依靠本规范或评审。检查覆盖测试用例及 helper 中相应 API 的调用、测试注册选项和 TestContext 操作，按真实来源识别，不能仅靠方法名禁词；假时钟步进不属于固定睡眠。当前分别由 `atb/no-fixed-sleep-in-test`、`atb/no-fake-page-interactions-in-test`、`atb/no-skip-test-exectution`（规则名沿用仓库现有拼写）承载，工厂默认以 error 启用，不设 scanPath、exceptionFiles 或断言 helper 名称白名单，后续重组配置时必须保留这些检查职责。
- **清理未使用代码**：检查并删除未使用的导入绑定、变量、函数及无效表达式、不可达语句，不以改成下划线名称或虚假引用掩盖。删除前核对初始化和模块加载的副作用；函数返回值未使用不代表调用无用，必要的副作用调用与导入应保留。现行规则为 `atb/no-unused-imports`、`atb/no-unused-exports`、`atb/no-unused-file-private-codes`。
- **访问级别**：方法与对象的 f_/i_/t_ 分级、注释一致性与越界禁止，按 [访问级别与接口边界参考](../references/access-levels.md) 执行；本仓库启用其中的 `atb/no-wrong-access-level` 与 `atb/no-out-of-level-access`，测试对被测生产模块只能访问公开接口和 `t_`。
- **规则自身的测试属于行为验证**：开发 ESLint 规则时，可以输入合规／违规代码片段，断言规则是否报告及报告内容；不能以此为由在业务测试中恢复生产源码形态检查。

## 自研逻辑与第三方依赖的测试边界（本仓库口径）

- **ATB 自研逻辑必须真实执行**：CLI、服务端、页面、自研插件及其辅助模块的环境依赖显式使用 lite 组件；用例经既定公共入口驱动完整生产逻辑。不能因为代码经虚拟 Node 启动，就继续使用原生 fs 并要求框架透明接管，也不能 Mock 自研业务函数或预置关键业务步骤的最终结果。
- **按环境依赖选择第三方边界**：纯逻辑且不依赖文件、网络、数据库等外部环境的第三方库可以直接引入并真实执行，无需强制建立代理；有外部环境依赖的库需要在 ATB 等实际消费项目建立薄代理进行隔离，业务代码调用代理的公共接口，代理生产默认调用真实库，测试通过对薄代理打桩完成。桩通过测试专用的 `t_mock/t_unmock` 等接口按实际契约设置响应、错误和适用的等待场景，不替换自研业务逻辑，不向 litenvi-node 加入业务专用模拟。
- **分别验证业务行为和代理接线**：纯逻辑第三方库在业务测试中真实执行，验证本项目对实际结果的处理；依赖外部环境的库在业务测试中通过代理桩验证本项目对各种响应的处理，代理的消费侧集成核对真实包加载、配置、接口接线及必要的真实返回。自研 ESLint 规则仍用合法／违规输入验证自身逻辑；第三方规则按实际环境依赖选择直接执行或代理隔离。
- **不为第三方内部行为扩大测试环境**：不增加「npm 插件内部 `node:fs` 必须被自动转换为 lite-fs」这类要求，也不为此 monkey-patch 宿主内置模块、同步替换 ESM 导出或重写整条第三方依赖链。需要验证自研插件内部 I/O 时，直接修改插件使用 lite 组件；访问权限和禁止业务直调的既有规则仍然适用。
- **命令自身的契约继续验证**：虚拟 Node 的命令启动、参数、输入输出、退出和信号，以及 lite 门面、配置加载和规则装配的公共行为，仍是应验证的环境能力。不要把撤销不适用的第三方内部隔离用例，扩大成删除这些有效断言。
- **外部命令输出可以在命令边界模拟**：页面验证 ATB 如何消费 `node --test` 的结果时，可使用 `mgr.command('node').t_onRun` 提供原始 TAP、标准错误、退出码或覆盖率表，并用 Promise 闸门控制运行中状态。ATB 的命令构造、输出解析、报告保存、Git 留痕和页面展示必须真实执行；不预置 ATB API 的最终响应，也不能用该钩子跳过被测 ATB CLI。源码展示示例放入内存卷，无需真实 ESM 临时目录。此类用例不能声称实际执行了 Node 测试或测得覆盖率；Node 执行能力由 litenvi-node 的命令测试验证。
- **分发产物可以在命令边界生成**：验证「包里有什么文件、包内文档可读」时，经子进程执行的 `npm pack` / `npm install` 是 bin 分区认可的真实入口（`atb/no-undeclared-entry-in-test` 已认可，REQ-20261130-003），配合 `scripts/tests/lib/npm-atb-snapshot.mjs` 的模拟 npm 快照夹具对包文件清单与包内文档断言；npm 自身的发布行为不在常规入口覆盖范围内。

## 依赖登记（环境准备）

- `litenvi-node` 与 `atb-eslint-plugin` 按依赖方式经 npm 引入，写法以 `package.json` 头部「//」登记为准：开发态用 `file:../<包名>` 本地链接，发布态用精确正式版本；两种写法的切换按登记说明执行（依赖包先于使用方发布、`--save-exact` 精确安装、核对锁文件无本地链接）。
- `npm install`（本仓库）即可完成依赖接入；node_modules 里的包由 npm 按锁文件装配。不要复制库源码进仓库，也不要写死某台开发机的绝对路径；来源必须在本机可解析，安装失败如实报告，不能以文字说明代替依赖接入。

## 测试夹具的仓库依赖定位（统一经 i_dependencyRoot）

- **统一做法**：测试夹具要把仓库的真实依赖（node_modules）链接进假世界（比如在临时目录里 `symlinkSync` 出一份 node_modules）时，链接目标一律经共享助手 `i_dependencyRoot()`（`scripts/tests/lib/installed-atb.mjs`）取得；配套的 lite 卷排除清单用同一文件的 `i_sourceExcludeRoots()` 装配，不自己维护仓库根或存放根路径常量。
- **禁止的写法**：不得从测试文件位置**相对向上数级数**定位仓库 node_modules（如 `new URL('../../../../node_modules', import.meta.url)`），也包括先算出仓库根常量再拼接 node_modules 的同义变体——它们都隐含「测试文件在仓库根下固定深度、仓库根自己就有 node_modules」的假设。
- **为什么禁止**：条目独立工作区布局（BUG-20261212-011 起）把依赖软链建在工作区**存放根**（`agent-team-board-worktrees/node_modules`，供所有工作区共享），工作区内没有 node_modules。写死级数的夹具在条目工作区内运行时会解析到工作区根，链进假世界的是悬空链接，假世界内 ESLint 无法启动、本单关联用例批量误报失败（BUG-20261227-004）。`i_dependencyRoot()` 逐级向上找装有本仓声明依赖的那份 node_modules：主仓布局命中源码根内那份，工作区布局命中存放根链接那份，两种布局都与「依赖实际所在」一致（BUG-20261222-007 引入）。

## 用例文件与运行

- `npm test` 先经 `pretest` 跑 lint（`npm run lint`，`--max-warnings 0`），再执行 `node --test "scripts/tests/**/*.test.mjs"`：node:test 递归发现所有 `*.test.mjs`，**没有聚合入口脚本**（run-all / action.test.mjs 均已退役）。
- 用例先按入口类型放入 `scripts/tests/bin/<area>/`、`scripts/tests/export/<area>/`、`scripts/tests/ui/<area>/` 或 `scripts/tests/config/`，再按被测模块分组，文件命名 `<前缀>-<单号小写>.test.mjs`。例如 CLI 回执放 `bin/batch/`，公开 API 放 `export/<area>/`，真实页面放 `ui/<area>/`；目录本身不代替入口验证。纯配置守护使用 config 分区的约定文件名，实际读取登记配置并断言关键字段，不添加无关入口。Agent hook 通过 `hooksDir` 目录内 JSON 声明命令，同样放 `bin/`；配置守护沿约定名称 `hooks.test.mjs`、`codex.test.mjs`，读取真实 JSON、断言 hooks 字段并验证命令接线，不把守卫加入 npm bin 来迁就分区。
- 共享骨架与 fixtures 放 `scripts/tests/lib/`，不作为测试用例分区：`lite-board.mjs`（页面用例装配）、`mock-agent.mjs`（Agent / 人工终端模拟）、`atb-git-proxy.mjs`（git 沙盒）、`browser-signals.mjs`（页面信号门面）、`mock-apple-connect-store.mjs`（上架目标夹具）、`npm-atb-snapshot.mjs`（模拟 npm pack 包快照）、`lite-build-util.mjs`（发布模块页面装配）、`dispatch-world.mjs`（派发模块世界装配）。

入口条件统一见 [Node 测试入口与分区](../references/test-entry.md)。`no-undeclared-entry-in-test` 按每个测试文件检查，并追踪已调用的 helper。ATB 的 UI 装配经 `atb serve` 启动、导航到 `127.0.0.1:{port}/`；export 用例须导入清单公开面，读取源码或文档不能替代公开 API。分析先记录用例影响，开发不得补一个无关入口来消除报错。

## 用例文档引用块（code-ref）的本体口径

用例文档的整体结构（两部分结构、分组、统计）与 code-ref 引用语法的完整定义收在 [atb-refine 的 core](../atb-refine/core.md)；本仓库在此只补两条专属口径：

- 引用块围栏语言标识采用 `code-ref-<language>` 形式（本仓库 JS 用例统一写 `code-ref-js`），块内 JSON 给 `path` 与 `method`；渲染器从围栏标识提取语言，方法移位无需修改引用，方法改名或迁移文件时同步更新对应字段。
- 本体 `scripts/tests/` 的用例 `单号：` 必填——不随通用注释规范「无归属可省略」放宽；护栏用例不登记、不写进条目用例（登记与上报核对口径见通用技能 [atb-req](../atb-req/SKILL.md) 的「用例登记与上报核对」节）。

## 测试骨架（litenvi-node lite 门面）

- `litenvi-node`（独立仓库，按 npm 清单引入）：跨项目通用假世界门面——lite-fs 内存卷、lite-http / lite-server 服务与故障观测面、lite-child_process 虚拟子进程分派、lite-process 虚拟 cwd、lite-cmd-* 命令集、lite-browser 共享真实浏览器、lite-ai-agent 宿主实例。零业务语义，禁止往里加业务逻辑。
- `scripts/tests/lib/lite-board.mjs`（页面用例骨架）：`i_openBoard(t, options)` 逐例装配——先退出旧应用页面，在同源且无应用脚本的页面清空 localStorage/sessionStorage，再复位数据卷 + 视口复位 + 种子（`options.seed`，node:fs 风格写入）+ git 沙盒（`options.gitChanges`）+ 故障注入（`options.faults`；`phase: 'response'` 走 lite-server，传输层走 lite-http）+ 共享页 goto，等 `#reqView` 与首轮轮询落定后返回 fixture（`page` / `context` / `environment.fs` / `environment.http.injectFault` / `environment.git` / `environment.timers` / `requests(method, target)` 请求账本）。`PROJECT_ROOT = /mock/project`，`BOARD_ROOT = /mock/project/agent-team-board`；真实仓库根是黑名单排除——页面壳静态资源（scripts/web）与代码 mtime 探测走真实盘，业务数据全落内存卷。派发等非默认视图：在 openBoard 基础上写 sessionStorage 浏览快照后带 view 参数重进（对齐 `tasks/dispatch.test.mjs` 的 `openDispatch`）。
- `scripts/tests/lib/mock-agent.mjs`（Agent 与人工终端模拟，REQ-20261130-002 起的现行装配）：
  - `i_createMockAgent({ projectRoot, cliSource, protocol = 'zcode', hooks, env })`：经 litenvi-node 的 `initAdapter` 创建**独立宿主实例**，钩子配置在创建时传入、工具内部触发钩子。它提供两层能力：① 命令执行——Agent 经宿主终端工具发起命令（ZCode 协议用 `Bash`，Codex 协议用 `exec_command` / `write_stdin` / `apply_patch`），虚拟子进程完整执行 `scripts/atb.mjs`，零真实 OS 进程、数据操作全在已装配的内存世界；② 文件与补丁工具（ZCode 的 `Read` / `Write` / `Edit`、Codex 的 `apply_patch`）发起工具调用时按真实 `hooks/hooks.json` 的 matcher 调起 `state-guard.mjs`，退出码 2 = 拦截、0 = 放行——钩子拒绝与工具自身失败是两类结果，用例分别断言，不得混为「命令失败」。副作用落卷、可独立观测；宿主会话生命周期由夹具管理，逐例重建不串场。宿主协议本夹具不校验：未登记的协议原样交给 `initAdapter`，由 litenvi-node 在创建宿主时报错。
  - `i_createHumanTerminal({ projectRoot, cliSource })`：模拟**人在终端**操作（接受、置计划等人工专属动作），不经过钩子——与「真实环境里 Agent 做不了这些操作」一致。
- 收口：骨架在根级 `after` 里关共享浏览器与 lite-server socket（双常驻句柄不关，测试进程不退、被按预算强杀判失败）；命令钩子与进程状态逐例用 `t.after` 复位（`atb/no-unreset-onRun-hooks-in-test`、`atb/no-unrestored-process-state-in-test` 强制）。用例间隔离 = 卷复位 + 存储清空 + 重新 goto，不得依赖上一例残留。

## 本仓库的设计铁律（专属部分）

等待、断言、否定断言与过渡态等**通用**设计原则见 [测试写作通用参考](../references/test-writing.md)；本节只列本仓库装配与入口的专属要求：

- **入口覆盖**：交互入口分浏览器页面、Agent 调用、终端命令三类。页面与 Agent 两类优先覆盖：通过页面操作验证用户行为；通过 `i_createMockAgent` 经宿主工具完整执行 `atb.mjs` 模拟 Agent 调用，不启动真实 CLI 进程。终端命令（REQ-20261116-001 起经 package.json bin 声明；REQ-20261126-001 起 npm pack 打包后安装）的真实 shell、符号链接启动行为不在常规入口覆盖范围内，不得声称已覆盖（该单的安装行为用例经模拟 npm 公共命令面驱动）。存在页面入口时，不能仅覆盖 Agent 调用，HTTP 调用也不能代替页面操作；跨入口流程按实际参与者驱动，例如用户在页面启动任务，模拟 Agent 领取并交回执，再回到页面核验结果。不得以预置最终结果代替关键业务流程的实际执行；因入口或隔离环境缺口无法覆盖时，明确记录未覆盖范围，不得宣称完整覆盖。
- **确定性**：假根看板计数器日期固定 20261008——单号可硬断言；页面时钟用 Playwright `page.clock` 冻结/步进（对齐 `tasks/dispatch.test.mjs`）；随机与时序经门面可控。
- **写通道仅两个**：装配期 `options.seed` 回调、被测业务自身。观测面（`fixture.requests` / `environment.fs` / `environment.git`）只读。
- **架构边界预检**：`atb/no-business-replacement-in-test`、`atb/no-test-case-imports-in-test`、`atb/no-observation-data-write-in-test`、`atb/no-unreset-onRun-hooks-in-test`、`atb/no-unrestored-process-state-in-test` 分别检查业务函数替换、测试文件依赖、观察数据修改、命令钩子复位和进程状态恢复；环境装配数据可写，登记观察接口返回的副本也只读。跨模块动态调用和未声明的分层无法完整证明，仍须按设计评审，不以 lint 通过代替行为证据。
- **独立事实源**：不只信 HTTP 响应与页面回显；用 `environment.fs` 落盘、`environment.git` 与 `fixture.requests` 互相印证。
- 断言的具名回调、四要素注释、带诊断消息、断言写在用例内、helper 不断言、先断言基线等规则按 [测试写作通用参考](../references/test-writing.md) 执行；本体补充口径只有一条：`单号：` 必填。

## 用例骨架示例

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
