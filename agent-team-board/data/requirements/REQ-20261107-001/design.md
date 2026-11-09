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
- 项目解析：复用 testing-routes「注册表校验 + realpath 归一」口径但**独立实现**
  （不改动 REQ-20261007-001 既有函数，其套件内 SHA 自证不受影响）。
- `server.mjs` 仅加一行 `if (await handleCaseApiRoutes(req, res, u, pathname)) return;`
  （与 REQ-20261007-001 接线测试路由的先例一致；wiring 行由页面用例真实执行覆盖，不再单测插桩）。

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
- **为什么不并行 / 不做服务端批量端点**：逐卡串行让每张卡的结果、失败详情与单跑完全同源
  （复用 case-run 的全部判定与输出），无需新增批量协议与多用例 TAP 归因解析；代价是用例多时
  总时长较长，进度逐卡可见。后续若有性能诉求，可在服务端做按文件分组的一次性运行端点（属
  新增范围，不在本单）。
- **style.css**：新增 `.cr-toolbar`／`.cr-nav-*`／`.coderef.cr-flash` 样式（跟随既有主题变量）。

### eslint 角色接线（R4 测试依赖来源）

- 测试用例页签业务仅保留页面套件 `scripts/tests/requirements/req-detail-testcase.test.mjs`
  （自 cases/case-tab.test.mjs 改名搬移）：经 lite-board 装配的真实看板服务与页面驱动公共
  合同（页面交互），不 import 生产 lib，归入 eslint.config.mjs `page-test` 角色（必需装配
  入口 lite-board.mjs）；node --test 经 lite-cmd 用户命令替身按模式回放真实 TAP 形态。
  服务端 HTTP 合同套件（cases/case-source.test.mjs）2026-11-09 删除，服务端解析矩阵与
  守卫自此无自动化回归（详见 test-cases.md 口径调整记录）。原「库接口契约」直驱角色登记与
  istanbul 套件内插桩自证口径均已退役（istanbul-lib-instrument 依赖已移除，覆盖率统一走
  `npm run test:coverage` 内置报告）。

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
