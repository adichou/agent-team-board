# BUG-20261219-013 用例清单

## 用例统计

- 总用例数：2（均为本轮新增的红灯用例；现状实现下两条都失败，红灯点见各用例「预期」）。
- 用例与预期行为对应：

| 预期行为 | 用例 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 提交状态索引缓存复用 | SC-01 | 1 | `scripts/tests/ui/tasks/board-loop-block-bug-20261219-013.test.mjs` · `testCommitStatusIndexNotRerunPerRequestWhilePolling` |
| EXPECT-02 提交状态索引的 git 查询移出事件循环 | SC-02 | 1 | `scripts/tests/ui/tasks/board-loop-block-bug-20261219-013.test.mjs` · `testCommitStatusGitQueryRunsOffEventLoopBehindAsyncGate` |
| EXPECT-03 高负载下只读接口秒级返回（现场验收） | 豁免专用用例：内存测试世界无法真实重现机器负载（负载均值 10+）与真实仓库规模的 git 扫描耗时，自动化断言只能是自造耗时阈值；以现场验收 + `perf.log` 的 `kind:"request"` / `kind:"block"` 记录为验收证据（记录机制已由 BUG-20261203-005 用例覆盖） | 0 | — |

- 用例影响（本轮规格对既有用例的反查）：全量检索 `api/commit/item-status` 的调用方测试共 10 个文件（panel-light-refresh、cron-tab-load、view-poll-stop、detail-commit、commit-poll-by-lane、card-commit-hash、batch-commit-retire、site-layout、requirements-associations、perf-cmd-log），逐个核对后只有 1 个受实现形态变化影响：
  - `scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs` · `testSyncCommandLoggedWithCommandDurationAndRequestId`：断言提交状态查询产生 `kind:"cmd"` 的 **spawnSync** git 记录。EXPECT-02 修复后该链路不再同步执行 git，这条断言的前置消失——开发实现 EXPECT-02 时需同步修订该用例（改断言异步通道下的等价证据，如 perf 记录形态或缓存命中行为），本轮分析不改已确认用例，只在此留档。其余 9 个文件只断言接口响应与页面展示、不涉及执行通道，不受影响（核查依据：grep 无 spawnSync / kind=cmd 断言）。
  - 开发复核（2026-12-20，BUG-20261219-013 开发轮）：该用例**无需修订、原样通过**。修复后缓存校验在请求链上执行毫秒级同步 `git rev-parse HEAD`（缓存失效探测，design.md EXPECT-01 方案组成部分），阈值 0 下它同样产生携带请求 ID 的 `kind:"cmd"` git 记录，用例断言「请求期间有带请求 ID 的同步 git 命令记录」的口径仍然成立；原断言针对的全量 `git log` spawnSync 已不在链路上。实测：该文件 5 条用例全绿，与本单新增用例并行跑 7 条全绿。
- 执行命令（分析阶段红灯验证口径；开发阶段同命令复跑跑绿）：
  - `node --test scripts/tests/ui/tasks/board-loop-block-bug-20261219-013.test.mjs`
  - `npm run lint`

## 具体用例

### EXPECT-01 提交状态索引缓存复用

#### 正常流程

##### SC-01 停在「已合入」档连续轮询，重复请求零新增 git log

- 对应预期行为：EXPECT-01。
- 前置数据：一条已合入（merged）条目；内存 git 仓库（lite-board 装配）。
- 真实入口操作：打开看板 → 切到「已合入」档（主刷新链每 2 秒一拍附带 `GET /api/commit/item-status`）→ 等首次查询完成取 git log 调用基线 → 再等 ≥2 次新请求发出并全部落定。
- 明确预期：首次查询执行一次全量 `git log` 建立索引；此后重复请求复用缓存，git log 调用数不增长（独立观测：litenvi 子进程调用账本 `liteChildProcess.t_calls()` 按 `command === 'git' && args[0] === 'log'` 过滤）。
- 现状红灯点：`i_itemCommitStatusIndex` 每次请求都重新执行全量扫描，第二次轮询即新增 git log 调用，断言失败。
- 实际文件/方法：`scripts/tests/ui/tasks/board-loop-block-bug-20261219-013.test.mjs` · `testCommitStatusIndexNotRerunPerRequestWhilePolling`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/board-loop-block-bug-20261219-013.test.mjs",
  "method": "testCommitStatusIndexNotRerunPerRequestWhilePolling"
}
```

#### 异常流程

豁免专用用例：缓存失效后的重新扫描（新提交反映进索引）由 SC-02 的放行后内容断言覆盖同一口径（闸门放行即代表重新执行查询，回包含新提交单号）；失效时机属于实现选择，不单独立例。

### EXPECT-02 提交状态索引的 git 查询移出事件循环

#### 正常流程

##### SC-02 git 查询被异步闸门扣住，等待期间服务照常响应，放行后回包内容正确

- 对应预期行为：EXPECT-02。
- 前置数据：一条已合入条目；仓库里一条主题含该单号的提交。
- 真实入口操作：打开看板切到「已合入」档（首次同步查询照常完成，作装配自检）→ 安装 `mgr.command('git')` 钩子把 git log 引到异步闸门（同步入口按 litenvi 契约不能返回 Promise——同步通道被误用时命令立即失败、请求降级回包）→ 页面同源 fetch 发起 `GET /api/commit/item-status` → 扣住闸门期间再 fetch `/api/health` → 放行闸门 → 读回包。
- 明确预期（独立观测：lite-server 请求账本 + 页面 fetch 结算标志 + 回包体）：
  - 预期 1：闸门未放行期间本请求不得回包完成（现状同步实现立即降级回包 → 红灯）；
  - 预期 2：等待期间 `/api/health` 返回 200（事件循环不被阻塞）；
  - 预期 3：放行后回包 `statuses` 含该单号（索引内容口径不变，git log 真实执行）。
- 现状红灯点：git log 走 `spawnSync`，钩子返回 Promise 被同步入口拒绝 → 查询立即降级回包，预期 1 失败（且降级回包的 `statuses` 缺新提交，预期 3 同样失败，双证）。
- 实际文件/方法：`scripts/tests/ui/tasks/board-loop-block-bug-20261219-013.test.mjs` · `testCommitStatusGitQueryRunsOffEventLoopBehindAsyncGate`。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/board-loop-block-bug-20261219-013.test.mjs",
  "method": "testCommitStatusGitQueryRunsOffEventLoopBehindAsyncGate"
}
```

#### 异常流程

豁免专用用例：git 子进程挂起 30 秒超时的服务冻结形态由 EXPECT-02 的异步化直接消除（挂起只影响本请求），内存世界的同步命令无法注入真实挂起时长（异步闸门形态已由 SC-02 钉住），不单独立例；30 秒 / 60 秒超时数值是否下调按 design.md 交由开发结合现场证据定。
