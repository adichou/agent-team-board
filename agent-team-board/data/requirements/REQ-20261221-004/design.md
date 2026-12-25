# 设计 — REQ-20261221-004 设置新增「项目目录」分区统一管理分类路径，发布清单对比与代码检视从该处读取

> 由 AI 分析（refine）补充实现口径；人可随时批注。规格见 README（SPEC-01～09），本文只写「怎么实现」。

## 背景

看板三处功能各自判断「哪些路径是什么」：清单对比（发布模块）、代码检视报告（条目详情）、测试运行器（找测试目录）。分类来源分散在 `release-inspect.mjs` 的技术栈规则、`case-dev-changes.mjs` 的自动判定和任务设置 `testing.testDirs`，手动补充文件只有「配置变更」一类能被检视用上。本单把八类路径收敛为一份按项目保存的存储，三处从同一份读取。

## 方案

### 1. 存储：一份按项目保存的分类目录

- **位置**：`<看板数据目录>/runtime/project-dirs/catalog.json`（runtime 仅本地留存，不进 git；与 `runtime/builds/release-diff-declares.json` 同位阶）。看板数据目录本身在项目内，天然按项目隔离。
- **形态**：

```json
{
  "version": 1,
  "updatedAt": "2026-12-25T00:00:00.000Z",
  "migratedAt": null,
  "manual": {
    "allCode": [{ "path": "scripts", "type": "dir" }],
    "tests":   [],
    "build":   [],
    "ui":      [],
    "skills":  [],
    "config":  [{ "path": "config/extra.ini", "type": "file" }],
    "docs":    [],
    "api":     []
  }
}
```

- 分类键固定八个：`allCode / tests / build / ui / skills / config / docs / api`（依次对应界面八行：所有代码、测试代码、构建代码、界面代码、SKILLS 文件、配置文件、产品使用文档、对外接口文件）。
- 条目 `{ path, type }`：`type: "dir"` 存裸目录路径（界面展示为 `目录/*`），`type: "file"` 存具体文件路径。手动条目只存用户添加的；默认行不落盘（见第 3 节）。
- 读取归一口径与 `release-declares-store` 一致：文件缺失、损坏、分类键未知、形态非法的条目一律丢弃，按空清单返回，不阻塞读取方、不回写。

### 2. 存储模块：新建叶子模块 `scripts/lib/project-dirs-store.mjs`

与 `release-declares-store.mjs` 同位阶的共享叶子（清单对比、检视、设置、测试目录解析都只依赖它，不互相依赖），公开接口（包内协作导出，非技术栈公共接口，不动 `arch/stack-public-api.json`）：

| 接口 | 行为 |
| --- | --- |
| `i_PROJECT_DIR_CATEGORIES` | 八个分类键与中文名的常量表 |
| `i_projectDirsFile(dataDir)` | 存储文件路径 |
| `i_readProjectDirs(dataDir)` | 归一读 + 首读迁移（见第 4 节）；返回 `{ migratedAt, manual }` |
| `i_saveProjectDirs(dataDir, manualDraft)` | 整份手动条目保存：先校验（SPEC-09 + 路径校验）后原子写；校验失败抛 `AtbError`（400） |
| `i_removeProjectDir(dataDir, { category, path, type })` | 删除单条手动条目（面板 × 与页签「移出」同通道，幂等） |
| `i_matchProjectDir(catalog, relPath)` | 单路径匹配分类键：文件条目精确相等优先；目录条目按 `path === dir || path.startsWith(dir + '/')` 命中，多条目录条目取路径最长；全不命中返回 null。清单对比与代码检视共用这一份匹配口径（SPEC-06 / SPEC-07 一致性的落点） |

路径校验沿用现行口径：只收仓库根相对路径，绝对路径（`/` 或盘符开头）与含 `..` 段拒绝，错误文案带具体路径（同 `release-inspect` 的 `f_validateRelPath`，把该校验函数下沉到本模块共用）。

### 3. 默认行：服务端现算，不落盘

面板与分组的「默认行」每次现算（服务端 GET 时），来源分两类：

- **目录类四行（测试代码 / 构建代码 / 界面代码 / SKILLS 文件）**：项目根有 `eslint.config.mjs` 时取该文件 `createConfig` 工厂声明的 `testDir / buildToolDir / browserDir / skillsDir`（静态 AST 解析，不执行配置模块；扩展 `stack-support/js/lintest-info.mjs` 的取值清单——`i_` 包内协作扩展，不属于公共接口变更，`arch/stack-public-api.json` 不动）。文件里没显式写的项取插件工厂缺省值：`testDir='scripts/tests'`、`buildToolDir=''`（本仓库因此为空）、`browserDir=''`、`skillsDir=''`。没有 `eslint.config.mjs` 时这四行没有默认值，行内容就是手动条目。
- **文件类三行的默认行（配置文件 / 产品使用文档）**：仓库工作树中命中默认规则的文件现算清单：
  - 配置文件默认规则 = 现行清单对比 config 判定的并集（保持分类结果零回归）：`package.json`、`Package.swift`、`Package.resolved`（存在才计）、`eslint.config.*`、`.prettierrc*`、`.gitignore`、共享配置扩展名清单（`i_isSharedConfigPath`，含 BUG-20261217-024 的 `.atb-lintest.yml / .swiftlint.yml` 例外口径——只在 Swift 清单声明 atb-lintest 依赖时计入）。
  - 产品使用文档默认规则 = 仓库根第一层 `.md` 与无扩展名 `LICENSE` 及其变体 `LICENSE*`；JS 项目清单 `files` 里的 `.md` 条目也计入（现行 `docsExact` 口径保留）。skills/ 目录下的 `.md` 不再属于产品使用文档默认规则（人工确认第 2 条：技能文件单列 SKILLS 文件分类）。
- **对外接口文件没有默认行**（README SPEC-01 的说明句）：清单对比的对外接口组只按手动条目匹配（现行的 JS 入口文件规则与 Swift target 目录规则随「页签不再用自己的内置规则判定」一并撤除）；代码检视的公开接口判定不受影响（SPEC-07：未命中条目的文件仍按代码符号自动判定）。

### 4. 迁移：首读一次，旧文件保留

`i_readProjectDirs` 发现 catalog 文件**不存在**时执行一次迁移并写入 `migratedAt`；文件已存在（含损坏）不再迁移：

- 任务设置 `tasks/settings.json` 的 `testing.testDirs`（数组）→ `tests` 分类的目录条目（逐条 `{ path, type: "dir" }`）。
- 旧补充声明 `runtime/builds/release-diff-declares.json` 的 `files` → 按原分类映射进手动行：`config → config`、`api → api`、`docs → docs`（文件条目）；`allCode / build / ui / skills` 迁移来源为空。
- 两个旧文件保留不删；迁移后不再作为任何消费方的来源（`i_resolveTestDirs` 不再读 `testing.testDirs`，清单对比与检视不再读 declares）。

### 5. 设置页「项目目录」面板（SPEC-01 ～ 04、09）

- 左栏导航在「任务流程」（`settings-flow`）之后插入 `data-panel="settings-dirs"`、文案「项目目录」的导航按钮；面板容器 `#settings-dirs`。
- 面板数据经新接口异步取（加载中占位、失败可重试，沿「清单对比补充文件」分区的既有装配形态）：
  - `GET /api/project-dirs` → `{ eslint: { present, values: { tests, build, ui, skills }, hint }, categories: { <键>: { readonly, defaults: [路径], defaultsNote?, manual: [{ path, type }] } }, migratedAt }`。`readonly` = 有 eslint 且属四项目录类；`defaults` 为文件类默认行；对外接口文件带 `defaultsNote: true`（界面显示说明句）。
  - `POST /api/project-dirs/save`，body 为整份手动条目草稿 `{ manual: { <键>: [{ path, type }] } }`；服务端校验后落盘并回读。保存前所有增删只在前端草稿态（SPEC-02）。
  - `POST /api/project-dirs/remove`，body `{ category, path, type }`；页签「移出」与面板 × 走同一接口（SPEC-08）。
- 界面契约（红灯用例按此断言，实现时保持选择器稳定）：
  - 表行 `[data-pd-row="<分类键>"]`，固定顺序八行；手动条目 `[data-pd-entry="<路径>"]`；目录条目文本 `<路径>/*`；删除按钮 `[data-pd-remove="<路径>"]`；行末（或手动行末）「+ 添加」按钮 `[data-pd-add="<分类键>"]`。
  - 顶部提示 `[data-pd-eslint-hint]`：有 eslint 含「已读取 eslint.config.mjs」，无则含「未检测到 eslint.config.mjs」。
  - 保存栏 `#pdSave / #pdCancel / #pdStatus`：无更改时两按钮禁用、状态「已加载设置 / 已保存」；有更改状态「有未保存的更改」；保存成功「已保存」；保存被拒时错误 `[data-pd-save-error]`（role=alert，文案点名重复条目已所在的分类，草稿保留）；就近反馈 `[data-pd-feedback]`（如「已添加 2 项」「已删除 docs/guide/*」）。
  - 默认行条目 `[data-pd-default="<路径>"]`（无 ×），手动条目 `[data-pd-entry="<路径>"]`（带 ×）；匹配优先级：手动条目优先于默认规则，其余按「文件条目优先于目录条目、目录条目取路径最长」。
  - 添加弹窗：`role="dialog"`，标题「往「<分类名>」添加」；模式单选 `[name="pdAddMode"]`（`dir` / `file`，目录类默认按目录、文件类默认按文件）；输入区 `#pdAddInput`（按文件时一行一个）；确认 `[data-pd-add-confirm]`、取消 `[data-pd-add-cancel]`、错误 `[data-pd-add-error]`（沿用存储模块错误文案，被拒时已填内容保留）；目录输入回车等同「添加」，Esc 关闭弹窗。
- SPEC-09 校验在 `i_saveProjectDirs`：同一 `(path, type)` 出现在两个分类 → 拒绝并提示它已在哪个分类（400，可操作文案）；范围重叠（如 `scripts` 与 `scripts/tests`）允许；保存失败时页面保留草稿可改后重试。

### 6. 「任务流程」面板与任务设置（SPEC-05）

- 移除「清单对比补充文件」分区（`f_rdDeclareSectionHtml` 及其绑定、加载、重试逻辑整块下线）。
- 「测试运行器」分区移除「测试目录」输入框，原位置留一行指引「测试目录已移到项目目录的测试代码」；其余字段（Swift target、TS 命令等）与保存逻辑不变。
- 任务设置数据层：`testing.testDirs` 字段保持可写（保存通道照旧接受与持久化该键，兼容既有 API 调用方），但任何消费方不再读它作为测试目录来源——找测试统一经 catalog（首读迁移把旧值并入后，此后改动该键不再生效，SPEC-05「迁移后不再作为来源」）。

### 7. 测试目录解析（SPEC-05）

`commit-store.mjs` 的 `i_resolveTestDirs` 第 ③ 来源从「任务设置 testing.testDirs」改为「catalog `tests` 分类目录条目」（经 `project-dirs-store` 读取，首读触发迁移）；① 项目 lint 配置 `testDir`、② SwiftPM 清单 testTarget 路径、去重与缺省回落 `scripts/tests` 的口径全部不变。收口分组、确认复验、基线留存、检视分类等既有消费方自动跟着走，无需各自改动。

### 8. 清单对比（SPEC-06 + 同源消费方）

- `release-inspect.mjs` 的 `f_releaseDiff` 分组改为 `{ skills, config, docs, api }` 四组；分类判定 = `i_matchProjectDir(catalog, path)`（catalog = 默认行条目 ∪ 手动条目；目录类只取对应分类的目录值/条目）。技术栈规则函数（`f_stackRules / f_jsRules / f_swiftRulesFor` 的 api/docs 部分）退役：config 判定的并集与「atb-lintest 例外」下沉为配置文件默认规则（第 3 节），docs 默认规则同节；api 不再自动归类。`declares` 参数与 `i_declareFiles / i_undeclareFiles / i_releaseDiffOfProject / i_releaseDiffPreviewDirOfProject`、`/api/build/release-diff/declare|undeclare|preview-dir|declares` 路由一并撤除（唯一消费方「清单对比补充文件」分区已下线）；版本级目录预览 `i_releaseDiffPreviewDir` 同步撤除（页签添加入口已随 REQ-20261220-009 下线，无剩余消费方）。
- 排除规则不变：密钥路径、看板条目数据目录照旧完全不列入；测试代码变更（命中 `tests` 条目的文件，含经迁移并入的目录）整笔不进四组、也不进「添加文件」候选。
- 已发布版本锚点还原（`i_releaseAnchorsOf`）口径不变，四组照常按锚点比较。
- 同源文字消费（README SPEC-06 推论条款）：`i_releaseDiffPrompt` 的变更清单按四组列出（组名与页签一致，「三类」措辞更新）；`release-stability.mjs` 的 `f_diffSectionText`（发布检查需求「本次发布变更清单」节）同步按四组逐项列出、检查维度文案照旧（公开接口与配置核路径可达性、产品文档核描述准确性）。
- 页签「移出」改调 `POST /api/project-dirs/remove`（删除 catalog 手动条目），前端 `build.js` 的 `DIFF_GROUPS` 改四组。

### 9. 代码检视报告（SPEC-07）

`case-dev-changes.mjs` 的 `i_runDevChanges` 分类调整（保持「按条目关联提交逐笔统计」「未命中条目不进报告」「需求说明文档变更不受影响」等既有口径）：

1. 读 catalog（`i_readProjectDirs`，只读不回写）；改用 `i_matchProjectDir` 判定条目命中。
2. 分类顺序：`package.json / package-lock.json` 依赖明细分支保持最前（现行口径）→ 条目命中分支（`tests → 测试用例变更`、`skills → SKILLS 文件变更`、`config → 配置变更`、`docs → 产品文档变更`、`api → 公开接口变更`）→ 其后既有分支原样保留（`f_isTestPath` 兜底、`f_isItemDoc` 需求说明文档、共享配置、`f_isProductDoc`、生产代码导出面、其它代码）。条目命中先于既有自动规则（同 REQ-20261220-009 的 config 声明口径）。
3. 「SKILLS 文件变更」为新增检查项：载荷增 `skills` 数组，落盘报告增 `## SKILLS 文件变更` 小节（排在产品文档变更之前），汇总统计同步。
4. 命中「对外接口文件」条目的文件归入公开接口变更：源码文件照旧做导出面明细（espree / Swift public 扫描），非源码文件只列文件行（同配置口径，不计入变更行数统计的源码口径）。
5. 检视生成只读，不改写 catalog（SPEC-08）。

### 10. 界面文案（i18n）

新增与修改文案集中在 `scripts/web/i18n.js` 中英文同步（静态精确 EN）：分区名「项目目录」、顶部提示两句、保存栏三态、弹窗标题与模式选项、错误文案、测试运行器指引行、页签四个分组名与「手动」标记等。沿既有 i18n 测试守护双语同步。

## 开源选型（REQ-20260909-015）

本单为既有自研模块的数据收敛与接线，无需引入新的开源库；复用项目已有依赖（espree 静态解析、litenvi-node lite 组件）。未使用开源库，不创建 licenses.md。

## 风险与边界

- **匹配口径变更的影响面**：清单对比的公开接口组不再自动归类（JS 入口文件、Swift target 目录落入「添加文件」候选），已发布版本的锚点还原、提示词与发布检查需求同步受影响——规格已确认（README SPEC-06「页签不再用自己的内置规则判定这四类」），受影响既有用例的修订清单见 test-cases.md。
- **迁移的一次性**：catalog 文件存在即不迁移（含损坏形态）——损坏时按空清单返回、不回写，避免覆盖人工修复；旧数据仍在旧文件里可人工找回。
- **只读四项的来源边界**：eslint 配置是可执行模块，只做静态 AST 解析（现行 `i_lintConfigTestDirs` 同口径）；解析失败按「未显式声明」取缺省值，不阻塞面板。
- **并发与原子性**：catalog 写入走 `i_writeJsonAtomic`（与声明存储同一原子替换机制）；检视生成只读，无并发写风险。
- **「所有代码」「构建代码」「界面代码」暂无消费方**（人工确认第 4 条与 README SPEC-01）：本单只做配置存在与展示，不为它们定义读取方。

## 实施记录：与 dev 的同步合并冲突解决（2026-12-25，AI 开发复工）

复工认领时系统把 dev 同步进条目工作区分支，四个文件与本单改动同域冲突；冲突按「两单语义叠加」逐一解决后以 `git merge --continue` 结论同步合并（合并提交 cb394636f，属工作区同步、非收口提交）：

- `case-dev-changes.mjs`：导入取并集——保留本单的 catalog 读取导入，保留 dev 侧 REQ-20261221-011 的受保护判定导入；REQ-20261220-009 的 declares 读取随本单退役删除（其「命中声明入逐笔配置」分支由本单 catalog 命中分支接替）。本单 catalog 命中的配置逐笔行与聚合 payload 配置行并入 011 的 `protected` 布尔（合并树同时满足 011 的受保护标记与排序）。
- `release-inspect.mjs`：导入取并集（`i_isSharedConfigPath` 随本单内置规则退役不再被本文件引用，从导入中去除）；011 的 protected 行标记保留，但收集范围按本单四组（skills/config/docs/api）+ 候选 extra 下发；`manual` 数据源用本单的 `f_manualListOf(catalog)`（页签「补充」标记与「移出」读 catalog 手动条目）。
- `app.js`：任务流程面板 = 任务设置 + 测试运行器（无 #trtDirs、带迁移指引，本单 SPEC-05）+ V1/V2 模式；「项目目录」面板 = REQ-20261224-003 的面板级标题与说明 + 本单八行分类表（`f_pdSectionHtml` 去掉分区级重复标题，避免与面板级标题重复）+ 003 迁入的「受保护路径」只读分区；`#settings-dirs` 面板渲染改用合并后的 `f_projectDirsPanelHtml`（003 的骨架函数，本单数据面挂接保持 `f_bindPdSection` / `f_pdEnsureLoaded`）。面板内并存两个分区时，003 既有用例以 `#settings-dirs .cx-config` 锁定「面板内恰一个配置卡」（strict mode 恰一断言）——受保护路径分区保留 cx-config 不动，本单分区改用专有类 `project-dirs-settings` 并在 style.css 与 `.cx-config` 同组规则承载同一卡片样式（不改任何既有用例与既有分区标记）。
- `build.js`：清单对比分组行为 = 本单四组（`DIFF_GROUPS`）+ 011 的「只看受保护」过滤与「受保护」徽标叠加；手动条目「补充」标记与「移出」按钮沿用本单 catalog 通道（`f_manualOf`，dev 侧 `f_manualMapOf` 不存在，不采用）；`diffHasProtected` 的组清单改四组。

解决后核验：`npm run lint` 通过；本单 6 个用例文件 19 例全绿；受合并影响的 003（项目目录面板骨架）、BUG-20261224-004（受保护路径迁位渲染）、REQ-20261221-011（清单对比受保护标记）及 test-cases.md 用例影响表点名的修订既有用例复跑核验（明细见 test-report.md）。

## 实施记录：第二次同步合并冲突解决（2026-12-25，合回冲突解决轮）

上报后 `loop mergeback` 同步 dev（至 f54e462c8，REQ-20261219-004「发布模块特性开关」）时与本单改动冲突：工作区分支已删除 `release-diff-declare-settings-req-20261220-009.test.mjs`（本单 SPEC-05 移除「清单对比补充文件」分区，该文件 5 例无对应界面），dev 侧 019-004 只在该文件辅助函数里预置发布模块开关。人工决定按删除解决；`git rm` 该文件后以 `git merge --continue` 结论同步合并（合并提交 88803fb51，属工作区同步、非收口提交，只含本次同步合并结论）。dev 对其余 12 个测试文件与 `lite-build-util.mjs` 的同类改动（辅助函数预置发布模块开关）完整保留，与 dev 版本逐字一致。

合并后复核与叠加修正（详见 test-cases.md 开发随动修正 ⑤⑥ 与「遗留」条、test-report.md 本轮一节）：

- `app.js` / `i18n.js` 自动合并结果复核无逻辑问题：设置页任务流程面板（SPEC-05 调整后）+ 「项目目录」面板 + 「模块开关」面板（019-004）并存，左栏八类分区；`setView` 经 `components.moduleFlagEnabled` 守卫发布视图；i18n 两单词条为并集。
- 019-004 的开关默认（标准模式不渲染「发布」页签）使本单 SC-09 / SC-11 打不开页签：走用例之外的装配层缺省——lite-board.mjs 新增 `i_setDefaultStorageSeed`（文件级 localStorage 缺省种子，用例显式传入时以其为准；node:test 每文件独立进程，只影响声明它的文件），本测试文件模块顶层声明显式开启发布模块，沿 019-004 在 lite-build-util i_openBuild 的同款缺省口径；各用例标题与正文一字未动。
- 019-004 新增「模块开关」第八分区使三个既有用例的设置左栏「恰七类入口」断言过期（003 面板 SC-01、settings-homepage-offline HP-OFFLINE-01、settings-layout SC-SETTINGS-LAYOUT-01；019-004 合入时漏更，dev 现网即红）。本轮曾按「新增分区由该单修订既有计数用例」惯例代为修订为八类，被上报用例保护检查拦下（已确认用例开发阶段不得修改），已按系统指引把三个用例逐字恢复认领时版本——红的状态与 dev 现网一致，留待 019-004 归属侧或分析阶段修订，不在本单范围内处理。
- 本单分区 HTML 此前同时带 `task-settings` 与 `project-dirs-settings` 类，合并后与 dev 侧用例并存会破坏 settings.test.mjs SC-SETTING-03 以 `.task-settings` 全局唯一定位任务流程分区的 strict mode 语义：分区去掉 `task-settings`，`ts-block` 间距经 style.css `.project-dirs-settings .ts-block` 同组规则承载（实现侧缺陷修正，不改用例；修正后 settings.test.mjs 全绿）。

解决后核验：`npm run lint` 退出码 0；本单 6 文件 19 例全绿；settings.test.mjs 全绿；三个恢复原版的既有计数用例如实在报告里记为失败（dev 现网同红、非本单引入）。
