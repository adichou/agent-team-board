# 测试用例 — REQ-20261126-002 默认模式下给用户提供需求/bug 反馈渠道

> 本文记录本单的用例、核查过的既有用例和当前红绿结果。用例只验证「反馈渠道的入口显隐、跨项目落单、Bug 日志自动附带、目标未识别时的复制反馈与防呆」，依据是真实看板页面与生产前后端（浏览器黑盒驱动）。第 2 轮开发已实现 SC-01～SC-07，第 3 轮开发（2026-12-07）已实现 SC-09 / SC-10（复制反馈信息）——全部登记用例当前实测全绿。beta 模式相关验证（SC-08）依赖 REQ-20261206-002，本单开发排在其完成后补充。

## 用例统计

**登记用例 12 例（SC-01～SC-07 沿用 7 例 + SC-09 四例、SC-10 一例），全部是真实行为用例，无占位用例。** 12 例当前在工作区实测全绿（第 2 轮开发实现 SC-01～SC-07；第 3 轮开发实现 SC-09 / SC-10，其登记时 4 例红灯已随实现转绿；SC-09d 护栏在复制按钮落地后按分析轮既定口径随验证转正式登记，断言不再恒真、实测绿）。SC-08 为规格映射项，豁免专用用例（理由见其条目）。没有修改或放宽任何既有用例。

**用例影响与修订记录**：

- 2026-12-07 交回分析第 1 次——开发轮实测发现 SC-02 用例两处引用 `i_SEL.projectSel` 与选择器登记表键名不符（登记键为 `projectSelect`，同一 DOM 元素 `#projectSel`，取值为 undefined），红灯阶段被「按钮缺失」断言掩盖、实现后无法执行显隐断言；本次仅订正键名引用为 `i_SEL.projectSelect`，断言语义与预期未变，其余 6 例不受影响。修订后在工作区实测 7/7 全绿（业务实现已在工作区）、定向 eslint 0 错 0 警。
- 2026-12-07 第 2 轮分析——用户在看板 README 补充 SC-09（目标不可识别时可复制反馈信息自行发送）与 SC-10（复制反馈信息文案中英同步）两条新规格，原草案未登记；本轮把草案落成 4 例可执行红灯用例并登记（SC-09a 需求类型复制、SC-09b Bug 类型附日志、SC-09c 空标题拦截与复制失败、SC-10 英文文案），用例起草阶段曾拆出 SC-09d（目标可识别时不显示复制按钮），因该断言在按钮本体落地前恒真、无法形成有效红灯，按护栏口径不登记、不入映射统计。新登记用例为**新增**，不改 SC-01～SC-07 任何断言——SC-01/SC-05 的面板断言只检查既有元素存在与取值，不断言「面板内没有其他按钮」，目标未识别状态多出的复制按钮不影响其语义。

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
| SC-09 目标不可识别时可复制反馈信息自行发送（2026-12-07 补充） | SC-09a 需求类型复制零落单 / SC-09b Bug 类型附日志 / SC-09c 空标题拦截与复制失败 / SC-09d 目标可识别不显示复制按钮 | 正常×2、异常×2 | 4（SC-09a～c 第 2 轮分析登记；SC-09d 第 3 轮开发随复制按钮实现转正式登记） | 同文件 / `test_SC_09_目标未识别时复制反馈信息_需求类型零落单`、`test_SC_09_目标未识别时复制反馈信息_Bug_类型附带日志`、`test_SC_09_空标题拦截复制与复制失败保留输入`、`test_SC_09_目标可识别时反馈面板不显示复制按钮` |
| SC-10 复制反馈信息文案中英同步（2026-12-07 补充） | SC-10 | 正常 | 1（本轮新登记） | 同文件 / `test_SC_10_英文界面复制按钮与成功提示文案` |

测试文件：`scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs`（本单新增，全仓仅此文件引用反馈渠道选择器与接口命名，无既有用例冲突）。

**规格清单映射口径**：README「规格清单」列 SC-01 至 SC-10 十条编号规格；每条完整规格文字在用例文档对应条目开头逐字收录。SC-01 至 SC-07、SC-09、SC-10 每条至少一个 code-ref-js 用例引用；SC-08 写豁免行。

**当前红绿结果**（2026-12-07 第 3 轮开发实现后，在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261126-002` 执行）：

```bash
node --test scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs
```

12 例实跑：**12 例全部通过（登记用例 12 例 = SC-01～07 + SC-09a～d + SC-10，退出码 0）**。第 3 轮开发实现 SC-09 / SC-10（目标未识别态「复制反馈信息」：服务端只读 GET /api/feedback/text 取文、面板动态复制按钮、空标题拦截与复制失败防呆、中英文案），红灯阶段的 4 例（SC-09a/b/c、SC-10，红灯点均为「复制反馈信息」按钮缺失）已随实现转绿；SC-09d 护栏随复制按钮落地转正式登记、实测绿；SC-01～SC-07 既有 7 例同步绿（无回归）。

```bash
node node_modules/eslint/bin/eslint.js scripts/server.mjs scripts/web/app.js scripts/web/i18n.js scripts/web/actions/items.mjs scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs --max-warnings 0
```

定向 lint（本单全部改动文件）：0 错误、0 警告（退出码 0）。

<details>
<summary>第 2 轮分析时的红绿留档（8 绿 4 红，复制反馈未实现阶段）</summary>

2026-12-07 第 2 轮分析：12 例实跑 8 绿 4 红，4 例红灯全部是本轮新登记用例，红灯点统一为「预期 3：目标未识别时反馈面板应提供「复制反馈信息」按钮」（`failureType: testCodeFailure`、`code: ERR_ASSERTION`、`0 !== 1` 立即取值断言）——SC-09 / SC-10 的复制按钮尚未实现，属预期行为红灯，不是环境问题（每例的红灯点之前，入口可见、面板打开、目标条未识别警示等前置断言全部通过）。沿用 7 例（SC-01～SC-07）实测全绿。文件内未登记护栏 1 例（SC-09 目标可识别不显示按钮）同步绿。

</details>

<details>
<summary>第 1 轮分析时的红绿留档（7/7 红灯，行为未实现阶段）</summary>

2026-12-07 第 1 轮分析：7 例全部红灯（`failureType: testCodeFailure`、`code: ERR_ASSERTION`，每例失败在「预期 1：…应有「反馈」按钮」的立即取值断言上，附带用例自己的诊断说明）——当时反馈入口与面板尚未实现，属预期行为红灯，不是环境问题：看板页面本身加载正常（SC-01 基线断言 `#reqList` 可见通过后才走到红灯点），红灯点统一用元素计数 / 取值的 `assert.equal`（不用 Playwright 等待型断言，避免把「元素不存在」判成超时）。装配订正记录：首跑曾因漏导入 `i_boardData`、SC-04 种子误用 `writeTextFile` 报装配错误，均已修正；二跑红灯点为 Playwright 等待超时形态、按核验口径不算有效断言红灯，已改为立即取值断言；三跑 7/7 红灯全部落在 `ERR_ASSERTION` 断言上。

</details>

### 测试入口分区与 helper 链（项目启用 `atb/no-undeclared-entry-in-test`）

- 文件分区：`scripts/tests/ui/`——用例经 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`）真实执行 `uiTest.startup` 约定的启动命令（装配层 spawn `atb serve`，经 `i_installedAtbEnv` 环境），并通过浏览器导航到业务首页 `http://127.0.0.1:{port}/?project=/mock/project`（端口由装配预检动态分配，不硬编码）。
- 实际调用的 helper 链：用例 → `i_openReqBoard` / `i_boardData` / `i_itemDirectory` / `i_PROJECT_ROOT` / `i_BOARD_ROOT` / `i_REGISTRY_FILE` / `i_clipboard`（`scripts/tests/lib/lite-board.mjs`）→ litenvi 门面 `lite-fs` / `lite-http` / `lite-server` / `lite-child_process` / `lite-process` / `lite-browser` + `lite-cmd-git` / `lite-cmd-node` / `lite-cmd-os`（装配边界见 lite-board.mjs 文件头注释）；选择器 `i_SEL`（`scripts/tests/lib/req-selectors.mjs`，用项目选择器 `#projectSel` 与 toast `#toast`）。剪贴板读写走装配层 `lite-browser.open` 已授予的 `clipboard-read` / `clipboard-write` 权限（lite-board.mjs 第 127 行），复制失败注入沿用 detail-copy-icon 用例的 `navigator.clipboard.writeText` / `document.execCommand` 覆盖口径。
- 文件内私有辅助（f_ 前缀，仅装配 / 读取，不含业务断言）：`f_today`（本地日期戳）、`f_seedAtbRepo`（播种满足识别标准的 ATB 项目）、`f_seedRegistry`（播种注册表）、`f_readAtbState`（读 ATB 项目条目状态文件）、`f_CLIPBOARD_BASELINE` + `f_seedClipboard`（写剪贴板基线并核对）、`f_breakClipboard`（注入剪贴板写入失败并返回恢复函数）。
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
- 日志尾部「最多 500 行、超长标注已截断」的截断行为：本单用例只预置短日志验证「内容抄录 + 来源标注」（SC-04 提交附件与 SC-09b 复制文本同口径），未构造超长日志验证截断阈值（属资源上限细节，可开发阶段补）。
- SC-09 复制失败后「恢复剪贴板能力再点即成功」的重试成功路径：SC-09c 已覆盖失败反馈与输入保留，重试成功由开发实现后随验证补（与 detail-copy-icon 用例同型）。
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

#### 正常流程

##### SC-09a 需求类型复制反馈信息：文本齐全、零落单零请求

对应规格：SC-09（复制文本内容与「复制不落单」主链路）。红灯点：目标未识别状态面板内没有「复制反馈信息」按钮（`#fbCopy`，SC-09 未实现）。

- 前置数据：同 SC-05（注册表只登记 `/mock/project`，世界里无 ATB 项目）；剪贴板先写基线内容「复制前的内容」。
- 入口操作：点「反馈」打开面板 → 确认目标条未识别警示 → 类型「需求」填标题「希望看板支持夜间模式」与描述「深色环境下看板太刺眼。」→ 点「复制反馈信息」。
- 预期：
  1. 目标不可识别时反馈入口照常显示、面板打开（入口已实现，绿灯前置）。
  2. 目标项目条显示「未找到 agent-team-board 项目」警示。
  3. 未识别状态面板提供「复制反馈信息」按钮（红灯点）。
  4. 复制后剪贴板被重新写入。
  5. 文本含「【agent-team-board 反馈】」头与类型「需求」。
  6. 文本含标题与描述原文。
  7. 文本含「版本」标注与 `x.y.z` 形态版本号（具体版本随安装变化，按格式核）。
  8. 文本含「采集时间」标注与采集当天年份。
  9. 需求类型文本不含「日志」小节。
  10. 成功提示为完整文案「已复制，请粘贴发给 agent-team-board 开发者」。
  11. 面板不关闭，标题与描述保留原值。
  12. 全程零 POST 请求。
  13. 当前项目 `data/requirements`、`data/bugs` 均无条目。
- 观测位置：剪贴板（装配层已授予 clipboard-read / clipboard-write 权限，真实读写）、页面 toast、`#fbCopy`、`#fbTitle` / `#fbDesc`、请求账本、当前项目数据目录。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_09_目标未识别时复制反馈信息_需求类型零落单"
}
```

#### 异常流程

##### SC-09b Bug 类型复制反馈信息：附带两来源日志、采集只读

对应规格：SC-09（Bug 类型日志小节与 SC-04 同口径）。红灯点：同 SC-09a（复制按钮缺失）。

- 前置数据：同 SC-09a，另预置 `/tmp/agent-team-board.log`（两行已知服务日志）与当前项目 `runtime/logs/perf.log`（一行已知 perf 记录）；类型选「Bug」，填标题。
- 入口操作：点「复制反馈信息」。
- 预期：
  1. 入口可见、面板打开；2. 目标条未识别警示；3. 复制按钮存在（红灯点）；4. 剪贴板被重新写入；
  5. 文本含类型「Bug」与「日志」小节；6. 标注服务日志路径 `/tmp/agent-team-board.log`；
  7. 抄录预置服务日志行；8. 抄录预置 perf 日志内容；9. 两份原日志内容与复制前逐字一致（只读）；
  10. 零 POST 请求；11. 当前项目零落单。
- 观测位置：剪贴板、两份原日志文件、请求账本、当前项目数据目录。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_09_目标未识别时复制反馈信息_Bug_类型附带日志"
}
```

##### SC-09c 空标题拦截复制与复制失败保留输入

对应规格：SC-09（空标题拦截与复制失败恢复分支）。红灯点：同 SC-09a（复制按钮缺失）。

- 前置数据：同 SC-09a；剪贴板基线内容。
- 操作一：标题留空点「复制反馈信息」。预期：零 POST 请求，`#fbTitleHint` 必填提示可见，剪贴板保持基线内容。
- 操作二：填好标题与描述，注入剪贴板写入失败（覆盖 `navigator.clipboard.writeText` 抛 `NotAllowedError`、`document.execCommand('copy')` 返回 false）后点击。预期：提示「复制失败」，面板保持打开，标题与描述保留，剪贴板保持基线内容，全程零 POST 请求。
- 观测位置：请求账本、`#fbTitleHint`、剪贴板、toast、`#fbTitle` / `#fbDesc`、面板可见性。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_09_空标题拦截复制与复制失败保留输入"
}
```

##### SC-09d 目标可识别时不显示复制按钮

对应规格：SC-09（按钮只在「未识别」态存在的防常显护栏）。用例起草阶段（第 2 轮分析）曾按护栏口径不登记——当时断言「按钮不存在」在复制按钮本体落地前恒真、无法形成有效红灯；第 3 轮开发实现复制按钮后，该断言成为可失败的真实回归（防「按钮常显」），按分析轮写明的「开发实现复制按钮后即为防「按钮常显」的正式回归，届时随验证纳入」口径于第 3 轮转正式登记（用例本体与断言未改）。

- 前置数据：同 SC-01 的注册表与种子（目标可识别）。
- 预期：面板内没有「复制反馈信息」按钮（DOM 上不存在，实现按元素计数核）；目标条为「提交目标：agent-team-board」正常态；提交按钮可见。
- 红绿：第 3 轮开发实现后实测绿（实现若让按钮在可识别态残留 DOM，本例即红）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_09_目标可识别时反馈面板不显示复制按钮"
}
```

### SC-10 复制反馈信息文案中英同步（2026-12-07 补充）

完整规格文字（与 README 规格清单逐字一致）：复制反馈信息文案中英同步（2026-12-07 用户补充）：看板切换英文后，「复制反馈信息」按钮显示 Copy feedback info，复制成功提示显示 Copied. Paste it and send it to the agent-team-board developers.。

#### 正常流程

##### SC-10 英文界面下复制按钮与成功提示文案

对应规格：SC-10（兼验 SC-09 的英文分支前置：目标条未识别警示在英文下为英文文案）。红灯点：未识别状态面板内没有复制按钮、无英文文案可读（SC-09 / SC-10 未实现）。

- 前置数据：同 SC-05 种子（目标未识别）；剪贴板基线内容；看板初始中文。
- 入口操作：点语言切换按钮（`#btnLang`）切到 English → 点「反馈」打开面板 → 确认目标条英文警示 → 填标题 → 点复制按钮。
- 预期：
  1. 英文界面反馈入口可见、面板打开。
  2. 目标条显示英文未识别警示（含 `No agent-team-board project found`）。
  3. 复制按钮文案为 `Copy feedback info`（红灯点）。
  4. 复制后剪贴板被重新写入。
  5. 成功提示为 `Copied. Paste it and send it to the agent-team-board developers.`
  6. 零 POST 请求、当前项目零落单（切换语言不改变任何项目数据）。
- 观测位置：页面 `#btnFeedback`、`#fbBanner`、`#fbCopy` 文本、剪贴板、toast、请求账本、当前项目数据目录。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs",
  "method": "test_SC_10_英文界面复制按钮与成功提示文案"
}
```

### 补充规格对既有用例的影响（2026-12-07）

SC-01（面板结构）与 SC-05（目标未识别）在目标可识别 / 未识别两种状态下各自的面板里会多出或隐藏一个按钮，但它们的断言只检查既有元素的存在与取值，不断言“面板内没有其他按钮”，所以**不需要修改既有 7 例**，也不放宽任何断言。[ui-demo.html](./ui-demo.html) 已在第 2 轮分析同步补上「复制反馈信息」按钮（未识别态显示、复制与失败 toast、双语文案）。
