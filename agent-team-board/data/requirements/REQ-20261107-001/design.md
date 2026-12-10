# 设计 — REQ-20261107-001 条目详情测试用例页签支持 Markdown、方法源码引用与 JS 单用例运行

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

条目详情已有固定结构化页签 `cases`（测试用例，REQ-20261007-001 引入页签骨架与 /api/testing/evidence
读取层），但 View 层渲染未落地：页签激活后 `drawerDocument('cases')` 因 `cases` 不在条目 docs 清单
而恒回落「尚未创建」占位。本单把该页签落到 test-cases.md 的 Markdown 渲染 + code-ref 引用块解析 +
JS 单用例运行。相关格式定义承接 REQ-20261031-001（code-ref-<language> 方法引用与具名测试用例）。

## 方案

### 数据流与职责分层

- **文档来源**：页签内容仍来自条目目录 `test-cases.md`（既有 `/api/item/<id>/doc/test-cases.md`
  读取通道不变）。前端把结构化页签名 `cases` 映射到 backing 文档 `test-cases.md`：
  - `actions/items.mjs`：新增 `backingDocOf(tab)`（cases → test-cases.md，其余原样）；`loadDoc`
    按映射后的文档名请求，`drawer.doc` / docCache 仍按页签名键控；`refreshDrawer` 的 docs 存在性
    判断同样按映射后的文档名。
  - `actions/app.mjs drawerDocument`：结构化页签（cases）恒返回 `loading`（每次激活重新读取渲染，
    满足「重新加载页签时重新读取当前源码」）；docs 存在性按映射判断；页签缺失 test-cases.md 时
    absent，View 显示「暂无测试用例文档」空态。
  - `app.js renderItemDoc(content, 'cases')`：渲染前剥除文档自带的第一个一级标题
    （`stripCasesDocTitle`：页签上方已有页签名与条目标题，保留会重复；仅剥正文最前的 H1），
    渲染 Markdown 后调用 `ATBCaseRef.enhance(view)`，
    且**不写 docCache**（cases 页签不走缓存，激活即重新解析源码）。

### 服务端（两个新模块 + 一个路由模块，均为新增文件）

**1. `scripts/lib/case-source.mjs` — 方法源码解析（不执行、不导入目标模块）**

- 入口 `resolveCaseRef({ root, path, method, lang })`：
  - lang 白名单 js/java/swift；path 必须是非空字符串，`path.resolve` 后必须落在项目根
    `root` 内（越界/绝对路径/`..` 段一律拒绝），文件存在且 ≤2MB；扩展名与语言匹配
    （js: .js/.mjs/.cjs；java: .java；swift: .swift）。
  - **JS 用 espree 解析 AST**（ecmaVersion latest，comments+ranges），候选收集：函数声明、
    类方法/存取器/构造器（MethodDefinition）、对象字面量方法与函数值属性（Property）、
    绑定函数的变量声明（VariableDeclarator → Function/Arrow）、`test()/it()` 具名回调注册
    （CallExpression 首参字符串字面量 + 具名函数表达式）。全部候选取交集后必须**唯一**，
    0 个报「未找到」、多个报「不唯一」，不任取第一处。
  - **Java/Swift 用注释/字符串感知的结构扫描 + 花括号深度**定位方法/func 声明（无成熟 npm
    解析器可用；扫描器跳过行/块注释与字符串字面量，按声明形态 + 括号深度配对取方法体），
    同样强制唯一。
  - 紧邻方法级注释：取结束行恰为目标声明起始行前一行的最后一条注释（JS 用 AST comments，
    Java/Swift 用扫描器记录的注释区间）；`code` = 注释（若有）+ 方法原文切片。
  - JS 的 test()/it() 注册额外返回 `caseName`（首参字符串字面量原文）与 `runnable=true`；
    首参非静态字符串不给运行能力（不能拿方法标识符冒充用例名）。
- JS 选择 espree 的理由（开源选型 REQ-20260909-015）：AST 级定位可正确区分声明与调用、注释与
  字符串内的伪声明；自研词法扫描器需覆盖模板字符串/正则字面量/转义等上百分支，引入成本高于
  复用。espree 10.4.0（MIT，eslint 同源解析器）以 dependencies 引入（服务端运行时依赖），
  精确版本 pin，licenses.md 登记。Java/Swift 无白名单内的 npm 解析器（GPL 类/未经确认），
  结构扫描自研。

**2. `scripts/lib/case-run.mjs` — JS 单用例运行（真实 Node 测试命令 + TAP 判定）**

- 入口 `runCase({ root, path, method })`：先用 case-source **现场重新解析**（点击前目标已变化
  时按本次读取结果报错，不误跑旧目标）；非 runnable（无法对应 Node 用例）报错不执行。
- 命令：`node --test --test-name-pattern <精确匹配表达式> <测试文件绝对路径>`，argv 数组直传
  （不经 shell），`cwd = 项目根`，lite-child_process 门面（lite 世界可模拟、真实世界真执行）；
  模式 `^<escapeRegExp(caseName)>$`；120s 超时强杀并记 timedOut。
- **通过判定（不能仅凭退出码 0）**：`exitCode === 0` 且 stdout 顶层（非缩进）TAP 行存在
  `ok N - <name>`，name 经 TAP 反转义（`\\`→`\`、`\#`→`#`）后与 caseName 精确相等，且该行
  无 `# SKIP` / `# TODO` 指令。未匹配用例时 node 只输出文件级 `ok 1 - <文件名>`（已实测
  Node 22.12），不会误判；skip/todo/模块加载失败同样不满足。
- 返回：`{ passed, exitCode, caseName, command, pattern, stdout, stderr, durationMs, timedOut }`。

**3. `scripts/lib/case-routes.mjs` — 路由（server.mjs 一行分派，先于 handleApi）**

- `GET /api/testing/case-source?project=&path=&method=&lang=` → resolveCaseRef 结果。
- `POST /api/testing/case-run`（JSON body {path, method}）→ runCase 结果。
- `POST /api/testing/case-coverage`（JSON body {item, paths}）→ runCoverage 结果（见 4）；
  条目目录经 `dataDirFrom(root)` + `resolveItemDir` 解析（非法编号 / 不存在 400）。
- 项目解析：复用 testing-routes「注册表校验 + realpath 归一」口径但**独立实现**
  （不改动 REQ-20261007-001 既有函数，其套件内 SHA 自证不受影响）。
- `server.mjs` 仅加一行 `if (await handleCaseApiRoutes(req, res, u, pathname)) return;`
  （与 REQ-20261007-001 接线测试路由的先例一致；wiring 行由页面用例真实执行覆盖，不再单测插桩）。

**4. `scripts/lib/case-coverage.mjs` — 内置覆盖率报告生成 + 留痕提交（本轮合入）**

- 入口 `runCoverage({ root, itemDir, itemId })`：运行范围由**服务端**从条目 `test-cases.md` 的
  code-ref-js 围栏引用解析（`coverageFilesFromCasesDoc`：JSON path 字段、保序去重；缺文档 /
  无引用报错 400），再逐一经 resolve 校验落在项目根内、≤50 个文件——前端只传条目单号，
  不在页签间传路径（生成入口在测试覆盖率页签，与用例页签卡片无耦合）。
- 命令 `node --test --experimental-test-coverage --test-coverage-exclude=… <绝对路径…>`、cwd=项目根、
  经 lite-child_process（异步 spawn，不阻塞服务事件循环——整文件运行可达分钟级，不用
  spawnSync）、600s 超时强杀、剔除 NODE_TEST_CONTEXT（与 case-run 同因）。**不用
  --test-name-pattern**：与 `npm run test:coverage` 同口径按文件整体运行（文件内全部用例
  参与，覆盖率才有意义）。**统计范围（第六轮，人工反馈：报告不得混入其他项目代码）**：
  排除制而非 include 锚定——`--test-coverage-exclude=**/node_modules/**`（依赖）+
  `--test-coverage-exclude=<litenvi-node 真实根>/**`（测试门面自身：`import.meta.resolve`
  定位，file: 软链 realpath 落在 node_modules 外，正是报告「..」爬升噪音与门面模块条目的
  实际来源；门面不可解析时不追加）；不设 include——项目以真实路径显式引用执行的源码
  （如 lint-rules 规则）按真实路径归属计入（Node 原生模块归属，TAB-07 验证），
  不因位于项目根外被排除。TAB-06 断言命令形态与覆盖率表无门面／「..」条目。
- **未覆盖行范围限定本单变更代码（第十三轮，人工反馈）**：覆盖率表「未覆盖行」列不再展示
  整文件口径——`f_commitScope` 取**条目关联提交**（git log 提交主题含条目单号，≤50 个；
  merge 无路径输出自然跳过），逐提交 `diff-tree --root` 取变更文件、`show <rev>:<path>` 读
  父子 blob，行级 LCS（公共前后缀裁剪 + 中段 DP，4M 格上限、超限保守取整个中段）求**新增
  行**并按文件聚合（绝对路径键——覆盖率表 '..' 爬升段还原路径后 resolve 匹配）；`f_scope
  Uncovered` 还原覆盖率树文件行，把未覆盖行与变更行求交——范围外未覆盖行不显示，百分比列
  保持整文件口径。非 git 仓库 / 无关联提交 → 变更表为空 → 未覆盖行整体清空（无本单变更即
  无可展示范围）。配套：litenvi-node `lite-cmd-git` add／commit --only 对**排除目录
  （passthrough）内真实文件**支持显式 pathspec 直读入库（内存卷 readdir 不合并真实磁盘，
  枚举看不到排除子树——ATB 真实源码目录恰为排除目录，范围锚定提交需将其入库；对齐真实
  git「存在即可提交」口径），其套件新增 passthrough 用例。TAB-06 断言：条目提交新增的
  scopeProbe 行保留、基线提交纳入的 neverBase 行被过滤（两函数都必然未覆盖，先红后绿）。
- 报告 = **Markdown，仅两节**（第十二轮，人工反馈：元信息列表整体去掉——生成时间/文件清单/
  命令/退出结果不进报告，条目归属由留痕提交主题承载，运行结果由输出本身呈现）：「运行输出」
  **仅保留末尾的原生覆盖率表**（`# start/end of coverage report` 区段含标记——TAP 过程输出
  不进报告；无覆盖率表时保留完整输出不静默丢诊断信息）+「标准错误输出」原样；4 反引号
  ```` ````text ``` 围栏，写入条目目录 `coverage-report.md`（多次生成整文件覆盖；两节内容
  确定，重复生成内容相同由留痕通道按无差异跳过；页签按 Markdown 预览渲染，复用文档页签
  渲染管线）。**命令失败不拦截产出**：覆盖率表在输出中。
- **留痕提交**：`git-flow.commitCoverageReport({ projectRoot, itemId, itemDir, fileName })`——
  镜像创建／删除留痕通道（REQ-20260927-001 / REQ-20260923-004 同构）：repoTop 归一 → 仅报告
  文件 pathspec 走 `commitPaths`（`commit --only`，不卷入工作区其他脏改动）→ 主题
  `doc: 测试覆盖率报告 <单号>` 过 validateCommitSubject → 只 commit 不 push；无差异跳过
  （不空提交）；永不抛错（失败 reason 携带人工补提交指引，报告文件不回滚）；不写 commits
  账本（git 历史可检索，不属于 done 判定依据）。
- **报告读取**：`coverage-report.md` 天然匹配 `core.readDoc` 的 .md 白名单（页签展示走既有
  `/api/item/<id>/doc/<name>` 只读端点，无新增读取面与例外）。
- **源码文件归属**：配置和规则留在真实排除目录，经 Node 原生 await import 加载。移除迷你加载器的语法改写、eval/new Function 和 sourceURL 补丁，V8 的文件 URL、字符偏移及未覆盖范围直接来自原始源码。ATB 配置工厂按内存项目根创建同一套规则配置，受检文件与运行数据仍在 lite-fs 内存卷。自研规则显式使用 lite-fs，原生 node:fs 不被自动替换。
  SC-CASES-TAB-07 通过真实异步 ESLint 命令验证 lint-rules 及 attributions 进入页面报告；litenvi 用例直接断言未调用函数体的源码行出现在 V8 未覆盖区间，另以 raw coverage 核对函数声明的字符偏移。node_modules 和测试门面自身按既有排除清单处理；内存文本不伪装成真实模块源码。

### 前端

- **新 `scripts/web/case-ref.js`**（`globalThis.ATBCaseRef`，模式对齐 md-rich.js：渲染后 DOM
  增强、Node 下也可导入供直测纯函数）：
  - 扫描容器内 `pre > code[class*=language-code-ref-]`，取围栏内 JSON（path/method 必填非空）；
    JSON 无效/字段缺失/语言不支持 → 就地替换为块级错误卡。
  - 逐块请求 case-source；成功 → 引用卡片（头部：路径 · 方法 · 语言标；主体：注释 + 方法源码，
    以 `language-js/java/swift` 挂 hljs 高亮）；失败 → 块级错误卡（其他块与整页不受影响）。
  - runnable 的 JS 块头部右上角「运行」按钮：点击 → 禁用 +「运行中…」→ case-run；通过显示
    绿色 ✓（可再次运行）；失败/超时/未执行显示「错误详情」tips 按钮。再次运行先清除上次结果；
    结果状态挂在各自卡片元素上，互不串联。
  - tips 弹层（单例）：文件、方法、实际用例名、运行命令、退出结果、断言失败说明（not ok 行的
    error 字段）、错误堆栈、标准输出/错误输出，可滚动，可关闭重开，重跑后展示最新详情。
  - 全部界面文案插入时经 `ATBI18N.t()` 现算（同 md-rich 先例），词典同步中英文。
- **style.css**：新增 `.coderef` 卡片样式（跟随既有主题变量深浅色自适应）。
- **index.html**：app.js 前挂载 case-ref.js。

### 前端扩展：运行全部与失败导航（本轮合入，后端零改动）

- **工具栏**：enhance 跟踪全部引用块 case-source 落定（含失败块——失败块同样计数落定，不悬空），
  存在 ≥1 张可运行 JS 卡时把 `.cr-toolbar`（运行全部按钮 + 进度/结果文案 + 失败导航区）挂进
  **条目详情头部需求标题行右侧的宿主**（`.cr-toolbar-host`：app.js `renderDrawer` 在标题行渲染、
  标题居左 / 宿主 `margin-left:auto` 靠右，空宿主 `:empty` 不占位；`activateDrawerTab` 每次页签
  激活先清空宿主，cases 渲染落定后由增强层回填——切走即消失、切回随重渲染恢复；无可运行卡或
  宿主缺失不显示，不影响卡片与单跑）。工具栏由增强层自建，`renderItemDoc('cases')` 每次激活
  重新渲染即重建，不写 docCache 的既有口径不变。
- **运行全部**：按文档顺序**串行逐卡**复用同一 `POST /api/testing/case-run`——判定语义与单跑
  完全一致（同一接口、同一 TAP 校验），Java／Swift 卡不参与。开始先重置各卡旧结果与失败标记
  （`data-last-run`/`data-runall-result`），批量期间「运行全部」与各卡单跑按钮全部禁用防并发
  交错，当前卡显示「运行中…」，进度文案逐卡推进（`运行全部进行中：i/N`）。页签重渲染（工具栏
  被摘除）即静默中止剩余循环。每卡结果与单跑同态渲染（绿勾 / tips + data-last-run），并写
  `data-runall-result="passed|failed"` 供失败导航取集。
- **失败导航**：批量完成后存在失败时显示 ↑／↓ 与计数（`失败 N`）；点击按**当前失败集实时求值**
  （`[data-runall-result="failed"]`，含 isConnected 过滤——单跑复跑后结果变化，导航随之自愈），
  wrap-around 循环跳转，`scrollIntoView({block:'center'})` 滚动定位并加 `cr-flash` 短暂高亮
  （旧高亮同步清除，单击定时器自我回收）；导航计数 `失败 N · i/N`。全部通过时导航隐藏、显示
  `全部通过（N 个用例）`。单跑复跑某卡同样更新其 `data-runall-result`，与导航共享同一事实源。
- **生成覆盖率报告按钮**：归**测试覆盖率页签**（`enhanceCoverage(view, opts)`，
  `app.js renderCoveragePane` 装载并注入 `renderMarkdown`（renderMd + md-rich，与其他文档
  页签同一渲染管线；增强层未注入时降级纯文本 pre）；`app.mjs drawerDocument` 对 coverage
  以 test-cases.md 存在性判页签可用、恒 loading 不走缓存）。页签自读自渲染：经
  `/api/item/<id>/doc/coverage-report.md`（`cache: no-store`）取报告并按 Markdown 预览（未
  生成时空态指引 + 按钮提示）；头部宿主挂独立工具栏（`btn accent cr-coverage`），点击
  POST case-coverage（只传条目单号，范围服务端解析），完成后重读最新报告重渲染；状态并入
  按钮文案（见下条）。
- **状态并入按钮文案（第十一轮，人工反馈）**：侧边提示条取消——`.cr-coverage` 按钮自身承载
  状态：空闲「生成覆盖率报告」→ 生成中「生成中…」（禁用）→ 完成回执「已生成并提交<短哈希>」
  （无空格紧贴哈希；无差异「已生成（内容无差异，未重复提交）」；失败「生成失败：…」/
  「已生成；提交失败：…」，超长省略截断）。按钮固定 `min-width: 176px` 居中——文案变化不
  改变标题行布局（按钮宽度恒定，标题不被挤压换行，不跳动）；回执经会话 `lastReceipt` 跨
  重装载保留（重装载新实例直接以回执为按钮文案）。
- **重建自愈与会话化（人工反馈缺陷修复：生成完成后页签不显示报告）**：生成提交会改变条目
  提交索引——`refreshCommitStatus` 轮询（2s）签名变化即 `renderDrawer()` 整抽屉重建（生成
  完成 ≤2s 内恰有一次），coverage 页签无重装载分支即空白，完成回写又落在已脱离 DOM 的旧
  容器上被丢弃。两层修复：① `renderDrawer` 尾部对当前 coverage 页签补自装载（对齐 ui-demo
  在 refreshDrawer 的专项先例，覆盖提交状态轮询等一切重建路径）；② case-ref 按条目单号维
  护**覆盖率会话**（`coverageSessions`：inFlight / 当前页签 / 当前工具栏 / opts）——重装载
  出的新实例接管会话并从 inFlight 恢复「生成中」禁用态（防重复触发），生成完成回写**当前**
  页签与工具栏（跨实例），页签不在屏时留待下次装载读取最新报告恢复。TAB-06 预期 3.5（旧
  工具栏被替换为重建信号→自动重新装载、报告不丢）与预期 4（生成中切走再切回→新工具栏恢复
  生成中态，放行后回执与最新报告落当前页签）覆盖。
- **重建保位（人工反馈缺陷修复：点击生成后页面跳动）**：整抽屉重建会把 `.drawer-body`
  滚动位置归零，视图被拽回顶部。`renderDrawer` 重建前记录实时滚动位置并**按条目判定**恢复
  （同条目重建恢复实时值——页签切换不经 renderDrawer，实时滚动即当前页签的正确位置；换
  条目归零）；coverage 页签报告为异步渲染，`renderCoveragePane` 把位置传入 enhanceCoverage，
  报告落定后由 `renderCoverageReport` 恢复（先恢复会被短占位截断；生成完成后的重渲染不传
  位置、保持当前滚动）。同步内容页签由 renderDrawer 尾部即时恢复。配套防高度跳动：头部
  工具栏宿主限宽 62%、工具栏不换行、状态文案溢出省略——状态出现/变化不挤压标题换行。
  TAB-06 预期 3.5 断言（小视口 900×400 使报告必溢出，滚动到底后重建，位置恢复一致）覆盖。
  同族竞态一并修复：完成回执原写在完成瞬间的工具栏实例上——重建落在「完成 → 回执写入」
  窗口（enhanceCoverage 建工具栏前有取报告间隙）即丢失，新工具栏永久空白（TAB-07 慢机
  实测复现）。回执改为**进会话**（`session.lastReceipt`）：完成时写当前在屏工具栏，任何
  后续重装载立即恢复回执文案；TAB-07 两轮连跑稳定覆盖。
- **为什么不并行 / 不做服务端批量端点**：逐卡串行让每张卡的结果、失败详情与单跑完全同源
  （复用 case-run 的全部判定与输出），无需新增批量协议与多用例 TAP 归因解析；代价是用例多时
  总时长较长，进度逐卡可见。后续若有性能诉求，可在服务端做按文件分组的一次性运行端点（属
  新增范围，不在本单）。
- **style.css**：新增 `.cr-toolbar`／`.cr-nav-*`／`.coderef.cr-flash` 样式（跟随既有主题变量）。

### 测试入口与环境接线

页面套件位于 `scripts/tests/ui/requirements/req-detail-testcase.test.mjs`，通过 lite-board 启动真实 ATB 服务并打开页面，不直接调用内部业务函数。源码示例与项目数据均放入内存卷。外部 `node --test` 命令由 `t_onRun` 提供原始 TAP、标准错误、退出码和覆盖率表，ATB 真实完成解析、报告生成、变更行过滤、Git 留痕与页面展示。

运行中状态通过显式 Promise 闸门观察，不依赖固定时长或真实 Worker。文件不再使用原生 fs，也不登记 ESLint 原生模块例外。源码解析矩阵与运行判定的完整边界仍未建立独立合同套件，不把这七条页面用例说成完整边界覆盖。

## 风险与边界

- **不执行目标模块**：JS 源码仅 espree 静态解析；case-run 执行的是 Node 官方测试命令对真实
  测试文件的标准运行（--test-name-pattern 保证其他用例方法体不作为当前选择执行），不替换
  方法体、不改源码。
- **只读**：两个 API 均只读项目内文件与运行测试，不写任何状态；运行结果不改变条目状态。
- **越界防护**：path 解析后强制落在项目根内（realpath 归一 + 前缀校验），与 demo 路由同口径。
- **Node 版本差异**：TAP 判定基于 Node 22.12 实测形态（文件级包装行、SKIP/TODO 指令、名称
  `\`/`#` 转义）；判定逻辑以「存在与用例名精确相等的顶层 ok 行」为准，不依赖汇总计数行。
- **结构扫描限制**：Swift 字符串插值内含引号的极端写法、Java 注解泛型嵌套等 exotic 形态可能
  影响定位精度；按「唯一才展示、歧义即报错」的失败安全口径处理，不误取。
- **基线说明**：当前分支 npm test 全量含 REQ-20261031-001 既有 99 条占位红灯（该单 submitted，
  属其在办 TDD 红阶段，不在本单范围且不得改动其未提交改动）；本单新增及修改函数分支覆盖率
  以本单套件内自证达标，全量基线现状在 test-report 如实记录。

## 页面测试与外部命令的职责边界（2026-11-17 更新）

用户确认页面用例关注 ATB 如何处理命令结果，不负责证明 Node 测试运行器本体正确。页面通过真实按钮触发真实服务端逻辑，在 lite-child_process 的命令分派边界设置 `mgr.command('node').t_onRun`。钩子只提供原始命令结果，不返回 ATB 的最终业务响应，不绕过 ATB 的命令构造、TAP 判定、覆盖率表提取与变更行求交。

引用示例从 `scripts/tests/lib/fixtures/` 读取并播种到内存卷，供生产源码解析器定位与展示；不再导入执行这些示例，因此无需真实临时目录、依赖软链接或 BroadcastChannel。覆盖率命令原始表同时含基线行与本单变更行，生产代码真实过滤后再生成报告；报告保存、重复生成跳过空提交与抽屉重建恢复仍通过页面和数据观测验证。

litenvi-node 的异步分派在故障处理后执行命令钩子。钩子可直接返回原始结果，也可返回 Promise 控制完成时机；返回 undefined 回落内置。调用 runBuiltin 时同步实现返回对象，异步实现返回聚合输出的 Promise，且同次只执行一次。同步调用不接受 Promise，取消或卸载后丢弃迟到输出。无钩子时仍走原有完整命令实现与流式输出。

Node 的实际测试执行、名称筛选、原生覆盖率、Worker 回收等能力继续由 litenvi-node 独立验证。本页面用例只声明对命令输出的处理结果，不把模拟表中的百分比宣称为实测覆盖率。
