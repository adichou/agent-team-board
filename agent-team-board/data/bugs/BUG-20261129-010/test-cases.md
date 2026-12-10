# 测试用例 — BUG-20261129-010 需求列表卡片不再展示 Git 提交号

## 用例统计

- **文档状态**：2026-11-29，第 1 轮挂起提问后由人工作答（问题 1、问题 2 都选 A）续跑完成。登记的是本单新行为的红灯用例：修复前全红，修复后应全部转绿。
- **总用例数**：登记 8 例，全部是真实行为用例，没有占位、没有跳过。其中 5 例是本单新写的，3 例是按本单口径修订的既有用例（分别在别的条目名下的测试文件里）。
- **分组**（按预期行为；跨组的用例只计一次）：
  - EXPECT-01 列表卡片不再出现提交号 → SC-01、SC-02、SC-REQ-ASSOC-02（修订）、SC-BATCH-COMMIT-04（修订），4 例。
  - EXPECT-02 迟到的刷新不让提交号回来 → SC-03、SC-PROJECT-24（修订），2 例。
  - EXPECT-03 详情抽屉保留「提交状态」→ 不变行为，不新登记红灯用例，由既有用例守护（见该组说明）。
  - EXPECT-04 卡片保留「未提交」标记与重试按钮 → SC-04、SC-05，2 例（两例同时关联 EXPECT-01，只计在 EXPECT-04）。
- **测试文件与方法**：
  - `scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs`：`testPendingTestCardHidesCommitHashes`（SC-01）、`testDoneBugCardHidesCommitHash`（SC-02）、`testCardStaysFreeOfCommitHashesAfterLateCommit`（SC-03）、`testMixedLaneKeepsUncommittedBadgeWhileHidingHashes`（SC-04）、`testRetryBadgeStaysAndHashStaysHiddenAfterRecovery`（SC-05）。
  - `scripts/tests/ui/requirements/requirements-associations.test.mjs`：`test_SC_REQ_ASSOC_02_关联_Git_提交号展示及复制`（修订）。
  - `scripts/tests/ui/batch/batch-commit-retire.test.mjs`：`test_SC_BATCH_COMMIT_04_已完成条目关联提交不在卡片直显短号`（修订）。
  - `scripts/tests/ui/project/project-init.test.mjs`：`test_SC_PROJECT_24_提交索引轮询联动与签名剪枝`（修订）。
- **测试入口归类**（项目启用了 `atb/no-undeclared-entry-in-test`）：
  - 文件分区：四个文件都在 `ui/`。
  - 清单入口：`atb serve`（`package.json` 的 `bin.atb` → `scripts/atb.mjs`；`eslint.config.mjs` 登记 `uiTest: { startup: 'atb serve' }`）。首页 `http://127.0.0.1:{port}/?project=<项目根>`，端口由装配时预检到的空闲端口决定，不写死。
  - 调用的 helper 链：本单文件、`requirements-associations.test.mjs`、`project-init.test.mjs` → `i_openReqBoard` / `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）→ `f_ensureServer`（`liteChildProcess.spawn('atb', ['serve'])`）→ `page.goto(…)` 并等待 `#reqView` 出现、首轮轮询落定；`batch-commit-retire.test.mjs` 直接调用 `i_openBoard`。页面定位用 `i_lane`、`i_row`、`i_openItem`、`i_SEL`（`scripts/tests/lib/req-selectors.mjs`）。
- **环境边界**：文件、Git、子进程、HTTP 都经 litenvi-node 的 lite 门面（装配与复位在 `lite-board.mjs`：`liteFs.t_mock` / `t_unmock`、`t_installGit()` 等）。用例通过真实浏览器访问内存里的看板服务，Git 提交由 lite 命令集真实执行；SC-05 的「查询失败」用 `lite-http` 的故障注入（`f.environment.http.injectFault`，持续性 503，用例内移除）模拟服务端故障。不 Mock 任何业务函数，不预置业务步骤的结果。没有发现 litenvi 能力缺口。
- **完成信号**（都不用固定等待）：
  - 「主轮询走完」：每轮主轮询最后一个请求 `GET /api/dispatch/pending` 记入请求账本的次数。它记入时，同一轮里排在它前面的提交状态取数与列表重绘已经做完。
  - 「卡片按最新提交状态重绘完成」：名下有关联提交的卡片上「未提交」徽标消失。修复前同一轮重绘画出提交号、修复后什么都不画，所以这个信号与修复前后无关。
  - 「恢复完成」：重试入口消失；「点重试发出了请求」：请求账本里 503 的提交状态请求数增加。
- **断言分工**：页面等待、基线、保留项用 Playwright 的 `expect`（自带重试）；判定本单新行为的决定性断言用 `node:assert`，并且排在完成信号之后。这样修复前失败的是明确的断言（例如「卡片不应出现提交号（实得 3 个）」），修复后不会因为数据还没到而误判。
- **用例影响**（既有用例；修订已在本轮执行）：

  | 用例编号与名称 | 实际文件 / 方法 | 对应预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
  | --- | --- | --- | --- | --- | --- |
  | SC-REQ-ASSOC-02 关联 Git 提交号展示及复制 | `scripts/tests/ui/requirements/requirements-associations.test.mjs` · `test_SC_REQ_ASSOC_02_关联_Git_提交号展示及复制` | EXPECT-01（卡片不再有提交号）、EXPECT-03（详情保留） | 原「卡片上的提交号等于真实提交、双击复制、不误开详情」不再成立 | **修改**。场景从卡片改到详情抽屉：短号文本、复制属性、双击复制、不离开当前详情；并新增「卡片不出现提交号」断言。编号、标题、方法名不变，文件头注释同步 | `node --test scripts/tests/ui/requirements/requirements-associations.test.mjs` |
  | SC-BATCH-COMMIT-04 已完成条目关联提交不在卡片直显短号（原「关联提交短号直显」） | `scripts/tests/ui/batch/batch-commit-retire.test.mjs` · `test_SC_BATCH_COMMIT_04_已完成条目关联提交不在卡片直显短号` | EXPECT-01 | 原「卡片显示 1 枚短号并带完整提交号复制属性」整条不再成立 | **修改（就地改写，不删除）**。断言反转为「卡片不显示短号、无『未提交』徽标」；保留原场景对数据源的验证（这条提交仍在提交索引里）。标题与方法名随行为改名，编号不变，文件头注释同步 | `node --test scripts/tests/ui/batch/batch-commit-retire.test.mjs` |
  | SC-PROJECT-24 提交索引轮询联动与签名剪枝 | `scripts/tests/ui/project/project-init.test.mjs` · `test_SC_PROJECT_24_提交索引轮询联动与签名剪枝` | EXPECT-02（列表部分）；EXPECT-03（详情部分不变） | 「轮询后列表出现新提交号」不再成立 | **修改**。列表断言改为「『未提交』徽标随新提交消失（列表仍随提交索引联动重绘）+ 卡片不出现提交号」，并补外部提交前「未提交」的基线；详情断言与签名剪枝断言不变 | `node --test scripts/tests/ui/project/project-init.test.mjs` |
  | SC-PROJECT-16 Git工作流幂等与真实提交索引 | 同上文件 · `test_SC_PROJECT_16_Git工作流幂等与真实提交索引` | EXPECT-03 | 无 | **保留**。断言详情抽屉里的短号与复制属性，行为不变；实跑绿灯 | 同上 |
  | SC-REQ-ASSOC-01 待测试报告元信息与无提交标记 | `requirements-associations.test.mjs` · `test_SC_REQ_ASSOC_01_待测试报告元信息与无提交标记` | EXPECT-03 | 无 | **保留**。详情含「未提交」，行为不变；实跑绿灯 | 同 ASSOC-02 |
  | SC-REQ-ASSOC-03 提交查询失败可就地重试 | 同上文件 · `test_SC_REQ_ASSOC_03_提交查询失败可就地重试` | EXPECT-04 | 无 | **保留**。卡片重试徽标 → 恢复「未提交」，行为不变；实跑绿灯。它守护「点重试直接恢复成功」的路径 | 同 ASSOC-02 |
  | SC-BATCH-COMMIT-03 已完成条目未提交徽标 | `batch-commit-retire.test.mjs` · `test_SC_BATCH_COMMIT_03_已完成条目未提交徽标` | EXPECT-04 | 无 | **保留**。卡片「未提交」+ 页面经 item-status 取数，行为不变；实跑绿灯 | 同 COMMIT-04 |
  | SC-REQ-LIST-03 六档状态与 Bug 统一展示 | `scripts/tests/ui/requirements/requirements-list.test.mjs` · `test_SC_REQ_LIST_03_六档状态与_Bug_统一展示` | EXPECT-04 | 无 | **保留**。待测试、已完成行显示「未提交」；实跑绿灯 | `node --test --test-name-pattern "SC-REQ-LIST-03" scripts/tests/ui/requirements/requirements-list.test.mjs` |
  | SC-REQ-TABSROW-07 f_renderDrawer 全形态渲染矩阵 | `scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` · `test_SC_REQ_TABSROW_07_f_renderDrawer_全形态渲染矩阵` | EXPECT-03 | 无 | **保留**。详情含「提交状态」；实跑绿灯 | `node --test --test-name-pattern "SC-REQ-TABSROW-07" scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` |
  | SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 | `scripts/tests/ui/requirements/req-detail-testcase.test.mjs` · `testCoverageReportGenerationAndCommit` | EXPECT-03、EXPECT-04（页面继续取提交状态） | 无 | **保留**。提交状态轮询触发整抽屉重建；实跑绿灯 | `node --test --test-name-pattern "SC-CASES-TAB-06" scripts/tests/ui/requirements/req-detail-testcase.test.mjs` |
  | SC-SITE-03 应用重入保持单轮询与离开停止 | `scripts/tests/ui/site/site-layout.test.mjs` · `test_SC_SITE_03_应用重入保持单轮询与离开停止` | 不变项（每轮轮询仍取一次提交状态） | 无 | **保留**；实跑绿灯 | `node --test --test-name-pattern "SC-SITE-03" scripts/tests/ui/site/site-layout.test.mjs` |

  核查范围与其余结论见 README「既有用例核查」：`req-ui-demo-ai-blockers.test.mjs`、`worktree-reverify-bug-20261129-008.test.mjs`、`confirm-supplement-ledger-bug-20261127-004.test.mjs` 及 `scripts/tests/bin/agent/` 下各用例不涉及界面上的提交号展示，不受影响、不修订。共享选择器 `i_SEL.commitHashBadge`、`i_SEL.commitRetryBadge` 仍被上述用例使用，不清理。
- **实际运行命令**（在分析工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-010` 执行）：
  - 本单用例：`node --test scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs`；单跑一例加 `--test-name-pattern "SC-01"`。
  - 修订的既有用例与保留的守护用例：见上表最后一列。
  - lint：`node_modules/.bin/eslint scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs scripts/tests/ui/requirements/requirements-associations.test.mjs scripts/tests/ui/batch/batch-commit-retire.test.mjs scripts/tests/ui/project/project-init.test.mjs --max-warnings 0`（与 `npm run lint` 同一配置）。
- **预期红灯与实际结果**（2026-11-29 实跑，修复前）：登记的 8 例全部红灯，都是有效的断言红灯（`node:assert` 的 `ERR_ASSERTION`，不是环境错误、取消或超时）：
  - SC-01：`卡片不应出现提交号（实得 3 个）`。
  - SC-02：`卡片不应出现提交号（实得 1 个）`。
  - SC-03：`轮询刷新后卡片仍不应出现提交号（实得 2 个）`。
  - SC-04：`有关联提交的卡片不应出现提交号（实得 1 个）`。排在它前面的保留项（没有提交的 Bug 卡片显示「未提交」）已通过。
  - SC-05：`恢复后卡片不应出现提交号（实得 1 个）`。排在它前面的各步已通过：失败时出现重试入口、点重试重新请求、重试仍失败按钮保留、不打开详情、无写请求、解除故障后按钮消失。
  - SC-REQ-ASSOC-02：`列表卡片不应出现提交号（实得 1 个）`；同文件其余 5 例绿灯。
  - SC-BATCH-COMMIT-04：`列表卡片不应直显关联提交短号（实得 1 个）`；同文件其余 3 例绿灯。
  - SC-PROJECT-24：`轮询联动后列表卡片不应直显提交号（实得 1 个）`；同文件 SC-PROJECT-15、SC-PROJECT-16 绿灯。
  - 保留的守护用例 SC-REQ-LIST-03、SC-REQ-TABSROW-07、SC-CASES-TAB-06、SC-SITE-03 实跑绿灯。
- **lint**：上列四个测试文件 0 错误 0 警告。
- **未覆盖范围**：
  - 「点重试后立即恢复成功，且名下有关联提交」这一种组合没有单独立例：SC-05 走的是「重试仍失败 → 下一轮轮询恢复」，「点重试恢复成功」由 SC-REQ-ASSOC-03 守护（无提交的条目）。两条路径恢复后的重绘是同一段页面逻辑。
  - 「提交状态还没取回」的瞬间态（卡片先显示「未提交」）没有立例：这是现状、本单不改，且要在首轮取数返回前观察，装配成本高于价值。
  - 待测试档卡片不随提交索引自动重绘（README「已知现状」）不在本单范围，未立例。
  - 英文界面：本单没有新增或修改文案，未立例。

## 具体用例

### EXPECT-01 列表卡片不再出现提交号

#### 正常流程

##### SC-01 待测试档需求卡片不再出现提交号（多条关联提交）

- **对应预期行为**：EXPECT-01（截图场景：同一单号下有多条带单号的提交）。
- **前置数据**：条目 REQ-20261001-001 处于待测试（开发中且 Agent 已上报完成，认领者 codex-worker）；内存仓库里先建三条主题带该单号的真实提交（doc / feat / test 各一条）。
- **真实入口操作**：打开看板需求页，等首轮主轮询把提交状态取回，点左侧状态栏「待测试」，等卡片上「未提交」消失，看该条目卡片。
- **预期**：服务端提交索引（`GET /api/commit/item-status`）列出这三条提交；卡片显示单号、标题、认领者；卡片里没有提交号元素（`.commit-hash`、`[data-copy-hash]`），首行文字不含任何一条提交的 5 位短号；Git 历史仍是这三条提交，期间没有任何写请求。
- **独立观测**：提交索引经公开接口直接读取；Git 历史经 `f.environment.git.i_log()` 读取；写请求经请求账本 `f.requests('POST', /./)` 统计。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs", "method": "testPendingTestCardHidesCommitHashes"}
```

##### SC-02 已完成档 Bug 卡片不再出现提交号（单条关联提交）

- **对应预期行为**：EXPECT-01（Bug 卡片与需求卡片共用同一渲染路径）。
- **前置数据**：Bug 条目 BUG-20261001-001 已完成；内存仓库里有一条主题带该单号的真实提交。
- **真实入口操作**：打开看板需求页，等首轮主轮询把提交状态取回，点左侧状态栏「已完成」，等卡片上「未提交」消失，看该条目卡片。
- **预期**：服务端提交索引列出这条提交；卡片显示单号与标题；卡片里没有提交号元素，首行文字不含这条提交的 5 位短号；Git 历史不变，期间没有任何写请求。
- **独立观测**：同 SC-01。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs", "method": "testDoneBugCardHidesCommitHash"}
```

##### SC-REQ-ASSOC-02 关联 Git 提交号展示及复制（既有用例，已修订）

- **对应预期行为**：EXPECT-01（卡片不再有提交号）；EXPECT-03（详情抽屉保留提交号与双击复制）。
- **前置数据**：条目 REQ-20261001-001 已完成；内存仓库 init main 后提交一次（主题 `feat: 需求提交 REQ-…`，仅该条目 README）。
- **真实入口操作**：切到「已完成」档看卡片；点开条目，在详情抽屉「提交状态」行双击短号。
- **预期**：卡片上没有提交号元素；详情「提交状态」行显示前 5 位短号、带等于真实提交号的复制属性；双击后剪贴板是完整提交号；双击后详情仍是当前条目（标题与单号不变）。
- **独立观测**：剪贴板经 `i_clipboard(f)` 读取；提交主题经 Git 历史读取。
- **修订说明**：修订前在卡片上验证短号与双击复制；卡片上的提交号按本单去掉后，同一行为改在详情里验证，并加上「卡片不出现提交号」。排在红灯断言之后的详情部分，已用临时脚本在当前产品上单独跑通。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/requirements-associations.test.mjs", "method": "test_SC_REQ_ASSOC_02_关联_Git_提交号展示及复制"}
```

##### SC-BATCH-COMMIT-04 已完成条目关联提交不在卡片直显短号（既有用例，已就地改写）

- **对应预期行为**：EXPECT-01；不变项（提交索引照常收录带单号的提交）。
- **前置数据**：已完成条目 REQ-20261001-001；页面打开后在工作区制造一条主题带单号的真实提交。
- **真实入口操作**：重载页面，切到「已完成」档，等卡片上「未提交」消失，看卡片。
- **预期**：卡片上没有短号、没有「未提交」徽标；页面经 `/api/commit/item-status` 取提交状态；这条提交在提交索引里。
- **独立观测**：请求账本；提交索引经公开接口读取。
- **修订说明**：修订前断言「卡片直显 1 枚短号并带完整提交号复制属性」，这正是本单要去掉的表现。就地改写为新口径，没有删除用例，保留了它对数据源的验证。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/batch/batch-commit-retire.test.mjs", "method": "test_SC_BATCH_COMMIT_04_已完成条目关联提交不在卡片直显短号"}
```

### EXPECT-02 迟到的刷新不让提交号回来

#### 异常流程

##### SC-03 外部新增提交并经轮询刷新后卡片仍不出现提交号

- **对应预期行为**：EXPECT-02。
- **前置数据**：条目 REQ-20261001-001 已完成，内存仓库里先有一条主题带该单号的提交。
- **真实入口操作**：打开看板需求页，等首轮主轮询走完，切到「已完成」档；然后在页面开着的情况下于外部再提交一条主题带该单号的改动，再等之后两轮主轮询走完（至少一整轮在新增提交之后开始并取回新的提交状态），看该条目卡片。
- **预期**：服务端提交索引同时包含原提交与新增提交；卡片里仍然没有提交号元素，首行文字不含两条提交的短号，单号照常显示；除那次外部提交外页面没有产生任何写请求。
- **独立观测**：同 SC-01；轮询完成的信号是每轮主轮询最后一个请求记入账本的次数。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs", "method": "testCardStaysFreeOfCommitHashesAfterLateCommit"}
```

##### SC-PROJECT-24 提交索引轮询联动与签名剪枝（既有用例，已修订）

- **对应预期行为**：EXPECT-02（列表随提交索引联动重绘，但不再出现提交号）；EXPECT-03（详情显示新提交号，不变）。
- **前置数据**：已完成条目 REQ-20261001-001，main 基线没有带单号的提交。
- **真实入口操作**：切到「已完成」档并打开详情（此时卡片显示「未提交」、详情没有短号）；用受控浏览器时钟暂停轮询，在外部提交一条主题带单号的改动，推进一个轮询周期。
- **预期**：详情出现新提交号（复制属性等于真实提交号）；卡片上「未提交」徽标随新提交消失（说明列表确实按提交索引重绘了），但卡片不出现提交号；之后重复轮询不重建已打开的详情；没有写请求，读不追加 Git 提交。
- **独立观测**：受控时钟 `f.page.clock`；Git 历史与请求账本。
- **修订说明**：修订前断言「列表与详情都出现新提交号」。列表那条改为「徽标消失 + 不出现提交号」；只写「不出现提交号」的话，列表即使根本没重绘也能通过，所以保留「徽标消失」作为列表确实联动重绘的证据。其余断言未动。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/project/project-init.test.mjs", "method": "test_SC_PROJECT_24_提交索引轮询联动与签名剪枝"}
```

### EXPECT-03 详情抽屉保留「提交状态」

本项是不变行为，不新登记红灯用例。守护它的既有用例（都保留、未改动，实跑绿灯，位置见用例统计的用例影响表）：

- 详情里的短号文本与复制属性：SC-PROJECT-16。
- 轮询后详情显示新提交号：SC-PROJECT-24（详情部分）。
- 详情含「提交状态」：SC-REQ-TABSROW-07。
- 详情无提交时显示「未提交」：SC-REQ-ASSOC-01。
- 详情里双击短号复制完整提交号：SC-REQ-ASSOC-02（修订后）。

### EXPECT-04 卡片保留「未提交」标记与「提交状态加载失败」重试按钮

#### 正常流程

##### SC-04 同屏有关联提交的卡片不留提交标记、无关联提交的卡片仍显示「未提交」

- **对应预期行为**：EXPECT-04（同屏两类卡片并存）；EXPECT-01（有提交的卡片不出现提交号）。
- **前置数据**：需求 REQ-20261001-001 与 Bug BUG-20261001-002 均已完成；内存仓库里只有一条主题带需求单号的提交，Bug 条目名下没有提交。
- **真实入口操作**：打开看板需求页，等首轮主轮询把提交状态取回，切到「已完成」档，看两张卡片。
- **预期**：提交索引只列出需求的那条提交，没有 Bug 条目；两张卡片的单号与标题照常；Bug 卡片显示「未提交」；需求卡片没有提交号元素，也没有任何提交徽标；Git 历史不变，没有写请求。
- **独立观测**：同 SC-01。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs", "method": "testMixedLaneKeepsUncommittedBadgeWhileHidingHashes"}
```

#### 异常流程

##### SC-05 提交状态查询失败与恢复后，有关联提交的卡片都不出现提交号

- **对应预期行为**：EXPECT-04（查询失败、点重试、恢复）；EXPECT-01（恢复后不出现提交号）。
- **前置数据**：需求 REQ-20261001-001 已完成，内存仓库里有一条主题带该单号的真实提交。
- **真实入口操作**：打开看板需求页，等首轮主轮询走完，切到「已完成」档；给 `GET /api/commit/item-status` 注入持续性 503；等下一轮轮询后看卡片；点卡片上的重试入口（故障仍在）；移除故障，等页面恢复。
- **预期**：失败时卡片显示「提交状态加载失败」，不显示「未提交」也不显示提交号；点重试会重新请求提交状态，重试仍失败时入口保留、卡片仍无提交号、不打开详情、没有写请求；故障解除后入口消失，卡片没有提交号也没有「未提交」，单号与标题照常，Git 历史不变。
- **独立观测**：请求账本里 503 的提交状态请求数；重试入口消失作为恢复完成的信号；Git 历史与写请求账本。
- **实际文件 / 方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs", "method": "testRetryBadgeStaysAndHashStaysHiddenAfterRecovery"}
```
