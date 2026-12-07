# 测试用例 — REQ-20261126-002 默认模式下给用户提供需求/bug 反馈渠道

> 本文记录本单的用例、核查过的既有用例和当前红绿结果。用例只验证「反馈渠道的入口显隐、跨项目落单、Bug 日志自动附带与防呆」，依据是真实看板页面与生产前后端（浏览器黑盒驱动）；本单行为尚未实现，全部用例预期红灯，红灯点统一为「反馈」入口 / 反馈面板缺失。beta 模式相关验证（SC-08）依赖 REQ-20261206-002，本单开发排在其完成后补充。

## 用例统计

**总用例 7 例，全部是真实行为用例，全部为本单新行为的红灯用例（2026-12-07 第 1 轮分析实测 7/7 红灯）。** 没有占位用例，没有护栏用例；SC-08 为规格映射项，本轮豁免专用用例（理由见其条目）。没有修改或放宽任何既有用例。

**用例影响与修订记录**：2026-12-07 交回分析第 1 次——开发轮实测发现 SC-02 用例两处引用 `i_SEL.projectSel` 与选择器登记表键名不符（登记键为 `projectSelect`，同一 DOM 元素 `#projectSel`，取值为 undefined），红灯阶段被「按钮缺失」断言掩盖、实现后无法执行显隐断言；本次仅订正键名引用为 `i_SEL.projectSelect`，断言语义与预期未变，其余 6 例不受影响。修订后在工作区实测 7/7 全绿（业务实现已在工作区）、定向 eslint 0 错 0 警。

| 规格维度 | 用例 | 流程 | 数量 | 测试文件 / 方法 |
| --- | --- | --- | --- | --- |
| SC-01 默认模式在非 ATB 项目看板提供反馈入口 | SC-01 | 正常 | 1 | `feedback-channel-req-20261126-002.test.mjs` / `test_SC_01_默认模式非_ATB_项目看板显示反馈入口并可打开面板` |
| SC-02 agent-team-board 项目自身看板不显示反馈入口 | SC-02 | 正常 | 1 | 同文件 / `test_SC_02_ATB_项目自身看板不显示反馈入口且随切换显隐` |
| SC-03 需求反馈创建到 agent-team-board 项目 | SC-03 | 正常 | 1 | 同文件 / `test_SC_03_需求反馈创建到_agent_team_board_项目` |
| SC-04 Bug 反馈自动附带可定位日志 | SC-04 | 正常 | 1 | 同文件 / `test_SC_04_Bug_反馈自动附带可定位日志` |
| SC-05 反馈目标不可识别时明确拒绝且不落单 | SC-05 | 异常 | 1 | 同文件 / `test_SC_05_反馈目标不可识别时明确拒绝且不落单` |
| SC-06 反馈表单标题必填校验 | SC-06 | 异常 | 1 | 同文件 / `test_SC_06_反馈表单标题必填校验` |
| SC-07 反馈界面文案中英同步 | SC-07 | 正常 | 1 | 同文件 / `test_SC_07_反馈界面文案中英同步` |
| SC-08 beta 模式不提供反馈渠道 | — | — | 0（豁免） | 依赖 REQ-20261206-002，见其条目豁免行 |
| SC-09 目标不可识别时可复制反馈信息自行发送（2026-12-07 补充） | SC-09 | 异常 | 1（草案，未登记） | 待分析轮新增可执行用例；当前预期红灯（按钮未实现） |
| SC-10 复制反馈信息文案中英同步（2026-12-07 补充） | SC-10 | 正常 | 1（草案，未登记） | 待分析轮新增可执行用例；当前预期红灯（按钮未实现） |

测试文件：`scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs`（本单新增，全仓仅此文件引用反馈渠道选择器与接口命名，无既有用例冲突）。

**规格清单映射口径**：README「规格清单」列 SC-01 至 SC-08 八条编号规格；每条完整规格文字在用例文档对应条目开头逐字收录。SC-01 至 SC-07 每条至少一个 code-ref-js 用例引用；SC-08 写豁免行。

**当前红绿结果**（2026-12-07 第 1 轮分析，在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-002` 执行）：

```bash
node --test scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs
```

7 例全部红灯（`failureType: testCodeFailure`、`code: ERR_ASSERTION`，每例失败在「预期 1：…应有「反馈」按钮」的立即取值断言上，附带用例自己的诊断说明）——反馈入口与面板尚未实现，属预期行为红灯，不是环境问题：看板页面本身加载正常（SC-01 基线断言 `#reqList` 可见通过后才走到红灯点），红灯点统一用元素计数 / 取值的 `assert.equal`（不用 Playwright 等待型断言，避免把「元素不存在」判成超时）。装配订正记录：首跑曾因漏导入 `i_boardData`、SC-04 种子误用 `writeTextFile` 报装配错误，均已修正；二跑红灯点为 Playwright 等待超时形态、按核验口径不算有效断言红灯，已改为立即取值断言；三跑 7/7 红灯全部落在 `ERR_ASSERTION` 断言上。

```bash
node node_modules/eslint/bin/eslint.js scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs --max-warnings 0
```

定向 lint：0 错误、0 警告（退出码 0）。

### 测试入口分区与 helper 链（项目启用 `atb/no-undeclared-entry-in-test`）

- 文件分区：`scripts/tests/ui/`——用例经 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`）真实执行 `uiTest.startup` 约定的启动命令（装配层 spawn `atb serve`，经 `i_installedAtbEnv` 环境），并通过浏览器导航到业务首页 `http://127.0.0.1:{port}/?project=/mock/project`（端口由装配预检动态分配，不硬编码）。
- 实际调用的 helper 链：用例 → `i_openReqBoard` / `i_boardData` / `i_itemDirectory` / `i_PROJECT_ROOT` / `i_BOARD_ROOT` / `i_REGISTRY_FILE`（`scripts/tests/lib/lite-board.mjs`）→ litenvi 门面 `lite-fs` / `lite-http` / `lite-server` / `lite-child_process` / `lite-process` / `lite-browser` + `lite-cmd-git` / `lite-cmd-node` / `lite-cmd-os`（装配边界见 lite-board.mjs 文件头注释）；选择器 `i_SEL`（`scripts/tests/lib/req-selectors.mjs`，用项目选择器 `#projectSel` 与 toast `#toast`）。
- 文件内私有辅助（f_ 前缀，仅装配 / 读取，不含业务断言）：`f_today`（本地日期戳）、`f_seedAtbRepo`（播种满足识别标准的 ATB 项目）、`f_seedRegistry`（播种注册表）、`f_readAtbState`（读 ATB 项目条目状态文件）。
- UI 首跳页面：`/?project=<项目根>`（默认项目即当前项目 `/mock/project`，非 ATB 项目）。

**litenvi 装配**：文件、子进程、HTTP、浏览器分别走 `lite-fs`、`lite-child_process`/`lite-process`、`lite-http`/`lite-server`、`lite-browser` 门面；`litenvi-node` 复用项目已有依赖（0.1.0），本单没有新增依赖，未发现 litenvi 能力缺口。

### 用例影响与既有用例核查

本轮核查了下列可能与本单重叠的既有用例，逐个读了输入和断言，结论是**本单不需要修改任何既有用例**：

| 用例编号与名称 | 实际文件/方法 | 核查内容 | 结论 |
| --- | --- | --- | --- |
| SC-19 看板新建表单提交（REQ-20261201-012） | `scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` / `test_SC_19_看板新建表单提交后需求与_Bug_均创建成功` | 「＋ 新建」面板与 `/api/new` 仍按当前项目落单 | 保留，不受影响。反馈渠道是新增的独立入口与落单通道，不改新建面板结构、不改 `/api/new` 行为；其「当前项目落单」断言与本单「反馈跨项目落单、当前项目零落单」互补而不冲突 |
| SC-PROJECT-14 浏览快照项目隔离（REQ 系列项目切换） | `scripts/tests/ui/project/project.test.mjs` / `test_SC_PROJECT_14_浏览快照项目隔离` | 顶栏项目选择器 `#projectSel` 切换交互 | 保留，不受影响。SC-02 沿用同样的 `selectOption(项目根)` 交互方式，但断言对象（反馈按钮显隐）与其（筛选档位隔离）不重叠 |
| 新建单号防碰撞（BUG-20261128-003） | `scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs` | 条目单号计数器与目录占用探测 | 保留，不受影响。反馈落单复用既有 `i_createItem` 单号通道（在 ATB 项目数据目录内），本单用例只断言「当天第一单」编号，不触碰防碰撞逻辑 |
| 创建留痕（既有创建链路用例） | `scripts/tests/ui/requirements/create-trace.test.mjs` | 创建条目的 git 留痕提交 | 保留，不受影响。反馈落单是否留痕属实现选择（README SC-03 写「走既有单号计数器与留痕提交通道」），本单用例不新增留痕断言，避免把实现细节钉进验收 |
| 全仓检索 | 检索词 `btnFeedback`、`feedbackPanel`、`/api/feedback`、`fbTitle`、`fbSubmit` | 是否有用例或源码已占用反馈渠道命名 | 无任何既有引用；本单测试文件是唯一使用者，选择器即本单 UI 契约 |

### 未覆盖范围

- SC-08 beta 模式下的入口隐藏：依赖 REQ-20261206-002 提供的 beta 模式判定与单项目约束，本单开发排在其实施完成后，届时补 beta 世界用例。
- 反馈面板「提交中/失败（网络错误）」的界面三态细节：SC-05 已覆盖服务端拒绝分支；纯网络层失败（连接中断）与提交中重复点击的防抖由开发实现，本轮未单独造故障注入用例（可开发阶段按需补）。
- 日志尾部「最多 500 行、超长标注已截断」的截断行为：本单用例只预置短日志验证「内容抄录 + 来源标注」，未构造超长日志验证截断阈值（属资源上限细节，可开发阶段补）。
- 反馈条目在 ATB 项目看板侧的展示与后续流转（接受/计划/开发）：属于 ATB 项目自身看板的既有能力，不在本单验证范围。

## 具体用例

### SC-01 默认模式在非 ATB 项目看板提供反馈入口

完整规格文字（与 README 规格清单逐字一致）：默认模式在非 ATB 项目看板提供反馈入口：默认模式（判定口径引用 REQ-20261206-002：命令启动=默认模式，最终以该条确认后的规格为准）下，打开任一非 agent-team-board 项目的看板，顶栏「反馈」按钮可见可点，点击打开右侧反馈面板，面板内可见目标项目条与类型、标题、描述字段。

#### 正常流程

##### SC-01 非 ATB 项目看板顶栏反馈入口可见并可打开面板

对应规格：SC-01。验证入口的位置（顶栏）、可见性（默认模式非 ATB 项目）与面板基本结构（目标项目条 + 三个字段）。

- 前置数据：注册表登记 `/mock/project`（当前项目，非 ATB）与 `/mock/atb-repo`（满足识别标准的 ATB 项目）；当前项目看板已初始化。
- 入口操作：浏览器经 `atb serve` 首页 `/?project=/mock/project` 打开看板，点顶栏「反馈」按钮。
- 预期：
  1. 「反馈」按钮可见（红灯点：当前未实现）。
  2. 点击后右侧反馈面板打开。
  3. 面板目标项目条含「agent-team-board」。
  4. 类型、标题、描述字段均可见。
- 观测位置：页面 `#btnFeedback`、`#feedbackPanelWrap`、`#fbBanner`、`#fbType`、`#fbTitle`、`#fbDesc`。
- 不应发生的变化：打开面板不发创建请求（落单只在提交时发生，由 SC-03 计数佐证）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_01_默认模式非_ATB_项目看板显示反馈入口并可打开面板"
}
```

### SC-02 agent-team-board 项目自身看板不显示反馈入口

完整规格文字（与 README 规格清单逐字一致）：agent-team-board 项目自身看板不显示反馈入口：当前打开的项目就是 agent-team-board 项目时，顶栏没有「反馈」按钮；从非 ATB 项目经顶栏项目选择器切到 ATB 项目后反馈按钮消失，切回非 ATB 项目后恢复显示。

#### 正常流程

##### SC-02 反馈入口随当前项目显隐（ATB 项目自身隐藏、切回恢复）

对应规格：SC-02（兼作 SC-08 的默认模式侧基线：隐藏判定按「当前项目是否 ATB 项目」，不引入额外模式分支）。

- 前置数据：注册表同时登记两个项目；先打开非 ATB 项目看板。
- 入口操作：确认反馈按钮可见 → 顶栏项目选择器切到 `/mock/atb-repo` → 再切回 `/mock/project`。
- 预期：
  1. 非 ATB 项目看板反馈按钮可见（红灯点：当前未实现）。
  2. 切到 ATB 项目自身看板后按钮隐藏。
  3. 切回非 ATB 项目后按钮恢复显示。
- 观测位置：页面 `#btnFeedback` 可见性（项目切换为客户端切换，不换页）。
- 不应发生的变化：切换项目不改变两个项目磁盘数据。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_02_ATB_项目自身看板不显示反馈入口且随切换显隐"
}
```

### SC-03 需求反馈创建到 agent-team-board 项目

完整规格文字（与 README 规格清单逐字一致）：需求反馈创建到 agent-team-board 项目：反馈面板类型选「需求」，标题必填且不超过 120 字、描述可留空，提交成功后条目以 REQ 编号创建在 agent-team-board 项目看板数据目录 data/requirements 下、状态待接受，agent-team-board 项目原有条目不受影响；当前项目看板数据目录不产生任何条目，提交成功有含新单号的成功提示且面板关闭。

#### 正常流程

##### SC-03 需求反馈跨项目落单到 agent-team-board 项目

对应规格：SC-03。验证「落到哪个项目」：ATB 项目落 REQ 单（待接受）、当前项目零落单、成功提示含单号、面板关闭、恰好一次提交请求。

- 前置数据：同 SC-01 的注册表与项目种子；反馈面板已打开，类型「需求」。
- 入口操作：填标题「希望看板支持批量导出」与描述 → 点「提交反馈」。
- 预期：
  1. 反馈按钮可见（红灯点：当前未实现）。
  2. 成功提示（toast）含新单号 `REQ-<当天>-001`。
  3. 提交成功后反馈面板关闭。
  4. ATB 项目状态文件（独立观测）`/mock/atb-repo/agent-team-board/runtime/status/REQ-<当天>-001.json`：type=requirement、标题与输入一致、status=submitted。
  5. ATB 项目需求 README 写入表单描述原文。
  6. 当前项目 `data/requirements` 目录仍为空。
  7. 当前项目 `data/bugs` 目录仍为空。
  8. 反馈提交恰好发出一次 POST 请求。
- 观测位置：页面 toast 与面板；内存卷两项目的状态文件、条目目录、请求账本。
- 不应发生的变化：当前项目无任何新条目；ATB 项目原有条目不受影响（种子为空板，落单后恰好一条）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_03_需求反馈创建到_agent_team_board_项目"
}
```

### SC-04 Bug 反馈自动附带可定位日志

完整规格文字（与 README 规格清单逐字一致）：Bug 反馈自动附带可定位日志：反馈面板类型选「Bug」提交成功后，条目创建在 agent-team-board 项目 data/bugs 下，条目目录 logs/ 内生成文本日志附件，内容含日志来源标注、采集时间、看板服务日志的末尾内容与当前项目板根 perf 日志（runtime/logs/perf.log）的末尾内容，服务日志或 perf 日志缺失或为空时同样生成文件并在对应来源下标注「（无内容或不可读）」；日志自动附带不可关闭，需求反馈不附带日志。

#### 正常流程

##### SC-04 Bug 反馈落单并自动附带两来源日志附件

对应规格：SC-04。验证「bug 日志如何附带」：预置已知日志内容后提交，附件内容可回显预置行、标注来源路径，且采集只读不改动原文。

- 前置数据：同 SC-01 种子；另预置 `/tmp/agent-team-board.log`（两行已知服务日志）与当前项目 `runtime/logs/perf.log`（一行已知 perf 记录）。
- 入口操作：点「反馈」→ 类型切「Bug」（应出现日志说明行）→ 填标题 → 提交。
- 预期：
  1. 反馈按钮可见（红灯点：当前未实现）；Bug 类型下日志说明行可见。
  2. 成功提示含 `BUG-<当天>-001`。
  3. ATB 项目状态文件：type=bug、status=submitted。
  4. 条目目录 `logs/` 下恰好一个 `.log` 附件。
  5. 附件内容含「来源」标注。
  6. 附件标注服务日志路径 `/tmp/agent-team-board.log`。
  7. 附件抄录预置服务日志行。
  8. 附件抄录预置 perf 日志内容。
  9. 当前项目 `data/bugs` 目录仍为空。
  10. 采集只读：两份原日志内容与提交前逐字一致；反馈恰好一次 POST 请求。
- 观测位置：条目目录文件系统、两份原日志文件、状态文件、请求账本。
- 不应发生的变化：原日志文件内容不变；当前项目零落单。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_04_Bug_反馈自动附带可定位日志"
}
```

### SC-05 反馈目标不可识别时明确拒绝且不落单

完整规格文字（与 README 规格清单逐字一致）：反馈目标不可识别时明确拒绝且不落单：注册表已登记项目中没有 agent-team-board 项目（识别标准：项目根下同时存在 scripts/atb.mjs、name 字段为 agent-team-board 的 package.json、已初始化的 agent-team-board/data 三项）时，提交反馈被服务端拒绝并返回明确错误文案，面板内展示错误、已填标题与描述保留可重试，当前项目目录不产生新条目。

#### 异常流程

##### SC-05 目标未识别：服务端拒绝、错误可见、输入保留、零落单

对应规格：SC-05。验证识别不到 ATB 项目时的整单拒绝与可重试（整单不落，无半成品条目）。

- 前置数据：注册表只登记 `/mock/project`，世界里没有任何满足识别标准的项目。
- 入口操作：点「反馈」（入口照常显示——可见性不依赖目标识别）→ 填标题 → 提交。
- 预期：
  1. 反馈按钮可见（红灯点：当前未实现）。
  2. 面板错误行展示含「agent-team-board」的明确错误文案。
  3. 已填标题保留（可改后重试）。
  4. 当前项目 `data/requirements`、`data/bugs` 均无新条目。
- 观测位置：面板错误行（`#fbErrorText`）、标题输入框值、当前项目数据目录。
- 不应发生的变化：任何项目目录都不产生条目文件。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_05_反馈目标不可识别时明确拒绝且不落单"
}
```

### SC-06 反馈表单标题必填校验

完整规格文字（与 README 规格清单逐字一致）：反馈表单标题必填校验：反馈面板标题为空时点提交，提交被前端拦截、不发出任何创建请求，标题输入框以必填提示反馈。

#### 异常流程

##### SC-06 空标题提交：零请求 + 必填提示

对应规格：SC-06。验证前端拦截在请求发出之前发生。

- 前置数据：同 SC-01 种子；反馈面板已打开，标题留空。
- 入口操作：直接点「提交反馈」。
- 预期：
  1. 反馈按钮可见（红灯点：当前未实现）。
  2. 提交前后 POST 请求计数不变（零创建请求）。
  3. 必填提示（`#fbTitleHint`）可见。
- 观测位置：请求账本（路径无关计数）、必填提示元素。
- 不应发生的变化：任何项目目录都不产生条目（零请求必然零落单，目录断言由 SC-05 侧覆盖同类分支）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_06_反馈表单标题必填校验"
}
```

### SC-07 反馈界面文案中英同步

完整规格文字（与 README 规格清单逐字一致）：反馈界面文案中英同步：看板切换英文后，反馈入口按钮显示 Feedback、反馈面板标题显示 Feedback to agent-team-board、提交按钮显示 Submit feedback，与看板「中文原文为键、静态精确 EN」的文案基线一致。

#### 正常流程

##### SC-07 英文界面下反馈渠道三处文案同步

对应规格：SC-07。验证 i18n 基线覆盖新增界面：入口按钮、面板标题、提交按钮。

- 前置数据：同 SC-01 种子；看板初始中文。
- 入口操作：点顶栏语言切换按钮（`#btnLang`，中文 → English）→ 读按钮文案 → 打开面板读标题与提交按钮文案。
- 预期：
  1. 反馈按钮文案为 `Feedback`（红灯点：当前未实现）。
  2. 面板标题为 `Feedback to agent-team-board`。
  3. 提交按钮为 `Submit feedback`。
- 观测位置：页面 `#btnFeedback`、`#feedbackPanelWrap h3`、`#fbSubmit` 的文本。
- 不应发生的变化：切换语言不改变任何项目数据与状态。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_07_反馈界面文案中英同步"
}
```

### SC-08 beta 模式不提供反馈渠道

完整规格文字（与 README 规格清单逐字一致）：beta 模式不提供反馈渠道：beta 模式（源码启动，判定口径引用 REQ-20261206-002，最终以该条确认后的规格为准）下看板不显示反馈入口；由 beta 模式仅支持 agent-team-board 项目与 SC-02（ATB 项目自身看板不显示入口）的组合保证。

豁免专用用例：本条的可验证前提（beta 模式判定、源码启动识别、beta 下仅 agent-team-board 单项目）由被依赖条目 REQ-20261206-002 提供，其能力落地前无法装配 beta 世界；本单开发排在 REQ-20261206-002 完成之后，届时按其确认口径补「beta 模式下打开看板无反馈入口」专用用例。当前先复用下方引用块指向的 SC-02 用例（入口隐藏按「当前项目是否 ATB 项目」判定的默认模式侧基线，红灯有效），本条不另设专用用例说明块。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_02_ATB_项目自身看板不显示反馈入口且随切换显隐"
}
```

### SC-09 目标不可识别时可复制反馈信息自行发送（2026-12-07 补充）

完整规格文字（与 README 规格清单逐字一致）：目标不可识别时可复制反馈信息自行发送（2026-12-07 用户补充）：反馈目标条处于「未识别」状态时，反馈面板提供「复制反馈信息」按钮；点击后把当前表单整理成一段纯文本写入剪贴板，提示「已复制，请粘贴发给 agent-team-board 开发者」，由用户自行通过微信、邮件等渠道发给 ATB 开发者。文本含类型、标题、描述、agent-team-board 版本号与采集时间；类型为 Bug 时附带与 SC-04 同口径的日志末尾内容，需求不附带。复制不创建任何条目、不发出创建请求；标题为空时按钮拦截并显示必填提示；复制失败提示「复制失败」，面板与已填内容保持不变。

#### 草案说明（未登记、未执行）

本条是用户 2026-12-07 补充的新规格，按钮尚未实现。下面是黑盒用例草案，可执行用例与 code-ref 引用块待分析轮补；按当前实现预期红灯（面板内没有「复制反馈信息」按钮）。

##### SC-09a 需求类型：复制文本、零落单

- 前置数据：同 SC-05（注册表只登记 `/mock/project`）；面板已打开，类型「需求」，填标题与描述。
- 入口操作：点「复制反馈信息」。
- 预期：
  1. 目标条为「未识别」状态时按钮可见。
  2. 剪贴板文本依次含「【agent-team-board 反馈】」、类型「需求」、所填标题、所填描述、agent-team-board 版本号、采集时间。
  3. 文本不含「日志」小节。
  4. 成功提示含「已复制」。
  5. 面板不关闭，标题与描述保持原值。
  6. 全程没有发往 `/api/feedback` 的创建请求；任何项目目录都不产生条目。
- 观测位置：剪贴板（测试环境需替换或拦截浏览器的剪贴板写入以读取内容）、toast、`#fbTitle` / `#fbDesc`、请求账本、两项目的数据目录。

##### SC-09b Bug 类型：文本附带两来源日志

- 前置数据：同上，另预置 `/tmp/agent-team-board.log` 与当前项目 `runtime/logs/perf.log` 各含已知内容；类型选「Bug」。
- 预期：
  1. 剪贴板文本末尾有「日志」小节，含两份预置日志的内容与来源标注。
  2. 类型显示「Bug」。
  3. 两份原日志内容与复制前逐字一致（只读）；零创建请求、零落单。

##### SC-09c 空标题与复制失败

- 操作一：标题留空点「复制反馈信息」。预期：不发出请求，`#fbTitleHint` 可见。
- 操作二：让浏览器的剪贴板写入失败后点击。预期：提示「复制失败」，面板不关闭，已填内容保留。

##### SC-09d 目标可识别时不显示按钮

- 前置数据：同 SC-01 的注册表与种子（目标可识别）。
- 预期：面板内没有可见的「复制反馈信息」按钮；提交反馈行为与 SC-03 一致。

### SC-10 复制反馈信息文案中英同步（2026-12-07 补充）

完整规格文字（与 README 规格清单逐字一致）：复制反馈信息文案中英同步（2026-12-07 用户补充）：看板切换英文后，「复制反馈信息」按钮显示 Copy feedback info，复制成功提示显示 Copied. Paste it and send it to the agent-team-board developers.。

#### 草案说明（未登记、未执行）

##### SC-10 英文界面下复制按钮与提示文案

- 前置数据：同 SC-05 种子；看板初始中文。
- 入口操作：点语言切换按钮（`#btnLang`）切到 English → 打开面板 → 读按钮文案 → 填标题后点复制，读提示。
- 预期：按钮文案为 `Copy feedback info`；成功提示为 `Copied. Paste it and send it to the agent-team-board developers.`。
- 不应发生的变化：切换语言不改变任何项目数据与状态。

### 补充规格对既有用例的影响（2026-12-07）

SC-01（面板结构）与 SC-05（目标未识别）在目标可识别 / 未识别两种状态下各自的面板里会多出或隐藏一个按钮，但它们的断言只检查既有元素的存在与取值，不断言“面板内没有其他按钮”，所以**不需要修改既有 7 例**，也不放宽任何断言。[ui-demo.html](./ui-demo.html) 尚未包含该按钮，待分析轮或开发轮同步补充。
