# 设计 — REQ-20261225-005 「对外接口文件」默认行读取 package.json 入口清单

> 由 Agent 在分析阶段补充（2026-12-25），人可随时批注。

## 背景

「对外接口文件」分类有两个消费方：设置「项目目录」面板（默认行）与发布清单对比（api 组）。
两者目前都不读 `package.json`（面板默认行只有一句固定说明，清单对比里入口文件改动落未归类候选）；
代码检视报告另有一套更宽的入口判定，同一个项目里「哪些文件是对外接口」有两套答案。本单让面板与
清单对比都从 `package.json` 的 `exports` / `bin` / `main` / `types` 取默认入口清单。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

**本单未引入新的开源库**：识别逻辑是对一份已解析的 JSON 取四个字段、按扩展名与存在性过滤、按 `*` 通配
展开（`*` 匹配任意字符，含 `/`，与 Node exports 子路径模式的 `*` 语义一致），核心约几十行纯函数；现有
npm 生态里没有只做这件事且值得为此新增依赖的轻量库，glob 类库（如 minimatch）依赖面更大而收益仅在
通配展开一处，引入成本高于自研，故沿项目既有写法自研，不新增依赖、不建 licenses.md。

### 数据流与改动面（全部在 scripts/lib / scripts/web，无公共接口变更）

公共接口判定口径：本单不改技术栈栈目录契约方法，也不改 `lang-router.mjs` 门面导出（清单
`arch/stack-public-api.json` 无涉）；`scripts/lib/project-dirs-store.mjs` 的 i_ 函数是包内协作接口，
不属公共接口，按需调整签名不算公共接口变更。

1. **project-dirs-store.mjs（唯一数据源）**
   - 新增内部函数：读一份 `package.json` 内容 → 按 SPEC-01 收集候选路径（四字段，字符串直接取，
     对象 / 数组逐层取字符串值）→ 按 SPEC-02 对含 `*` 的候选用「文件清单 + 存在性」展开 → 按 SPEC-03
     过滤（扩展名白名单、文件必须存在、目录不列）→ 排序去重，返回对外接口默认条目路径数组。
   - 工作区形态：文件清单与存在性从内存卷（lite-fs）读 `root`（沿用既有 `f_SKIP_DIRS` 跳过
     node_modules / .git / .build / agent-team-board）。
   - `i_projectDirsView`（设置面板数据层）：把上面结果填进 `categories.api.defaults`（条目形态与其他
     文件类一致 `{ path, type: 'file' }`）；识别结果为空（无 package.json、清单损坏、四个字段都没产出
     条目）时 `categories.api.defaultsNote` 置为说明句文本「未从 package.json 识别出对外接口入口，
     可手动添加」，识别出条目时不置 note（删除现在无条件 `defaultsNote = true` 的写法）。
   - `i_projectDirsCatalog`（清单对比与检视共用的匹配层）加一个可选参数（如
     `opts.apiEntries`）：传入了就用它作 `defaults.api.entries`（具体路径条目，`match` 保持 null，
     现有 `i_matchProjectDir` 对 entries 的匹配逻辑原样生效）；不传保持现状（api 默认行空）。
     **代码检视（case-dev-changes）调用时不传**，检视报告判定一个字不变（README「不在本次范围」）；
     **清单对比（release-inspect）调用时传入**。
2. **release-inspect.mjs（清单对比）**
   - 未发布版本（live）：按工作区 `package.json` 算入口条目传入 catalog（与 config / docs 默认行
     同读工作区的现状口径一致）。
   - 已发布版本（精确 / 近似锚点，BUG-20261218-021 的锚点解析结果可直接用）：用 `git show
     <版本标签>:package.json` 读「当时」的清单内容（lite 与真实 git 同支持），用 `git ls-tree
     --name-only -r <版本标签>` 取该提交的文件清单做存在性判定与通配展开；工作区当前清单不参与。
     锚点无法还原（unavailable）时不做对比，四组为空，与现状一致。
   - `f_releaseDiff` 本身不改：分组仍走 `i_matchProjectDir`，api 组因 defaults 有条目而命中入口文件；
     手动条目整体优先于默认条目的既有优先级不变（手动文件条目 → 手动目录条目 → 默认文件 → 默认目录）。
3. **web/app.js + web/i18n.js（设置面板）**
   - `f_pdRowHtml`：说明句不再硬编码旧文案，直接渲染服务端下发的 `cat.defaultsNote` 文本（f_esc 转义）；
     服务端不置 note 时该行不渲染说明句。默认条目渲染复用现有 `[data-pd-default]` 通道，无 ×。
   - 对外接口文件行（仅 api）手动行去重显示：渲染手动草稿时过滤掉与默认条目同路径的文件条目
     （形态为 file 才可能重复）；这是显示形态去重，`state.pd.draft` 与 catalog 存储不动，保存仍提交
     完整草稿。想移除这条隐藏的手动条目，走清单对比页签该文件行上的「移出」（同一 remove 接口）。
   - i18n.js：新增说明句的英文词条（键 = 中文原文「未从 package.json 识别出对外接口入口，可手动添加」，
     EN 值拟为 "No public interface entries identified from package.json; add entries manually"）；
     旧说明句词条「默认规则按代码符号自动判定，没有固定清单」随文案下线一并移除（改后无消费方）。
4. **消费方边界核对（四道检查步骤一的影响通道结论）**
   - 设置面板默认行：SPEC-04 / SPEC-05 用例覆盖。
   - 清单对比 live / 已发布锚点：SPEC-06 用例覆盖（含近似锚点同口径）。
   - 变更分析提示词（`i_releaseDiffPrompt`）：与页签同一个 `f_releaseDiff` 结果，入口文件进 api 组后
     提示词的「对外接口文件」组随之列出入库文件，属 SPEC-06 同源推论，由 SPEC-06 用例一并断言。
   - 发布检查需求说明（bug-20261220-015 通道）：同样消费 f_releaseDiff 四组，随 SPEC-06 同步，无独立改动。
   - 代码检视报告（case-dev-changes）：catalog 调用不传 apiEntries，判定不变；场景登记记处置（UC-01）。
   - 测试目录解析（commit-store 只读 `i_readProjectDirs` 手动条目）与页签「补充」标记 /「移出」
     （f_manualListOf 只读手动条目）：不读 api 默认行，不受影响。
   - config / docs 默认行、保存校验（跨分类重复拒绝）、页签「补充」标记：不动。

### 测试装配口径

- 用例放 `scripts/tests/ui/setting/`（面板）与 `scripts/tests/ui/build/`（清单对比），
  真实页面黑盒：lite 装配（内存卷 + 内存 Git + 真实服务端），经 `i_openSettings` / `i_openBoard`
  进入面板与发布页签；分组结构兼经 `GET /api/build/release-diff` 独立观测（与既有
  `project-dirs-release-diff-req-20261221-004.test.mjs` 同装配）。ui 分区入口：`atb serve` 启动、
  首页 `/`，helper 链 i_openBoard → i_seedGitRepository（lite-board）/ i_openSettings（setting_util）。
- 已发布版本夹具沿 `release-diff-released-bug-20261218-021.test.mjs`：发布变更 → main 快进合并 →
  打版本标签 → 播种发布运行账本（frozen.mainSha）→ 发布后 dev 前进（改工作区清单，验证不用当前清单）。
- 测试状态（2026-12-25 交回分析修订后）：开发已在停放工作区完成实现（project-dirs-store.mjs /
  release-inspect.mjs / app.js / i18n.js）；11 条登记用例（SC-01 ～ SC-11）全部实测通过，
  `npm run lint` 0 错误 0 警告。其中 SC-08 预期 4 经交回分析修正——期望值误带「M 」状态前缀，
  与取值 `row.path`（原始路径）矛盾，实现契约本身正确、实现未改，期望改为原始路径后转绿；
  其余 10 条用例逐条复验通过，相邻 5 份「不修订」回归文件（017 / declares / 015 / 021 / 024）复核通过。

## 风险与边界

- **两套口径并存**：代码检视的入口范围比本单宽（含 hooks JSON 引用脚本、bin/ 下文件、根与 scripts/
  的 .mjs）且只认 .mjs、不展开通配；本单不改它，两套答案继续并存，是否统一另行登记。
- **扩展名白名单会滤掉无扩展名入口**：如本仓库 `bin` 值 `bin/atb` 无扩展名，不进默认清单——按 SPEC-03
  执行，是有意取舍，不是缺陷。
- **通配展开以实际文件为准**：`*` 跨路径段（与 Node 子路径模式一致），展开扫描跳过 node_modules 等
  f_SKIP_DIRS；模式写得过宽（如 `"./*"`）可能展开大量文件，属用户清单写法问题，不做上限拦截。
- **显示去重的可发现性**：与默认清单重复的手动条目在面板隐藏后，面板内无 × 可删；移除走清单对比页签
  「移出」（该行仍带「补充」标记）。默认清单随 package.json 变化后，隐藏的手动条目会重新出现在手动行。
- **已发布版本的通配展开依赖版本标签可达**：标签不可达时锚点解析已按「无法还原」处理（BUG-20261218-021
  既有提示），本单不新增分支。
- **i18n 词典生命周期**：旧说明句词条删除前确认全仓无其他消费方（当前仅 app.js 一处硬编码 + 词典一条 +
  004 面板用例一处断言，用例随本单修订）。

### 复工实施记录（2026-12-25 第二次认领）

认领同步 dev（71b27e5ac）出现两处冲突，均为「本单改动 ∥ dev 上其他条目改动」落在同一区域叠加所致，
已按两侧已确认口径拼合解决，实现与用例正文零改动：

- `scripts/lib/project-dirs-store.mjs` `i_projectDirsView` 注释块：取本单 api 默认行说明
  （SPEC-04 / SPEC-05）+ dev 的七分类措辞（REQ-20261225-004 移除「所有代码」行）；
  BUG-20261225-009 的看板数据目录排除（f_isBoardDataPath）已随自动合并保留。
- `scripts/tests/ui/setting/project-dirs-panel-req-20261221-004.test.mjs` `testRowDisplayRules`
  文档注释块：取 dev 的七行形态输入（无所有代码条目）+ 本单 SC-10 新文案与修订标记；
  用例正文体（种子与断言）随自动合并已是该形态，本步只对齐注释。
- 合并未由 worker 手工 commit：解方 `git add` 暂存后，上报时系统「上报前保存现场」提交自然完成
  这笔合并（临时现场提交，合回软重置后按 doc / test / 业务分组重提，不进 dev 线性历史）。

同步后实测：`npm run lint` 0 错误 0 警告；本单 4 份用例文件 18 条与影响表点名 5 份回归 16 条全部
通过；两份新增文件各单跑 5 遍全过，setting 同族 4 文件并行 20 条、build 同族 3 文件并行 13 条全过
（SC-08 取分析修订后的期望值，未改用例）。
