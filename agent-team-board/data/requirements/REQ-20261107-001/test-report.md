# 测试报告 — REQ-20261107-001 条目详情测试用例页签支持 Markdown、方法源码引用与 JS 单用例运行

- 时间：2026-11-09T16:30:00.000Z
- 执行者：zcode（blackbox 化修复轮）
- 覆盖率：以 `npm run test:coverage` 内置报告为准，仅作参考，不设门槛（原套件内 istanbul 自证口径已随仓库口径退役，依赖已移除）

## 总结

`scripts/tests/cases/` 下两个用例文件由直调/替身形态修复为 blackbox 用例（本分支皮下重构口径）：

- `case-source.test.mjs`（SC-CASES-API-01~12）：原直测 `scripts/lib` 生产模块 + 原生 fs 临时目录 + 手写 req/res 替身，改为经 lite-board 装配的真实看板服务（内存卷 + 进程内 loopback socket）驱动公共 HTTP 合同（GET /api/testing/case-source、POST /api/testing/case-run）；源码文件全部播种在 lite 内存卷，EACCES / spawn 启动失败经 lite-fs `t_inject` 故障注入在边界构造，node --test 经 lite-cmd 用户命令替身按 --test-name-pattern 模式回放真实 TAP 形态，命令形态以回包与替身收到的 argv 双向印证；文件不再 import 生产模块（原 eslint `contract` 角色登记同步移除，归入 `page-test` 角色）。
- `case-tab.test.mjs`（SC-CASES-TAB-01~03）：对齐 blackbox 用例规范——用例改 SC- 编号命名，node 替身回放序列化，原固定 250ms 延迟改 Promise 闸门稳定呈现「运行中」中间态（等待可观察条件，不依赖固定时长），再次运行以新结果替换旧结果的断言随之消除时序竞态。

未覆盖（blackbox 公共入口无法构造或超出用例预算，如实声明，见 test-cases.md）：runCase 的 120s
超时强杀、spawn 同步抛出/非法参数等注入替身专用分支、walkAstNodes/firstLine 合成节点防御分支——
原直调套件经 deps 注入覆盖，blackbox 化后公共入口无法构造对应输入。

## 明细

- 两文件单跑：`node --test scripts/tests/cases/*.test.mjs` 15/15 通过（12 API + 3 页面）。
- `npm run lint` 全量 0 错 0 警（含重写文件与 eslint.config.mjs 角色登记调整）。
- `npm test` 全量 763 用例：709 通过，54 失败全部来自 `scripts/tests/lint/roles-req-20261031-001.test.mjs`
  的 `assert.ok(false)` 必红占位（REQ-20261031-001 在办 TDD 红阶段，非本单范围）；本单两文件及
  其余全部套件通过。生产源码零改动（scripts/lib/case-source.mjs、case-run.mjs、case-routes.mjs
  与页面层未动，仅测试形态修复）。

## 2026-11-09 第二轮：运行全部与失败导航（合入本单）

- 时间：2026-11-09 · 执行者：zcode-runall-nav
- 改动面：`scripts/web/app.js`（头部标题行加工具栏宿主、页签激活清空；`stripCasesDocTitle`
  剥除 test-cases.md 文档自带的首个一级标题，避免与页签名/条目标题重复——TAB-01/03 覆盖）、
  `scripts/web/case-ref.js`（工具栏 / 逐卡串行运行全部 / 失败导航，后端零改动——逐卡复用
  POST /api/testing/case-run）、
  `scripts/web/i18n.js`（3 静态 + 4 动态词条）、`scripts/web/style.css`（标题行 / 宿主 / 工具栏与
  高亮样式）、`scripts/tests/requirements/req-detail-testcase.test.mjs`（新增 TAB-04/05，既有回调
  改具名函数表达式以支持 code-ref 引用）。工具栏位于条目详情头部需求标题右侧（靠右对齐），
  页签切换清空、切回随重渲染恢复（TAB-04 预期 4 覆盖生命周期）。按钮样式对齐站点 .btn 规范：
  「运行」用 .btn.small、「运行全部」用 .btn.accent（次级强调口径）、导航箭头用 .btn.small，
  运行中/禁用态统一走 .btn:disabled，深浅色随主题变量自适应；工具栏容器不带框线背景，
  按钮组直接融入头部标题行。
- TDD：SC-CASES-TAB-04/05 先行跑红（工具栏缺失确认），实现后本套件 5/5 通过（TAB-01～03 无回退）；
  i18n 三套件 18/18 通过（新增文案中英覆盖卡点）；`npm run lint` 全量 0 错 0 警。断言规范
  （人工评审两轮修正）：页签激活后先经 `awaitCasesRendered` 渲染屏障——用
  `waitFor({ state: 'detached' })` 纯等待「加载中…」占位从 DOM 消失（占位消失是渲染完成的
  可观察条件而非被测规格，等待不冒充断言、断言全部留在用例体内）；其后再做内容断言——
  否定断言（元素不存在类）不在占位空 DOM 阶段假通过，断言结果不依赖断言顺序。
  该规范已固化到 atb-test-writing skill「设计铁律 · 渲染落定后再断言」。
- 全量基线：`npm test` 754 用例 699 通过、55 失败——失败全部为 REQ-20261031-001 在办 TDD 红灯
  （54 个 `assert.ok(false)` 占位 + SC-LINT-ROLE-059 待实现红灯），与本单无关；本单相关套件在全量
  运行中全部通过，零回归。
- 用例文档：test-cases.md 按两段式口径重写（统计段 + code-ref 具体用例），5 个引用经真实
  resolveCaseRef 核验全部可解析且 runnable。
- 收口说明：本轮**未触发** `atb report` 系统自动收口——当前工作区混有同分支其他在途改动
  （REQ-20261031-001 重构流等 25 个左右非本单源码路径在认领快照后变脏），按快照差集归因会把
  它们一并卷入本单提交；本单改动清单已单独列出，提交方式待人工定夺（终端按清单提交或待其他
  流收口后再走系统收口）。

## 2026-11-09 第三轮：测试覆盖率页签与覆盖率报告生成（合入本单）

- 改动面：新 `scripts/lib/case-coverage.mjs`（运行范围由服务端按条目 test-cases.md 的
  code-ref-js 引用解析去重 + 异步整体运行 + Markdown 报告落盘 + 留痕提交）、
  `scripts/lib/git-flow.mjs`（新增 commitCoverageReport 留痕通道，镜像创建／删除留痕同构）、
  `scripts/lib/case-routes.mjs`（POST /api/testing/case-coverage，body 仅 {item}）、
  `scripts/web/actions/app.mjs`（coverage 页签以 test-cases.md 判存在、恒 loading 不走缓存）、
  `scripts/web/app.js`（renderCoveragePane 装载并注入 Markdown 渲染管线）、
  `scripts/web/case-ref.js`（enhanceCoverage：报告 Markdown 预览/空态展示 + 头部生成工具栏，
  未注入渲染管线时降级纯文本；测试用例页签工具栏回归运行全部 + 失败导航）、
  `scripts/web/i18n.js`（6 静态 + 3 动态词条）、`scripts/web/style.css`、测试 TAB-06 按页签
  与 Markdown 预览形态重写（readDoc 保持 .md 白名单原口径，coverage-report.md 天然匹配）。
- TDD：TAB-06 先行改写跑红（覆盖率按钮应在测试覆盖率页签而非用例页签工具栏；报告应为
  Markdown 预览），实现后本套件 6/6 通过；覆盖全链路——用例页签工具栏无该按钮、覆盖率页签
  头部有按钮且未生成时显示空态 → 点击生成（服务端按 test-cases.md 引用去重，同文件两卡恰
  一次 `node --test --experimental-test-coverage` 运行、无名称模式）→ 报告落
  `条目目录/coverage-report.md`（Markdown：头部单号/命令/退出码元信息 + 4 反引号围栏包裹的
  完整输出）且页签按 Markdown 预览（h1 标题、围栏代码块等宽渲染）→ 恰一次
  `doc: 测试覆盖率报告 <单号>` 留痕提交、pathspec 仅报告文件、板外脏文件不卷入 → 再次生成
  覆盖内容、页签预览更新为新报告并再次提交。i18n 三套件 13/13 与 `npm run lint` 全仓 0 错 0 警。
- 边界如实声明：命令失败（退出码非 0）仍产出报告（覆盖率表在输出中）；重复生成内容无差异时
  服务端跳过提交（不产生空提交）；留痕提交失败不回滚报告文件，reason 携带人工补提交指引；
  条目缺 test-cases.md 或无 code-ref-js 引用时生成请求 400（页签对缺 test-cases.md 的条目
  显示既有占位空态）；报告生成不改变条目状态、不替代全量验收。

## 2026-11-09 移除 Node 命令回放后的验证

本轮只记录真实执行链路迁移：移除页面测试的 installNodeStub 与预置 TAP／覆盖率文本；源码夹具由 lite-cmd-node 的原生 node:test Worker 执行。npm 固定 10.9.0，其余工具链信息按本机快照固化；入口检查显式使用 lite-fs。看板、Git 和报告保留在内存卷，页面用例已断言真实临时项目未生成相应运行数据目录。

- `node --test scripts/tests/requirements/req-detail-testcase.test.mjs`：6/6 通过；相关页面与 i18n 定向验证 26/26 通过。
- litenvi-node 模块用例：32/32 通过，包含真实断言、名称筛选、重复运行、V8 覆盖率、错误输入和 Worker 终止清理；该仓库最终 `npm test`：292/292 通过。
- ATB `npm test`：lint 通过，700 通过、55 失败，退出码 1；55 个失败均为 SC-LINT-ROLE 场景，本次六个页面场景均通过。全量未绿，不据此认定整单完成。
- 未核验本次变更函数分支覆盖率达到 100%，不宣称覆盖率达标；目标夹具的真实 V8 报告不替代运行器自身的分支覆盖证明。

资源清理修复前的一次验证进程 PID 99280 尚在等待；终止该旧进程被用户黑名单钩子拦截，未绕过。修复后的模块和全量验证均自行退出。

## 2026-11-09 第四轮：生成完成后页签不显示报告（人工反馈缺陷修复）

- 现象与根因：点击「生成覆盖率报告」完成后，测试覆盖率页签空白、不显示报告。生成提交改变
  条目提交索引（itemCommitStatusIndex 实时扫 git log）→ `refreshCommitStatus` 轮询（2s）
  签名变化即 `renderDrawer()` 整抽屉重建（生成完成 ≤2s 内恰有一次）：coverage 页签无重装载
  分支即空白；完成回写又落在已脱离 DOM 的旧容器/旧工具栏上被静默丢弃。
- 修复（TDD：TAB-06 预期 3.5/4 先跑红复现——旧工具栏被替换后新工具栏无按钮、生成中切走再
  切回按钮错误可用）：① `app.js renderDrawer` 尾部对当前 coverage 页签补自装载
  （renderCoveragePane，覆盖提交状态轮询等一切重建路径，对齐 ui-demo 专项先例）；②
  `case-ref.js` 按条目单号维护覆盖率会话（coverageSessions：inFlight／当前页签／当前工具栏
  /opts）——重装载出的新实例接管会话并从 inFlight 恢复「生成中」禁用态防重复触发，生成
  完成回写「当前」页签与工具栏（跨实例），页签不在屏时留待下次装载读取最新报告恢复；
  ③ 报告读取 fetch 加 `cache: no-store` 防中间缓存。
- 验证：本套件 6/6 通过（TAB-06 预期 3.5 以旧工具栏元素替换为重建信号断言自愈、预期 4 以
  真实夹具闸门验证生成中重装载的会话恢复与跨实例回写）；`npm run lint` 全仓 0 错 0 警。

## 2026-11-09 第五轮：覆盖率报告按源码文件归属真实规则模块（人工反馈）

- 反馈：生成的覆盖率报告中没有显示 `lint-rules/` 目录下的代码。根因：这些规则模块在
  lite 世界经 lite-cmd-eslint 迷你加载器以 `new Function` 执行内存卷文本，脚本无文件 URL，
  V8 覆盖率无法按源码文件归属（node_modules 依赖另被 Node 默认排除）。
- 方案（人工指定）：让实际参与执行的规则模块具有正确的源码文件归属，优先加载排除目录内
  的真实规则模块。落地为 sourceURL 归属——执行语义零变化；归属判定按人工复核修正为
  **lite-fs 作用域**（不绕 node:fs）：
  - `litenvi-node/lite-fs.mjs`：新增公共作用域自省 `isPassthrough(path)`（对齐 isMocked
    先例——未 mock 全量真实；mock 后仅排除目录及其子路径透传）。
  - `litenvi-node/lite-cmd-eslint.mjs`：迷你加载器按 `fs.isPassthrough(解析路径)` 判定，
    透传域模块（排除目录真实规则等）的执行文本追加 `//# sourceURL=file:///<真实路径>`
    ——V8 覆盖率按该 URL 归属源码文件；**卷作用域文件保持匿名**——归属判定与模块读取
    同一 lite-fs 作用域，不经 node:fs 探测（卷内文本即使与真实磁盘同名文件并存，执行的
    也是卷内容，不归属真实文件、不产生垃圾归属行）。执行仍走同一改写与 fs 注入面。
  - 本仓库两个 lint 套件种子（`roles-` / `plugin-integration-` 的 f_seedLintProject /
    f_seed）改写：配置的 `'./lint-rules/` import 改写为真实仓库绝对路径，规则不再复制
    卷内副本（配置载入卷内、规则以排除目录真实模块加载）。
  - 归属夹具 `requirements/fixtures/coverage-rule.fixture.mjs` + 新增 SC-CASES-TAB-07：
    夹具经 lite-cmd-eslint 以真实路径加载完整真实配置并跑合法基线（临时项目软链真实
    node_modules 解析依赖），覆盖率页签生成报告断言覆盖率树含 `lint-rules` 目录与
    `prefix-boundary.mjs` 行覆盖数据。
- 验证：本套件 7/7（新增 TAB-07）；lint 套件（IMPORT-001 / PLUGIN-001～004 / ROLE-001）
  在新种子下全绿——规则执行行为零变化，覆盖率表新增全部 9 个 lint-rules 模块真实行/分支
  /函数数据；litenvi-node 套件 294/294（「真实磁盘模块按 sourceURL 归属源码文件，卷内
    模块保持匿名」双探针断言——真实路径探针栈帧以源码路径命名、卷内探针匿名且不冒名
    真实同名文件）；`npm run lint` 全仓 0 错 0 警（fixtures 归属夹具新增
    `coverage-rule-fixture` 测试依赖角色，授权清单与 lint 集成角色同口径）。
- **行号 1:1 对齐（人工复核二轮修正）**：人工实测确认目录归属已生效（lint-rules 与
  lib/attributions.mjs 已入新覆盖率输出），但行号仍指向改写后文本——sourceURL 只命名
  文件，加载器 new Function 合成头部（2 行）+ `with(...) {` 起始行（1 行）致实测**恒定
  +3 行漂移**（import 置空等改写本身行保持）。修复：改写全程行保持不变，模块文本改为经
  with 内**直接 eval** 执行——eval 脚本行号自 1 起算、无合成头部，导出对象尾缀追加在正文
  最后一行之后；实测 8 组探针（0～3 个 import × 0～2 行注释）漂移全部归零，litenvi 双
  探针断言栈帧行号 == 源文件行号（第 4 行）；prefix-boundary 等规则的未覆盖行自此可作
  准确定位证据。全量回归：litenvi 294/294、plugin 套件 5/5、本套件 7/7、lint 门禁 0 错。
- 边界如实声明：node_modules 依赖按 Node 内置机制默认排除（测试门面 litenvi-node 另经
  coverage-exclude 显式排除，不进报表统计）；内存卷作用域文件不归属；`eslint.config.mjs`
  载入卷内为匿名脚本（可后续按真实路径引用归属，非本轮范围）。

## 2026-11-09 第六轮：覆盖率报告不统计其他项目代码（人工反馈）

- 需求与口径：人工反馈报告混入其他项目代码的覆盖率。实测（Node 22.12）：内置覆盖率默认
  把进程加载的一切真实文件计入——file: 软链指向的同级仓库 litenvi-node（测试门面）即
  「其他项目」噪音的实际来源。定口径为**排除制**（不设 include 锚定，保住第五轮「项目以
  真实路径显式引用的源码按真实路径归属计入」）：命令追加 `--test-coverage-exclude=
  **/node_modules/**`（依赖，显式化不依赖默认行为）+ `--test-coverage-exclude=<litenvi-node
  真实根>/**`（门面自身，`import.meta.resolve` 定位、realpath 归一；不可解析时不追加）。
  实验要点：相对 glob（`../**`）不生效、glob 按真实路径匹配（/var → /private/var）——
  排除项必须以 realpath 锚定。
- 改动面：`scripts/lib/case-coverage.mjs`（f_coverageExcludeArgs：两旗标 + 头注释/报告
  头部机制行同步）；TAB-06 增断言——命令形态（先依赖排除再门面排除旗标、以测试文件收尾）
  与覆盖率表区段无 litenvi-node 条目、无「..」项目外路径条目（断言收敛到覆盖率表区段，
  报告头部命令行含排除旗标字样属合理记录）。配套：litenvi-node `lite-cmd-node` 补齐
  `--test-coverage-include/--test-coverage-exclude` 解析与 `run()` 的 coverageInclude/
  ExcludeGlobs 透传（等号/空格取值、缺值明确报错；头注释与 README 同步），其套件新增
  「覆盖率范围」用例——lite 世界的 node 命令替身原本对未知选项直接报错，不补齐则页面
  套件无法走通。
- 验证：本套件 7/7（TAB-06 范围断言 + TAB-07 真实路径归属共存——lint-rules 按真实源码
  路径入表、门面与项目外路径条目不入表）；litenvi-node `npm test` 294/294（新增范围
  用例后 33 项单文件全绿）；`npm run lint` 全仓 0 错 0 警。

## 2026-11-09 第七轮：覆盖率字符偏移 1:1 映射（人工反馈缺陷修复）

- 现象与根因（人工实测 prefix-boundary.mjs：classify 定义行 12 → 覆盖率报 8、scopeOf
  80→75、originPackage 84→79）：第五轮 sourceURL 归属的改写只保「行数」（import 行清空、
  export 前缀剥除、export default 替换），V8 覆盖率按**字符偏移**归集并对磁盘文件换算行号
  ——行内字符数一变，其后所有区间整体错位。栈帧行号测试不能覆盖此面（行号不依赖字符数）。
- 修复（litenvi-node `lite-cmd-eslint` 改写全程**等长**）：import 行 / 'use strict' 行 /
  导出列表行**等长置空**（整行等长空白）；export 前缀**等长空白回填**（声明保持原起始
  偏移）；`export default` **等长替换**为 `globalThis.__d=`（恰 15 字符，按命中长度补空，
  执行前复位捕获位）；import.meta.url/dirname 注入名与原名等长（15/19）。执行文本与源文件
  每个字符位置一一对应——栈帧行号与覆盖率偏移均 1:1；头注释按「头注释即规格」同步。
- 新增真实覆盖率位置断言（litenvi 套件「真实模块覆盖率偏移 1:1」）：真实探针（顶部两行长
  import + 从不调用的函数体）在覆盖率 Worker 中经规则链执行，断言报表未覆盖行**包含源文件
  锚点行**（锚点行从探针源码实时计算，不硬编码）且全部行号在文件行数内——修复前跑红实测
  报 31（真实锚点 22：区间错位 + code 后追加段区间越界换算），修复后 16-17 22-23 精确命中
  （16-17 为未走分支，亦正确映射）。
- 验证：litenvi-node `npm test` 295/295（含第五轮栈帧行号用例——行号 1:1 不回归）；本套件
  7/7（TAB-07 真实规则归属不变）；`npm run lint` 全仓 0 错 0 警。

## 2026-11-09 第八轮：报告精简——去标题 / 机制行，运行输出仅保留覆盖率表（人工反馈）

- 需求：覆盖率报告去掉 h1 标题与覆盖机制行；运行输出仅保留最后的覆盖率表格。
- 实现（`case-coverage.mjs`）：报告正文改为元信息列表开头（`- 条目：<单号>` 替代原 h1 承载
  单号，另有生成时间 / 测试文件清单 / 完整命令 / 退出结果——不再有标题与覆盖机制行）；新增
  `f_coverageTableOf` 截取 stdout 中 `# start of coverage report` ～ `# end of coverage
  report` 区段（含标记，真实性证据）作为运行输出围栏内容——TAP 过程输出不进报告；无覆盖率
  表时（启动失败 / 超时中断）保留完整输出，不静默丢诊断信息；标准错误输出原样保留。
  TAB-06 断言随格式更新（跑红复现旧格式后转绿）：h1／覆盖机制／TAP 噪音 doesNotMatch，
  DOM 断言以覆盖率表标记与生成时间锚定；两轮表内容相同，重复生成以生成时间更新 + 页签
  重读（toContainText ts2）验证覆盖。演示页模拟报告与渲染器同步新形态。
- 验证：本套件 7/7（TAB-07 的单号断言经「条目」元信息行继续成立、覆盖率表标记保留）；
  `npm run lint` 全仓 0 错 0 警。

## 2026-11-09 第九轮：报告去掉「条目」行（人工反馈，第八轮追加）

- 需求：报告元信息中的 `- 条目：<单号>` 行去掉——条目归属由留痕提交主题（`doc: 测试覆盖率
  报告 <单号>`）承载，报告文件不再含单号。
- 实现（`case-coverage.mjs`）：`f_reportText` 移除条目行与 itemId 参数；TAB-06/TAB-07 断言
  随之更新（TAB-07 反向断言报告不含单号，先红后绿）。演示页模拟报告同步。
- 验证：本套件 7/7；`npm run lint` 全仓 0 错 0 警。

## 2026-11-10 第十轮：生成后页面跳动（人工反馈缺陷修复）

- 现象与根因：点击「生成覆盖率报告」后页面跳动——留痕提交改变提交索引，提交状态轮询（2s）
  触发 `renderDrawer()` 整抽屉重建，`.drawer-body` 滚动位置归零，视图被拽回顶部（TAB-06
  先行断言跑红实测 580 → 0）。
- 修复：① `renderDrawer` 重建前记录 `.drawer-body` 实时滚动位置并**按条目判定**恢复——同
  条目重建恢复实时值（页签切换不经 renderDrawer，实时滚动即当前页签的正确位置），换条目
  归零；同步内容页签由 renderDrawer 尾部即时恢复。② coverage 页签报告为异步渲染，先恢复会
  被短占位截断——`renderCoveragePane` 把位置传入 enhanceCoverage，报告落定后由
  `renderCoverageReport` 恢复（一次性：生成完成后的重渲染不传位置、保持当前滚动，不回拽）。
  ③ 配套防高度跳动：头部工具栏宿主限宽 62%、工具栏不换行、状态文案溢出省略——状态出现/
  变化不挤压标题换行（样式硬化，无独立断言，滚动保位为已测的用户可见行为）。
- 首版实现曾按「条目+页签」键判定——页签切换不经 renderDrawer 导致重建时键必失配、恢复
  不生效（红测复现后改为按条目判定）。TAB-06 预期 3.5 扩展：小视口（900×400）使报告必然
  溢出，滚动到底部记录位置，重建后断言恢复一致。
- 验证：本套件 7/7；`npm run lint` 全仓 0 错 0 警（首轮 lint 的 .native-eslint 临时目录
  ENOENT 为并行流夹具清理竞争，复跑干净）。
- 同族竞态（修复过程中 TAB-07 慢机实测复现）：完成回执写在完成瞬间的工具栏实例上——重建
  落在「完成 → 回执写入」窗口（enhanceCoverage 建工具栏前有取报告间隙）即丢失，新工具栏
  永久空白。回执进会话（session.lastReceipt）：完成时写当前在屏工具栏，后续重装载立即
  恢复；套件两轮连跑 7/7 稳定。

## 2026-11-10 第十一轮：生成状态并入按钮文案（人工反馈）

- 需求：按钮右侧的提示条取消，状态作为按钮文案显示；完成文案「覆盖率报告已生成并提交
  292a4c7」改为「已生成并提交292a4c7」（无前缀、无空格紧贴短哈希）。
- 实现（`case-ref.js`）：`.cr-coverage-status` span 移除——`.cr-coverage` 按钮自身承载状态：
  空闲「生成覆盖率报告」→ 生成中「生成中…」（禁用）→ 完成「已生成并提交<短哈希>」（无差异
  「已生成（内容无差异，未重复提交）」；失败「生成失败：…」/「已生成；提交失败：…」）；
  回执仍经会话 lastReceipt 跨重装载保留（新实例直接以回执为按钮文案）。防跳动配套：按钮
  固定 `min-width: 176px` 居中——文案变化不改变标题行布局（宽度恒定，标题不被挤压换行）。
  i18n 词典同步（新增「生成中…」「已生成并提交◇」等，移除旧状态词条）。
- 验证：TAB-06/07 断言先改跑红（span 仍在、按钮文案不变）后转绿——含 span count 0、
  生成中文案、回执精确文案 `已生成并提交${hash.slice(0,7)}`（无空格）、重建后回执恢复；
  套件 7/7、i18n 三套件 13/13、`npm run lint` 全仓 0 错 0 警。

## 2026-11-10 第十二轮：报告仅保留运行输出与错误输出（人工反馈）

- 需求：覆盖率报告只保留「运行输出」与「标准错误输出」两节——元信息列表（生成时间 / 测试
  文件清单 / 命令 / 退出结果）整体去掉。
- 实现（`case-coverage.mjs`）：`f_reportText` 只输出两节（签名简化为 `{ run }`）；两节内容
  确定（不含时间等变量）——重复生成内容与上轮完全相同，由留痕通道按既有「无差异跳过」口径
  不产生空提交（TAB-06 预期 4 相应改写：第二次生成断言按钮显示「已生成（内容无差异，未重复
  提交）」、留痕提交数不增加、文件内容一致）。TAB-06 另加反向断言：报告不含生成时间／测试
  文件／命令／退出结果任一元信息行。演示页模拟报告与渲染器同步（两节循环渲染）。
- 边界如实声明：报告不再记录退出码与命令——运行结果由覆盖率表与输出本身呈现；无覆盖率表
  时（启动失败 / 超时中断）运行输出仍回退为完整输出，不静默丢诊断信息。
- 验证：TAB-06 先改跑红（元信息仍在）后转绿；套件 7/7；`npm run lint` 全仓 0 错 0 警。

## 2026-11-10 第十三轮：未覆盖行限定本单变更代码（人工反馈）

- 需求：覆盖率表「未覆盖行」范围调整为本需求/Bug 变更的代码（不再整文件），变更代码从该
  条目关联的 git 提交记录获取。
- 实现（`case-coverage.mjs`）：① `f_commitScope`——`git log --format=%H%x00%s` 按提交主题
  含条目单号取关联提交（≤50），逐提交 `diff-tree --root --no-commit-id --name-only -r` 取
  变更文件、`show <hash>:<path>` / `show <parent>:<path>` 读父子 blob；② `f_addedLineRanges`
  ——行级 LCS（公共前后缀裁剪 + 中段 Int32 DP，4M 格上限超限保守取整个中段；父无文件 =
  整文件新增）求新增行，按文件聚合（绝对路径键）；③ `f_scopeUncovered`——覆盖率表缩进树
  还原文件路径（'..' 段照常爬升 resolve 绝对路径匹配），未覆盖列与变更行求交，范围外不
  显示，列宽保持对齐；百分比列保持整文件口径（只收敛未覆盖行）。非 git 仓库 / 无关联提交
  → 未覆盖行整列留空（无本单变更即无可展示范围）。
- 配套（litenvi-node `lite-cmd-git`）：`add` / `commit --only` 对**排除目录（passthrough）
  内真实文件**支持显式 pathspec 直读入库——内存卷工作树枚举看不到排除子树（readdir 不合并
  真实磁盘），ATB 真实源码目录恰为排除目录，范围锚定提交原本「nothing to commit」无法
  入库；对齐真实 git「存在即可提交」口径（add 直读后豁免同轮删除扫描；commit --only 同
  口径），其套件新增 passthrough 用例（add / commit / commit --only / 子目录）。
- 验证：TAB-06 范围断言先改跑红（基线提交失败暴露沙盒缺口）→ litenvi 修复后 TAB-06 转绿：
  条目提交新增的 scopeProbe 未覆盖行保留、基线提交纳入的 neverBase 未覆盖行被过滤（两函数
  均必然未覆盖）；套件 7/7、litenvi `npm test` 299/299（git 44/44）；本单改动文件 lint 0 错
  0 警（全仓 lint 此刻有 1 个并行流文件的既有报错：req-ui-demo-embed-routes.test.mjs 缺
  「输入：」注释，非本单改动，未代改）。
## 2026-11-17 页面用例改为消费外部命令输出

按用户确认的测试边界，页面用例通过 `t_onRun` 提供原始 Node 命令输出，真实执行 ATB 的结果解析、报告生成、Git 留痕和页面渲染。七条页面用例全部保留，TAB-07 的证据调整为保存并展示输入覆盖率表中的模块路径与指标，不再宣称执行 ESLint 或测得规则覆盖率。源码示例、报告和项目 Git 数据均在内存卷，已移除真实源码临时目录、依赖软链接与 ESLint 原生模块例外。

最终验证：ATB `npm test` 691/691 通过，litenvi-node `npm test` 267/267 通过；两者均包含 lint，另行运行的 atb-eslint-plugin lint 也通过。Node 实际执行和原生覆盖率能力仍由 litenvi-node 原有命令测试验证。

上方旧记录保留为历史执行证据，不表示当前页面用例仍执行真实测试 Worker。
