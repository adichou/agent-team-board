# 测试用例 — BUG-20261210-006

本文件对应 README 中本分析的口径（2026-12-11）：条目完成入口（人工确认完成、发布成功自动完成）在把条目置为完成之前，核对看板目录里本条目条目目录的未提交文档——无残留照旧完成（EXPECT-01），有残留拒绝完成并点名文件（EXPECT-02），核对只看本条目条目目录（EXPECT-03）。残留的其他环节（report 提醒、合回收编、复验报告留痕提交）已有实现，本单不重复测，见下方「既有用例核查」。

## 用例统计

共 5 个可执行用例：2 个本单新行为用例（SC-01、SC-02，登记红灯——实现前为有效断言红灯，开发已按红灯实现、修后转绿）+ 3 个护栏用例（保护既有行为，当前绿灯，不登记进条目）。没有占位用例。本轮（交回分析轮）另修订 REQ-20261210-003 的 4 个既有用例夹具（SC-3-01/02/05/06，断言未改，详见「既有用例修订」）；这 4 例属该单已确认用例的装配修正，不并入本单用例数。

| 预期行为 | 用例 | 数量 | 当前结果 |
| --- | --- | --- | --- |
| EXPECT-01 无残留时完成照旧（正常流程） | 护栏 2 例：人工入口、发布入口各 1 | 2 | 绿灯（不登记） |
| EXPECT-02 有残留时完成被拒绝并点名文件（异常流程） | SC-01、SC-02 | 2 | 红灯（残留被无视，完成照旧执行） |
| EXPECT-03 核对范围只限本条目条目目录（边界） | 护栏 1 例：别的条目残留不拦本条目 | 1 | 绿灯（不登记） |

- 测试文件：
  - 人工确认完成入口（CLI）：`scripts/tests/bin/agent/board-residue-on-done-bug-20261210-006.test.mjs`
  - 发布成功自动完成入口（发布页）：`scripts/tests/ui/build/board-residue-release-autodone-bug-20261210-006.test.mjs`
- 测试方法（与用例一一对应）：

| 用例 | 文件 | 方法 |
| --- | --- | --- |
| SC-01 | bin/agent | `test_看板目录有本单残留时人工确认完成被拒绝` |
| SC-02 | ui/build | `test_看板目录有本单残留时发布自动完成跳过条目` |
| 护栏（人工入口无残留照旧） | bin/agent | `test_看板目录干净时人工确认完成照旧` |
| 护栏（别的条目残留不拦） | bin/agent | `test_别的条目目录有残留时不拦本条目完成` |
| 护栏（发布入口无残留照旧） | ui/build | `test_看板目录干净时发布自动完成照旧` |

**怎么驱动**：人工确认完成走真实 CLI——AI 经模拟 Agent 执行 `atb claim`（经宿主守卫），人工经人工终端执行 `atb status <ID> done`（人工专属操作不经宿主钩子，与真实终端一致）；发布成功自动完成走真实页面与生产前后端——发布页签「检查 → 确认发布」把版本计划置为已发布，由发布流程调用自动完成。断言都读独立落盘事实：条目状态文件（状态、上报标记、history）、发布运行账本（`runtime/builds/publish-runs/<runId>/run.json` 的 `autoDone.skipped`）、残留文件内容，不用命令回显自证。

**入口分区说明**（atb/no-undeclared-entry-in-test）：bin 文件放 `bin/` 分区，入口是 `package.json.bin` 声明的 `atb`（helper 链 `scripts/tests/lib/mock-agent.mjs` → lite 虚拟子进程 spawn `atb`）；ui 文件放 `ui/` 分区，启动命令是 `uiTest.startup` 约定的 `atb serve`，经页面导航进入业务视图（helper 链 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard` → `lite-build-util.mjs` 的 `i_openBuild` 点「发布」进入 `#buildView`，SC-02 再进版本发布页签）。测试依赖复用项目已有的 litenvi-node 1.1.0（package.json dependencies），无新增依赖。Git 走 litenvi-node 内存 Git 命令集（bin 文件经 `t_install` 安装，ui 文件由 `lite-board` 装配），远端 Git 经 `scripts/tests/lib/publish-remote.mjs` 在命令边界模拟。

**用例影响**：本条目新建 5 个用例；首轮分析后，本单防呆与 REQ-20261210-003 的 4 个既有用例夹具发生装配冲突（详见下方「既有用例修订」），开发按规范交回分析（run-20261211-922），本轮已修订该 4 例夹具、断言一字未改。核查过的其余相邻既有用例（都不与本单防呆相遇，不需要修改）：

| 既有用例 | 核查结论 |
| --- | --- |
| REQ-20261129-003：`scripts/tests/bin/agent/worktree-stray-reminder-req-20261129-003.test.mjs`（report 残留提醒、主仓遗留提醒） | 保留。本单不改 report 与提醒机制；完成防呆在其之后的完成步骤，提醒的条目若被完成将转为一并拦截。 |
| REQ-20261125-005 / REQ-20261128-001 / BUG-20261128-001：`worktree-lifecycle-req-20261125-005.test.mjs`（收编、合回、复验报告留痕提交） | 保留。本单不改收口链；防呆只在「置完成」入口核对看板目录，合回流程不变。 |
| REQ-20261210-012 / REQ-20261210-002 / REQ-20261204-005：`scripts/tests/bin/tasks/status-done-reject-req-20261210-012.test.mjs`、`scripts/tests/bin/tasks/merge-state-cli-req-20261210-002.test.mjs`、`scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs` 等 CLI 状态流转用例 | 保留。这些用例的条目目录无未提交文档（世界基线已提交全部文件），新核对不会触发。 |
| `scripts/tests/ui/tasks/` 下确认完成与任务面板用例（confirm-runtime-traces 等） | 保留。世界为非 Git 或条目目录基线干净；非 Git 项目无法判定残留，按规格跳过核对不拦。 |

### 既有用例修订（2026-12-11 交回分析轮）

**冲突事实**：首轮分析对 REQ-20261210-003 的核查记录（「其条目目录在基线提交后无未提交文档」）与该文件夹具实际不符——`f_openPublish` 只把九份发布文档（npm 时加 package.json）入基线提交，`f_seedItems` 播种的条目目录（`agent-team-board/data/{requirements,bugs}/<ID>/README.md`）整目录未跟踪，也没写 `.gitignore`。本单 EXPECT-02 防呆按已确认口径（判定 = `i_strayBoardChangesOf`，`git status --porcelain -uall` 含未跟踪文件）必须命中这些未跟踪文档，发布自动完成随之跳过条目，于是 SC-3-01/02/05/06 四例红灯（断言「条目应自动完成」实际 in-progress）。本单 SC-01/SC-02 要求未跟踪 `notes.md` 必须命中，不存在能同时满足两组断言的非削弱实现——冲突出在夹具装配，不在断言，因此修订夹具、不动断言。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261210-003 SC-3-01 发布成功后版本计划内待测试条目自动完成 | `scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs` `testReleaseSuccessCompletesVersionItems` | 无行为变化：断言意图（发布成功后条目自动完成、历史留痕）原样保留 | 发布夹具 `f_openPublish` 的基线提交漏了条目文档（未跟踪）且无 `.gitignore`，被本单 EXPECT-02 防呆按规格命中，条目被跳过而非完成 | 修订夹具：基线提交补入 `agent-team-board/data`（条目文档）与 `.gitignore`（忽略 `agent-team-board/runtime/`），与本单 SC-02 夹具同口径——对齐真实 dev（条目收口后条目目录在 dev 上是干净的）；断言一字未改。修订后该文件 7/7 绿 | `node --test scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs` |
| REQ-20261210-003 SC-3-02 已完成条目不变且非待测试条目跳过不阻塞 | 同上文件 `testReleaseAutoCompleteSkipsNonTestItems` | 无行为变化（三条不同状态条目的完成/保持断言原样） | 同上：三个条目目录的播种 README.md 均未跟踪，待测试条目一被防呆命中即红灯 | 同上夹具修订（四例共用 `f_openPublish`，一次修订全部生效） | 同上命令 |
| REQ-20261210-003 SC-5-01 推送失败条目保持待测试修复重试后自动完成 | 同上文件 `testPushFailureKeepsItemsUntilRetrySucceeds` | 无行为变化（失败保持待测试、重试后自动完成断言原样） | 同上：重试成功那一步的自动完成被防呆命中跳过，断言「条目应 done」红灯 | 同上夹具修订 | 同上命令 |
| REQ-20261210-003 SC-6-01 npm 失败保留已发布与自动完成并如实展示 | 同上文件 `testNpmFailureKeepsReleasedAndCompleted` | 无行为变化（npm 失败不回退发布、条目仍自动完成断言原样） | 同上：发布成功那一步的自动完成被防呆命中跳过，断言「条目应 done」红灯 | 同上夹具修订（npm 分支的 tracked 清单同步补入条目文档与 .gitignore） | 同上命令 |

同文件 SC-1-01 / SC-2-01 / SC-4-01 不经 `f_openPublish`、也不触发发布成功入口（只测候选面板与创建/添加接口），不受防呆影响，修订前后均绿，不需要修改。

**实际运行命令与结果**（2026-12-11，本条目工作区；首轮结果与交回分析轮结果分列）：

```bash
node --test scripts/tests/bin/agent/board-residue-on-done-bug-20261210-006.test.mjs
node --test scripts/tests/ui/build/board-residue-release-autodone-bug-20261210-006.test.mjs
node --test scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs
npx eslint scripts/tests/ui/build/release-scope-autodone-req-20261210-003.test.mjs --max-warnings 0
npm run lint
```

- 首轮（防呆未实现时）：5 例中 SC-01、SC-02 红灯，护栏 3 例绿灯。红灯的失败点都是业务断言——SC-01「确认完成应失败（退出码非 0）」实际退出码 0、条目被静默置为 done；SC-02「有残留时自动完成应跳过条目」实际条目被静默置为 done——都是防呆缺失本身，不是装配错误。开发已按红灯实现，修后两文件全绿（3/3、2/2）。
- 交回分析轮（2026-12-11，本轮）：修订前复跑 REQ-20261210-003 用例 7 例 3 过 4 败（SC-3-01/02/05/06 红灯，与交回记录 run-20261211-922 一致）；按上表修订夹具后 7/7 全绿，断言未改。本单两文件复跑 3/3、2/2 全绿。相邻回归：本单两文件 + REQ-20261210-003 + worktree-stray-reminder + worktree-lifecycle 联跑 84/84 全绿，`scripts/tests/bin/tasks/` 下 merge-state-cli、status-accepted-return-analysis、status-done-reject 三文件 17/17 全绿。
- lint：修订文件 0 错误 0 警告；全量 `npm run lint`（eslint . --max-warnings 0）退出码 0。

**未覆盖范围**（如实说明，不计入通过）：

- 残留为「已跟踪文件修改」形态：SC 用例以未跟踪新文件为残留注入。已核实的真实样本两种形态都有（test-report.md 新段落是已跟踪修改、用例补记含未跟踪文件），两者走同一个 porcelain 判定，未单独立例。
- 非 Git 项目、Git 状态读取失败时跳过核对的分支：规格已写明沿用 `i_strayBoardChangesOf` 的静默跳过口径，未单独立例。
- 看板网页端人工完成按钮：与 CLI 同一后端流转（`i_setStatus`），SC-01 已覆盖该后端行为，未单独立页面对例。
- 历史 74 个残留文件的逐条成因归因与存量清理：属开发定位与人工处理（README「待查证」节），不可立为自动用例。

## 具体用例

### EXPECT-01 无残留时完成照旧（正常流程）

豁免专用用例：正常流程是既有行为（当前实现本就完成成功），属护栏范围不登记；护栏分布在两个测试文件（看板目录干净时人工确认完成照旧、看板目录干净时发布成功自动完成照旧），防止修复实现把无残留条目也误拦。

### EXPECT-02 有残留时完成被拒绝并点名文件（异常流程）

#### 异常流程

##### SC-01 看板目录有本单残留时人工确认完成被拒绝并点名残留文件

- 对应预期：EXPECT-02（人工确认完成入口）。
- 前置数据：Git 项目（dev 一笔基线提交）、条目已认领进入开发中（未上报）；在看板目录里往该条目条目目录写一份未提交文档 `notes.md`（基线：条目 `in-progress`、`agentCompletedAt` 为空）。
- 操作：人工在终端执行 `atb status <ID> done`。
- 预期：命令退出码非 0 且提示包含 `notes.md`；条目状态保持 `in-progress`、history 不出现完成记录；`notes.md` 内容原样保留（不被提交或清理）。
- 观测位置：命令退出码与输出、`runtime/status/<ID>.json`、条目目录文件内容。
- 当前结果：红灯（当前实现静默完成，残留无人提示）。

```code-ref-js
{"path":"scripts/tests/bin/agent/board-residue-on-done-bug-20261210-006.test.mjs","method":"test_看板目录有本单残留时人工确认完成被拒绝"}
```

##### SC-02 看板目录有本单残留时发布成功自动完成跳过条目并留痕

- 对应预期：EXPECT-02（发布成功自动完成入口，保守口径跳过不阻塞发布）。
- 前置数据：一条待测试条目（`in-progress` 且已上报）+ 已合并版本计划（九份发布文档已审核、条目提交占位在 main）+ main/dev 与测试远端；发布前在看板目录里往该条目条目目录写一份未提交文档 `notes.md`。
- 操作：发布页签「检查 → 确认发布」（真实页面与生产前后端）。
- 预期：发布成功不受影响（版本计划落账 `release.confirmedAt`）；条目保持待测试、history 无完成记录；发布运行账本 `autoDone.skipped` 留痕跳过本条目且理由包含 `notes.md`；`notes.md` 内容原样保留。
- 观测位置：页面已发布按钮、版本记录 `runtime/builds/versions/<版本>/version.json`、发布运行账本 `runtime/builds/publish-runs/<runId>/run.json`、条目状态文件、条目目录文件内容。
- 当前结果：红灯（当前实现静默完成，无任何跳过留痕）。

```code-ref-js
{"path":"scripts/tests/ui/build/board-residue-release-autodone-bug-20261210-006.test.mjs","method":"test_看板目录有本单残留时发布自动完成跳过条目"}
```

### EXPECT-03 核对范围只限本条目条目目录（边界）

豁免专用用例：范围边界是完成防呆的负向约束（根第一层发布文档、别的条目目录文件、仓库其他位置遗留不由本核对拦截）——当前实现本就无检查，护栏验证修复后不误拦：护栏「别的条目目录有残留时不拦本条目完成」在 `scripts/tests/bin/agent/board-residue-on-done-bug-20261210-006.test.mjs`，随护栏口径不登记。
