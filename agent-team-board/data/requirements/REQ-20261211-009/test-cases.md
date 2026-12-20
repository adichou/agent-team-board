# 测试用例 — REQ-20261211-009 看板列表数据分层加载：列表只取卡片字段，离开需求模块停止轮询

> 本文首轮生成于 AI 分析阶段（run-20261211-184329-9bd3）：7 条本单新行为的红灯用例写成可执行
> 测试并真实执行（全部按预期红灯，失败均为断言失败），1 条既有用例（SC-SITE-03）因本单规格影响
> 修订。开发实现后（工作区现场停放于本条目工作分支）经开发交回分析（run-20261212-956 排查记录），
> 第二轮分析（run-20261212-132138-4bf6）修订 3 处用例——1 条本单登记用例的装配死锁 + 2 条既有
> 用例的口径问题，修订后全部实测绿（见「本轮修订」）。所有用例从真实入口触发（看板页面 /
> 公开接口 / `atb serve` 服务进程），时间边界一律用可控假时钟或页面时钟推进，不真实睡眠。

## 用例统计

- 总数：**登记红灯用例 7 条**（本单新行为，首轮登记时未实现、开发实现后全部实测绿）+ **修订用例 3 处**（首轮 SC-SITE-03 规格影响 + 第二轮 3 处装配/口径修订，见「本轮修订」）+ 说明性用例块 10 条（护栏与实现后回归，不登记引用）。
- 各规格（编号与 README「规格」清单一致）与用例分布：

| 规格 | 登记红灯 | 说明块（不登记） | 测试文件 |
| --- | --- | --- | --- |
| SPEC-01 列表接口只下发卡片用到的字段 | SC-01 | SC-02、SC-03 | scripts/tests/ui/requirements/board-slim-payload-req-20261211-009.test.mjs |
| SPEC-02 提交状态只在用得到的档位拉取 | SC-04、SC-05 | SC-06、SC-07 | scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs |
| SPEC-03 离开需求模块完全停止主刷新，回来立即拉一次 | SC-08、SC-09 | SC-10 ~ SC-13 | scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs |
| SPEC-03a 顶栏「模型配置待处理」徽标在所有模块继续刷新 | SC-14 | SC-15 | scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs |
| SPEC-03b 延后合回的空闲补做不依赖页面停留位置 | SC-16 | SC-17 | scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs |

- 登记红灯用例的文件与方法（refine 核验口径）：
  1. board-slim-payload-req-20261211-009.test.mjs · testBoardListPayloadExcludesHistoryAndLastReport（SC-01）
  2. commit-poll-by-lane-req-20261211-009.test.mjs · testCommitStatusNotPolledOutsideDoneLanes（SC-04）
  3. commit-poll-by-lane-req-20261211-009.test.mjs · testSwitchingToDoneLaneFetchesCommitStatusImmediately（SC-05）
  4. view-poll-stop-req-20261211-009.test.mjs · testLeavingRequirementsStopsMainRefreshChain（SC-08）
  5. view-poll-stop-req-20261211-009.test.mjs · testReturningToRequirementsFetchesImmediately（SC-09）
  6. view-poll-stop-req-20261211-009.test.mjs · testPendingBadgeKeepsItsOwnBeatWhileBoardHeld（SC-14）
  7. deferred-mergeback-server-timer-req-20261211-009.test.mjs · testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests（SC-16）
- 开发实现后现状（第二轮分析 run-20261212-132138-4bf6 核验）：SPEC-01/02/03/03a/03b 已由开发实现
  （工作区现场停放于本条目工作分支），7 条登记用例 6 条实测绿；SC-16 因测试装配死锁挂死（与实现
  无关，dev 基线同样挂死，见下方修订表），本轮修订装配后实测绿。另开发按 commitVisible 同口径修复
  了 boardRenderSignature 的待测试档签名缺口，card-commit-hash-bug-20261129-010 5/5 回归绿。

## 本轮修订（run-20261212-132138-4bf6）

依据开发交回分析回执与排查记录（runtime/dispatch/runs/run-20261212-956/return-analysis-notes.md），
3 处经实测确认是用例自身问题（口径或装配），不是实现问题；修订只动测试文件与本文档，未改任何业务源码。
修订前后行为断言（该验什么）不变或按规格收紧，变的是「怎么观察」：

| 用例编号与名称 | 实际文件/方法 | 问题现象 | 根因 | 修订动作 |
| --- | --- | --- | --- | --- |
| SC-16 延后合回由服务端定时器补做（SPEC-03b） | scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs · testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests | 测试进程无限挂死（>10 分钟零输出） | 用例在 spawn `atb serve` 前冻结时钟；REQ-20261211-001 已把 serve 的启动轮询等待改走 lite-timer，冻结时钟下 CLI 内部 await 永不返回，`waitForClose` 永不 resolve（BUG-20261211-008 / BUG-20261211-009 同型缺陷的第三处；开发已在 dev 基线复现排除实现因素） | 装配改为「等待关闭与虚拟时钟驱动并行」：复用 serve-clock 共享装配 `i_driveServeTicks`（排空 → 推进 250ms → 再排空逐轮驱动），轮数上限 60 覆盖 serve 两处等待预算，超限按装配失败报错防挂死；全程保持可控假时钟口径，方法名与断言不变 |
| SC-SITE-03 应用重入保持单轮询与离开停止 | scripts/tests/ui/site/site-layout.test.mjs · test_SC_SITE_03_应用重入保持单轮询与离开停止 | 实现后仍红：离开需求模块后实得 board 多 1（[2,1,1]）；修订进行中又实测「切回当下其余链不动」得 [2,2,2] | 两处均是用例口径：① 命令模块 enter 自带一次性 `GET /api/board` 探测（dev 既有 commands.mjs refreshBoardState，读 initialized），首版修订按 path 计数把它误计入「离开后应停止」的主刷新链——首轮分析红灯（4,4,4，主刷新未停）掩盖了它的存在；② 「切回当下其余链不动」依赖「保持流动」页面时钟下等待窗口恰好不跨 2 秒节拍的时序巧合，poll 等待一旦跨拍（tickPoll 恢复 + 徽标通道）各链即 +1 | ① 读基线前先等 enter 探测落定（poll 计数 +1 + i_waitPollSettled），停留期间断言零增量，探测不计入主刷新链；② 装配从「保持流动」（i_installPageClock + fastForward）改为「安装并冻结」（i_pausePageClock + runFor，本单 view-poll-stop 同口径）——冻结时钟下切回动作的同步请求就是全部增量，「切回当下只拉列表」成为确定性断言；方法名不变 |
| SC-01 打开详情无查询，展开关联提交（detail-commit-req-20261130-005 既有用例） | scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs · testCommitDetailsLoadOnDemand | `expect.poll` 等首轮提交状态查询回 200 超时（Received undefined） | 用例在默认档（待接受）等待首轮轮询拉取提交状态——这正是 SPEC-02 移除的行为（非两档不拉取）；首轮分析影响表判「保留、不受影响」时漏看了该用例开头的前置等待。同文件 SC-02 因先切到已完成档而通过，佐证实现行为符合 SPEC-02 验收 | 前置顺序改为「先切到已完成档（SPEC-02 切档立即拉取）再等首轮提交状态查询回 200」，其余断言（打开详情不额外查询、展开读取、收起隐藏、Git 历史不变）保持；方法名不变 |

- 修订影响结论：3 处修订均无删除、无断言弱化——SC-16 只改装配（断言逐字保留）；SC-SITE-03 的
  enter 探测豁免有 dev 既有行为佐证（git show dev 的 commands.mjs 同在），冻结时钟装配让原意图
  断言更严格（确定性）；SC-01 只改前置顺序（等待点从默认档移到已完成档，与 SPEC-02 对齐）。
- 既有用例影响（逐个读了用例的输入与断言，非按关键词命中）：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-SITE-03 应用重入保持单轮询与离开停止 | scripts/tests/ui/site/site-layout.test.mjs · test_SC_SITE_03_应用重入保持单轮询与离开停止 | SPEC-02（非两档不再每轮拉提交状态）、SPEC-03（切到命令模块停留期间主刷新链停止、切回立即拉取）、SPEC-03a（徽标独立节拍） | 原用例播种「待接受」档条目并断言往返命令/需求后每轮四条请求链各读一次；新规格下非两档不拉提交状态（第 2 条断言失效）、命令模块停留期间主刷新链不再发请求（增量断言失效）、切回立即多拉一次列表 | 修订（首版，run-20261211-184329-9bd3）：播种条目改「已完成」档（两档之一，提交状态照常随节拍）；循环改为「命令模块停留一拍：仅徽标 +1、主刷新链零增量 → 切回立即拉取列表 +1、其余链不动 → 节拍轮四链各一次」。修订（第二轮，run-20261212-132138-4bf6）：enter 探测豁免 + 冻结时钟装配，详见上方「本轮修订」表 | `node --test scripts/tests/ui/site/site-layout.test.mjs`（本轮 6/6 全绿，复跑一次确认稳定） |
| page-clock-polling-req-20261208-006（页面时钟驱动主轮询） | scripts/tests/ui/tasks/page-clock-polling-req-20261208-006.test.mjs · testPageClockDrivesBoardPolling | SPEC-03 不改变「停在需求模块时每 2 秒一轮」 | 用例全程停在需求模块，轮询节拍行为不变 | 保留 | 既有绿测，本轮未改 |
| board-poll-inflight-bug-20261202-003（主刷新在途保护） | scripts/tests/ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs · testBoardPollSkipsWhileListRequestInFlight / testBoardPollResumesNormalRhythmAfterSlowPeriod | 在途保护沿用，且 SC-14 的新用例复用其闸门装配先例 | 用例不切模块，在途保护语义不变 | 保留 | 既有绿测（本轮实跑通过，作为装配先例） |
| card-commit-hash-bug-20261129-010（卡片「未提交」标记） | scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs（多处） | SPEC-02 只在非两档停止拉取；该用例条目均为已完成 / 待测试档 | 提交状态拉取在两档保留，徽标显示不变 | 保留 | 既有绿测，本轮未改 |
| detail-commit-req-20261130-005（详情提交状态按需读取） | scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs · SC-01 / SC-02 | SPEC-02 档位限制不影响详情展开的显式读取入口 | SC-01 开头在默认档（待接受）等待首轮提交状态查询——首轮分析判「保留」时漏看了这个前置等待，与 SPEC-02「非两档不拉取」冲突；SC-02 先切到已完成档再操作，不受影响 | SC-01 修订（第二轮，run-20261212-132138-4bf6）：先切到已完成档再等首轮提交状态查询回 200，其余断言保持（详见上方「本轮修订」表）；SC-02 保留 | `node --test scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs`（本轮 2/2 全绿） |
| site-poll-badge（圆点配色与离线降级） | scripts/tests/ui/site/site-poll-badge.test.mjs · SC-SITE-POLL-02 / 03 | SPEC-03 圆点提示文字仅在非需求模块变化 | 用例全程在需求模块断言在线 / 离线 title，文案不变 | 保留 | 既有绿测，本轮未改 |
| 持久化状态断言类用例（requirements-lifecycle、requirements-batch、cron-auto-bug-return 等） | 各文件读 `agent-team-board/runtime/status/*.json` 的 history / lastReport | SPEC-01 只瘦身 /api/board 下发载荷，不改状态文件存储 | 存储字段与留痕不变 | 保留 | 既有绿测，本轮未改 |
| cron 到期检查与延后合回既有用例（cron-manual-dev-defer-req-20261201-011 等） | scripts/tests/ui/tasks/cron-manual-dev-defer-req-20261201-011.test.mjs · SC-MD-01 / SC-MD-06 | SPEC-03b 新增服务端定时器触发点，不改 f_tickProject 的避让与补做判定 | 到期检查先补做的顺序、运行中早退语义不变 | 保留（SC-17 护栏由其覆盖避让口径） | 本轮实跑通过（作为 SPEC-03b 用例的时钟注入装配先例） |
| i18n 接线守护 | scripts/tests/ui/i18n/i18n-wiring.test.mjs | SPEC-03 新增圆点提示文案词条 | 接线结构不变；新词条由实现阶段在 scripts/web/i18n.js 同步中英文（BUG-20260912-001 口径） | 保留 | 既有绿测，本轮未改 |

- 用例影响结论：首轮新增 7 条登记红灯（依据：SPEC-01/02/03/03a/03b 的行为当时均未实现，登记前逐条实测红灯）并修订 SC-SITE-03 1 条（依据见上表）；第二轮修订 3 处（SC-16 装配 + SC-SITE-03 与 detail-commit SC-01 口径，依据见「本轮修订」表）；无删除、无断言弱化。
- 未覆盖范围（如实声明）：
  - SC-10（切走时在途一轮落地不续轮）、SC-11（切回立即拉取失败按节拍重试）、SC-12（刷新页面直接落在非需求模块不启动主刷新）：依赖 SPEC-03 实现，属实现后回归，本轮只有说明块不登记。
  - SC-13（圆点提示文字随模块变化、中英文同步）：文案行为随 SPEC-03 实现，由实现后回归与 i18n 词条同步覆盖。
  - 排序结果与瘦身前一致（SPEC-01）：服务端排序函数未变，由既有排序行为覆盖，未单独立用例。
  - 「到点晚了几分钟要不要补跑」不在本单范围（README 已声明另行决定），无用例。

- 首轮执行记录（run-20261211-184329-9bd3，登记时功能未实现，红灯为预期）：
  - `node --test scripts/tests/ui/requirements/board-slim-payload-req-20261211-009.test.mjs` → 1 红（ERR_ASSERTION：列表条目仍下发 history / lastReport）
  - `node --test scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs` → 2 红（ERR_ASSERTION：基线 1 实得 4，非两档每轮仍拉取；切档后无请求）
  - `node --test scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs` → 3 红（ERR_ASSERTION：主刷新链基线 1,1,1 实得 4,4,4；切回无请求；挂起期间徽标零新增）
  - `node --test scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs` → 1 红（ERR_ASSERTION：假时钟推进 5 秒后 mergeBackDeferred 标记原样保留；当时 serve 等待尚走真实定时器，用例能跑完出断言）
  - `node --test scripts/tests/ui/site/site-layout.test.mjs` → SC-SITE-03 1 红（预期，失败点为主刷新链未停止），同组其余 5 用例通过
  - `npx eslint`（首轮 5 个改动测试文件）→ 0 错误 0 警告

- 本轮执行记录（run-20261212-132138-4bf6，工作区现场含开发停放实现，绿为预期）：
  - `node --test scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs` → 1/1 绿（修订装配后 1.1 秒出结果，不再挂死；复跑一次仍绿）
  - `node --test scripts/tests/ui/site/site-layout.test.mjs` → 6/6 绿（SC-SITE-03 冻结时钟修订后整组通过；复跑一次仍绿）
  - `node --test scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs` → 2/2 绿（SC-01 切档前置修订后通过，SC-02 未改仍绿）
  - 回归：`node --test scripts/tests/ui/requirements/card-commit-hash-bug-20261129-010.test.mjs` → 5/5 绿；`node --test scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs` → 2/2 绿；`node --test scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs` → 3/3 绿；`node --test scripts/tests/ui/requirements/board-slim-payload-req-20261211-009.test.mjs` → 1/1 绿；`node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs` → 4/4 绿
  - `npx eslint scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs scripts/tests/ui/site/site-layout.test.mjs scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs` → 0 错误 0 警告

REQ-20261217-008 修订（2026-12-17，装配下沉，用例仍在原文件、方法名不变）：f_startBoard 的世界装配与启动等待改由 lite-board 共享 i_ensureServer 承接（传独立项目根 + ATB_REGISTRY + setup 播种回调）——文件内自写的 f_freePort、五门面 t_mock、/tmp 与板根骨架目录、spawn 与 60 拍拨动驱动循环全部删除；特有夹具（条目文档与状态、package.json、注册表、内存 Git）改在 setup 回调播种，给 server.mjs 注入 lite-timer 的 register 钩子保持不动（归 REQ-20261212-004 移除范围）。断言不变：serve 启动成功由共享装配的退出码校验承接（code 非 0 即装配失败），健康接口就绪、全程零 /api/board、延后标记被服务端定时器补做清除、工作区清理与 dev 前进断言一字未动。修订原因是 REQ-20261217-008 改了装配等待方式并把世界装配下沉共享入口，不是本条需求行为变化。

## 具体用例

### SPEC-01 列表接口只下发卡片用到的字段

改善痛点 1：`/api/board` 每轮把每条条目的完整状态历史（`history`）与最近报告（`lastReport`）重复下发给所有页面，而列表页代码不读这两个字段。本规格要求接口瘦身、其余字段与空载荷不变，详情仍走 `/api/item/<单号>`。

#### 正常流程

##### SC-01 列表接口不再下发历史和最近报告，卡片字段原样保留

- 对应预期：SPEC-01 第 1 条（每条目不再带 `history` 和 `lastReport`，其余字段原样保留、字段名和含义不变）。
- 前置数据：一条已完成条目，播种两笔状态流转历史与一份最近报告。
- 真实入口操作：打开看板（lite 链真实页面 + 服务），从公开接口直调 `GET /api/board?project=…&sort=updated-desc`（页面主轮询同一接口）。
- 明确预期：HTTP 200；该条目载荷不含 `history` / `lastReport` 字段；单号、类型、标题、状态、负责人、创建与更新时间、上报时间、描述、Bug 计数等卡片字段与播种值逐项相同；列表包含播种条目。
- 实际文件/方法：scripts/tests/ui/requirements/board-slim-payload-req-20261211-009.test.mjs · testBoardListPayloadExcludesHistoryAndLastReport（登记红灯：两个字段仍下发；实现后 1/1 绿）。

```code-ref-js
{"path": "scripts/tests/ui/requirements/board-slim-payload-req-20261211-009.test.mjs", "method": "testBoardListPayloadExcludesHistoryAndLastReport"}
```

#### 异常流程

##### SC-02 详情接口与详情抽屉仍返回完整历史和最近报告

- 对应预期：SPEC-01 第 4 条（条目完整的历史与最近报告仍可经详情接口取到，抽屉显示与瘦身前一致）。
- 前置数据与操作：同 SC-01 的播种；打开详情抽屉（真实入口 `/api/item/<单号>`）。
- 明确预期：详情接口返回含完整 `history` / `lastReport`；抽屉「最近报告」与状态流转照常显示。
- 说明：护栏行为（本单不改详情通道）。当前既有用例 detail-commit-req-20261130-005 已覆盖详情抽屉的数据通道行为；瘦身后回归由该用例与实现后全量回归承接，本轮不登记引用。

##### SC-03 看板未初始化、没有登记项目两种空载荷不变

- 对应预期：SPEC-01 第 3 条（「看板尚未初始化」「没有登记任何项目」两种空载荷不变）。
- 前置数据与操作：未初始化看板的项目 / 项目列表为空的服务，请求 `GET /api/board`。
- 明确预期：返回内容与改动前相同（`initialized: false` 或 `noProject: true`，`items` 为空数组）。
- 说明：护栏行为（瘦身只在有 items 时生效）。由既有初始化 / 空项目用例与实现后回归承接，本轮不登记引用。

### SPEC-02 提交状态只在用得到的档位拉取

改善痛点 2、3：提交状态对照表（`/api/commit/item-status`，含一次 git 历史扫描）目前随主刷新每 2 秒拉一次、不分档位。本规格要求只在「已完成 / 待测试」两档拉取，切到两档立即拉一次，其余档位不拉；失败表现不变。

#### 正常流程

##### SC-04 在非两档档位不拉取提交状态

- 对应预期：SPEC-02 第 2 条（在需求模块的其他档位——待接受、已接受、已计划、开发中——不拉）。
- 前置数据：一条已接受条目，页面停在默认「待接受」档。
- 真实入口操作：看板页面主轮询节拍（页面时钟 pageClock 逐轮推进 3 个轮询周期）。
- 明确预期：3 轮内 `/api/commit/item-status` 请求数零增量。
- 实际文件/方法：scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs · testCommitStatusNotPolledOutsideDoneLanes（登记红灯：基线 1 实得 4，每轮仍拉取；实现后绿）。

```code-ref-js
{"path": "scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs", "method": "testCommitStatusNotPolledOutsideDoneLanes"}
```

##### SC-05 切到已完成档时立即拉取一次

- 对应预期：SPEC-02 第 3 条（切到「已完成」或「待测试」档时立即拉一次，不等下一个 2 秒，卡片「未提交」标记及时出现）。
- 前置数据：一条已完成条目，页面默认停在「待接受」档。
- 真实入口操作：点击档位筛选条「已完成」chip（`#filterBar [data-filter="done"]`），之后不推进时钟。
- 明确预期：切档当下立即出现一次 `/api/commit/item-status` 请求（等待落定用纯等待原语，等不到由断言判红灯）。
- 实际文件/方法：scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs · testSwitchingToDoneLaneFetchesCommitStatusImmediately（登记红灯：切档不触发请求；实现后绿）。

```code-ref-js
{"path": "scripts/tests/ui/requirements/commit-poll-by-lane-req-20261211-009.test.mjs", "method": "testSwitchingToDoneLaneFetchesCommitStatusImmediately"}
```

#### 异常流程

##### SC-06 两档节拍与失败表现保持现状

- 对应预期：SPEC-02 第 1、5 条（两档照常每 2 秒拉取；拉取失败保留上一次成功的数据并显示「提交状态加载失败」与重试入口）。
- 前置数据与操作：已完成档条目 + 提交状态接口注入失败。
- 明确预期：两档内节拍照常；失败时卡片显示错误与重试入口，恢复后回到「未提交 / 已提交」正常标记。
- 说明：当前实现已满足（每轮无条件拉取），属回归保障；修订后的 SC-SITE-03（site-layout）在「已完成」档节拍轮断言提交状态每轮恰一次，失败表现由既有 detail-commit-req-20261130-005 SC-02 覆盖。本轮不登记引用。

##### SC-07 切走再切回保留已有数据

- 对应预期：SPEC-02 第 4 条（离开两档不清空已拿到的数据，再切回来先用已有数据显示，同时立即刷新）。
- 前置数据与操作：在「已完成」档拿到数据后切到「待接受」再切回。
- 明确预期：切回新数据返回前卡片仍按上次数据显示；随 SC-05 的立即拉取更新。
- 说明：依赖 SPEC-02 实现，属实现后回归，本轮不登记引用。

### SPEC-03 离开需求模块完全停止主刷新，回来立即拉一次

改善痛点 2（人工确认口径：完全停，不降频）。从需求模块切到其他模块时停止 2 秒定时刷新及每轮带出的其他请求；切走瞬间在途的一轮照常落地不再续轮；切回立即拉一次；圆点提示文字按实际状态如实显示。

#### 正常流程

##### SC-08 切到其他模块后主刷新链完全停止

- 对应预期：SPEC-03 第 1 条（切到发布、任务、命令、设置任一模块时停止 2 秒定时刷新，之后每轮带出的待人工确认、提交状态请求一并停止）。
- 前置数据：一条已完成条目（提交状态属于两档，链上三类请求都可观察）。
- 真实入口操作：点击顶栏「发布」页签（`button.view-tab[data-view="build"]`），随后推进 3 个轮询周期。
- 明确预期：切走后 `/api/board`、`/api/holds`、`/api/commit/item-status` 计数零增量。
- 实际文件/方法：scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs · testLeavingRequirementsStopsMainRefreshChain（登记红灯：基线 1,1,1 实得 4,4,4，主刷新不分模块继续；实现后绿）。

```code-ref-js
{"path": "scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs", "method": "testLeavingRequirementsStopsMainRefreshChain"}
```

##### SC-09 切回需求模块时立即拉取一次列表

- 对应预期：SPEC-03 第 3 条（从其他模块切回需求模块时立即拉一次，随后恢复每 2 秒一次）。
- 前置数据：同 SC-08；先切到发布模块落定在途请求。
- 真实入口操作：点击「需求」页签（`button.view-tab[data-view="status"]`），之后不推进时钟（页面时钟为暂停的假时钟，不推进就不会有节拍请求）。
- 明确预期：切回当下立即出现一次 `/api/board` 请求。
- 实际文件/方法：scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs · testReturningToRequirementsFetchesImmediately（登记红灯：切回不触发请求；实现后绿）。恢复节拍由修订后的 SC-SITE-03 节拍轮断言承接。

```code-ref-js
{"path": "scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs", "method": "testReturningToRequirementsFetchesImmediately"}
```

#### 异常流程

##### SC-10 切走瞬间在途的一轮照常落地，不再续轮

- 对应预期：SPEC-03 第 2 条（切走瞬间有一轮请求还没返回：结果不丢弃也不报错，返回后照常更新页面数据，但不会再触发下一轮）。
- 前置数据与操作：用回包闸门扣住一轮列表请求，此时切到发布模块，放行后推进时钟。
- 明确预期：放行后页面数据按该结果更新、无报错；之后没有新的主刷新请求。
- 说明：依赖 SPEC-03 实现；闸门装配与「在途不续轮」的观察方式沿用既有 board-poll-inflight-bug-20261202-003 用例口径，属实现后回归，本轮不登记引用。

##### SC-11 切回时的立即拉取失败后按节拍重试

- 对应预期：SPEC-03 异常流程第 3 条（切回立即拉取失败：保留离开前的数据，圆点显示离线，2 秒后照常重试）。
- 前置数据与操作：切回需求模块时注入列表请求失败，随后恢复服务并推进时钟。
- 明确预期：列表保留离开前内容、圆点离线、下一拍重试成功后恢复在线。
- 说明：依赖 SPEC-03 实现，属实现后回归，本轮不登记引用。

##### SC-12 刷新页面直接落在非需求模块时不启动主刷新

- 对应预期：SPEC-03 异常流程第 4 条（刷新后落在发布等其他模块：不启动主刷新，数据留到切回需求模块时再取）。
- 前置数据与操作：浏览位置快照记录的是发布模块，刷新页面后推进时钟。
- 明确预期：除 boot 首轮落位数据外没有节拍列表请求；切回需求模块后立即请求一次（SC-09 行为）。
- 说明：依赖 SPEC-03 实现，属实现后回归，本轮不登记引用。

##### SC-13 顶栏连接状态圆点的提示文字随实际刷新状态变化

- 对应预期：SPEC-03 界面设计（需求模块「实时连接：每 2 秒自动刷新」；其他模块「需求列表刷新已暂停，回到需求模块后恢复」，中英文同步）。
- 前置数据与操作：停在各模块悬停圆点（`#pollState`）读 title。
- 明确预期：title 按所在模块如实提示；两语文案均在 `scripts/web/i18n.js` 登记词条。
- 说明：文案行为随 SPEC-03 实现；圆点在线 / 离线配色与降级由既有 site-poll-badge 覆盖，文案词条由实现阶段同步与 i18n 测试守护，本轮不登记引用。

### SPEC-03a 顶栏「模型配置待处理」徽标在所有模块继续刷新

SPEC-03 的配套：徽标数据（`/api/dispatch/pending`，约 322 字节）从主刷新拆出来单独每 2 秒拉一次，任何模块都不停；徽标的显示、隐藏和数字与拆分前一致。

#### 正常流程

##### SC-14 主刷新挂起期间徽标按独立节拍继续拉取

- 对应预期：SPEC-03a 第 1 条（从主刷新里拆出来，单独每 2 秒拉一次，任何模块都不停——拆分的可观察判据是它与主刷新链不再串行）。
- 前置数据：一条已完成条目；`/api/board` 回包用闸门挂起（主刷新链停在列表请求上，在途保护生效）。
- 真实入口操作：页面时钟推进 3 个轮询周期（主刷新被挂起期间）。
- 明确预期：挂起期间 `/api/dispatch/pending` 至少新增 2 次（独立节拍不随主刷新串行；现状 pending 是轮询链链尾、串行在被挂起的列表之后，零新增）。
- 实际文件/方法：scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs · testPendingBadgeKeepsItsOwnBeatWhileBoardHeld（登记红灯：挂起期间零新增；实现后绿）。闸门装配沿用 board-poll-inflight-bug-20261202-003 的既有先例。

```code-ref-js
{"path": "scripts/tests/ui/board/view-poll-stop-req-20261211-009.test.mjs", "method": "testPendingBadgeKeepsItsOwnBeatWhileBoardHeld"}
```

#### 异常流程

##### SC-15 徽标的显示、隐藏和数字与拆分前一致

- 对应预期：SPEC-03a 第 2 条（徽标外观行为不变）。
- 前置数据与操作：待处理记录出现 / 清除时观察 `#cxPendingBadge`。
- 明确预期：出现记录亮起并显示数字，清除后隐藏；请求失败时徽标保持上次状态。
- 说明：护栏行为（拆分不改徽标呈现）。由既有 site-poll-badge / 卡片提交标记类用例与实现后回归承接，本轮不登记引用。

### SPEC-03b 延后合回的空闲补做不依赖页面停留位置

SPEC-03 的配套：定时测试结束后被延后的合回，现在靠「页面发来列表请求」的时机顺带补做（另有定时任务到期检查触发，但到期循环只在定时任务变更或服务启动已有任务时拉起）。主刷新停掉后这个时机消失。本规格要求补做检查改由服务端自己的定时器触发，与页面是否发请求无关；页面请求到来时仍可顺带检查。

#### 正常流程

##### SC-16 页面零列表请求时，延后合回仍由服务端定时器补做

- 对应预期：SPEC-03b 第 2 条（补做检查改为由服务端自己的定时器触发，与页面是否在发请求无关）。
- 前置数据：真实 `atb serve` 起服务（夹具项目无定时任务、到期循环未拉起）；播种一条手工开发收口被延后的运行记录（`runtime/dispatch/runs/manual-<单号>/run.json` 带 `mergeBackDeferred`）。
- 真实入口操作：全程只探 `/api/health`、不发任何 `/api/board`（补做若发生只能来自服务端定时器）；服务端假时钟推进 5 秒（`ATB_CRON_TICK_MS=100` 加速兜底节奏；lite-timer 遮蔽注入 cron-tasks.mjs 与 server.mjs，与 cron-manual-dev-defer-req-20261201-011 同型装配）。
- 明确预期：推进后运行记录的 `mergeBackDeferred` 标记被补做清除（工作区记录不存在 → 按残留标记直接清除，补做判定条件不变）。
- 实际文件/方法：scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs · testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests（登记红灯：假时钟推进后标记原样保留；实现后因测试装配死锁无法执行，本轮修订装配后 1/1 绿——真实入口操作中「服务端假时钟推进」不受影响，启动握手改由 i_driveServeTicks 虚拟时钟驱动）。

```code-ref-js
{"path": "scripts/tests/bin/tasks/deferred-mergeback-server-timer-req-20261211-009.test.mjs", "method": "testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests"}
```

#### 异常流程

##### SC-17 补做的判定条件与执行内容不变

- 对应预期：SPEC-03b 第 3 条（补做的判定条件和执行内容不变）；README 需要人工确认第 2 点（定时测试运行中不补做、两边不与定时运行重叠）。
- 前置数据与操作：定时测试运行中的账本 + 延后合回标记，触发空闲补做。
- 明确预期：运行中时补做让路（返回 running，不执行合回）；空闲时照常补做。
- 说明：护栏行为（既有避让口径）。由 cron-manual-dev-defer-req-20261201-011（MD-1 延后与避让）与 deferred-mergeback 相关既有用例覆盖判定条件，新定时器只增触发点不改判定，属实现后回归，本轮不登记引用。
