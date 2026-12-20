# 测试用例 — BUG-20261217-016 浏览器页签标题去掉 ATB 和 beta，仅保留当前项目

> v2（litenvi-node）分析登记（2026-12-19，run-20261219-024820-e736）：本单不新增用例文件——页签标题
> 的行为矩阵与既有用例一一对应，全部 7 例为**修订后的既有真实行为用例**（REQ-20261216-010 与
> REQ-20261210-007 两个标题用例文件），按本单规格修订预期值后登记为本单新行为的红灯用例。
> 登记时实现未合入，7 例全部为有效断言红灯（ERR_ASSERTION，非超时/环境错误）：收敛轮询同时接受
> 修订前终态（「ATB · 项目名 beta」等）与修订后终态，红灯落在「恰为项目名 / 固定全名」断言上。
> 未选中项目的固定文案「Agent Team Board」来自人工作答（2026-12-19 第 1 轮挂起 q1 答复：未选项目、
> 首次加载尚未选中、没有项目或项目读取失败时显示固定标题「Agent Team Board」，产品正式全名、不带
> beta；不留空——空标题会让浏览器页签显示页面地址，难以辨认页面归属）。护栏用例不登记。

## 用例统计

总数 7 例（5 个测试方法于 serve-project-title-req-20261216-010.test.mjs + 3 个测试方法于
serve-beta-title-req-20261210-007.test.mjs；其中 SC-01 与 SC-05 的 beta 半程同形态互为回归、SC-03 与
SC-06 同为语言无关回归），全部为真实行为用例（真实 serve 入口 + 共享真实浏览器观测 `document.title`，
静态标题经 GET / 回包观测，健康故障经 lite-server 服务端故障注入），无未实现占位、无护栏例、无环境失败计通过。

| # | 用例 | 对应预期行为 | 文件 / 方法 | 状态 |
| -- | ---- | ------ | ---- | ------ |
| SC-01 | beta 看板页签标题仅「beta-board」 | EXPECT-01 | scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs / testTitleShowsProjectNameInBetaMode | 红灯（ERR_ASSERTION） |
| SC-02 | 切换项目后页签标题仅显示新项目名 | EXPECT-02 | 同上 / testTitleSyncsOnProjectSwitch | 红灯（ERR_ASSERTION） |
| SC-03 | 中英文切换后页签标题不变 | EXPECT-03 | 同上 / testTitleStaysAcrossLanguageSwitch | 红灯（ERR_ASSERTION） |
| SC-04 | 无选中项目标题「Agent Team Board」且静态首页标题同步 | EXPECT-04 | 同上 / testTitleWithoutProjectFallsBackToAtb | 红灯（ERR_ASSERTION） |
| SC-05 | beta 与默认看板页签标题均为项目名（双模式对照） | EXPECT-01 | scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs / testBoardTitleShowsBetaOnlyInBetaMode | 红灯（ERR_ASSERTION） |
| SC-06 | beta 看板语言切换后页签标题不变 | EXPECT-03 | 同上 / testBetaTitleKeepsBetaAfterLanguageSwitch | 红灯（ERR_ASSERTION） |
| SC-07 | 健康读取失败与恢复期间页签标题仅跟随当前项目 | EXPECT-05 | 同上 / testBetaTitleDropsBetaWhenHealthUnavailable | 红灯（ERR_ASSERTION） |

**登记时实测红绿结果**（在条目工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-016 执行）：

- `node --test scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs`：4 tests / 0 pass / 4 fail / 0 cancelled，全部 ERR_ASSERTION——SC-01/02/03 红在「仅项目名」断言（实际「ATB · beta-board beta」「ATB · proj-alpha beta」等旧格式），SC-04 红在静态标题断言（实际「ATB」）；两次单跑结果一致。
- `node --test scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs`：3 tests / 0 pass / 3 fail / 0 cancelled，全部 ERR_ASSERTION（实际标题均为「ATB · beta-board beta」旧格式）。
- `node node_modules/eslint/bin/eslint.js scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs --max-warnings 0`：0 错误 0 警告。

### 用例影响与修订说明（改动入口的反查留痕）

本单改变页签标题的基础格式（`scripts/web/i18n.js` 标题绘制链 `f_paintTitle` 与 `scripts/web/index.html`
静态 `<title>`），beta 字样整体退出标题。按被改入口反查全部观测方：

- **`document.title` / 首页 `<title>` 的测试观测面全仓仅两个文件**：`page.title()` 与看板静态标题断言全仓仅 `serve-project-title-req-20261216-010.test.mjs` 与 `serve-beta-title-req-20261210-007.test.mjs` 两个文件（`scripts/tests/ui/` 其余 4 处 `<title>` 命中均为各用例自带演示页夹具的自身标题，与看板页签标题无关）。两个文件的全部 7 例都断言被本单废止的旧格式，**全部修订、无保留**；除此之外无其他用例断言页签标题，不受影响。
- **方法名与文件名不变**：7 例的文件名与测试回调名保持原样，REQ-20261216-010 / REQ-20261210-007 条目文档里的 code-ref 引用块（按 path + method 定位）继续可解析；两单 test-cases.md 中的用例标题与预期值为登记时的历史记录，当前断言以本单修订后的用例为准。
- 修订后的用例同为开发验收红灯：轮询收敛观察同时接受修订前 / 修订后终态（红灯为断言失败而非超时），实现合入后 7 例应全部转绿。

**第 2 轮交回分析裁决（2026-12-19，run-20261219-032902-3f8f）**：开发交回——实现已完成（其余 6 例全绿、lint 全绿），仅 SC-01 红，红因是用例断言自相矛盾：预期 3 断言标题恰为「beta-board」（项目名本身含 beta 字符），预期 4 又断言标题不含「beta」子串，两条不可能同时成立（实测失败信息「标题不应含「ATB」「beta」或旧品牌字样，实际「beta-board」」）。裁决为**用例断言笔误、实现无误**：本单规格的本意是「ATB · 」品牌前缀与「 beta」模式后缀（外加旧品牌全名）退出标题，从未要求项目名不能含 beta 字符。按此修订 SC-01 预期 4 断言为格式标记级否定（不含「ATB · 」前缀、不以「 beta」结尾、不含旧品牌「智能体团队看板 / Agent Team Board」字样），并同步本节上方 SC-01 用例说明与 README 验收条件中同一处「不含「beta」」的矛盾表述；SC-02～SC-07 及两文件其余断言核查无同类矛盾（均为「恰为项目名」等值断言，负面表述均写作前缀/后缀口径）。修订后实测：`node --test scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs` 4 tests / 4 pass；`node --test scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs` 3 tests / 3 pass；两文件 `eslint --max-warnings 0` 0 错误 0 警告（均在条目工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261217-016 执行）。用例统计与具体用例中的预期表述以本轮修订后为准。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| -- | -- | -- | -- | -- | -- |
| REQ-20261216-010 SC-01 beta 看板标题 | serve-project-title-req-20261216-010.test.mjs / testTitleShowsProjectNameInBetaMode | EXPECT-01：标题「ATB · 项目名 beta」→ 恰为项目名 | 期望值「ATB · beta-board beta」→「beta-board」；新增「无 ATB / beta / 旧品牌字样」否定断言；徽标共存断言保留 | 修改（预期值随新格式更新；收敛轮询接受新旧两终态） | `node --test scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs` |
| REQ-20261216-010 SC-02 切换同步 | 同上 / testTitleSyncsOnProjectSwitch | EXPECT-02：项目名段更新 → 标题恰为新项目名 | 期望值「ATB · proj-alpha/beta beta」→「proj-alpha」「proj-beta」 | 修改（同上） | 同上 |
| REQ-20261216-010 SC-03 语言无关 | 同上 / testTitleStaysAcrossLanguageSwitch | EXPECT-03：语言切换标题不变，「保留 beta 字样」口径取消 | 期望值「ATB · beta-board beta」→「beta-board」（三步一致） | 修改（语言不变性断言保留，期望值更新） | 同上 |
| REQ-20261216-010 SC-04 无选中项目 | 同上 / testTitleWithoutProjectFallsBackToAtb | EXPECT-04：「ATB beta」回退 → 固定「Agent Team Board」；静态 `<title>`「ATB」→「Agent Team Board」 | 静态标题断言改「Agent Team Board」；默认项目落定基线改「mock」；空态期望改固定全名 | 修改（回退文案按人工作答改为产品正式全名，不留空） | 同上 |
| REQ-20261210-007 SC-01/SC-02 双模式对照 | serve-beta-title-req-20261210-007.test.mjs / testBoardTitleShowsBetaOnlyInBetaMode | EXPECT-01：beta 带字样 / default 不带 → 两模式同形态均恰为项目名 | 期望值「ATB · beta-board beta」→「beta-board」、「ATB · plain-project」→「plain-project」；default 半程继续由安装形态 atb serve 承载 | 修改（对照结构保留，期望值更新） | `node --test scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs` |
| REQ-20261210-007 SC-03 语言切换 | 同上 / testBetaTitleKeepsBetaAfterLanguageSwitch | EXPECT-03：「保留 beta 字样」口径取消，改为标题不变 | 期望值「ATB · beta-board beta」→「beta-board」（三步一致） | 修改（同上） | 同上 |
| REQ-20261210-007 SC-04 健康失败与恢复 | 同上 / testBetaTitleDropsBetaWhenHealthUnavailable | EXPECT-05：「失败回退无 beta、恢复还原」机制取消，健康结论不影响标题 | 失败期切换期望「ATB · beta-board-2」→「beta-board-2」；恢复切回期望「ATB · beta-board beta」→「beta-board」；故障注入与落账观测不变 | 修改（场景结构保留，断言改为「标题只跟项目走」） | 同上 |

**测试入口分区与装配**（`atb/no-undeclared-entry-in-test`）：全部用例在 `scripts/tests/bin/tasks/` 分区；
源码启动经宿主实例终端工具（`i_createMockAgent` → `initAdapter` → Bash 执行 `node <仓库根>/scripts/atb.mjs serve`），
默认模式半程经安装形态 `atb` 命令（`bin/atb` 包装器 + `npm install -g` 链接式安装进内存前缀）；
helper 链为 `i_createMockAgent` / `i_hookPluginRoot`（`scripts/tests/lib/mock-agent.mjs`）。litenvi 装配
沿用同族既有口径（lite-fs / lite-http / lite-server / lite-child_process / lite-process 内存世界 +
lite-browser 共享真实浏览器），本单无新增依赖、无 litenvi 能力缺口（工作区依赖经 `npm install` 按
lockfile 装配）。

## 场景登记

- **SCEN-01** 已选项目打开看板（URL 深链 / 上次选择 / 默认项目落定），beta 或默认模式：页签标题恰为当前项目名（路径末段短名），无「ATB · 」前缀与「 beta」字样。（对应：EXPECT-01 SC-01、SC-05）
- **SCEN-02** 切换项目（管理项目面板「切换」，顶栏切换器同链路）：页签标题即时跟随新选项目，无需刷新页面。（对应：EXPECT-02 SC-02）
- **SCEN-03** 界面语言在中文/英文间切换：页签标题不变（项目名与固定全名均语言无关）。（对应：EXPECT-03 SC-03、SC-06）
- **SCEN-04** 未选中项目（首次加载未落定、「暂无项目」空态——beta 源码启动下空态经「管理项目」移出唯一项目到达；项目读取失败）：页签标题为固定「Agent Team Board」；首页静态 `<title>` 同步。（对应：EXPECT-04 SC-04）
- **SCEN-05** 健康结论读取失败与恢复（lite-server 500 故障注入，经真实「切换」入口触发重拉）：页签标题只跟随当前项目，无健康驱动的变化。（对应：EXPECT-05 SC-07）

## 未覆盖范围

- **UC-01 项目读取失败的直达用例**：注册表/项目读取失败且无深链、无上次选择记忆时落固定标题，与空态共用同一绘制分支（当前项目为空 → 「Agent Team Board」），形态由 SC-04 覆盖；该组合经现有入口构造需制造服务端注册表读取失败（与启动横幅对空默认项目无兜底的既有问题相邻），不单独造例。（结论：不单独造例——同一绘制分支由 SC-04 空态路径覆盖）
- **UC-02 浏览器对超长标题的截断展示**：项目名超长时页签如何截断属浏览器自身行为，本产品不控制。（结论：不做——沿用 REQ-20261216-010 口径，前端不做省略处理）

## 具体用例

### EXPECT-01 已选中项目：标题只显示项目名（语言与模式无关）

**EXPECT-01 已选中项目：标题只显示项目名（语言与模式无关）**：已选中项目时，页签标题恰为当前项目名（路径末段短名），不带「ATB · 」前缀、不带「 beta」后缀、也不含旧品牌「智能体团队看板 / Agent Team Board」字样；beta 模式与默认模式同形态。页内顶栏 beta 徽标照常渲染（不受标题改动影响）。

##### SC-01 beta 看板页签标题仅「beta-board」

- 对应预期行为：EXPECT-01（beta 模式半程）。
- 输入：内存卷 agent-team-board 项目 /mock/beta-board 与独立注册表；宿主终端以 node 运行真实源码入口 serve（beta 模式，显式空闲端口）；浏览器打开带 `?project=` 深链的看板首页。
- 操作：等待看板渲染完成后读取 `document.title`，并检查顶栏 beta 徽标。
- 预期 1：看板成功启动（serve 退出码 0）。
- 预期 2：页签标题绘制收敛（轮询同时接受修订前/修订后终态，判定交给下方断言）。
- 预期 3：标题恰为「beta-board」（仅项目名）。
- 预期 4：标题不含「ATB · 」品牌前缀、「 beta」模式后缀与旧品牌「智能体团队看板 / Agent Team Board」字样——负面断言针对格式标记，项目名自身含「beta」字符不受影响（与预期 3 的「beta-board」一致）。
- 预期 5：顶栏品牌区 beta 徽标照常渲染 1 个。
- 实际文件/方法：scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs · testTitleShowsProjectNameInBetaMode。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs",
  "method": "testTitleShowsProjectNameInBetaMode"
}
```

##### SC-05 beta 与默认看板页签标题均为项目名（双模式对照）

- 对应预期行为：EXPECT-01（beta 与默认模式对照；默认模式半程经安装形态 `atb serve` 入口）。
- 输入：内存卷中 agent-team-board 项目 /mock/beta-board 与普通项目 /mock/plain-project 及各自独立注册表；beta 看板经源码入口 serve、默认模式看板经 `npm install -g` 安装形态 `atb serve`（均显式空闲端口）。
- 操作：分别打开两个看板首页，各读取 `document.title`；beta 看板另查徽标数、默认看板经 /api/health 核实 mode=default。
- 预期：beta 看板标题「beta-board」、默认看板标题「plain-project」，均无「ATB」前缀与「 beta」字样；beta 徽标仍渲染 1 个。
- 实际文件/方法：scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs · testBoardTitleShowsBetaOnlyInBetaMode。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs",
  "method": "testBoardTitleShowsBetaOnlyInBetaMode"
}
```

### EXPECT-02 切换项目后标题即时跟随

**EXPECT-02 切换项目后标题即时跟随**：经顶栏项目切换器或「管理项目」面板切换项目后，页签标题同步更新为新选项目的项目名，无需刷新页面；启动时经 URL 深链、上次选择记忆或服务端默认项目落定的当前项目，同样反映在标题里。

##### SC-02 切换项目后页签标题仅显示新项目名

- 对应预期行为：EXPECT-02。
- 输入：内存卷两个 agent-team-board 项目 /mock/proj-alpha、/mock/proj-beta 与独立注册表；源码入口 serve（beta 模式）；先以 `?project=/mock/proj-alpha` 打开看板。
- 操作：打开「管理项目」面板点击 proj-beta「切换」，再点击 proj-alpha「切换」切回（既有行为：切换不收起面板）。
- 预期：打开时标题「proj-alpha」；切到 proj-beta 后「proj-beta」；切回后恢复「proj-alpha」（各步轮询等待收敛）。
- 实际文件/方法：scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs · testTitleSyncsOnProjectSwitch。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs",
  "method": "testTitleSyncsOnProjectSwitch"
}
```

### EXPECT-03 语言切换标题不变

**EXPECT-03 语言切换标题不变**：界面语言在中文 / 英文间切换后，页签标题保持当前形态不变——项目名与固定标题「Agent Team Board」都是语言无关文案，不进翻译层。

##### SC-03 中英文切换后页签标题不变

- 对应预期行为：EXPECT-03（主例，含收敛轮询观察）。
- 输入：内存卷 agent-team-board 项目 /mock/beta-board 与独立注册表；源码入口 serve（beta 模式）；中文界面（浏览器 locale zh-CN）打开看板首页。
- 操作：点击顶栏语言按钮 #btnLang 切英文（等按钮转「中」），再切回中文（等按钮转「EN」），各步读取标题。
- 预期：中文基线「beta-board」；切英文后仍「beta-board」；切回中文后不变。
- 实际文件/方法：scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs · testTitleStaysAcrossLanguageSwitch。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs",
  "method": "testTitleStaysAcrossLanguageSwitch"
}
```

##### SC-06 beta 看板语言切换后页签标题不变（回归）

- 对应预期行为：EXPECT-03（同形态跨文件回归）。
- 输入：内存卷 agent-team-board 项目 /mock/beta-board 与独立注册表；源码入口 serve（beta 模式）。
- 操作：同 SC-03 的语言切换步骤，各步直接读取标题。
- 预期：三步标题均为「beta-board」。
- 实际文件/方法：scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs · testBetaTitleKeepsBetaAfterLanguageSwitch。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs",
  "method": "testBetaTitleKeepsBetaAfterLanguageSwitch"
}
```

### EXPECT-04 未选中项目：固定标题「Agent Team Board」

**EXPECT-04 未选中项目：固定标题「Agent Team Board」**：尚未确定当前项目时，页签标题为固定文案「Agent Team Board」——覆盖三种到达路径：① 首次加载项目尚未落定；② 「暂无项目」空态（没有项目，典型路径是「管理项目」移出唯一项目）；③ 项目读取失败、无法确定当前项目。不带「ATB」前缀、不带「 beta」字样、不留空（空标题会让浏览器页签显示页面地址，难以辨认页面归属——人工作答确认不留空）。首页 HTML 的静态 `<title>` 同步改为「Agent Team Board」（首帧即未选中形态）。

##### SC-04 无选中项目标题为「Agent Team Board」且静态首页标题同步

- 对应预期行为：EXPECT-04（空态路径；首帧未落定形态由静态标题断言与 boot 落定基线覆盖，读取失败路径见未覆盖范围 UC-01）。
- 输入：内存卷 agent-team-board 项目 /mock（即 serve 启动目录，注册表唯一项目）；源码入口 serve（beta 模式）；打开首页（不带 `?project=` 深链）。空态经「管理项目」面板移出唯一项目到达（前提依据见 REQ-20261216-010 既有修订记录：空注册表启动被服务端既有播种行为登记启动目录，启动横幅对空默认项目无兜底）。
- 操作：先经 GET / 读取首页 HTML 静态 `<title>`；再打开首页等待默认项目落定（标题仅项目名基线）；打开「管理项目」面板对唯一项目点「移出」并在确认弹层确认，等待项目选择器落「暂无项目」空态后读取标题。
- 预期 1：看板成功启动（serve 退出码 0）。
- 预期 2：首页 HTML 静态 `<title>` 为「Agent Team Board」。
- 预期 3：默认项目落定后标题为「mock」（仅项目名）。
- 预期 4：唯一项目移出、空态落定后页签标题为固定「Agent Team Board」（不留空、无「ATB」与「beta」字样）。
- 实际文件/方法：scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs · testTitleWithoutProjectFallsBackToAtb。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs",
  "method": "testTitleWithoutProjectFallsBackToAtb"
}
```

### EXPECT-05 健康结论不再影响标题

**EXPECT-05 健康结论不再影响标题**：页签标题只跟随当前项目：健康接口读取失败（模式未知）时标题不变，故障恢复后标题也不变——REQ-20261210-007 引入的「失败回退无 beta 形态、恢复后还原 beta 字样」机制随 beta 字样退出标题而整体取消，不存在任何由健康结论驱动的标题变化。选中项目时标题始终保持当前项目名。

##### SC-07 健康读取失败与恢复期间页签标题仅跟随当前项目

- 对应预期行为：EXPECT-05。
- 输入：内存卷两个 agent-team-board 项目 /mock/beta-board、/mock/beta-board-2 与独立注册表；源码入口 serve（beta 模式）；lite-server 注入 /api/health 500 故障。
- 操作：打开「管理项目」面板注入故障，点击另一项目「切换」触发健康重拉；确认 500 落账后读取标题；移除故障后在保持打开的面板内切回原项目再触发健康重拉，确认 200 落账后读取标题（各步轮询等待收敛，不做落账后立即读的时序假设）。
- 预期：失败前标题「beta-board」；健康失败期间切换项目后标题「beta-board-2」（仅反映当前项目，无回退）；故障移除、健康恢复、切回原项目后标题「beta-board」（无「还原」变化）。
- 实际文件/方法：scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs · testBetaTitleDropsBetaWhenHealthUnavailable。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs",
  "method": "testBetaTitleDropsBetaWhenHealthUnavailable"
}
```
