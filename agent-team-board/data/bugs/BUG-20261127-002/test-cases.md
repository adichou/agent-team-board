# 测试用例 — BUG-20261127-002

本文件记录本单的用例清单、用例影响与运行方式。**本轮已按人工作答口径（方案 3）登记 2 条 mock 等义形态的红灯用例**：探活的「1.5 秒真实 socket 超时」在 litenvi-node 0.1.0 mock 世界无法表达，改用「首次探活注入 500 后恢复」「健康持续 500」两个等义触发，断言同一用户可见行为（复用现有实例 / 明确报错端口已有监听）。两条用例当前实测红灯（ERR_ASSERTION，命中最优实现缺口）；真实超时维度的设计全文保留在文末「能力缺口与后续补强」。

## 用例统计

- 已登记可执行红灯用例：**2**（文件 `scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs`，均实测红灯）。
  - EXPECT-01：SC-01 一例（`testReuseAfterFailedProbe`）。
  - EXPECT-02：SC-02 一例（`testClearReportWhenHealthKeepsFailing`）。
- 未覆盖范围：EXPECT-01/02 的「真实 1.5 秒 socket 探活超时」触发形态。litenvi-node 0.1.0 的 lite-http 内存实现不消费请求 `timeout` 选项、不派发 `timeout` 事件，mock 世界表达不了该形态；且原生 `node:http`/`node:net` 直连被 `atb/no-blacklist-module-imports` 禁止（真实 socket 版已试写并验证红灯，因 lint 10 错误不可入库，设计留档文末）。待上游 litenvi-node 支持超时表达或开放原生对照通道后续跑补强。
- 既有用例影响：无。核查范围为本仓全部 serve 相关用例（`scripts/tests/bin/tasks/service-lifecycle.test.mjs` 等）——它们覆盖「端口空闲冷启动成功」「探活成功复用」「信号关停」，与本单新增的「探活失败但端口已有看板」分支不重叠，规格不变，不需修订。

## 具体用例

### EXPECT-01 探活失败后确认端口已有可用看板时，复用现有实例

#### 正常流程

##### SC-01 首次探活失败后恢复时 serve 应复用现有看板（mock 等义：探活暂时失败）

- 对应预期：EXPECT-01。
- 前置数据：mock 世界（liteFs/liteHttp/liteServer/liteChildProcess/liteProcess 全套 t_mock + 注册表 + `i_installedAtbEnv`，同 `service-lifecycle.test.mjs` 的 `f_openService` 装配口径）；在选定端口登记 litenvi **虚拟**假看板（不绑真实 socket），`/api/health` 返回 200 带 `startedAt`（与生产同形）；用 `liteHttp.t_inject({ path: '/api/health', method: 'GET', status: 500, once: true })` 让**首次**探活失败，其后放行真实路由。等义说明：mock 世界里「首次失败」由错误注入产生而非 1.5 秒超时（litenvi-node 0.1.0 不支持超时表达），触发的是同一两态判定缺口——探活失败 ≠ 端口空闲。
- 操作：内存世界 spawn `atb serve`（经 PATH 安装的 bin，`ATB_PORT` 指向假看板端口），`waitForClose` 等 CLI 退出。
- 预期：退出码 0；stdout 含「复用现有实例」与 `http://127.0.0.1:<端口>`；不出现「已后台启动」（复用路径没有新进程，谎报 PID 会误导用户去 kill 已死进程）；不出现「服务启动失败」；复用后假看板健康接口仍返回 200（独立观测看板存活）。
- 实际文件/方法：`scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs` → `testReuseAfterFailedProbe`。
- **当前红灯（2026-12-03 实测）**：现实现把首次探活失败当「端口没人听」走冷启动，重试探活恢复后把冷启动的新守护进程当成功——实际输出「✓ 看板服务已后台启动：… PID：…」，断言 `stdout.includes('复用现有实例')` 以 `ERR_ASSERTION` 失败，红灯有效（约 0.3 秒）。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs","method":"testReuseAfterFailedProbe"}
```

### EXPECT-02 无法确认服务可用时，明确报告端口已有监听与健康检查失败

#### 异常流程

##### SC-02 健康检查持续失败时 serve 应明确提示端口已有监听（mock 等义：健康持续失败）

- 对应预期：EXPECT-02。
- 前置数据：同 SC-01 的 mock 世界装配；假看板 `/api/health` **恒回 500**（无故障注入；「持续超时」的等义换成「持续失败」，500 形态下不强求「超时」字样）。
- 操作：内存世界 spawn `atb serve`，等 CLI 退出（约 5 秒：冷启动重试 25 次 × 200ms 睡眠 + 探活）。
- 预期：stdout+stderr 合流含端口号、明确说明端口已有监听（`已有监听|已被占用|端口…占用`）与健康检查未通过（`健康检查`）；不得只有通用「服务启动失败」；不得出现「已后台启动」。退出码不约定（由开发实现定夺）。
- 实际文件/方法：`scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs` → `testClearReportWhenHealthKeepsFailing`。
- **当前红灯（2026-12-03 实测）**：现实现约 5 秒重试后仅输出「✗ 服务启动失败，日志：/tmp/agent-team-board.log」——不含端口、不含端口已有监听与健康检查失败说明，断言以 `ERR_ASSERTION` 失败，红灯有效。

```code-ref-js
{"path":"scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs","method":"testClearReportWhenHealthKeepsFailing"}
```

## 实际运行与 lint（本轮记录）

```bash
# 红灯实测（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261127-002）
node --test scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs
#   → 2 个用例均 not ok：
#   SC-01 ERR_ASSERTION「应输出复用现有实例提示」（实际输出「看板服务已后台启动…PID…」，约 0.3 秒）
#   SC-02 ERR_ASSERTION「报错应包含端口号…」（实际输出仅「服务启动失败，日志：…」，约 5.1 秒）
npx eslint scripts/tests/bin/tasks/serve-probe-recovery-bug-20261127-002.test.mjs
#   → 0 错误 0 警告
```

## 装配说明（mock 等义形态的两个关键点）

1. **假看板用 litenvi 虚拟服务**（`listen({ virtual: true, host: '127.0.0.1', port })`）：mock 世界里「端口已有看板」由内存传输登记表达。若假看板真实绑定端口，serve 冷启动派生的内存守护进程会真实绑同一端口、以 EADDRINUSE 调 `process.exit(1)`，其退出意图（ProcessExitError）会以未捕获异常逸出到宿主测试进程，改变被测场景——虚拟形态让守护进程在 mock 世界里不崩，探活结果始终由假看板路由决定，与生产「探活打到已有看板」同义。
2. **首次失败用错误注入表达**：`liteHttp.t_inject` 仅支持 400–599 状态回包或 wait 闸门，不支持任意传输错误；「探活暂时失败」选 `status: 500, once: true`（命中即自毁，其后探活恢复真实路由），与「慢看板随后恢复」的用户可见结局等义。

## 能力缺口与后续补强（真实 socket 超时维度，已留档）

**需要测什么**：CLI 健康探活在「等 1.5 秒后超时」这一真实 socket 语义下的行为（本 Bug 的原始触发形态）。

**litenvi-node 0.1.0 目前做不到**：
- lite-http 内存实现的 `request` 不消费请求的 `timeout` 选项、不派发 `timeout` 事件（grep 全文无 timeout），探活在 mock 世界只会成功、立即出错或永久挂起；
- 原生 `node:http` / `node:net` / `node:child_process` 在消费项目测试中被 `atb/no-blacklist-module-imports` 禁止，原生对照豁免仅登记在 litenvi-node 本仓（`scripts/tests/export/native-reference.test.mjs`），不对消费项目开放；
- `atb/no-unmocked-litenvi-in-test` 强制每个用例对所用 lite 门面 t_mock，未 mock 直通真实网络不合规。

**真实 socket 用例设计（已试写验证红灯、按缺口处置移除；上游能力可用后按此补强）**：

- SC-01-real（EXPECT-01）：空闲端口起真实假看板（真实 `http.createServer`），`/api/health` 首次延迟 1.6 秒（超过 `f_probeHealth` 的 `timeout: 1500`）后恒 200；真实终端执行 `atb serve --port <端口>`。预期复用提示、地址、退出码 0。已试写实测：现实现输出「已后台启动」并报已死进程 PID，断言 `match /复用现有实例/` 以 ERR_ASSERTION 红灯（约 2 秒）。
- SC-02-real（EXPECT-02）：同上但 `/api/health` 恒延迟 1.6 秒（每次探活都超时）。预期输出明确说明端口已有监听与健康检查超时。已试写实测：约 44 秒后仅输出「✗ 服务启动失败，日志：…」，ERR_ASSERTION 红灯有效（核验器单文件 60 秒上限内可完成）。
- 当时 lint 结果：两文件 10 errors（`atb/no-blacklist-module-imports` node:http/net/child_process、`atb/no-unmocked-litenvi-in-test`、`atb/no-undeclared-entry-in-test` 直驱 `scripts/atb.mjs`），为不破坏全量 lint 门禁已移除。

**上游需求草案（供引导到 litenvi-node 项目）**：lite-http 内存客户端支持请求 `timeout` 选项——超时后销毁在途请求并派发 `timeout` 事件（与真实 node:http 同语义），或提供经规则豁免登记的「原生对照测试」通道。验收场景即上文 SC-01-real / SC-02-real。
