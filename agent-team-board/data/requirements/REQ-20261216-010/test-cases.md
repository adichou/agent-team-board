# 测试用例 — REQ-20261216-010 浏览器标签栏标题去掉智能体团队看板，改为显示项目名

> v2（litenvi-node）分析登记：本单只登记新行为的红灯用例。首登时（实现前）全部用例为有效断言红灯：
> SC-01～SC-03 红在标签页标题仍是旧格式（「智能体团队看板 beta」，无「ATB · 项目名」形态，英文
> 界面仍是「Agent Team Board beta」翻译形态）；SC-04 红在首页静态 `<title>` 仍是「智能体团队看板」；
> SC-05（修订后的既有回归用例）红在健康失败回退形态仍是「智能体团队看板」。护栏用例不登记。
> 交回分析修订（2026-12-16，run-20261216-200157）：开发实现后 SC-04 因环境前提不可达交回分析，
> 前提改为经「管理项目」移出唯一项目落入空态（原因与依据见下方修订记录）；修订后 SC-04 实测红灯，
> 暴露本单实现缺口（空态标题丢 beta 字样），交开发修复。

## 用例统计

总数 5 例（4 例新增于本单专属用例文件 + 1 例承接修订后的既有回归用例），全部为真实行为用例
（真实 serve 入口 + 共享真实浏览器观测 `document.title`，静态标题经 GET / 回包观测），无未实现占位、无环境失败计通过。
开发实现后复测（dev-11 实现 + 本次修订前提复跑）：SC-01～SC-03、SC-05 通过；SC-04 为有效断言红灯
（实现缺口，非环境问题——3 次单跑 + 1 次与同族文件并行均稳定复现同一断言失败）。

| # | 用例 | 对应规格 | 文件 / 方法 | 优先级 | 当前结果 |
| -- | ---- | ------ | ---- | ------ | ---- |
| SC-01 | beta 看板标题为「ATB · beta-board beta」且不含旧品牌字样 | SPEC-01 | scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs / testTitleShowsProjectNameInBetaMode | P1 | 已实现，复测通过 |
| SC-02 | 切换项目后标题项目名段同步更新 | SPEC-02 | scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs / testTitleSyncsOnProjectSwitch | P1 | 已实现，复测通过 |
| SC-03 | 中/英文切换后标题不变且保留 beta 字样 | SPEC-03 | scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs / testTitleStaysAcrossLanguageSwitch | P1 | 已实现，复测通过 |
| SC-04 | 无选中项目标题「ATB beta」、首页静态 `<title>`「ATB」 | SPEC-04 | scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs / testTitleWithoutProjectFallsBackToAtb | P1 | 红灯（空态标题实测「ATB」丢 beta 字样，实现缺口见修订记录） |
| SC-05 | 健康读取失败标题回退保留项目名、恢复后还原 | SPEC-05 | scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs / testBetaTitleDropsBetaWhenHealthUnavailable | P2 | 已实现，复测通过 |

影响说明（改动入口的反查留痕）：本单改变标签页标题的基础格式（`scripts/web/i18n.js` 标题绘制链与 `scripts/web/index.html` 静态标题），按被改入口反查全部观测方后的清单与核查依据：

- **`document.title` 的测试观测面全仓唯一**：`page.title()` 全仓仅 `scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs` 一个文件从浏览器断言标题。本单按新规格修订该文件 3 例（下表），另新增本单专属用例文件承载新行为红灯；除此之外无其他用例断言标题，不受影响。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| -- | -- | -- | -- | -- | -- |
| REQ-20261210-007 SC-01/SC-02 beta 与默认模式标题对照 | serve-beta-title-req-20261210-007.test.mjs / testBoardTitleShowsBetaOnlyInBetaMode | SPEC-01 基础标题格式变更 | beta 期望「智能体团队看板 beta」→「ATB · beta-board beta」；default 期望「智能体团队看板」→「ATB · plain-project」 | 修改（预期值随新格式更新，入口与操作不变） | `node --test scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs` |
| REQ-20261210-007 SC-03 语言切换保留 beta | 同文件 / testBetaTitleKeepsBetaAfterLanguageSwitch | SPEC-03 标题不再随语言翻译，旧英文翻译形态「Agent Team Board beta」取消 | 英文界面期望由「Agent Team Board beta」改为标题不变（「ATB · beta-board beta」） | 修改（取消英文翻译形态断言，改为语言不变性断言） | 同上 |
| REQ-20261210-007 SC-04 健康失败回退与恢复 | 同文件 / testBetaTitleDropsBetaWhenHealthUnavailable | SPEC-01 / SPEC-05：回退仅去 beta、项目名保留 | 失败回退期望「智能体团队看板」→「ATB · beta-board-2」（已切到另一项目）；恢复期望「智能体团队看板 beta」→「ATB · beta-board beta」 | 修改（回退/还原形态随新格式与「保留项目名」口径更新） | 同上 |

- **本单专属新用例**：`scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs`（4 例，装配与 serve-beta-title 同族：litenvi lite 门面内存卷 + 源码入口 serve + lite-browser），承载 SPEC-01～SPEC-04 的红灯。
- **默认模式（安装形态 atb serve）标题格式**：不另登记新例，由修订后的 REQ-20261210-007 SC-01/SC-02 回归用例的 default 半程继续覆盖（断言「ATB · plain-project」无 beta），避免同形态重复造例。
- **不受影响面核查**：页内顶栏品牌 h1「智能体团队看板」、beta 徽标、CLI 用法文案（「atb —— 智能体团队看板 CLI」）本单一律不改（README 统一约定），断言这些内容的既有用例（品牌/徽标渲染类 ui 用例、cli-bin 系列）不受影响；核查依据：`index.html` 的 `<h1>` 与 i18n 词典「智能体团队看板」条目保留，本单只动 `<title>` 与标题绘制逻辑。生产接线（`atb:beta-mode` 事件、注册表重拉回调点、boot 项目落定后的重绘）由开发实现，用例只从页面与回包观测。

### 交回分析修订记录（2026-12-16，run-20261216-200157）

**为什么改 SC-04 的环境前提（规格不改，只改用例前提与操作）**：原输入「空项目注册表（projects 为空数组）+ beta serve」到不了「暂无项目」空态——服务端对空注册表有既有空表播种行为（`scripts/server.mjs` `f_defaultProjectRoot` 约 330-340 行：把 serve 启动目录登记为默认项目），开发实测选择器落「mock」、当前项目永不为空。「启动目录在注册表 removed 清单」的空注册表虽能保持空态，但该启动形态下启动横幅无兜底：`scripts/server.mjs` `f_onListening`（4284-4285 行）对 null 默认项目直接 `i_dataDirFrom`，抛 TypeError，serve 起不来——此为 dev 上既有问题（本分支 `server.mjs` 与 `core-base.mjs` 相对 dev 零改动，已用 git diff 核实），不属本单范围。两条启动态路径都不可达后，用例改为运行期到达：注册表唯一项目即 serve 启动目录 /mock，经「管理项目」面板「移出」落入空态——运行期空态由注册表 removed 清单保持（服务端对已移出启动目录不回播），且这正是用户落入空态的真实操作路径。

**修订后实测暴露的实现缺口（交开发修复，用例不迁就实现）**：空态落定后标签页标题为「ATB」，beta 字样丢失，违反 SPEC-04「beta 模式为『ATB beta』」。定位：`scripts/web/i18n.js` 的 `atb:beta-mode` 监听（约 3793-3795 行）对任何载荷都执行 `f_applyTitleBeta(!!(e.detail && e.detail.beta))`——「管理项目」移出唯一项目走的补绘链 `scripts/web/app.js` `f_renderProjectTitle` 按设计只带 project 不带 beta，载荷缺 beta 键被当成 beta=false，beta 字样被洗掉。这与 design.md「同步通道」节「翻译层不动 beta 字样开关——beta 结论仍以最近一次健康回包为准」相悖，且 SPEC-05 的「beta 只随健康结论开合」口径同样要求此链不动 beta。修复口径（一行，由开发定）：监听里仅当载荷含 beta 键（`'beta' in e.detail`）时才应用 `f_applyTitleBeta`。复测命令：`node --test scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs`。

**遗留问题（非本单，交人工决定是否另行登记）**：beta serve 以「启动目录已被移出（removed）的空注册表」启动、以及默认模式启动目录是 agent-team-board 本体时，启动横幅 `f_onListening` 对 null 默认项目无兜底致服务崩溃，该路径在 dev 上早已存在；SC-04 因此绕开启动态空态、改走移出链。

## 场景登记

- **SCEN-01** 已选项目打开看板（URL 深链 / 上次选择 / 默认项目落定）：标题为「ATB · 项目名」，beta 模式末尾附加「 beta」，不含「智能体团队看板 / Agent Team Board」字样。（对应：SPEC-01 SC-01）
- **SCEN-02** 切换项目（管理项目面板「切换」，顶栏选择器同链路）：标题项目名段即时跟随新选项目，无需刷新页面。（对应：SPEC-02 SC-02）
- **SCEN-03** 界面语言在中文/英文间切换：标题不变（ATB 与项目名无需翻译），beta 字样保留。（对应：SPEC-03 SC-03）
- **SCEN-04** 无选中项目（「暂无项目」空态、启动首帧）：标题只有「ATB」（beta 模式「ATB beta」），无悬挂「 · 」分隔；首页静态 `<title>` 为「ATB」。beta serve 下该空态经「移出唯一项目（启动目录自身）」到达——空注册表启动会被服务端既有播种行为登记启动目录，而「启动目录在 removed 清单」的启动态因启动横幅对空默认项目无兜底起不来（既有问题，见修订记录）；运行期空态由注册表 removed 清单保持。（对应：SPEC-04 SC-04）
- **SCEN-05** 健康结论读取失败与恢复：失败回退为无 beta 形态且项目名保留（模式未知不误标），故障移除后还原 beta 字样。（对应：SPEC-05 SC-05）

## 未覆盖范围

- **UC-01 浏览器对超长标题的截断展示**：项目名超长时标签页如何截断属浏览器自身行为，本产品不控制。（结论：不做——SPEC-01 已注明前端不做省略处理，由浏览器自行截断）
- **UC-02 「管理项目」移出当前项目后的标题同步**：移出当前项目自动切到剩余首项或空态，与面板「切换」/无项目空态共用同一「当前项目变化后标题重绘」链路；有项目端形态由 SC-02 覆盖，空态端形态即 SC-04 修订后的到达路径（移出唯一项目落入空态），随 SC-04 一并验证。（结论：不单独造例——同一绘制点，两端形态分别由 SC-02 与 SC-04 覆盖）

## 具体用例

### SPEC-01 标题格式

**SPEC-01 标题格式**：已选中项目时，标签页标题为「ATB · <项目名>」，不再出现「智能体团队看板 / Agent Team Board」字样；beta 模式在末尾附加「 beta」（「ATB · <项目名> beta」），默认模式不带（「ATB · <项目名>」）。beta 字样的追加与回退机制沿用 REQ-20261210-007 既有口径（由健康结论驱动，标题绘制仍是唯一路径，语言切换不洗掉字样）。

默认模式半程（「ATB · <项目名>」无 beta）由修订后的 REQ-20261210-007 回归用例继续覆盖（见统计节影响说明），不重复登记新例。

##### SC-01 beta 看板标题为「ATB · beta-board beta」且不含旧品牌字样

- 对应规格：SPEC-01（标题格式与 beta 保留）。
- 输入：内存卷 agent-team-board 项目 /mock/beta-board 与独立注册表；宿主终端以 node 运行真实源码入口 serve（beta 模式，显式空闲端口）；浏览器打开带 `?project=` 深链的看板首页。
- 操作：等待看板渲染完成后读取 `document.title`，并检查顶栏 beta 徽标。
- 预期 1：看板成功启动（serve 退出码 0）。
- 预期 2：标签页标题为「ATB · beta-board beta」（轮询等待绘制收敛）。
- 预期 3：标题不含「智能体团队看板 / Agent Team Board」字样。
- 预期 4：顶栏品牌区 beta 徽标照常渲染 1 个（页内品牌与徽标不在本单范围）。
- 实际文件/方法：scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs · testTitleShowsProjectNameInBetaMode。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs",
  "method": "testTitleShowsProjectNameInBetaMode"
}
```

### SPEC-02 项目切换同步

**SPEC-02 项目切换同步**：通过顶栏项目切换器或「管理项目」面板切换项目后，标签页标题的项目名段同步更新为新选项目，无需刷新页面；启动时经 URL 深链、上次选择记忆或服务端默认项目落定的当前项目，同样反映在标题里。

SC-02 从「管理项目」面板「切换」驱动（顶栏选择器同链路）；深链落定形态由 SC-01 的 `?project=` 打开方式覆盖。

##### SC-02 切换项目后标题项目名段同步更新

- 对应规格：SPEC-02（切换同步）。
- 输入：内存卷两个 agent-team-board 项目 /mock/proj-alpha、/mock/proj-beta 与独立注册表；源码入口 serve（beta 模式）；先以 `?project=/mock/proj-alpha` 打开看板。
- 操作：打开「管理项目」面板点击 proj-beta「切换」，再点击 proj-alpha「切换」切回（既有行为：切换不收起面板）。
- 预期 1：打开时标题为「ATB · proj-alpha beta」（基线，轮询等待绘制收敛）。
- 预期 2：切到 proj-beta 后标题变为「ATB · proj-beta beta」（轮询等待更新完成）。
- 预期 3：切回 proj-alpha 后标题恢复「ATB · proj-alpha beta」（轮询等待更新完成）。
- 实际文件/方法：scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs · testTitleSyncsOnProjectSwitch。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs",
  "method": "testTitleSyncsOnProjectSwitch"
}
```

### SPEC-03 语言无关

**SPEC-03 语言无关**：标题不随界面语言（中文 / 英文）切换变化——「ATB」与项目名在两种语言下相同；语言切换后标题不变、beta 字样保留（取代旧行为「英文界面标题为 Agent Team Board beta」）。

##### SC-03 中/英文切换后标题不变且保留 beta 字样

- 对应规格：SPEC-03（语言无关）。
- 输入：内存卷 agent-team-board 项目 /mock/beta-board 与独立注册表；源码入口 serve（beta 模式）；中文界面（浏览器 locale zh-CN）打开看板首页。
- 操作：点击顶栏语言按钮 #btnLang 切英文（等按钮转「中」），再切回中文（等按钮转「EN」），各步读取标题。
- 预期 1：中文界面标题基线「ATB · beta-board beta」（轮询等待绘制收敛）。
- 预期 2：切到英文后标题仍为「ATB · beta-board beta」（不变，beta 保留）。
- 预期 3：切回中文后标题仍为同一形态。
- 实际文件/方法：scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs · testTitleStaysAcrossLanguageSwitch。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs",
  "method": "testTitleStaysAcrossLanguageSwitch"
}
```

### SPEC-04 无选中项目

**SPEC-04 无选中项目**：尚未确定当前项目（启动首帧、「暂无项目」空态——beta 源码启动下该空态由「注册表为空且启动目录已被用户移出」保持：服务端既有空表播种口径对已移出启动目录不回播，典型到达路径是用户在「管理项目」移出唯一项目）时，标题只有「ATB」，beta 模式为「ATB beta」，不出现悬挂的「 · 」分隔；首页 HTML 的静态 `<title>` 同步改为「ATB」。

##### SC-04 无选中项目标题为「ATB beta」且静态首页标题为「ATB」

- 对应规格：SPEC-04（无项目回退与静态标题）。
- 输入：内存卷 agent-team-board 项目 /mock（即 serve 启动目录，注册表唯一项目）；源码入口 serve（beta 模式）；打开首页（不带 `?project=` 深链）。空态经「管理项目」面板移出唯一项目到达（前提修订原因见修订记录：空注册表启动被服务端既有播种行为登记启动目录，启动横幅对空默认项目无兜底）。
- 操作：先经 GET / 读取首页 HTML 静态 `<title>`；再打开首页等待默认项目落定（标题带项目名段基线）；打开「管理项目」面板对唯一项目点「移出」并在确认弹层确认，等待项目选择器落「暂无项目」空态后读取标题。
- 预期 1：看板成功启动（serve 退出码 0）。
- 预期 2：首页 HTML 静态 `<title>` 为「ATB」（启动首帧形态）。
- 预期 3：默认项目落定后标题为「ATB · mock beta」（基线，证明移出前项目名段在、beta 字样在）。
- 预期 4：唯一项目移出、空态落定后标签页标题为「ATB beta」（仅品牌短名 + beta 字样，无项目名段、无悬挂分隔符；beta 字样按健康结论保留——健康回包未变、模式仍 beta，轮询等待绘制收敛）。
- 实际文件/方法：scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs · testTitleWithoutProjectFallsBackToAtb。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs",
  "method": "testTitleWithoutProjectFallsBackToAtb"
}
```

### SPEC-05 健康读取失败回退

**SPEC-05 健康读取失败回退**：健康结论读取失败时，标题回退为无 beta 形态（「ATB · <项目名>」；无项目时「ATB」）——模式未知不误标 beta，项目名段保留当前项目；故障移除、健康读取恢复后标题还原 beta 字样。这是 REQ-20261210-007 既有「失败回退、恢复还原」行为在新标题格式下的延续。

SC-05 由修订后的该单回归用例承接（lite-server 服务端故障注入 /api/health 500，经「管理项目」面板切换触发健康重拉）。

##### SC-05 健康读取失败标题回退保留项目名、恢复后还原

- 对应规格：SPEC-05（失败回退与恢复）。
- 输入：内存卷两个 agent-team-board 项目 /mock/beta-board、/mock/beta-board-2 与独立注册表；源码入口 serve（beta 模式）；注入 /api/health 500 故障后经「管理项目」面板切换触发健康重拉，移除故障后切回原项目再触发健康重拉。
- 操作与预期：失败前基线标题「ATB · beta-board beta」；健康以 500 失败落账后标题回退「ATB · beta-board-2」（去 beta、项目名保留，轮询等待）；故障移除、切回原项目健康恢复后标题还原「ATB · beta-board beta」（轮询等待）。
- 实际文件/方法：scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs · testBetaTitleDropsBetaWhenHealthUnavailable（单号 REQ-20261210-007，预期值已按本单规格修订）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs",
  "method": "testBetaTitleDropsBetaWhenHealthUnavailable"
}
```
