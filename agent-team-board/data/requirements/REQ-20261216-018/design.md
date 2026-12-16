# 设计 — REQ-20261216-018 清单对比的文件识别规则改为：技术栈默认规则读项目配置 + 接入者补充声明，补充项跨版本沿用

> 由 Agent 在 /dev 开发前补充，人可随时批注。本节以下为开发阶段（dev-3，run-20261216-1122）补写的实施记录。

## 背景

版本计划的「清单对比」页签把 dev 相对 main 的变更文件分成 配置变更 / 公开接口变更 / 产品文档变更 三类。原实现（`scripts/lib/release-inspect.mjs`）靠一张写死的路径表判断，这张表描述的是 ATB 自己仓库的样子，换任何项目三类基本都显示「无变更」且无提示（REQ-20261216-002 的整改清单第九节、BUG-20261216-018 都记录了这个问题）。

## 方案

**开源选型**：本单未引入新的开源库——规则读取是对自有清单文件（package.json / Package.swift）的文本与 JSON 解析，Node 内置能力足够，无合适且必要的第三方库可复用，故自研（理由：「无合适库的原因」——识别规则与 ATB 业务语义强耦合，通用库不提供此类能力）。

### 数据与归属

- 三类识别从「写死的路径表」改为两来源合并：**技术栈默认规则**（现读项目配置文件）+ **手动补充声明**（用户在页面添加，按项目落盘）。
- 补充声明存 `<dataDir>/runtime/builds/release-diff-declares.json`（runtime 不进 git）：`{ updatedAt, files: { "<仓库根相对路径>": { category, addedAt } } }`。不绑定版本计划——任一版本添加，之后的版本都带上（SPEC-06）；页面上「移出」才删除。
- 损坏 / 缺失按空清单处理，不阻塞清单对比；下次保存整体覆盖重建。

### 技术栈默认规则（`scripts/lib/release-inspect.mjs`）

- **JS / TS（SPEC-03）**：读根 `package.json`。公开接口 = `bin`、`main`、`exports` 指向的入口文件（exports 递归取字符串叶子，去掉 `./` 前缀）；配置 = package.json 本身、四种锁文件、`eslint.config.*`、`.mcp.json`、`.prettierrc*`、`tsconfig.json`；产品文档 = `files` 里列出的 Markdown 条目优先（`!` 负向条目跳过，目录 / 通配不展开——目录里的具体文件由用户手动补充），没有 files 或其中没有 `.md` 时回退 npm 默认（根级 `README*` / `CHANGELOG*` / `LICENSE*`）与现行七类文档名。JSON 解析失败 → 该栈默认规则整体不生效并给出提示，不中断页面。
- **SwiftPM（SPEC-04）**：递归收集 Package.swift（根与子目录，深度 ≤ 3，跳过 node_modules / .git / .build），每份清单各出一套规则、路径带包目录前缀。公开接口 = `executableTarget` 的目录 + `.product` 里 library 对应的 target 目录（目录即前缀，目录下改动都算）；目标目录显式 `path:` 优先，缺省 `Sources/<name>`。配置 = Package.swift、Package.resolved（真实存在才计入）；清单文本含 `atb-lintest` 时再加 `.atb-lintest.yml`、`.swiftlint.yml`。产品文档 = README.md、CHANGELOG.md、LICENSE*。解析失败判定（无 Swift 解析器，做两件可靠的事）：缺 `swift-tools-version` 声明，或字符串 / 注释以外括号不配对 → 该清单规则整体不生效并提示。
- **合并（SPEC-01）**：单路径归类顺序 = 手动补充（用户分类优先）→ 默认规则 config → api → docs（JS 先、Swift 后）；全不命中返回 null，不进三组，但进响应的 `extra`（「添加文件」面板的候选清单，SPEC-05 的数据来源）。

### 接口

- `GET /api/build/release-diff` 响应扩展：`groups`（三类，不变）+ `extra`（未归类变更文件，[{path,status}]）+ `manual`（补充清单 [{path,category,exists}]，exists=false 即「仓库中暂无此路径」）+ `stack`（{js,swift,recognized,notices,hint}，hint 为 SPEC-08 提示文案、notices 为逐清单解析失败提示）。
- 新增 `POST /api/build/release-diff/declare`（{paths, category}，添加 / 改分类）与 `POST /api/build/release-diff/undeclare`（{paths}，移出）。路径校验只收仓库根相对路径（`/`、盘符、`..` 段拒绝，400），空清单与非法分类 400。

### 界面（`scripts/web/build.js` + `actions/build.mjs` + `style.css`）

- 页签说明行右侧新增「添加文件」按钮；面板内联在页签底部（分类单选 → 勾选候选 / 手填路径 → 添加 / 取消），分组标题旁「＋」进入面板时预选该组分类（SPEC-05）。手填支持逗号 / 换行分隔多个路径。
- 手动补充的行带「补充」标记（悬停「手动添加 · 所属分类」）与「移出」按钮；移出经 undeclare 后强制刷新清单对比（SPEC-07）。
- `stack.hint` / `stack.notices` 以弱化警示条展示在页签顶部（SPEC-08 与异常流程），不再静默显示「无变更」。
- 文案集中在 `scripts/web/i18n.js` 中英同步（EN 静态词条 + EN_DYNAMIC 插值词条「手动添加 · ◇」等）。

### SPEC-09 与 ATB 自身仓库

写死的路径表（`f_isConfigPath` / `f_isApiPath` / `f_isDocsPath`）已删除。ATB 自身需要的额外路径不再由代码承担：合回后由人工在清单对比页面手动添加一次（`.claude-plugin` / `.codex-plugin` / `.zcode-plugin` 的 plugin.json 与 marketplace.json、`commands/`、`hooks/hooks.json`、`scripts/atb.mjs`、`skills/`、根目录 `API*.md`、`plugin/skills/` 等），作为 SPEC-06 的第一个实例，即可覆盖 BUG-20261216-018 列出的全部漏项。这是页面操作（runtime 数据按项目本地留存），不随代码合回自动发生——**需要人工在做板操作一次**。

## 风险与边界

- **受影响的既有用例（已由分析修订，2026-12-16）**：`scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs` 的 SC-01 / SC-02 断言删除前的写死行为，与本单已确认规格（SPEC-01 / SPEC-05 / SPEC-09）直接冲突，开发阶段实测双双失败（SC-01 断言 commands/ 恒进公开接口；SC-02 断言未归类文件在整个响应中不可见——而 SPEC-05 要求 extra 列出未归类候选）。已确认用例保护禁止开发修改旧用例，按流程交回 AI 分析阶段；分析已按规格修订两例预期（方法名不变，旧引用照常可解析）并复测全绿，修订留档见 test-cases.md 文末「与既有用例的冲突说明与修订留档」。除该文件外，反查其余用例文件（release-info-tabs 等）不依赖旧分类行为。
- **与并行条目的合回顺序**：BUG-20261216-018（dev-4）按旧口径扩写同一路径表白名单；本单合回后该表已删除，其改动与本单在 `release-inspect.mjs` 上可能产生合并冲突，届时以本单规格（SPEC-09 删除写死表）为准解决，Bug 的漏项由 SPEC-09 的手动补充承接。
- **识别范围**：Java、Python 等其他技术栈本单不做（README 已确认）；`files` 里的目录 / 通配条目不展开，目录下的具体文档由用户手动补充。
- **测试候选里的看板自产文件**：创建版本计划会自动创建「发布检查需求」，其条目文档随系统提交进 dev、默认未归类、如实出现在 extra 候选里；属真实行为（生产界面上就是普通候选），测试断言按过滤 `agent-team-board/` 前缀处理。

## 验证记录（2026-12-16，工作区）

- `npm run lint`：0 错误 0 警告。
- 本单关联用例 18/18 绿：服务端契约 `release-diff-rules-req-20261216-018.test.mjs` 13/13；页面契约 `release-diff-add-files-req-20261216-018.test.mjs` 5/5（单跑循环 3 遍全绿；与相邻同族 release-info-tabs、release-diff-rules 并行一次 24/24 全绿）。
- 既有用例 `release-diff-req-20261215-004.test.mjs`：开发阶段 2 例红（SC-01 / SC-02，原因见上）；2026-12-16 分析修订轮按本单规格修订两例后 2/2 绿，与本单三个清单对比用例文件并行跑 20/20 绿（修订明细见 test-cases.md 文末留档）。

> 注意：以上记录只对停放前的 dev-17 实现有效。2026-12-16 合回 dev 时发生同步冲突（见下节），冲突已于 2026-12-17 开发轮解决并复测（见文末「开发轮冲突整合与复测」）。

## 合回冲突与整合交接（2026-12-17 分析轮）

### 发生了什么、为什么

2026-12-16 dev-17 上报（run-20261216-1134）后合回 dev 时同步冲突，账本记录冲突文件为 `scripts/lib/release-inspect.mjs`、`scripts/web/actions/build.mjs`、`scripts/web/build.js`，目标分支 dev 未更新；工作区停放时把冲突现场原样提交进分支（停放提交 06e44ac4b 内含未解决冲突标记），随后人工把条目退回已接受交回分析。

冲突的成因是时间差：本单实现基于 12-16 上午的 dev 完成，走完上报流程期间，dev 又合入了 REQ-20261216-016（清单对比改左文件列表、右差异详情）、REQ-20261216-014（变更记录 markdown 渲染）、REQ-20261214-013（发布远端地址展示）等对同三个文件的改动。两边对同一段清单对比 UI 各有一套写法，合并时产生冲突。

### 当前工作区状态（事实）

三个实现文件都残留 `<<<<<<< HEAD` / `>>>>>>> dev` 冲突标记：HEAD 侧是本单功能（技术栈默认规则、手动补充声明、添加文件面板），dev 侧是 REQ-20261216-016 的新布局等改动。冲突未解决前看板服务无法启动，本单 18 例与关联既有用例全部在装配阶段失败——这是装配阻塞，不是有效红灯，也不能当作实现回退的依据。本轮分析未改任何测试文件与登记引用（18 例引用与领取记录逐字一致），冲突解决后的复测与必要的用例修订在人工决策后的下一轮完成。

### 整合契约（冲突解决必须同时保住两边）

**dev 侧（REQ-20261216-016 及之后已合入的改动）**：清单对比左列表右详情布局（`.bld-diff-split`、`.bld-diff-grp-h` 分组标题、`.bld-diff-file[data-diff-file]` 文件行、右栏 `.bld-diff-dd-*` 详情与 `dv-row` 差异行）、变更记录 markdown 渲染、发布远端地址展示。这些是 dev 已合入的行为，解决冲突不得回退。

**本单侧（REQ-20261216-018 新增的行为）**：服务端动作响应带 `extra` / `manual` / `stack` 字段与 `declare` / `undeclare` 接口；页面保留本单用例钉住的交互属性与元素——`[data-diff-addopen]` 添加入口、`[aria-label="添加文件到清单"]` 面板、`[data-diff-add-file]` 候选勾选、`[name="bldDiffAddCat"]` 分类单选、`[data-diff-add-go]` 提交、`#bldDiffAddManual` 手填输入、`.bld-diff-manual`「补充」标记、`[data-diff-remove]`「移出」按钮、`stack.hint` / `stack.notices` 提示条。

**验收合同**：test-cases.md 登记的 18 例就是整合后的验收标准——冲突解决以让它们全部跑绿为准，不得删改用例迁就实现。18 例断言的都是本单确认规格（SPEC-01 ～ SPEC-09）与 016 布局的并存行为，两者语义上不冲突；只要整合时保留上列属性与字段，页面用例不需要改写。

### 人工决策与开发轮交接（2026-12-17）

**决策记录**：上一轮分析就「合回冲突由谁解决」经 refine hold 提请人工决策，人工于 2026-12-17 在看板作答，选 **②：按系统原回执口径退回开发轮，由开发在工作区解决冲突后重新上报**。人工理由要点：分析阶段不改业务源码是硬约束，冲突整合属实现工作归开发轮；本文件已含整合契约，test-cases.md 的 18 例登记用例即整合验收合同，开发按此实施即可，分析侧无需续跑复测。

**开发轮执行清单**（按顺序）：

1. **恢复现场**：领取本条目后复用原工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-018`（分支 `atb/REQ-20261216-018`，含停放提交 06e44ac4b——内有三个文件的冲突标记——与分析文档提交）。工作区失效时按看板提示先恢复；源码、测试与条目文档都只写在这个工作区里。
2. **解决冲突**：按上文「整合契约」消除 `scripts/lib/release-inspect.mjs`、`scripts/web/actions/build.mjs`、`scripts/web/build.js` 三处冲突标记。dev 侧（REQ-20261216-016 左列表右详情布局、变更记录 markdown 渲染、发布远端地址展示等已合入行为）与本单侧（`extra` / `manual` / `stack` 响应字段、`declare` / `undeclare` 接口、添加文件面板、补充标记与移出、stack 提示条，及整合契约列出的全部交互属性）两边功能同时保留，不得回退任何一侧。
3. **复测验收**：冲突解决后以 test-cases.md 登记的 18 例（`release-diff-rules-req-20261216-018.test.mjs` 13 例 + `release-diff-add-files-req-20261216-018.test.mjs` 5 例）与既有修订用例（`release-diff-req-20261215-004.test.mjs` 2 例）为验收合同复测，须全部跑绿；另跑 `npm run lint` 须 0 错误 0 警告。不得删改用例迁就实现；怀疑用例本身写错时走 `atb return-analysis` 交回分析，不自行改用例。
4. **重新上报**：按收尾规则 `atb report REQ-20261216-018 …` → 系统自动收口合回 dev。合回成功后按上文「SPEC-09 与 ATB 自身仓库」的说明，由人工在清单对比页面把 ATB 特有路径手动添加一次（页面操作，不随代码合回自动发生）。

分析侧本环节到此收尾：不再续跑复测，后续以开发轮结果为准。

## 开发轮冲突整合与复测（2026-12-17，dev-k）

按人工决策选②与上文四步清单执行，冲突已全部消除、复测通过并重新上报。

### 三处冲突怎么解的（两侧功能都保留）

- **`scripts/lib/release-inspect.mjs`**：dev 侧相对 018 的基底在该文件上没有新增改动（冲突纯属 HEAD 整文件重写旧实现所致），两处冲突均取本单侧——旧写死路径表（`f_isConfigPath` / `f_isDocsPath` / `f_isApiPath`）按 SPEC-09 删除，保留技术栈默认规则引擎与手动补充声明。
- **`scripts/web/actions/build.mjs`**：`ensureReleaseDiff` 取并集——保留本单的 `force` 强刷参数与 `extra` / `manual` / `stack` / `panel` 缓存字段，补回 016 侧的 `collapsed` / `expanded` 界面状态字段；导出清单取并集（dev 侧 `selectDiffFile` / `retryDiffFile` / `toggleDiffGroup` / `expandDiffSegment` + 本单七个面板/补充动作；`toggleDiffFile` 已被 016 的 `selectDiffFile` 取代，随旧实现一并删除）。
- **`scripts/web/build.js`**：以 016 的左列表右详情布局为基底，把本单交互全部并上——页签右上「添加文件」（`data-diff-addopen`）与 `stack.hint` / `stack.notices` 提示条放进页首行；分组折叠头旁绝对定位「＋」（`data-diff-addgroup`，不改变 016 的分组头 DOM，折叠状态读父元素的约定不受影响）；文件行包一层 `bld-diff-filerow`，手动补充的行带「补充」标记与「移出」；「添加文件」面板（含全部交互属性）内联在分栏下方。整合中新加的 DOM 曾把 016 布局用例 SC-03 钉住的「`data-diff-grp` 父元素带 `aria-expanded`」破坏，已改为加号绝对定位方案修复。

### 复测结果（验收合同全绿）

- `npm run lint`：0 错误 0 警告。
- 本单登记 18 例（服务端 13 + 页面 5）+ 既有修订 2 例（`release-diff-req-20261215-004`）＝ 20/20 绿；四文件并行（含 release-info-tabs）26/26 绿；页面用例单跑循环 3 遍全绿（DOM 修复后再跑一轮）。
- dev 侧已合入行为抽查：016 布局用例 SC-02 ～ SC-04 绿（布局、语义渲染、折叠、错误重试都在），REQ-20261216-014 markdown 渲染 2/2 绿，REQ-20261214-013 远端地址展示 4/4 绿。

### 遗留的跨单用例冲突（不属本单验收合同，待分析处置）

本单 SPEC-09 有意删除写死路径表，两个已合入条目的用例仍按旧白名单断言，合并后无法同时成立（与此前 REQ-20261215-004 两例的修订同性质，归分析轮按各单规格修订）：

- `release-diff-layout-req-20261216-016.test.mjs` SC-01：夹具 `commands/release.md` 旧断言进公开接口变更，现按 SPEC-09 留在 extra（该用例其余布局断言不受影响，SC-02 ～ SC-04 全绿）。
- `release-diff-bug-20261216-018.test.mjs` 3 例：整条钉住旧白名单扩充行为（`.codex-plugin` 清单、`plugin/skills/`、根 `API-bin*.md` 默认归类），与 SPEC-09 直接冲突；Bug 的漏项按设计由 SPEC-09 的页面手动补充承接（见上文「SPEC-09 与 ATB 自身仓库」的人工步骤）。
