# BUG-20261212-004 用例清单

> 本文记录本单的用例、对既有用例的影响与当前红绿结果。用例只验证「默认模式下项目列表的全部下发通道不含 agent-team-board 项目、界面不回现、启动定位不落位」，依据是真实看板服务与页面（API 黑盒 + 浏览器黑盒驱动）。实现尚未开始——本轮登记的用例当前全部为预期红灯，红灯点是「管理接口响应原样下发注册表全量（含 agent-team-board 项目）、前端启动定位不校验记忆值」这些待修复行为本身。前置注册表一律混入 agent-team-board 项目与普通项目两类，不使用只含单类项目的干净注册表。

## 用例统计

**登记用例 5 例（全部新增），全部是真实行为用例（API / 页面黑盒），无占位用例。**分析轮登记时全部预期红灯（实现未开始）；红灯证据见下方「分析轮红绿结果」。

| 预期行为 | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 默认模式所有项目列表下发通道同一口径 | SC-01、SC-02、SC-03（兼 EXPECT-04 伴随断言） | 3 | `scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs` / `testDefaultRegisterInitResponsesFilterAtbProject`、`testDefaultRemovalResponsesFilterAtbProject`、`testDefaultScanRowsFilterAtbProject` |
| EXPECT-02 默认模式界面上 agent-team-board 项目不再回现 | SC-04 | 1 | `scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs` / `testRemovePlainProjectDoesNotResurfaceAtbProject` |
| EXPECT-03 启动定位不落位 agent-team-board 项目 | SC-05 | 1 | `scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs` / `testBootSkipsAtbRememberedChoice` |
| EXPECT-04 两侧既有行为保持不变（伴随约束） | SC-01 / SC-02 / SC-03 内伴随断言，不另建例 | — | 与 SC-01～SC-03 同例，统计只计一次 |

```bash
node --test scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs
node --test scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs
```

**分析轮红绿结果**（2026-12-13 分析轮，在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261212-004` 实测）：

- `serve-project-scope-bug-20261212-004.test.mjs`：3 例实跑 0 绿 3 红，均为预期行为红灯（`failureType: testCodeFailure`、`code: ERR_ASSERTION`）。SC-01 红灯点「导入响应不应包含 agent-team-board 项目（当前 `["/mock/project","/mock/plain-two","/mock/atb-checkout"]`）」——导入与初始化响应污染在同一用例内复现确认；SC-02 红灯点「移出响应不应包含 agent-team-board 项目（当前 `["/mock/project","/mock/plain-missing","/mock/atb-checkout"]`）」；SC-03 红灯点「扫描 rows 不应包含 agent-team-board 项目行（当前 `["/mock/atb-checkout","/mock/project"]`）」。
- `project-scope-ui-bug-20261212-004.test.mjs`：2 例实跑 0 绿 2 红（ERR_ASSERTION）。SC-04 红灯点「下拉框不应回现 agent-team-board 项目（实际 `["/mock/project","/mock/atb-repo"]`）」——真实移出流程（面板行内「移出」→ 确认弹层）后列表回现复现确认；SC-05 红灯点「启动后记忆不应仍指向 agent-team-board 项目（当前启动落位被拒项目并写回 `/mock/atb-repo`）」。
- 各红灯用例的伴随断言（普通项目操作 200、注册表文件不被过滤改动、对 agent-team-board 的既有拒绝文案、当前项目保持）在红灯断言之前均已通过，说明装配与伴随约束本身是绿的，红灯只来自本单待修复行为。
- 开发实现后须全绿；定向 lint 与全仓 lint 结果见文末「lint 结果」。

### 测试入口分区与 helper 链（项目启用 `atb/no-undeclared-entry-in-test`）

- **bin 分区（SC-01 / SC-02 / SC-03）**：`scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs`——用例实际以 package.json `bin.atb` 声明的入口起真实看板服务：经 `bin/atb` 包装器与 npm 安装形态起 serve（入口物理路径含 node_modules 段 → 默认模式；装配 helper 同构 serve-project-scope-bug-20261211-002.test.mjs），API 断言经 `litenvi-node/lite-http.mjs` 直连公开接口；端口由 `f_freePort` 预检动态分配，不硬编码。
- **ui 分区（SC-04 / SC-05）**：`scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs`——用例经 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）真实执行启动命令（装配层 spawn `atb serve`，经 `i_installedAtbEnv` 环境 → npm 安装形态 → 默认模式），浏览器导航到 `http://127.0.0.1:{port}/?project=<项目根>`（端口动态）；SC-04 的移出走真实界面交互（`#btnProjManage` → 行内「移出」→ `#projRemoveOk` 确认）。
- 实际调用的 helper 链：`i_openBoard` / `i_PROJECT_ROOT` / `i_REGISTRY_FILE` / `i_boardData`（`scripts/tests/lib/lite-board.mjs`）+ `i_installedAtbEnv`（`scripts/tests/lib/installed-atb.mjs`）+ `i_createMockAgent` / `i_hookPluginRoot`（`scripts/tests/lib/mock-agent.mjs`）+ litenvi 门面 `lite-fs` / `lite-http` / `lite-server` / `lite-child_process` / `lite-process` / `lite-browser` + `lite-cmd-node` / `lite-cmd-os` / `lite-cmd-git`。
- 文件内私有辅助（f_ 前缀，仅装配 / 读取，不含业务断言）：`f_seedBoardProject`（播种看板项目，packageName 决定是否被识别为 agent-team-board）、`f_seedRegistry`（播种独立注册表）、`f_seedAtbRoot` / `f_seedPlainProject`（ui 侧播种项目根 package.json）、`f_freePort` / `f_defaultServe` / `f_api`（沿 serve-project-scope 既有装配 helper 同构）、`f_readProjectOptions`（读下拉框选项与选中值）。
- UI 首跳页面：`/?project=<项目根>`；SC-05 第二跳为无深链首页（启动定位走「上次选择」记忆的真实入口）。

**litenvi 装配**：文件、子进程、HTTP、浏览器分别走 `lite-fs`、`lite-child_process`/`lite-process`、`lite-http`/`lite-server`、`lite-browser` 门面；`litenvi-node` 复用项目已有依赖，本单没有新增依赖，未发现 litenvi 能力缺口。测试显式 `t_mock` 装配并随文件级 after 统一 `t_unmock` 清理；工作区首次使用时执行 `npm install` 装配既有依赖（package.json / package-lock.json 未改动）。

### 用例影响与既有用例核查

本单不推翻任何既有规格；「默认模式过滤 agent-team-board 项目」口径来自 BUG-20261211-002 的既有决定，本单把同一口径延伸到其余下发通道。逐个读了断言管理接口的既有用例后结论如下：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 项目管理既有 UI 用例（REQ-20260910-005 / REQ-20260910-010 系列） | `scripts/tests/ui/project/project.test.mjs`、`project-init.test.mjs` | EXPECT-01 管理接口下发结果按模式过滤 | 既有用例的注册表前置都只含普通项目，过滤对它们是空操作；断言对象是注册表文件内容与请求计数，不是响应列表内容 | **保留**，不改；实现后随全量回归观察，转红即回归 | 随本单全量验证观察，不单独跑 |
| 新建表单入口用例（REQ-20261201-012） | `scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` | 同上 | 注册表只含普通项目；断言目标条与请求计数 | **保留**，不改 | 随本单全量验证观察，不单独跑 |
| BUG-20261211-002 用例（下发过滤 / 拒绝文案 / beta 全列 / 空态引导） | `scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs` 等三个文件 | EXPECT-01 第三条、EXPECT-04 明确「既有拒绝行为与文案、beta 行为保持不变」 | 断言的行为正是本单要求保持的约束 | **保留**，不改；实现后必须保持全绿，转红即回归 | `node --test scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs`（实现后回归） |

## 具体用例

### EXPECT-01 默认模式下所有项目列表下发通道同一口径

完整预期文字（与 README 逐字一致）：前置：默认模式看板已启动（安装命令，端口 8888），注册表同时登记普通项目与 agent-team-board 项目（混存状态）。`/api/register`、`/api/init`、`/api/project/remove`、`/api/project/remove-missing` 四个管理接口响应中的 `projects` 字段，与 `/api/project/scan` 响应中的 `rows` 与 `defaultProject`，都不含项目根 `package.json` 的 `name` 字段为 `agent-team-board` 的项目（判定沿用服务端既有口径 `f_isAtbProjectRoot`：package.json 缺失、不可读或解析失败的项目一律按普通项目保留）；对普通项目的导入、初始化、移出、扫描不受影响。过滤只作用于下发结果：上述任何操作不得增删注册表文件 `projects` 与 `removed` 的内容——切换回 beta 模式后全部项目照常列出（承接 BUG-20261211-002 EXPECT-05 口径）。对 agent-team-board 项目自身的导入、初始化、深链拒绝行为与文案保持不变（400「默认模式不支持导入 agent-team-board 项目…」，BUG-20261211-002 既有约束）。

#### 正常流程

##### SC-01 默认看板导入与初始化响应不含 agent-team-board 项目

对应规格：EXPECT-01（兼 EXPECT-04 的拒绝文案伴随断言）。混三类项目的注册表下，导入与初始化普通项目的成功响应 lists 不含 agent-team-board 项目，注册表文件不受下发过滤改动，对 agent-team-board 项目的导入保持既有拒绝。

- 前置数据：内存卷播种两个已初始化普通项目 `/mock/project`、`/mock/plain-two`、一个已初始化 agent-team-board 项目 `/mock/atb-checkout`，另备一个仅含根 package.json 的未初始化普通项目 `/mock/plain-fresh`；注册表三类混存。
- 入口操作：经安装形态 `atb serve`（bin/atb 包装器 → npm 安装产物，默认模式）起看板，依次 `POST /api/register`（普通项目）、`POST /api/init`（未初始化普通项目）、`POST /api/register`（agent-team-board 项目）。
- 预期：导入响应 `projects` 含普通项目、不含 agent-team-board 项目（红灯点：当前原样下发注册表全量）；初始化 200 且真实建数据、响应 `projects` 不含 agent-team-board 项目（红灯点）且含新登记项目；注册表文件保留 agent-team-board 项目与全部普通项目（过滤不写注册表，伴随）；对 agent-team-board 项目导入仍 400 且错误含「不支持导入 agent-team-board」（伴随，当前绿）。
- 观测位置：各接口状态码与 JSON 回包、`/mock/plain-fresh/agent-team-board/runtime/config.json` 落盘、注册表文件原文（公开 API 与文件独立观测，不经前端）。
- 不应发生的变化：过滤不增删注册表 `projects` 与 `removed`；对 agent-team-board 的拒绝行为与文案不变。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs",
  "method": "testDefaultRegisterInitResponsesFilterAtbProject"
}
```

##### SC-02 默认看板移出与批量移出响应不含 agent-team-board 项目

对应规格：EXPECT-01（兼 EXPECT-04）。移出普通项目与批量移出缺失普通项目的成功响应 lists 不含 agent-team-board 项目；移出语义在注册表真实发生。

- 前置数据：内存卷播种默认普通项目 `/mock/project`、待移出普通项目 `/mock/plain-two`、缺失普通项目 `/mock/plain-missing`（仅登记不建目录）、已初始化 agent-team-board 项目 `/mock/atb-checkout`；注册表混存。
- 入口操作：经安装形态 atb serve 起默认看板，依次 `POST /api/project/remove`（移出 `/mock/plain-two`）、`POST /api/project/remove-missing`（移出 `/mock/plain-missing`）。
- 预期：移出响应 `projects` 不含被移出项目与 agent-team-board 项目（红灯点）、`defaultProject` 非 agent-team-board 项目（伴随，当前绿）；批量移出 `removed` 含缺失项目、响应 `projects` 不含 agent-team-board 项目（红灯点）；注册表文件 `projects` 保留 agent-team-board 项目与默认项目、`removed` 记录两个被移出项目（伴随）。
- 观测位置：各接口状态码与 JSON 回包、注册表文件原文。
- 不应发生的变化：过滤不写注册表；批量移出的「服务端逐项重新核实候选」语义不变。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs",
  "method": "testDefaultRemovalResponsesFilterAtbProject"
}
```

##### SC-03 默认看板扫描 rows 与 defaultProject 不含 agent-team-board 项目

对应规格：EXPECT-01（兼 EXPECT-04）。`/api/project/scan` 的 rows 只映射可见项目、summary 与可见口径一致、defaultProject 与 `/api/health` 同口径，扫描保持只读。

- 前置数据：内存卷播种已初始化普通项目 `/mock/project` 与已初始化 agent-team-board 项目 `/mock/atb-checkout`；注册表混存且 agent-team-board 项目登记在前（现实现 scan 的 `defaultProject` 取注册表第一项，红灯点可观测）；请求前快照注册表原文。
- 入口操作：经安装形态 atb serve 起默认看板，`POST /api/project/scan`。
- 预期：rows 不含 agent-team-board 项目行（红灯点）且含普通项目行；`summary.total` 与 rows 长度一致且为 1（红灯点：当前原样全量计 2）；`defaultProject` 非 agent-team-board 项目（红灯点：当前取注册表第一项即 agent-team-board）；注册表文件与快照逐字一致（扫描只读，伴随，当前绿）。
- 观测位置：扫描 JSON 回包、注册表文件原文。
- 不应发生的变化：扫描不写注册表、不播种默认项目（既有注释语义）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs",
  "method": "testDefaultScanRowsFilterAtbProject"
}
```

### EXPECT-02 默认模式界面上 agent-team-board 项目不再回现

完整预期文字（与 README 逐字一致）：前置：同 EXPECT-01；用户在默认看板执行移出 / 导入 / 初始化 / 批量移出任一普通项目。操作完成后，顶栏项目下拉框与「管理项目」面板列表都不出现 agent-team-board 项目（前端切换器与管理面板共用下发列表，服务端过滤后自然不回现）。列表中不存在该项目，即不存在「切过去」的入口：不存在可点出大面积报错的选项。当前项目被移出后的自动落位、空态引导（「暂无项目」占位与引导卡）沿用既有形态。

#### 正常流程

##### SC-04 移出普通项目后下拉框与管理面板不回现 agent-team-board 项目

对应规格：EXPECT-02（README 复现步骤通道一的页面黑盒形态）。经「管理项目」真实移出流程后，切换器与面板列表不回现。

- 前置数据：lite 世界注册表整表覆写为当前普通项目 `/mock/project`、待移出普通项目 `/mock/notes-app`（仅根 package.json）与 agent-team-board 项目 `/mock/atb-repo` 三类混存。
- 入口操作：浏览器打开默认看板首页 `/?project=/mock/project`；点顶栏「管理项目」打开面板，对 `/mock/notes-app` 行点「移出」，确认弹层点「确认移出」（全部真实界面交互）。
- 预期：移出请求回包且下拉框刷新（notes-app 选项消失，伴随）；下拉框选项不含 agent-team-board 项目根（红灯点：当前移出响应原样下发注册表全量，前端写回后选项为 `["/mock/project","/mock/atb-repo"]`）；面板行列表不出现指向 agent-team-board 项目的「切换」按钮（红灯点，同上）；当前项目保持 `/mock/project` 且选项保留（伴随）。
- 观测位置：页面 `#projectSel` 全部 `option` 的 `value` 与选中值、`#projList` 内全部 `data-pj-switch` 目标、请求账本 `POST /api/project/remove`。
- 不应发生的变化：当前项目不被切换；面板行形态（名称 / 路径 / 扫描状态 / 按钮）不变。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs",
  "method": "testRemovePlainProjectDoesNotResurfaceAtbProject"
}
```

### EXPECT-03 启动定位不落位 agent-team-board 项目

完整预期文字（与 README 逐字一致）：前置：默认模式看板已启动；「上次选择」记忆（localStorage `atb.project`）指向 agent-team-board 项目（历史残留或修复前遗留）。打开默认看板首页（不带深链）时，启动定位回退到服务端默认项目（`/api/health` 的 `defaultProject`）；无默认项目时进入既有「暂无项目」空态。页面正常加载：看板数据请求全部指向回退后的项目，不出现指向 agent-team-board 项目的请求与 400 报错；记忆同步更新为回退后的项目（下次启动不再反复落位被拒项目）。URL 深链显式指向 agent-team-board 项目的行为不变：服务端仍按既有口径 400 拒绝并给出明确文案（显式意图走既有拒绝设计，不属于「列表回现」问题）。

#### 正常流程

##### SC-05 记忆指向 agent-team-board 项目时启动回退默认项目

对应规格：EXPECT-03（README 复现步骤通道二的页面黑盒形态）。记忆残留时启动不落位被拒项目，页面正常加载。

- 前置数据：lite 世界注册表整表覆写为普通项目 `/mock/project`（服务端默认项目）与 agent-team-board 项目 `/mock/atb-repo` 混存；页面先经深链 `/?project=/mock/project` 打开（建立「记忆为普通项目」基线）。
- 入口操作：把 localStorage `atb.project` 改写为 `/mock/atb-repo`（历史残留形态），无深链回首页触发启动定位的真实入口路径。
- 预期：基线记忆为当前普通项目（伴随）；启动后记忆不再指向 agent-team-board 项目——更新为回退后的默认项目（红灯点：当前启动落位被拒项目并把记忆原样写回 `/mock/atb-repo`）；看板数据请求不指向 agent-team-board 项目（红灯点：当前启动即发被拒请求）；页面为实时连接而非「服务离线」错误态（红灯点：当前 /api/board 400 触发离线标记）；下拉框选中服务端默认项目（伴随）。
- 观测位置：localStorage `atb.project`、请求账本 `GET /api/board` 的 `project` 参数、`#pollState` 的 `title`、`#projectSel` 选中值。
- 不应发生的变化：深链通道行为不变（服务端拒绝口径已覆盖，不在前端校验范围）；普通项目的看板渲染不受影响。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs",
  "method": "testBootSkipsAtbRememberedChoice"
}
```

### EXPECT-04 两侧既有行为保持不变（伴随约束）

完整预期文字（与 README 逐字一致）：beta 模式（源码启动，端口 7777）的项目列表照常全列所有项目，注册表读写行为不变。默认模式对 agent-team-board 项目的既有拒绝行为与文案不变（见 EXPECT-01 第三条）。「全局任务」面板的跨项目只读聚合行为不在本单范围（现状保持，见未覆盖范围）。

（无独立用例：beta 侧全列与注册表不变由 BUG-20261211-002 既有用例继续覆盖（SC-01 beta 全列 / SC-02 默认过滤对照）；默认模式拒绝文案由本单 SC-01 预期 4 伴随断言覆盖；全局任务面板为现状保持，不需要新断言。统计只计一次，见统计表。）

##### SC-01 豁免专用用例：理由

EXPECT-04 是本单新行为的「保持不变」边界约束：beta 侧行为与注册表不变已由 BUG-20261211-002 既有用例锁定（本单不改动它们），默认模式拒绝文案作为 SC-01 的伴随断言在同一请求序列内完成——单独建例需要为「不应变化的行为」另起一套前置，只会复制 SC-01 的装配且无独立红灯点，故不设专用用例。

### 未覆盖范围

- **「全局任务」面板的跨项目聚合**（`/api/batch/global`）在默认模式下仍会列出 agent-team-board 项目的任务行——该面板是只读监控聚合、没有切换项目入口，不属于「项目列表」下发通道；本单不改其现状（EXPECT-04 已声明）。若后续人工认为默认模式的全局面板也应过滤，另立条目。
- **URL 深链显式指向 agent-team-board 项目时页面级错误呈现**：服务端按既有口径 400 拒绝并给出明确文案（BUG-20261211-002 SC-02 预期 6 已锁定接口层），页面呈现沿用现状；本单只管「列表回现」与「启动落位」两个通道。
- **EXPECT-02 的导入 / 初始化 / 批量移出三个入口的页面黑盒形态**未逐入口建例——三个入口与移出共用同一条前端写回路径（`f_applyProjectList` 写 `state.projects`），SC-04 经移出入口已覆盖该路径；接口层三入口由 SC-01 / SC-02 覆盖。
- **EXPECT-03「无默认项目时进入空态」分支**未单独建例——空态双形态已被 BUG-20261211-002 SC-04 锁定，本单场景聚焦「有默认项目时的回退落位」。
- 「package.json 缺失 / 不可读 / 解析失败按普通项目保留」的判定边界未单独建例——判定口径沿用服务端既有函数 `f_isAtbProjectRoot`，其自身边界由实现回归覆盖。

### lint 结果

- 定向 lint（本单两个新增测试文件）与全仓 `npm run lint`（`eslint . --max-warnings 0`）：0 错误、0 警告（退出码 0），2026-12-13 分析轮实测，输出摘录见 `agent-team-board/runtime/dispatch/runs/run-20261213-200819-3f0d/`。
