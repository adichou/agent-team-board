# 测试用例 — BUG-20261210-001 确认并继续同步合回卡死看板；package-lock 反复变脏合回必然失败

## 用例统计

总数 4 条：EXPECT-01 一条（SC-01）、EXPECT-02 一条（SC-03）、EXPECT-03 一条（SC-04）、EXPECT-04 一条（SC-02）。全部为真实行为用例（无占位断言）；分析阶段登记时 4 条均为红灯，红灯依据见各组用例说明与下方影响表。SC-01～SC-04 均已在各自用例说明处登记 code-ref-js 引用块（文件 + 回调方法名）。

| 预期行为 | 用例 | 文件 / 方法 |
| --- | --- | --- |
| EXPECT-01 确认并继续立即返回、后台验证不阻塞看板、结论经任务账本回填 | SC-01 | scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs / testContinueReturnsWhileLintHeldThenCompletesMerge |
| EXPECT-02 其余 i_mergeBack 调用方不在服务事件循环上同步跑 lint 与测试 | SC-03 | scripts/tests/ui/tasks/deferred-mergeback-async-bug-20261210-001.test.mjs / testDeferredCatchupRunsLintAsyncWithoutBlocking |
| EXPECT-03 package-lock.json 与 package.json 按登记口径一致且已入库 | SC-04 | scripts/tests/config/package.test.mjs / testEcosystemLockMatchesDependencyMode |
| EXPECT-04 合回确实失败时显示真实原因而非请求超时 | SC-02 | scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs / testFailedMergeShowsRealReasonNotTimeout |

### 测试入口与分区（atb/no-undeclared-entry-in-test）

- `ui/tasks` 两个文件为 ui 分区：经 `uiTest.startup`（`scripts/atb.mjs serve`）由 `i_openBoard` 启动真实看板服务并导航 `127.0.0.1:{port}/`；helper 调用链——SC-01/SC-02：`i_openDevelop`（lib/batch-util.mjs）→ `f_openTask` → `i_openBoard`（lib/lite-board.mjs）；SC-03：`i_openBoard` 直接调用。页面人工操作为真实点击（确认面板按钮），服务端请求经 `fixture.requests` 账本与 `f.environment.http.request` 观测。
- `config` 分区沿用约定守护文件 `scripts/tests/config/package.test.mjs`（packageJsonPath 的守护名）：SC-04 在该文件内真实读取登记的 `package.json` 与 `package-lock.json`（lite-fs `t_mock({ exclude: [真实根] })` 透传真实文件），断言锁形态与清单写法按「//」登记口径一致；不涉及 bin/export/ui 入口。
- 外部命令边界：npm / node 命令经 `litenvi-node` 的 `mgr.command('npm'|'node').t_onRun` 替身（与 BUG-20261202-007 用例同型）——同步面（spawnSync，atb CLI 收口）即时回包；异步面（spawn，看板服务后台验证）按闸门挂起/放行，用「闸门是否被领取」区分 lint 走的是异步通道还是同步通道。

### 用例影响与变更依据

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 确认并继续在合回验证挂起期间立即返回且不阻塞 | confirm-continue-async-… / testContinueReturnsWhileLintHeldThenCompletesMerge | EXPECT-01（新增行为：合回前验证走异步通道，任务句柄立即返回，事件循环空闲，结论经任务账本回填） | 新增用例；输入为工作区条目合回失败挂起后的人工确认并继续，lint 替身闸门挂起 | 新增：修复前 lint 走 spawnSync 同步通道、闸门不会被领取（红灯），修复后闸门被领取、放行后任务完成且 dev 前进 | `node --test scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs` |
| SC-02 合回失败时面板显示真实原因 | confirm-continue-async-… / testFailedMergeShowsRealReasonNotTimeout | EXPECT-04（结论口径不变：真实原因落任务账本；修复点是展示时机——验证期间接口不再超时，失败结论直接回填面板） | 新增用例；lint 替身放行为失败退出，断言任务 result.reasons 与面板消息携带真实原因、不含「请求超时」 | 新增：修复前同步通道闸门不领取（红灯），修复后失败结论与同步版逐字一致并回填面板 | 同上 |
| SC-03 延后合回空闲补做不阻塞看板 | deferred-mergeback-async-… / testDeferredCatchupRunsLintAsyncWithoutBlocking | EXPECT-02（新增行为：cron 空闲补做链的合回验证走异步通道） | 新增用例；经 `/api/board` 轮询触发补做，lint 闸门挂起期间断言 `/api/health` 毫秒级响应，放行后工作区清理、dev 前进 | 新增：修复前补做在服务事件循环上 spawnSync 跑 lint、闸门不会被领取（红灯）；CLI 侧调用方（batch.mjs:610/:773、manual-closeout.mjs:66、test-store `i_finishTestRun`）经核查只在 atb 子进程执行、不在服务事件循环上，按 EXPECT-02 口径无需用例与改动 | `node --test scripts/tests/ui/tasks/deferred-mergeback-async-bug-20261210-001.test.mjs` |
| SC-04 生态依赖锁形态与清单写法一致 | package.test.mjs / testEcosystemLockMatchesDependencyMode | EXPECT-03（不变量：清单用本地写法时锁内应有对应链接条目；清单用精确版本时锁内不得残留本地链接） | 新增用例；读真实 package.json 与 package-lock.json | 新增：当前 litenvi-node 清单为发布态 0.1.0 而锁内仍是 `../litenvi-node` 链接（红灯，见 design.md「风险与边界」的人工决策项） | `node --test scripts/tests/config/package.test.mjs` |

未覆盖范围：确认并继续的前端 60 秒超时文案（EXPECT-04 的「请求超时」现象）需要真实 85 秒 lint 才能复现，替身世界 lint 即时返回，无法在本用例中复现超时本身；改以「验证期间闸门挂起、接口不超时、失败结论直接回填面板」覆盖修复后契约。合回后复验的「依赖安装」同步步骤（design.md 风险与边界）不在本单用例范围。

实现状态（开发阶段更新）：SC-01、SC-02、SC-03 已随异步通道实现转绿；SC-04 已按人工决策（hold 第 1 轮 q1 选 A：package.json 的 litenvi-node 改回开发态写法 `file:../litenvi-node`，npm install 重装并核对锁文件，清单与锁一起随本单提交）实施后转绿。当前 4 条全部绿灯。

## 具体用例

### EXPECT-01 确认并继续立即返回，合回验证后台执行不阻塞看板

#### 正常流程

##### SC-01 lint 挂起期间请求立即返回、其它接口正常响应，放行后合回完成

- 对应预期：EXPECT-01。
- 前置数据：项目清单带 lint 脚本并提交入库；条目经批量领取、工作区写实现、上报后看板目录切到别的分支再交回执——合回失败挂起「待人工确认提交」，工作区记录保留；随后看板目录切回 dev。
- 真实入口操作：任务页打开确认面板（真实点击），点「确认并继续」（真实点击）；lint 替身闸门在点击前挂起。
- 明确预期与独立观测：
  1. `POST /api/confirms/<ID>/continue` 立即返回 200 与 running 任务句柄（`fixture.requests` 账本里的服务端响应）；
  2. lint 闸门被领取（lint 走异步通道的证据）；挂起期间 `GET /api/health` 毫秒级 200（事件循环未被同步 lint 占住）；
  3. 放行 lint（成功）后任务经账本到达 done、`result.ok === true`；确认卡消失；dev 出现本单提交；工作区记录删除。
- 实际文件/方法：scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs / `testContinueReturnsWhileLintHeldThenCompletesMerge`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs","method":"testContinueReturnsWhileLintHeldThenCompletesMerge"}
```

#### 异常流程

### EXPECT-04 合回确实失败时显示真实原因，不显示请求超时

#### 异常流程

##### SC-02 lint 失败时任务结论与面板消息携带真实原因

- 对应预期：EXPECT-04。
- 前置数据：同 SC-01 的挂起现场。
- 真实入口操作：确认面板点「确认并继续」，lint 替身按闸门放行为失败退出（非零退出码、标准错误带可识别标记）。
- 明确预期与独立观测：
  1. 闸门被领取（异步通道）；任务运行中面板不出现「请求超时」；
  2. 放行失败后任务 done，`result.reasons` 携带「合回重试失败：合回前验证失败：…」真实原因；
  3. 面板消息（#confirmPanelMsg）显示同一真实原因且不含「请求超时」；确认卡保持挂起、工作区记录保留（merge-failed）可重试。
- 实际文件/方法：scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs / `testFailedMergeShowsRealReasonNotTimeout`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs","method":"testFailedMergeShowsRealReasonNotTimeout"}
```

### EXPECT-02 其余 i_mergeBack 调用方不在服务事件循环上同步跑 lint 与测试

#### 正常流程

##### SC-03 定时测试结束后的延后合回补做走异步通道且不阻塞看板

- 对应预期：EXPECT-02（cron 空闲补做链 manual-closeout.mjs `i_retryDeferredMergeBack` 与 test-store 补做同走 `f_catchUpMergeBacks`，本例覆盖 manual 链）。
- 前置数据：cron 账本播种一条 running 定时测试（跨进程事实来源，环境边界控制）；条目真实 CLI 认领建工作区、写实现、上报——合回延后（mergeBackDeferred 标记）、dev 不前进、工作区保留；随后账本改写为终态（空闲）。
- 真实入口操作：看板轮询 `GET /api/board`（服务端 setTimeout 触发空闲补做）；lint 替身闸门预先挂起。
- 明确预期与独立观测：
  1. 补做的 lint 闸门被领取（走异步通道）；
  2. 挂起期间 `GET /api/health` 毫秒级 200；
  3. 放行 lint（成功）后补做完成：工作区记录删除、dev 出现本单提交、manual 运行记录的 mergeBackDeferred 清除。
- 实际文件/方法：scripts/tests/ui/tasks/deferred-mergeback-async-bug-20261210-001.test.mjs / `testDeferredCatchupRunsLintAsyncWithoutBlocking`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/deferred-mergeback-async-bug-20261210-001.test.mjs","method":"testDeferredCatchupRunsLintAsyncWithoutBlocking"}
```
- 核查说明（不设用例）：batch.mjs:610/:773、manual-closeout.mjs:66、test-store `i_finishTestRun` 四个调用方只在 `atb` CLI 子进程执行（scheduler 子进程 / atb.mjs 命令处理），阻塞自身进程不影响看板服务，按 EXPECT-02「不在服务事件循环上」口径已满足。

### EXPECT-03 package-lock.json 与 package.json 按登记口径一致且已入库

#### 正常流程

##### SC-04 生态依赖锁形态与清单写法一致（发布态无链接、开发态有链接）

- 对应预期：EXPECT-03。
- 前置数据：仓库真实 package.json（含「//」登记键）与 package-lock.json。
- 真实入口操作：config 分区真实读取两份配置。
- 明确预期与独立观测：对 atb-eslint-plugin、litenvi-node 各自清单分组里的真实写法逐包核对——本地写法（开发态）时锁内存在 `../<包名>` 条目且 `node_modules/<包名>` 是指向它的 link；精确版本（发布态）时锁内不存在 `../<包名>` 键、`node_modules/<包名>` 不是 link 且版本与清单一致。
- 实际文件/方法：scripts/tests/config/package.test.mjs / `testEcosystemLockMatchesDependencyMode`。

```code-ref-js
{"path":"scripts/tests/config/package.test.mjs","method":"testEcosystemLockMatchesDependencyMode"}
```
- 红灯与解除依据：分析登记时 litenvi-node 清单为发布态 `0.1.0`，锁内仍有 `packages["../litenvi-node"]` 与 `link: true` 条目（提交 3dd44712 只改根字段未按「//」第 3 步重装；见 design.md 根因分析与风险与边界），用例红灯。人工决策（hold 第 1 轮）选 A：清单改回开发态 `file:../litenvi-node` 并重装核对锁文件，锁与清单恢复一致，用例转绿；发布态切换留到发布前再按「//」登记步骤执行。
