# 技术栈接入指南：如何让 ATB 支持一门新语言（TS / Java / Swift）

本文回答一个问题：想让 ATB 管理一门新语言的项目（TypeScript、Java、Go、Swift……），要动哪些地方。先说结论：

- **多数语言一行 ATB 源码都不用改**——只要项目自己能跑测试，走 V1 模式即可（第①层）。
- **想让看板能真实执行该语言的测试**（确认复验、合回验证），要给该语言接入栈目录（第一节）与运行装配（第②层）。
- **想走完整的 V2 测试闭环**（红灯核验、用例登记、规格映射、合回验证、全量验证），需要完整接入清单，而且前提是这门语言有 litenvi 实现——目前只有 Node（litenvi-node）和 Swift（litenvi-swift）（第③层）。

本文随技术栈接入条目复核更新（逐项核对记录与来源单号见仓库侧条目文档，不随本指南分发）：**每接入一门语言，须同步更新第一节（栈目录接入）、第二节（三层接入）、第九节历史参考的现状描述与第八节发布差异表**。文中引用的文件名、函数名与行为描述以撰写时的 dev 源码为准；发现文档与源码不一致时按源码现状写，差异属于源码问题的另登记 Bug，不在文档条目里顺手改源码。

几个术语（后文反复用到）：

- **V1 / V2**：ATB 的两种开发验证模式。V1 不引入 litenvi：分析只补文档、开发先写用例跑红再实现、验证按项目原有命令（原来要求全量就全量）。V2 引入 litenvi 测试驱动：分析登记红灯用例并核验、开发按确认用例跑绿、上报核对用例登记与规格映射。
- **litenvi**：测试驱动依赖库，提供可替换的文件系统、进程等门面（lite-fs、lite-child_process 等），让测试不碰真实环境。Node 版是 litenvi-node，Swift 版是 litenvi-swift；其他语言暂无实现。
- **code-ref-\<lang\> 围栏**：条目 `test-cases.md` 里登记用例的引用块，围栏内一行 JSON 写明测试文件 `path` 与方法名 `method`。ATB 靠它回答「这条规格由哪个用例验证」「这次合回要跑哪些用例」。
- **栈目录与语言路由**：`scripts/lib/stack-support/` 是 ATB 的技术栈目录，`lang-router.mjs` 是唯一的语言路由——各语言栈契约文件在语言目录下静态导入、按语言 switch 固化分发；新增一门语言或一个栈文件类型，都从「往栈目录加文件 + 路由登记」开始（见第一节）。

## 一、栈目录静态路由：新增一门语言或一个栈文件类型要新增哪些文件

先讲结论：**新增一门语言或一个栈文件类型，主路径就是往栈目录加文件、在路由登记，并在 `arch/` 清单里登记**，不再有「十几个模块各改一处」的散装清单（旧清单降级为第九节历史参考）。

栈目录 `scripts/lib/stack-support/` 的现状：根上一个静态路由器 `lang-router.mjs`，下面 `js/`、`ts/`、`swift/` 三个语言目录；每个语言目录按栈文件类型放契约文件——`package-info.mjs`（包配置读取）、`code-parser.mjs`（用例源码定位）、`lintest-info.mjs`（用例运行装配与结果解析）、`release-info.mjs`（统一打包命令与上架目标，目前 js / ts 提供，Swift 目录不提供）。路由**静态导入**各语言目录现存的全部契约文件，在 `i_stackOf` 按语言 switch 固化分发：栈对象按文件类型分组，方法名保持裸名。公共接口的唯一事实源是仓库根 `arch/` 目录下的清单 `arch/stack-public-api.json`：门面导出函数、每种语言每个分组的全部方法名（栈对象上的裸名）与必选标记、每个分组的必选语言都逐项登记在清单里；清单与代码的一致性由 lint 在开发期检查（本地规则 `atb-local/stack-api-manifest-consistency`，经 `npm run lint` 运行，多一项、少一项、名字对不上都报错并点名差异项）。

**对外方法的命名约定**：栈对象上的对外方法用裸名（`testOne`、`getName` 这样，`i_` 前缀只出现在契约文件的模块导出上，路由在装配处摘掉），且同一能力在不同语言下同名——调用方按能力名取用，不因语言换方法名。

### 每个栈契约文件必须提供什么

- **模块导出统一 i_ 前缀**：包内协作导出（如 `i_testOne`、`i_getName`）；文件私有实现一律 f_ 前缀、不导出。
- **接口版本号常量 `version`**：当前必须是 `1`，由 lint 在开发期检查（读装配字面量与契约文件的版本常量）。
- **契约方法**：供使用方经栈对象调用的方法；路由装配后方法名保持裸名，`i_` 前缀只出现在契约文件的模块导出上（路由在装配处把前缀摘掉，栈对象上看到的是 `testOne`、`getName` 这样的裸名）。

### 新增三步

1. **加栈目录文件**：在该语言目录下放契约文件（文件名就是栈文件类型名，如 `lintest-info.mjs`），按上面的三条要求写。
2. **路由登记**：在 `scripts/lib/stack-support/lang-router.mjs` 为该语言或文件类型加一行静态导入，并在 `i_stackOf` 的 switch 加一个 case——栈对象按文件类型分组装配，方法名保持裸名。新语言还要同步 `lang-router.mjs` 的 `f_ROUTE_LANGUAGES`（code-ref 围栏正则与前端白名单从这里取语言清单）；识别口径也要跟上：新语言的清单标记（如 `go.mod`）加进 `lang-router.mjs` 的 `i_getLanguages`，项目根出现该标记才会被识别成这门语言。
3. **在 `arch/` 清单里登记**：`arch/stack-public-api.json` 补上这次的接口变化——新语言在相关分组的 `methods` 下加该语言的「方法名 → 布尔」登记（true 为必选、false 为可选）并更新各分组 `requiredIn`；新栈文件类型在 `groups` 加一个分组（方法名用裸名、逐语言登记，标明必选方法与 `requiredIn`）；门面新导出的函数加进顶层 `exports`。清单与代码不一致时 `npm run lint` 直接报错并指出差异项，改完任一侧都要把两侧对齐。

红线：不得出现运行时目录扫描、动态 require / import() 或语言登记表——路由是写死的 switch，这正是 lint 能在开发期静态核对全部契约的前提。

### 现存四类栈文件类型与必选方法

必选信息以 `arch/stack-public-api.json` 清单为准（下表是现状速览；改接口先改清单，lint 会核对两侧一致）。

| 栈文件类型 | 管什么 | 必选方法（arch/ 清单标 true，lint 开发期核对） | 可选方法与协作方法 | 现状 |
| --- | --- | --- | --- | --- |
| `package-info.mjs` | 包配置读取（名称、版本、依赖、lint 配置文件） | getName / getVersion / getDependencies / setVersion / getLitenviDependency / getLintDependency / getLintConfigFile | hasManifest（协作方法） | js / ts / swift 都有；js / ts 同契约（ts 再导出 js 实现），swift 独立实现 |
| `code-parser.mjs` | 用例源码定位与方法解析 | locate / listMethods / extensions | cases（仅 ts 的协作方法） | js / ts / swift 都有；扩展名跨语言不得重复声明（lint 核对） |
| `lintest-info.mjs` | 用例运行装配与结果解析（测试、lint、覆盖率） | testOne / testFile / testAll / lintestAll / lintestAllWithCoverage / parseResults | lint / extractCoverageTable / coverageRun；Swift 另带使用方协作方法 | js / ts / swift 都有 |
| `release-info.mjs` | 统一打包命令与上架目标 | pack / target | — | js / ts 提供；Swift 目录不提供（纯 SwiftPM 项目由发布链路在流程开始前拦阻，组缺失不报错） |

### 栈文件契约必读规则（接入前先读懂这五条）

1. **接口版本号**：每个栈契约文件导出接口版本号常量 `version`，当前必须是 `1`；lint 在开发期核对，不是 `1` 即报错。
2. **由 lint 在开发期检查**：栈目录的架构核对（版本号为 1、必选分组与方法齐全、扩展名跨语言不重复、清单与代码三方一致）由本地 lint 规则 `atb-local/stack-api-manifest-consistency` 在 `npm run lint` 时承担，`arch/stack-public-api.json` 是契约与必选信息的事实源——不再有命令入口的启动门禁。改坏任何一个契约文件或清单，`npm run lint` 立即失败，坏目录进不了 dev。
3. **契约测试**：栈文件的契约方法都要有用例；断言经路由返回的栈对象、命令行或接口入口进行，测试不直接引用生产 i_ 导出（栈对象上是裸名方法）。
4. **可选与必选方法的区别**：必选方法在 `arch/` 清单里标 `true`，缺一个 lint 就报错；可选方法标 `false`。lintest-info 的必选方法是 testOne / testFile / testAll / lintestAll / lintestAllWithCoverage / parseResults 六个；lint、extractCoverageTable、coverageRun 是可选方法——Swift 栈文件无 lint 不报错。
5. **不支持要明示**：向 `i_stackOf` 传未登记语言返回空（null），调用方按未识别处理、不抛错，不得静默当作识别成功；识别口径同理——项目根没有清单标记时返回空清单，调用方明示「未识别到支持的技术栈」再走流程。

文件、路由与 `arch/` 清单登记都就位后，这门语言走到哪一层、各层还要什么，见第二节。

## 二、三层接入，从哪层开始

根 `AGENTS.md` 的技术栈对照表写着「换用或新增其他语言时，只改这张表，规则不动」——这句话**只对第①层（V1）成立**。想走到第②③层，就要按第一节接入栈目录并动相关源码；误以为改表就够，漏掉的环节不会报错，而是静默按 JS 处理或静默跳过（静态路由后，栈目录本身的坏改动会在 `npm run lint` 即失败——一致性核对由 lint 在开发期检查，但运行装配之外的环节仍要按清单核对）。

| 层次 | 能做到什么 | 要改 ATB 源码吗 | 前提 |
| --- | --- | --- | --- |
| ① 只走 V1 | 分析补文档、开发写用例跑红、验证按项目原有命令 | **不改** | 无（项目自己能跑测试即可） |
| ② 能在看板跑测试 | 待人工确认的重新核验、合回前验证与合回后复验按扩展名选运行器真实执行 | 要改（栈目录接入见第一节 + 运行器与用例定位） | 该语言的测试命令可在本机执行 |
| ③ 完整 V2 | 第②层 + 分析红灯核验、用例登记检查、规格映射、批次全量验证全闭环 | 要改（栈目录接入见第一节，完整清单见第九节历史参考） | **该语言有 litenvi 实现**（现仅 Node、Swift） |

第①层怎么做：项目根 `AGENTS.md` 写技术栈对照表（测试文件放哪、全量测试、静态检查、覆盖率命令等，格式见根 `AGENTS.md`「当前技术栈对照表」）；项目特有的流程补充可写 `skills/atb-req-ext/SKILL.md`、`skills/atb-dev-ext/SKILL.md` 等扩展技能（加载机制见 atb-req 技能开头的「扩展指引」）。

### 在 package.json 中显式声明 ATB 项目语言

如果 Node.js 项目依赖 `typescript` 仅用于类型检查或生成类型声明，而实际源码与测试用例是 `.js` / `.mjs` / `.cjs`，可以在项目根 `package.json` 中显式声明 ATB 项目语言：

- 声明为 JavaScript 项目（只命中 JS，不因 `typescript` 依赖同时命中 TS）：

```json
{
  "atb": { "language": "js" }
}
```

- 声明为 TypeScript 项目（命中 JS 与 TS，即使未在依赖中声明 `typescript`）：

```json
{
  "atb": { "language": "ts" }
}
```

- **不写时（或声明非法时）的自动检测规则**：项目根有 `package.json` 识别为 Node.js，清单 `dependencies` / `devDependencies` 声明 `typescript` 依赖时同时识别为 TypeScript；项目根有 `Package.swift`、`.xcodeproj` 或 `.xcworkspace` 时识别为 Swift。显式声明只影响 Node.js 侧（`js` / `ts`），不影响 Swift 识别；语言值大小写敏感，只接受小写 `js` / `ts`。

V1 / V2 的判定在 `scripts/lib/litenvi-policy.mjs`：人工指定值（任务设置 litenvi 分区）优先，未指定回落项目清单推导——`package.json` 声明 litenvi-node（或项目本身就是 litenvi-node），或 `Package.swift` 声明 litenvi-swift。新语言要启用 V2，先得有对应的 litenvi 库，再让判定认识它的清单文件。

第②层的两个入口：

- **确认复验**（待人工确认时重新核验、确认并继续）：`scripts/lib/confirm-store.mjs` 按扩展名给本单涉及文件选运行器——`.js/.mjs/.cjs` 用 `node --test`，`.ts` 按 ts-cases 装配用 TypeScript 测试命令，`.swift` 在 SwiftPM 工程用 `swift test --filter <目标>`；Python 运行器已下线（单号见仓库侧条目文档），`.py` 文件不执行，与测试范围内没有对应运行器的文件一样跳过并说明，不冒充执行。
- **合回前验证与合回后复验**：`scripts/lib/worktree-verification.mjs` 按围栏语言分流——JS 用例 `node --test --test-name-pattern`，Swift 用例 `swift test --filter` 且输出里没确认到方法执行就判零匹配失败；lint 只在有 `package.json` 且配置了 `lint` 脚本时跑（`npm run lint`）。

第③层在第②层之上补齐分析侧与全量：红灯核验（`refine-verification.mjs`）、用例登记检查（`case-registration.mjs`）、规格映射（`refine-spec-mapping.mjs`）、批次全量验证（`batch.mjs`）。各环节要改的文件见第九节历史参考的按环节清单。

## 三、覆盖率运行：壳与栈分离

条目覆盖率与一键测试报告的壳是 `scripts/lib/case-coverage.mjs` 的 `i_runCoverage`（语言无关部分：读范围、分组、算新增行、组织报告），运行命令与覆盖率表提取经语言路由栈对象取用：

- **运行范围**：读条目 `test-cases.md` 全部语言围栏（`code-ref-js` / `code-ref-ts` / `code-ref-swift`，`i_codeRefJsBlocks` 与 case-coverage 内的同构解析），引用文件所属栈经 `scripts/lib/stack-support/lang-router.mjs` 的 `i_languageOfFilePath` 按扩展名归属；一个引用都没有就报「test-cases.md 中没有 code-ref-js / code-ref-ts / code-ref-swift 引用，无法确定覆盖率运行范围」。逐栈定向运行引用文件，混合语言逐栈各自运行并合并进同一份报告（按栈分节）。
- **执行命令**：栈对象的 `coverageRun` 方法（可选方法）——JS、TS 为 `node --test --experimental-test-coverage`（带覆盖率排除旗标，TS 加 `--import tsx`），接受文件范围入参（省略时全量）；Swift 为既有覆盖率通路（V1 `swift test --enable-code-coverage` / V2 插件命令）。
- **用例统计**：按登记引用解析当前源码（`i_resolveRegisteredCases`），解析不到具名用例的引用进 invalid、注明不计入统计。
- **覆盖率表**：JS、TS 栈的 `extractCoverageTable`（`stack-support/js/lintest-info.mjs` 的 `i_extractCoverageTable`）只保留输出里 node:test 的 `# start of coverage report` 到 `# end of coverage report` 区段（含标记；无标记保留完整输出）；Swift 覆盖率输出本身是可读表格，不经转表。
- **新增行计算**：基线版本与当前版本做行级对比（公共前后缀裁剪 + 行级 LCS），这一步语言中立。
- **不支持判定**：项目无法识别出已接入栈（项目根没有清单标记）或引用所属栈没有可用的覆盖率运行方法时，接口返回不支持结果并说明原因，不运行命令、不写报告、不留痕提交。
- **证据一侧**：`scripts/lib/testing-evidence.mjs` 的覆盖率证据组织是语言中立的，可直接复用；但全量结果字段里有 `nodeVersion` 等 node:test 专属项，其他栈按「未统计」呈现（不误判通过）。
- **每日定时覆盖率**：`scripts/lib/cron-tasks.mjs` 的两段命令都取栈对象（静态检查段用栈 `lint` 方法返回的脚本步骤、未声明不执行；覆盖率测试段逐栈执行 `coverageRun` 全项目范围），不再读 `package.json` 的 `lint` 与 `test:coverage` 脚本名；能识别出栈的项目缺 npm 脚本不再失败提 Bug，无法识别栈的项目记「不适用」并说明原因。

给新语言接覆盖率要做的几步（覆盖率栈目录接入已完成第 2、3 步的框架与 JS / TS / Swift 三栈接入）：

1. **选行覆盖数据来源**：确定「哪一行算执行过」的数据从哪来（如 Java 的 JaCoCo 报告），以及如何把它的行号口径对齐源文件。
2. **拆壳与适配器**（三栈已完成）：加栈目录契约文件（导出 i_ 前缀的 `i_coverageRun`、可选 `i_extractCoverageTable`）+ lang-router 加一行静态导入与一个 case；不得出现运行时目录扫描、动态 require / import() 或语言登记表。
3. **运行范围读全部语言围栏**（已完成）：`code-ref-js` / `code-ref-swift` / `code-ref-<lang>` 都算数，按引用文件扩展名路由到所属栈。
4. **注释掩码按语言参数化**：方法定位的注释与字符串感知扫描（`case-source.mjs`）按语言传参，不共用一套写死的掩码。
5. **如实标注边界**（已完成）：不支持的入口明确「不适用」并说明，不静默跳过、不伪造数字。

## 四、TS、Java、Swift 的现状差距

### TypeScript（TS）

TS 项目有 `package.json`，技术栈探测、lint、全量、定时测试、发布主链路都按 Node 项目处理，可以直接用 Node 运行器和 ESLint。缺口在用例级链路——`case-source.mjs` 的 JS 扩展名表不含 `.ts` / `.tsx` / `.jsx`：

- `code-ref-js` 指向 `.ts` 文件：分析红灯核验与合回验证报「扩展名与语言不符」。
- `.ts` 改动不算测试文件（用例登记检查的 JS 扩展名集合没有 `.ts`）：登记检查静默不覆盖。
- 看板单条运行：`.ts` 落 JS 分支，报「扩展名与语言不符」。
- 覆盖率入口报错（范围里的 `.ts` 解析不了）。

全量链路可用：项目把 `test` 脚本写成 `node --import tsx --test` 即可（tsx 是项目本地依赖，负责加载 TypeScript），TAP 输出能被失败重跑解析。TypeScript 执行链路的接入（发现、登记、单条运行、关联复验的 `.ts` 分支与 tsx 加载）由后续条目跟踪（跟踪单号见仓库侧条目文档，不随本指南分发）。

**用 TypeScript 说明测试目录与运行器的区别**（以 idiom-defense 为例）：任务设置里的测试目录（如 `tests`）只声明**文件范围**——哪些文件算「本单涉及的测试」，不选择运行器。当前关联复验没有 `.ts` 运行分支（`code-ref-js` 指向 `.ts` 在收集阶段就报「无法运行关联用例……扩展名与语言不符」）；看板单用例执行也没有自动加载 `tsx`。调用 `npm test` 的全量流程可以使用项目脚本中的 `node --import tsx --test`。TS 各环节支持状态：

| 环节 | 支持状态 |
| --- | --- |
| 发现（测试目录声明） | `testDirs` 只定文件范围；`.ts` 不在扩展名表，引用解析报「扩展名与语言不符」 |
| 用例登记 | `.ts` 改动不算测试文件，登记检查静默放行 |
| 单条运行（看板） | 报「扩展名与语言不符」，未自动加载 tsx |
| 关联复验 / 合回验证 | 无 `.ts` 运行分支，收集阶段报「无法运行关联用例」 |
| 合回后全量与失败重跑 | 可用（项目脚本 `node --import tsx --test`；TAP 输出可解析、可重跑） |
| 覆盖率 | 入口报错 |

### Java

Java 没有 litenvi 实现，理论上限是第②层，当前连第②层也没打通：

- 技术栈探测不到（`litenvi-policy.mjs` 只认 Node 与 Swift 清单），提示「未识别到支持的 Node.js 或 Swift 技术栈」后照走流程。
- `case-source.mjs` 已有 Java 方法扫描（结构掩码），但后端围栏白名单没有 `code-ref-java`：Java 用例登记后不算已登记，上报被拦（前端 `case-ref.js` 能渲染 java 卡片——前后端白名单不一致）。
- 分析红灯核验：没有 `package.json` 或未声明 litenvi-node 时静默跳过。
- 合回验证：lint 跳过、登记用例收集不到，没有命令可跑，空转通过。
- 批次全量兜底 `npm test`，Java 项目直接报错；定时测试缺 npm 脚本，每轮失败并自动提 Bug。

### Swift（SwiftPM）

SwiftPM 项目已接入第②层与大半第③层：红灯核验（`swift test --filter`，输出里有登记方法的 `✘` 行才算有效红灯）、看板单条运行、待人工确认的重新核验、合回前验证与合回后复验（零匹配判失败）、批次全量（声明 atb-lintest 的包用 `swift package --disable-sandbox atb-lintest`，普通包用 `swift test`）。仍有缺口：

- **覆盖率**：入口只有 Node 实现（见第三节），Swift 条目点覆盖率直接报错。
- **定时测试与发布前 main 全量**：仍是 Node 专用流程——定时任务缺 `lint` / `test:coverage` npm 脚本每轮失败并提 Bug；发布第⑤⑧步只看 `package.json` 的 `test` 脚本，SwiftPM 项目静默跳过（详见第五节场景表与第八节发布差异）。
- **全量失败重跑**：只对 npm 命令的 TAP 输出发起，swift 命令失败不重跑、失败明细没有用例名。
- **仅有 Xcode 工程且没有 SwiftPM 清单的项目**：确认复验中 Swift 用例按「跳过并说明」处理（需要 scheme / destination，暂无实现），可能整单跳过。

Swift 全链路（模式判定、七类场景统一、覆盖率接入）由后续条目跟踪（跟踪单号见仓库侧条目文档，不随本指南分发）。

## 五、ATB 测试场景清单（Swift 现状）

以下为当前源码仓库对 Swift（SwiftPM）的执行逻辑；部署版行为取决于实际运行的版本。统一各场景的 Swift 执行与覆盖率由 Swift 全链路的后续跟踪条目推进。

| 场景 | 触发与范围 | 当前 SwiftPM 执行方式 |
| --- | --- | --- |
| 需求完善时核验红灯 | 对新登记用例核验预期失败与实际执行 | `swift test --filter`，由 `refine-verification.mjs` 调用（Swift 引用不做 ESLint，红灯只认登记方法的 `✘` 执行记录） |
| 看板手动运行 | 单条测试或整个测试文件 | `case-run.mjs` 使用 `swift test --filter`，整文件模式枚举方法逐条执行 |
| 待人工确认时重新核验 | 重新核验或确认继续时运行本单涉及的测试 | `confirm-store.mjs` 按可推导的测试 target 使用 `swift test --filter` |
| 合回前验证与合回后复验 | 运行本单登记的用例，合回后可重试工作区清理复验 | `worktree-verification.mjs` 使用 `swift test --filter`，零匹配判为失败；lint 在无 `package.json` 时跳过 |
| 批次全量验证 | 一批合回后执行，支持显式重跑 | `batch.mjs` 在清单字面识别到 `atb-lintest` 时用 `swift package --disable-sandbox atb-lintest`，其他 SwiftPM 包用 `swift test`；失败不重跑（非 TAP 输出） |
| 条目覆盖率和一键测试报告 | 以条目用例引用确定范围，生成覆盖率或完整测试报告 | `case-coverage.mjs` 当前只读 `code-ref-js` 并使用 Node 覆盖率，**Swift 入口报错** |
| 定时测试与发布前验证 | 定时或手动触发定时任务，发布前在 main 隔离工作树验证 | 定时任务使用 `npm run lint` 和 `npm run test:coverage`（Swift 项目每轮失败提 Bug）；发布前使用 `npm test`（SwiftPM 静默跳过）；失败重跑解析也未核对 Swift 输出 |

`atb report` 的用例登记、已确认用例保护和规格映射校验属于文档核验，各语言一致；涉及真正执行的环节见上表。

## 六、Swift 接入踩过的坑（新语言照着避）

1. **先用真实工具链核对命令语义**：Swift 接入时按想象把 `--filter` 实参构造成带 `^…$` 锚点的正则、目标与方法用斜杠连接；真实工具链按**字面子串**匹配，真实测试 ID 形如 `目标.方法()`（点号连接、带括号），构造出的表达式零匹配（退出码还是 0），靠零匹配检测才拦住。教训：新语言的测试命令参数，先在真实项目上手工跑通再写推导逻辑。
2. **清单解析别用宽正则**：从 `Package.swift` 提取测试 target 名的正则 `^` 没有 `m` 标志、匹配失败后继续向后命中，把依赖声明 `.product(name: "Yams")` 里的名字当成了目标名；修复夹具只写一行声明，没暴露多行与嵌套。教训：解析清单文件用带边界的结构扫描（现行 `i_manifestTestTargets` 按括号深度配对、字符串感知），夹具要覆盖多行声明与嵌套同名文本。
3. **技能里别引用没随插件分发的技能**：某版 `tech/swift.md` 曾引用作者机器上一门未随插件分发的个人技能，插件发布包里没有它，其他用户的 Agent 被引向不存在的文件。教训：技能与文档只引用随插件分发的内容（`package.json` `files` 清单内的路径），环境里「有则先读」的软引用要写清失效时的行为。

## 七、流程约束

- **新增、修改、删除公共接口，必须在需求的分析阶段提出，并在条目规格里逐项列出**要加、要改、要删的接口（含栈目录契约方法与 `lang-router.mjs` 门面导出）；**开发阶段不得自行增加**——公共接口的唯一事实源是 `arch/stack-public-api.json` 清单，接口变化先在分析阶段定进规格，开发按规格改代码与清单，lint 核对两侧一致。没有走这道流程的接口变动，按「不合规改动」处理。
- **改 ATB 源码前先登记**：`/req`（或 `/bug`）登记条目 → 人工在看板「接受」→ 人工「移入计划」→ `atb claim` 认领（认领后在 `agent-team-board-worktrees/<条目编号>/` 独立工作区开发）→ `atb report` 上报（系统自动收口提交并合回 dev）。铁律与收尾细则见仓库根 `AGENTS.md` 与 atb-req 技能，不在本文复述。
- **接入工作本身用 TDD**：分析阶段用 `code-ref-<lang>` 登记红灯用例并核验，开发按已确认用例跑绿；不删改已确认用例、不调 lint 规则换取通过。技能与文档改动同样随条目登记可测的守护用例（本仓库对 `skills/references/` 文档的守护先例：`scripts/tests/bin/commands/test-writing-skill-req-20261214-006.test.mjs`——经模拟 npm 生成的真实分发包读交付原文断言）。
- **找一个该语言的真实项目做端到端验收**：Swift 接入的先例是用真实 SwiftPM 包 atb-swift-lint 验收——真实包暴露了测试夹具盖不住的目标推导与清单解析问题（上面第六节的三个 Bug 有两个就是这样发现的）。
- **新语言的技能文件必须随插件分发**：`tech/<lang>.md` 写好后确认在 `package.json` `files` 清单内（`skills` 整目录在清单中，`skills/*-ext` 被排除）。

## 八、发布流程按技术栈的差异

先说结论：发布动作清单的**十三个步骤顺序对所有项目一样**，但每一步「实际做什么」是按「JS（Node）项目 + dev/main 双分支 + 文档平铺在仓库根」这一种形态写死的；换成 TS、Swift、Java 等项目，多数步骤会静默跳过或直接报错。逐项依据（文件、写死内容、影响、整改方向）见条目整改清单 `stack-remediation.md`（随技术栈接入条目归档在仓库侧，不随本指南分发）——接入时须逐项与源码复核，清单有遗漏就补进清单。

下表按 JS / TS / Swift / Java 写明每一步的可用情况（「跳过」= 步骤标记跳过继续走，「报错」= 发布在此步失败停下）：

| 步骤 | JS（Node） | TS | Swift（SwiftPM） | Java |
| --- | --- | --- | --- | --- |
| ① 版本号已写入 | 可用（package.json + 锁文件 + 插件清单） | 可用 | **报错**：package.json 缺失判失败 | **报错**：同左 |
| ② 依赖已发布 | 可用（npm view 逐个确认） | 可用 | 跳过（无 package.json，不检测依赖） | 跳过（同左） |
| ③ 版本号与远端无冲突 | 可用（npm 查重 + origin 标签查重） | 可用 | npm 子检查跳过；origin 标签查重照跑 | 同左 |
| ④ dev 干净 | 可用（语言无关） | 可用 | 可用 | 可用 |
| ⑤ dev 全量测试 | 可用（npm ci/install + npm test，失败重跑按 TAP） | 可用（走项目 test 脚本） | **跳过**（无 test 脚本，静默） | **跳过**（同左） |
| ⑥ dev 本地打包 | 可用（npm pack） | 可用 | **跳过**（无 package.json） | **跳过** |
| ⑦ 合并 dev 到 main | 可用（要求当前检出在 dev，不在报错） | 可用（同样要求 dev 工作流） | 可用（同左） | 可用（同左） |
| ⑧ main 全量测试 | 可用（隔离工作树 + npm ci + npm test + 失败重跑一次） | 可用 | **跳过**（只看 package.json 的 test 脚本） | **跳过** |
| ⑨ main 本地打包 | 可用（产物保留用于发布） | 可用 | **跳过** | **跳过** |
| ⑩ 打版本标签 | 可用（`v<版本号>` 写死） | 可用 | 可用 | 可用 |
| ⑪ 推送 | 可用（dev、main、标签推 origin；没有 origin 报错） | 可用 | 可用（同样要求 dev / main 分支与 origin 远端） | 可用（同左） |
| ⑫ 版本计划置为已发布 | 可用（语言无关） | 可用 | 可用 | 可用 |
| ⑬ 发布到上架目标 | 可用（npm 上传 main 打包产物） | 可用 | **跳过**（App Store 目标随对应 Apple 项目另行验证；npm 目标因无 package.json / registry 走跳过） | **跳过**（无 npm 发布通道） |

也就是说：**TS 项目今天就能完整发布；SwiftPM 与纯 Java 项目在发布第一步就失败**，要支持它们发布，须按整改清单第七节把版本写入位置、依赖检查、打包命令、分支名改成项目配置声明。

## 九、历史参考：静态路由之前的「按模块逐处修改」接入清单

以下清单写于栈目录静态路由之前，按「哪些模块各改一处」组织，整段保留作历史参考。其中仍然有效的收口：围栏正则统一取语言路由的语言清单、前端白名单由服务端注入、扩展名与解析分派收进栈目录 code-parser；新增语言 / 栈文件类型的主路径已改为第一节栈目录接入，「漏掉不报错」的散装风险已由 lint 在开发期检查取代（改坏契约文件或漏登记 `arch/` 清单，`npm run lint` 立即失败）。

### 第③层接入清单：按环节要改的文件

接入一门新语言到第③层，按下面四个环节逐项改。**漏掉任何一项都不会报错**——多数表现为静默按 JS 处理或静默跳过，这是接入最容易翻车的地方。

#### 识别与路由

| 要改的地方 | 现状与要做什么 |
| --- | --- |
| `scripts/lib/litenvi-policy.mjs` | 栈探测 `f_detectStacks` 只认 `package.json`（node）与 `Package.swift` / `*.xcodeproj` / `*.xcworkspace`（swift）；新语言的清单文件（如 `pom.xml`、`build.gradle`、`go.mod`）要加进探测，否则提示「未识别到支持的 Node.js 或 Swift 技术栈」后照走流程。技术栈指引表只有 `tech/node.md`、`tech/swift.md`，增栈要新增对应指引文件 |
| `skills/atb-refine/tech/<lang>.md`、`skills/atb-dev/tech/<lang>.md` | 新建两份技术栈文件（样板 `tech/node.md`、`tech/swift.md`），并把路由行加进 `skills/atb-refine/SKILL.md` 与 `skills/atb-dev/SKILL.md` 的「已引入 → v2.md」一节（两处都列现有 tech 文件） |
| `scripts/lib/case-registration.mjs` | 引入判定 `f_litenviEnabled` 目前是「package.json 声明 litenvi-node 或 Package.swift 声明 litenvi-swift」的双清单判定；新语言的 litenvi 声明要加进来，否则用例登记检查按未引入静默跳过 |

#### 用例引用与核验

| 要改的地方 | 现状与要做什么 |
| --- | --- |
| 围栏白名单（六处） | 六处 code-ref 围栏正则——`scripts/lib/case-registration.mjs`（`f_REF_BLOCK_RE`）、`scripts/lib/refine-verification.mjs`、`scripts/lib/worktree-verification.mjs`、`scripts/lib/refine-spec-mapping.mjs`（`CODE_REF_FENCE_RE`）、`scripts/lib/refine-store.mjs`、`scripts/lib/cron-tasks.mjs`（失败归属索引）——统一向语言路由取语言清单拼接（`scripts/lib/stack-support/lang-router.mjs` 的 `i_stackLanguagePattern`，现 `js\|ts\|swift`），不再各写一份；新栈在 lang-router 登记后自动纳入，漏改不报错的问题随之消除 |
| `scripts/web/case-ref.js` | 前端围栏白名单不再自带清单：看板服务端经 GET `/api/testing/case-languages` 注入路由语言清单，前端本地只保留 java 豁免（栈清单暂无 Java parser，`code-ref-java` 维持展示卡片）；清单拉取失败回落内置兜底清单，页面不白屏 |
| `scripts/lib/case-source.mjs` | 方法解析主入口 `i_resolveCaseRef`：按围栏语言与文件扩展名经语言路由取该栈 `code-parser` 解析——扩展名在哪个栈的 extensions 里就按哪个栈解析，扩展名真相在各栈 code-parser（js 栈 `i_extensions`：`.js` `.mjs` `.cjs`；ts 栈：`.ts` `.mts` `.cts`；swift 栈：`.swift`）。JS 走 espree AST、TS 走官方 typescript AST、Swift 走结构掩码扫描（均识别具名 `test()/it()` 注册）；旧 `code-ref-js` 围栏指向 .ts 文件按扩展名自动分派到 TS。Java 是前端本地豁免语言，case-source 内按豁免表走结构扫描兜底、仅展示。新语言要加栈目录 code-parser 并在 lang-router 登记一行静态导入与一个 case |
| 新建运行装配模块 | 样板 `scripts/lib/stack-support/swift/lintest-info.mjs`（运行装配收进栈目录后的样板）：`i_swiftTestTargetOf`（测试目标名推导：Package.swift 声明的测试 target → 任务设置 `testing.swiftTargets` → 声明目录首段 / `Tests/<名>` 缺省约定）、`i_swiftFilterArg`（`--filter` 实参按真实测试 ID「目标.方法」字面量构造）、`i_swiftCaseExecuted`（在输出里确认方法真实执行过，防零匹配假通过）。新语言照这个壳写自己的用例定位与运行模块 |

#### 登记与全量

| 要改的地方 | 现状与要做什么 |
| --- | --- |
| `scripts/lib/commit-store.mjs` | 测试文件判定 `i_isTestPath`：`scripts/tests/` 前缀，或任务设置 `testing.testDirs` 声明目录。收口分组按它分 test / 业务组——测试放在其他目录会静默不算测试文件。新语言项目要靠 `testDirs` 声明或扩判定 |
| `scripts/lib/batch.mjs` | 全量命令选择 `f_fulltestCommandOf`：有 `Package.swift` 的 SwiftPM 项目走 swift 命令（清单声明 atb-lintest 插件的用 `swift package --disable-sandbox atb-lintest`，普通包用 `swift test`），**其余项目一律 `npm test`**——Java / Go 项目会直接报错。失败重跑只对 npm 命令的 TAP 输出发起，swift 命令的输出不是 TAP、不重跑。增栈要扩命令选择表与输出解析 |
| `scripts/lib/confirm-store.mjs` | 用例行识别有四种：node:test 的 TAP（`ok N - 名称`）、Python unittest（`用例名 ... ok`）、xcodebuild（`Test Case '…' passed`）、swift test（`✔ / ✘ 用例名`）。运行器分组见第②层。增栈要加本语言的结果行识别，否则进度恒为 0、失败没有用例名 |
| `scripts/lib/task-settings.mjs` | `testing` 分区字段：`testDirs`（测试目录）、`swiftTargets`（Swift 测试 target）、`tsTestCommand`（TypeScript 测试命令）；`scheme` / `destination`（为 xcodebuild 预留，目前**没有任何读取方**，界面不显示、已保存的值保留）。Python 命令配置（`pythonCommand`）与 Python 运行器已下线。皮下 TDD 开关只控制新增代码分层要求，与语言无关；运行用例的技术栈由 ATB 自动识别（按项目清单与文件推断，不设白名单）。增栈时按需要补声明字段 |
| `scripts/web/i18n.js` | 新语言带来的界面文案（运行器名、报错提示等）必须中英双语同步（根 `AGENTS.md` 质量基线的中英同步要求，由一次界面文案只改了一侧语言的缺陷确立，单号见仓库侧条目文档） |
| 关联：基线与用例保护 | 基线留存 `scripts/lib/test-baseline.mjs` 只留 `scripts/tests/`；已确认用例保护 `scripts/lib/case-protection.mjs` 按扩展名分派解析：JS 走 espree，`.ts` / `.mts` / `.cts` 走 TS 栈 code-parser 的用例清单（TS 用例已受保护，不再静默放行）。不扩的话，新语言已确认用例**不受保护**（改了也不拦），这是静默不保护，接入时要一并考虑 |

## 十、相关条目与文档

- 栈目录接入主路径：本文第一节；栈目录与语言路由源码在 `scripts/lib/stack-support/`（语言目录按栈文件类型放契约文件，`lang-router.mjs` 静态导入并 switch 分发）
- 整改清单（源码写死假设逐项列表）：条目整改清单 `stack-remediation.md`，随技术栈接入条目归档在仓库侧，不随本指南分发
- 后续跟踪条目：TypeScript 执行链路、Swift 全链路统一——分别由后续条目跟踪，单号见仓库侧条目文档
- 经验来源：三条已修复的接入期缺陷（--filter 命令语义、清单解析宽正则、技能引用未分发），单号见仓库侧条目文档
- 现有技术栈文件：`skills/atb-refine/tech/node.md`、`skills/atb-refine/tech/swift.md`、`skills/atb-dev/tech/node.md`、`skills/atb-dev/tech/swift.md`（node.md 覆盖 Node 运行时的 js 与 ts，swift.md 覆盖 swift）
