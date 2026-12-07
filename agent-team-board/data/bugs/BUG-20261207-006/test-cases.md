# 测试用例 — BUG-20261207-006 命令行接口文档初稿把 bin 命令文件内容当 JS 执行，shell 包装脚本（bin/atb）取不到 --help

## 用例统计

### 开发轮实测（2026-12-08，全部通过）

- 实现落点：`scripts/lib/api-docs-store.mjs` 的 `f_binHelp` 按 bin 命令文件首行声明行选择解释器——
  shell 声明行（`#!/bin/sh` 等，含 `#!/usr/bin/env <name>` 形态）把命令文件当程序以该解释器启动
  （`sh <文件> --help`，虚拟 sh 启动脚本子集可真实执行 bin/atb 全文）；node 声明行或无声明行的
  JS 文件沿用既有 `node -e <源码> -- --help`（虚拟 node 不能直接启动内存卷脚本文件的约束保留）。
  执行器拆为 `f_runHelp`（argv 异步启动、不传 options.timeout 的虚拟世界约束保留）；「未获取到
  help（原因）」标注分支（SPEC-03-1）不变，读取失败 / 退出码非 0 / 无输出的原因措辞照旧。
- 本单 2 例：`node --test scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs` →
  **2 通过，0 失败**（SC-B6-01 红灯转绿：sh 声明命令一节收录真实用法原文 + 参数 / 报错说明，
  无「未获取到 help」；SC-B6-02 混合清单两节各自完整互不影响）。
- 回归：`node --test` build-api-docs-req-20261201-006 + api-docs-req-20261201-006 + 本单文件 →
  **17 通过，0 失败**（REQ-20261201-006 既有 api-docs 用例全绿，JS 命令取 help 行为不变）。
- lint：`npx eslint scripts/lib/api-docs-store.mjs scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs --max-warnings 0` → 0 错 0 警。
- 真实终端抽样（非断言、供人工核对）：`sh bin/atb --help` 退出码 0、完整用法输出——与初稿收录路径同解释器。

本条目共 **2 个可执行 Blackbox 用例**，全部是本轮分析新登记的红灯用例，同属 1 个测试文件。另有 2 条预期行为（EXPECT-02、EXPECT-03）本轮豁免专用用例，理由见下。占位用例 0，跳过用例 0。

| 预期行为 | 用例 | 数量 | 实际文件 |
| --- | --- | --- | --- |
| EXPECT-01 shell 声明行的命令文件按声明行解释器取 --help，初稿收录真实用法 | SC-B6-01、SC-B6-02 | 2 | `scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs` |
| EXPECT-02 JS 命令文件取 help 的既有行为不变 | 豁免专用用例（SC-B6-02 的 demo 断言即回归验证） | 0 | 理由见下 |
| EXPECT-03 命令文件确实取不到 help 时维持单项标注、不中断整体 | 豁免专用用例 | 0 | 理由见下 |

两例都从真实入口触发：经人工终端执行完整 `atb apidocs start` / `apidocs show`（生产 CLI 逻辑），断言落在初稿文本的决定性断言上（`node:assert`，红灯为 `ERR_ASSERTION`）。红灯点全部在本单新行为上：

- SC-B6-01 修复前红灯于「预期 2」：sh 声明命令 demo-sh 一节现状只有「未获取到 help（退出码 1：SyntaxError: Invalid or unexpected token）」，用法原文断言失败；
- SC-B6-02 的 demo（JS 命令）三条断言修复前后都通过（既有行为正向控制），红灯于「预期 2」demo-sh 用法原文断言——红灯纯因 shell 命令取不到 help，不是装配错误。

### EXPECT-02 豁免专用用例的理由

「JS 命令文件取 help 行为不变」是不得改变的既有行为：现状 JS 命令已经能取到 help，这类护栏断言今天就是绿的，不构成红灯用例。回归验证由 SC-B6-02 承担——该用例主分组为 EXPECT-01（红灯断言在 shell 命令一节），其「预期 1」的三条 demo 断言逐字沿用 REQ-20261201-006 用例 SC-API-03 对 JS 命令的断言内容（用法、参数、报错说明），统计只计一次。既有 SC-API-03 本身本轮已真实重跑通过（见「运行命令与实际结果」），作为 EXPECT-02 的第二重回归证据。

### EXPECT-03 豁免专用用例的理由

「单个命令取不到 help 时标注原因、其余命令照常」是 REQ-20261201-006 SPEC-03-1 的既有行为，README 明确修复不得放宽或收紧。标注发生在初稿渲染分支（`f_renderBinDraft` 对 `help.ok` 为假统一写「未获取到 help（<原因>）」），修复只改变取 help 的执行方式、不改变这一分支，行为没有变化，无红灯可登记。现有覆盖：REQ-20261201-006 用例 SC-API-03 的 demo-bad（--help 退出码 1）一节断言即验证该标注，本轮重跑通过；SC-B6-02 修复后若 shell 命令意外失败也会经同一分支落标（其「预期 3」断言整份初稿无该标注，双向兜住）。「声明行指向的解释器不可用」属新失败路径，其用户可见结果仍是同一标注（原因写明失败方式），修复后如实现有独立分支，开发阶段按 SPEC-03-1 口径以 demo-bad 同款断言方式补护栏即可，分析阶段不预设实现。

### 既有用例影响

先读了所有可能涉及初稿生成与 apidocs 流程的既有用例再判断影响。本单不修改任何业务源码，预期行为对既有断言只保留不放宽，修订动作全部为「保留」：

| 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行情况 |
| --- | --- | --- | --- | --- | --- |
| SC-API-01 ~ SC-API-04、SC-API-11 ~ SC-API-13（REQ-20261201-006 命令行黑盒用例，共 7 例） | `scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` / `test_SC_API_01_start生成两份初稿并返回查漏补缺提示词` 等 | 无变化。bin seed 全为 JS 命令（demo / demo-bad 均为 `#!/usr/bin/env node`），EXPECTED-01 的新解释器路径不触碰其输入；help 失败标注（demo-bad）按 EXPECT-03 保持 | SC-API-03 的 demo 断言（用法/参数/报错）与 demo-bad「未获取到 help」断言不变 | 保留（EXPECT-02 / EXPECT-03 明确保留既有行为） | 已重跑：`node --test scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` → 7/7 通过 |
| 浏览器功能用例（REQ-20261201-006 UI 侧） | `scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` | 无变化。bin seed 同为 JS 命令（demo / demo-bad）；对 API-bin 的断言是页面行名、行状态、定稿与入库流程，不涉及 shell 命令 help 内容 | 无（该文件的初稿内容断言只针对 JS 命令与 API-export） | 保留 | 未重跑（不涉及本单新行为；全仓 lint 通过） |

小结：本轮新增 2、修订 0、删除 0；没有放宽或删减任何既有断言。

### 入口与装配

- **文件分区**：`bin/`（`scripts/tests/bin/tasks/`）。**清单入口**：`package.json` 的 `bin.atb` → `scripts/atb.mjs`；用例经人工终端 spawn 命令名 `atb`（bin 声明命令）执行完整 CLI。
- **调用的 helper 链**：本文件 → `i_createHumanTerminal` / `i_resetHookWorld` / `i_MOCK_PROJECT_ROOT`（`scripts/tests/lib/mock-agent.mjs`，其内 `liteChildProcess.spawn('atb', …)` 即 bin 入口，atb 命令经 `i_installedAtbEnv` 以 npm install -g 装进虚拟卷）；播种直接用 `litenvi-node/lite-fs` 内存卷。
- **受控的环境边界**（只控制环境，不替换业务步骤）：
  - **内存卷**：每个用例 `i_resetHookWorld` 重建 `/mock/project`，package.json、bin 脚本、版本计划为初始条件。
  - **虚拟命令集**：sh 脚本的 help 取回经 lite-child_process 虚拟命令集真实执行——shell 声明行脚本走虚拟 shell 的启动脚本子集（路径处理 + echo + exit，与 bin/atb 安装形态同一执行器），`echo` 经 OS 命令集（文件级显式 `t_installOsCommands()`）输出；JS 命令仍走既有 `node -e` 语义。全程无真实 OS 进程、不预置输出。
- **播种的 sh 脚本**（模拟 bin/atb 形态）：首行 `#!/bin/sh`，脚本体为 `$0` 定位自身 → `case` 绝对路径短路 → `echo` 用法/参数/报错 → `exit 0`，与 demo（JS）的输出结构同构，便于按同款断言对照。
- **观测面**：`apidocs show --json` 返回的初稿全文（业务最终产物）；版本运行目录 `api-docs/` 下的初稿文件存在性。
- **断言约定**：`start` 退出码先做装配基线断言（失败即装配问题，不计红灯）；本单新行为的判定一律 `node:assert` 直接断言初稿文本，红灯保证是 `ERR_ASSERTION`。

**litenvi 依赖**：`package.json` 已声明 `litenvi-node`，本轮没有新增依赖，`package.json` 与锁文件未改动。能力缺口：无——shell 声明脚本在虚拟世界的可执行性已用最小探针验证（`sh <脚本> --help` 退出码 0、stdout 为三条用法行，绝对/相对路径均可），既有 `atb` 命令安装本身也经同一启动脚本子集执行。

### 运行命令与实际结果（2026-12-07，分析轮）

- 静态检查：`npx eslint scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs --max-warnings 0` → 0 错误 0 警告；全仓 `npm run lint` → 通过（0 错误 0 警告）。
- 本单两例：`node --test scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs` → 0 通过，2 失败。全部为断言失败（红灯），逐例实测：
  - SC-B6-01：初稿 demo-sh 一节实际为「未获取到 help（退出码 1：SyntaxError: Invalid or unexpected token）」，「不应再标未获取到 help」断言失败（`ERR_ASSERTION`）；
  - SC-B6-02：demo（JS）三条断言通过，demo-sh 用法原文断言失败（`ERR_ASSERTION`）——红灯纯在 shell 命令新行为。
- 回归：`node --test scripts/tests/bin/tasks/api-docs-req-20261201-006.test.mjs` → 7 通过，0 失败（既有行为未受影响）。
- 修复后的预期：两例全部通过（sh 声明命令按声明行解释器执行、初稿收录真实用法原文，JS 命令行为不变）。

### 未覆盖范围

1. **真实仓库 `bin/atb` 的端到端初稿**：EXPECT-01 判定 3（本仓 atb 一节收录 131 行用法原文）在真实环境经 `sh bin/atb --help`（退出码 0、131 行）与 `node -e "$(cat bin/atb)"`（退出码 1、`[eval]:2`）实测佐证；自动化用例在虚拟世界以同形态 sh 脚本代表，不把整个真实仓库装进内存卷。
2. **除 shell / node 之外的声明行**（如 `#!/bin/bash`、`#!/usr/bin/env python3`）：预期行为按同一路径处理——有可用解释器则取 help、无则按 EXPECT-03 标注；本单验收以 `#!/bin/sh`（bin/atb 实际形态）为准，其他声明行的解释器选择属实现细节，虚拟命令集仅登记 sh，未单列用例。
3. **取 help 执行超时**：现状实现不传 `options.timeout`（源码注明虚拟世界超时句柄会导致 CLI 无法 idle 结束），本单预期行为未新增超时要求，沿用现状。

## 具体用例

### EXPECT-01 shell 声明行的命令文件按声明行解释器取 --help，初稿收录真实用法

#### 正常流程（单一 shell 命令）

##### SC-B6-01 sh 声明命令的初稿收录真实 help 原文，不再标「未获取到 help」

- **对应预期行为**：EXPECT-01（判定 1、2）。
- **前置数据**：`/mock/project` 下 package.json `bin` 只配 `demo-sh` → `bin/demo-sh`（`#!/bin/sh` 包装脚本，输出用法/参数/报错三行）；`scripts/tests/bin/` 检测目录存在；版本计划 BLD-20261201-001 已播种。
- **真实入口操作**：人工终端执行 `atb apidocs start --id BLD-20261201-001 --json`，再 `atb apidocs show <runId> --json` 读初稿。
- **明确预期**：
  1. start 退出码 0（装配基线）。
  2. 初稿 demo-sh 一节不再出现「未获取到 help」（修复前红灯：现状为「未获取到 help（退出码 1：SyntaxError…）」）。
  3. 初稿收录 sh 脚本输出的用法原文「用法：demo-sh <名字>」（「用法（--help 原文）」代码块）。
  4. 参数说明按既有规则提取（含「要问候的人」）。
  5. 报错说明按既有规则提取（含「名字为空时以退出码 3 结束」）。
  6. 初稿按既有落盘位置写在版本运行目录 `api-docs/` 下。
- **独立观测**：`apidocs show` 返回的初稿全文；`agent-team-board/runtime/builds/versions/<计划号>/api-docs/API-bin.md` 文件存在性（内存卷独立读取）。
- **实际文件 / 方法**：`scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs` / `test_SC_B6_01_shell声明命令初稿收录真实help`。
- **本轮实测红灯**：初稿含「未获取到 help（退出码 1：SyntaxError: Invalid or unexpected token）」，预期 2 断言失败（`ERR_ASSERTION`）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs","method":"test_SC_B6_01_shell声明命令初稿收录真实help"}
```

#### 正常流程（JS 与 shell 命令并存）

##### SC-B6-02 JS 命令照旧收录，sh 声明命令收录自己的 help，互不影响

- **对应预期行为**：EXPECT-01（判定 1、2，红灯所在）；关联 EXPECT-02（判定 1、3，demo 三条断言为既有行为正向控制）、EXPECT-03（判定 2「其余命令照常」，预期 3 兜底）。
- **前置数据**：package.json `bin` 配 `demo` → `bin/demo`（`#!/usr/bin/env node`，内容与 REQ-20261201-006 用例同款）与 `demo-sh` → `bin/demo-sh`（`#!/bin/sh` 包装脚本，输出与 demo 同构、文案可区分）；`scripts/tests/bin/` 存在；版本计划已播种。
- **真实入口操作**：同 SC-B6-01（start + show）。
- **明确预期**：
  1. demo（JS）一节照旧收录「用法：demo <名字>」「要打招呼的人」「名字为空时以退出码 2 结束」（修复前后都应通过）。
  2. demo-sh 一节收录「用法：demo-sh <名字>」「要问候的人」「名字为空时以退出码 3 结束」（修复前红灯）。
  3. 整份初稿不出现「未获取到 help」——两命令互不影响，也无任何命令意外失败。
- **独立观测**：`apidocs show` 返回的初稿全文（一份初稿内逐节核对，两节文案可区分，不互相印证）。
- **实际文件 / 方法**：同上文件 / `test_SC_B6_02_JS与shell声明命令并存互不影响`。
- **本轮实测红灯**：demo 三条断言通过后，demo-sh 用法原文断言失败（`ERR_ASSERTION`）——红灯纯在 shell 命令新行为，既有 JS 行为未被触碰。

```code-ref-js
{"path":"scripts/tests/bin/tasks/api-docs-bin-shell-bug-20261207-006.test.mjs","method":"test_SC_B6_02_JS与shell声明命令并存互不影响"}
```
