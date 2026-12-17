# 测试用例 — BUG-20261217-011 收口锁持有者已死仍阻塞合回近 4 小时

> 分析阶段（v2，已引入 litenvi）登记的红灯用例：黑盒驱动真实 atb 命令行（lite 内存卷 + 虚拟 node 子进程执行真实入口），覆盖收口互斥锁「持有者已死按过期锁接管」的两个用户入口——重试收口与解除清理记录。每例登记 code-ref-js 引用（path + method，测试回调具名）。登记时 2 例全部为有效断言红灯（修复前分别报「锁被占用」「收口处理正在进行中」，实现后转绿）；护栏用例不登记、不写进本文档。生成文件沿用本仓库既有 `.test.mjs` 口径（`node --test` 直接执行、npm test 按 `*.test.mjs` 发现；领取回执的 TypeScript 命名约定在本仓库不适用——本机 Node 22.12.0 无法直接执行 .ts 测试文件，登记引用将因模块加载失败过不了红灯核验，故按 tech/node.md「沿用项目既有测试框架与目录布局」执行）。

## 场景登记

- SCEN-01 重试收口通道：残留收口锁的持有者进程已死时，`atb worktree-cleanup <ID>` 接管锁、越过锁闸继续、锁用后释放（对应：EXPECT-01 SC-1）。
- SCEN-02 解除清理记录通道：同一把死持有者锁下 `atb worktree-cleanup <ID> --release` 正常解除并留痕，不再误报「收口处理正在进行中」（对应：EXPECT-02 SC-2）。
- SCEN-03 合回与看板复验通道：上报收口合回（`atb report` / `atb loop mergeback` / `atb run autocommit`）与看板「重新复验」经 f_mergeBack（Async）/ i_retryWorktreeCleanup（Async）拿同一把收口锁、走同一 i_acquireLock 接管判定，与 SC-1 共用同一条用例的接管语义，不另设入口用例（对应：EXPECT-01 SC-1）。
- SCEN-04 活持有者与无 pid 边界通道：持有者存活或锁载荷无合法 pid 时保持占用语义、实施互斥锁（impl.lock）「不因过期自动接管」约定不变（处置：UC-01）。

## 用例统计

- **总数：2 例**（全部为本轮新登记的红灯用例；护栏用例不登记、不写进本文档）。
- 按测试文件：
  - `scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs`（2 例）：重试收口与解除清理记录在死持有者锁下的接管行为（对应 README 预期行为清单 EXPECT-01 / EXPECT-02 与 design.md「修复时需补的用例」）。
- 测试分区与入口：bin 分区（`scripts/tests/bin/agent/`），经 `i_createHumanTerminal` 以真实 `atb` 命令驱动（mock-agent 安装的真实 CLI 在 lite 虚拟 node 子进程内完整执行），helper 链：用例 → `scripts/tests/lib/mock-agent.mjs`（i_createHumanTerminal → i_installedAtbEnv）→ litenvi-node 门面。
- **用例影响**：本单改动入口为 `i_acquireLock` 的过期判定（新增持有者存活分支），按被改入口反查全部测试中手工播种 pid 载荷锁文件的位置——仅 BUG-20261204-004 的收口互斥用例两处播种 `{ pid: process.pid }`（测试宿主 pid，在测试世界的生产侧探测不到，属「已死」形态，接管语义落地后会被误接管）：
  - `scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs` `testReleaseRefusedWhileCloseoutBusy`（SC-03）——**受影响，已修订**：锁持有者改为播种真实存活的虚拟子进程（spawn 后保活、用例收尾 SIGKILL），用例预期不变（活持有者仍拒绝解除），修订后单跑通过；
  - `scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs` `testBoardReleaseShowsServerRejection`（SC-26）——**受影响，已修订**：同上口径播种活进程，用例预期不变，修订后单跑通过。
  - 不受影响（核查依据）：`scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs`、`scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs`、`scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs` 手工播种的 impl.lock 载荷（kind=batch / loop / manual）都没有 pid，不进接管判定；其余涉及锁的用例（认领锁、config.lock、impl-sem.lock）都由生产路径带当前进程 pid 创建，在测试世界探测为存活，行为不变。本单 2 例红灯在登记时已实跑确认（详见下表），lint 0 错 0 警见「交接」。

## 具体用例

### EXPECT-01 持有者已死的收口锁被重试收口接管

收口锁的持有者进程已死时，`atb worktree-cleanup <ID>` 不再报「锁被占用」——锁按过期锁接管、命令越过锁闸继续执行（无清理记录时如实报「该条目没有待重试的合回清理」），锁在命令结束后释放删除；上报收口合回、`atb loop mergeback` / `atb run autocommit`、看板重新复验走同一把锁闸、共用此接管语义（对应 README 预期行为清单 EXPECT-01）。

##### SC-1 重试收口接管死持有者锁且用后释放

场景：内存卷看板里有一条已接受条目；`runtime/workspaces/<ID>.closeout.lock` 残留，锁载荷 `{ pid }` 的持有者是一个真实存在过、已退出的虚拟子进程（生产世界信号 0 探测为已死），锁文件年龄远小于 4 小时 TTL。
输入：人工终端执行 `atb worktree-cleanup <ID>`（重试收口；条目无工作区记录）。
预期：输出不再出现「锁被占用」；越过锁闸后的失败原因是「该条目没有待重试的合回清理」（接管成功的可见证据）；收口锁文件在命令结束后释放删除。修复前实际输出：「锁被占用：BUG-….closeout.lock（持有者 <已死 pid>，0 秒前）」。

```code-ref-js
{"path":"scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs","method":"testRetryCleanupTakesOverDeadHolderLock"}
```

### EXPECT-02 持有者已死的收口锁被解除清理记录接管

同一把死持有者锁下，解除清理记录不再被「收口处理正在进行中，请等待完成后再解除清理记录」误导——锁被接管后正常解除并留痕（对应 README 预期行为清单 EXPECT-02）。

##### SC-2 解除清理记录接管死持有者锁并正常解除

场景：夹具按已合回待清理口径构造工作区记录（`state: cleanup-pending` 带 `cleanup`，沿用 BUG-20261204-004 SC-22 的夹具口径，不经真实合回流程）；同一位置残留死持有者的收口锁。
输入：人工终端执行 `atb worktree-cleanup <ID> --release --reason "修复需要重新开发才能进入 dev" --by human-ops`。
预期：退出码 0 并回显「已解除清理记录」；工作区记录的清理记录消失、状态已停放、留痕带原因与原合回提交；收口锁文件释放删除。修复前实际输出：「✗ 该条目的收口处理正在进行中，请等待完成后再解除清理记录」（退出码 1）。

```code-ref-js
{"path":"scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs","method":"testReleaseTakesOverDeadHolderLock"}
```

### EXPECT-03 活持有者与无 pid 边界保持占用语义

持有者进程仍在（探测确认存活）或锁文件里没有合法进程号时，保持现行占用语义：锁未过期仍报「锁被占用」，活持有者的收口互斥不被误接管；无有效期的实施互斥锁（impl.lock，约定「不因过期自动接管」）行为不变（对应 README 预期行为清单 EXPECT-03）。

豁免专用用例：这是既有行为的回归边界（当前已成立，不是本单新行为，不满足红灯登记口径）；接管语义落地后由修订播种的 BUG-20261204-004 收口互斥用例（SC-03 / SC-26，活持有者仍拒绝解除）与 impl.lock 手工 / 批次载荷既有用例覆盖，登记口径见「用例影响」与「未覆盖范围」UC-01。

## 交接

- 关联用例命令（开发实现在工作区跑绿）：`node --test scripts/tests/bin/agent/closeout-lock-dead-holder-bug-20261217-011.test.mjs`
- 受影响既有用例复验命令：`node --test scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs` 与 `node --test scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs`
- lint 命令：`npm run lint`（登记时全仓 0 错 0 警）
- 登记时红绿结果：本单 2 例红灯（ERR_ASSERTION，实跑复核）；受影响两用例修订后单跑通过（bin 文件全量 20/20 绿）。
- 开发后复验结果（工作区实跑）：本单 2 例全部转绿（2/2 通过）；受影响两文件复验通过（bin 20/20、ui 8/8）；`npm run lint` 0 错 0 警。
- 已实现的行为：`i_acquireLock` 的持有者存活接管分支已落地（实现要点见 design.md「实施记录」节；Infinity 有效期锁不参与接管）。

## 未覆盖范围

- UC-01 活持有者与无 pid 边界的占用回归：既有行为（当前已成立），不是本单新行为；由修订播种后的 BUG-20261204-004 SC-03 / SC-26 用例（活持有者仍拒绝解除）与 impl.lock 手工 / 批次载荷既有用例覆盖，本单不重复登记。（结论：不处理——既有占用语义由上述既有用例与回归基线覆盖，本单只新增死持有者接管的红灯用例）
- UC-02 pid 被无关进程复用时退回 TTL 兜底的极端场景：方向安全（不误删活锁），需要构造「复用进程存活」的跨用例进程环境才能稳定复现，本机测试世界无法确定性构造真实复用时序；接管判定对复用 pid 按存活处理的行为已在 EXPECT-03 口径中写明。（结论：不处理——按 design.md「风险与边界」接受该极端场景退回 TTL 兜底，不为此虚构不可复现的进程时序）
