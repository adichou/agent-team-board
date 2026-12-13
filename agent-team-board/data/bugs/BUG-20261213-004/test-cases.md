# 测试用例 — BUG-20261213-004 合回验证的固定五分钟超时阻塞可通过的项目 lint

## 用例统计

- 总数：2 个，均为本单新行为的红灯用例（当前实现在 300 秒上限杀掉能完成的 lint、超时结论只有「SIGTERM」，两例断言均不成立）。
- 预期行为与用例对应：

| 预期行为 | 用例 | 文件 / 方法 |
| --- | --- | --- |
| EXPECT-01 耗时较长但能完成的验证不再被误杀 | SC-01 | scripts/tests/ui/tasks/closeout-timeout-bug-20261213-004.test.mjs / testSlowLintBeyondFixedFiveMinutesCompletes |
| EXPECT-02 真正挂死的命令保留有界超时 | SC-02（预期 1：任务以失败收场不无限等待） | scripts/tests/ui/tasks/closeout-timeout-bug-20261213-004.test.mjs / testTimeoutVerdictNamesCommandRootStageLimitAndRetries |
| EXPECT-03 超时终止的结论明确且现场可重试 | SC-02（主分组） | 同上 |
| EXPECT-04 同步与后台收口口径一致 | 豁免专用用例（理由见该节） | — |

- 用例影响（既有用例核查范围）：本单只改收口验证命令的时限与超时结论构造，不改变验证范围与判定口径（lint 非零即停、用例失败即失败、命令替身即时回包路径不变），既有 closeout / 复验 / 合回用例（如 scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs、scripts/tests/ui/tasks/confirm-continue-async-bug-20261210-001.test.mjs、scripts/tests/bin/agent/mergeback-symlink-history-bug-20261212-012.test.mjs）的输入、预期与副作用均不受影响，无受影响用例需要修订。
- 文件分区与入口（atb/no-undeclared-entry-in-test 口径）：分区 ui——真实执行 `atb serve` 启动（uiTest.startup）并经浏览器页面导航到 `http://127.0.0.1:<port>/?project=<项目根>`（首页）；helper 链：i_openDevelop（lite-board i_openBoard，内含 f_ensureServer 启动 serve）→ f_stubCommands（npm / node 命令替身挂 mgr.command 钩子）→ f_waitingConfirmWithWorktree（模拟 Agent 依次 loop next → claim → report --run → run receipt，看板目录切走制造合回失败现场）→ f_confirmRecord / f_postContinue（读确认账本指纹并发起 POST /api/confirms/<ID>/continue）；UI 首跳页面：`/?project=<项目根>`（任务页视图 runs/develop）。
- 环境边界：lint / node --test 在外部命令边界控制（同步面 spawnSync 即时成功、异步面 spawn 按闸门挂起 / 放行）；超时边界经 litenvi 虚拟时钟（模块级 liteChildProcess.t_mock({ timers: liteTimer }) 注入，用例内 liteTimer.t_mock 固定纪元 + t_advanceMs 推进），不真实等待 300 秒 / 30 分钟，不用裸睡眠。

## 具体用例

### EXPECT-01 耗时较长但能完成的验证不再被误杀

合回前验证、合回后复验的项目 lint 与登记用例命令的时限不再固定为 300 秒，缺省提高到 30 分钟（与本仓库既有验证类命令缺省同口径：发布 main 全量测试与开发 loop 合回后全量测试均为 30 分钟）。命令实际耗时超过 300 秒、在时限内正常退出时，验证按其真实结果采纳：退出 0 则验证通过、合回继续（目标分支前进、工作区随清理删除）；非 0 则按用例失败如实给出结论，不误报为超时。

#### 正常流程

##### SC-01 超过固定 300 秒上限的 lint 正常完成并继续合回

- 对应预期行为：EXPECT-01（验收条件）。
- 前置数据：工作区条目已上报、合回失败挂起待人工确认（项目 package.json 带 lint 脚本入库；devConcurrency = 1）；确认记录带内容指纹。
- 真实入口操作：看板「确认并继续」接口 POST /api/confirms/<ID>/continue（携带指纹）启动后台合回；lint 替身按闸门挂起（执行中形态）；虚拟时钟推进 300.5 秒（超过现行固定上限、低于目标缺省 30 分钟）后放行 lint（退出 0）。
- 预期（断言链：操作前基线 → 真实入口操作 → 应有结果 → 独立最终事实）：
  1. 基线：任务进入 running:lint（闸门被领取即验证命令确实在异步通道执行），npm run lint 的工作目录为条目工作区路径。
  2. 推进 300.5 秒并放行后，任务终态 result.ok 为 true——当前实现在 300 秒上限杀进程（迟到回包被丢弃、验证以 SIGTERM 失败），红灯落在本断言。
  3. 独立最终事实：dev HEAD 前进、工作区记录文件删除（合回确实完成，不是只回包成功）。
- 实际文件 / 方法：scripts/tests/ui/tasks/closeout-timeout-bug-20261213-004.test.mjs / testSlowLintBeyondFixedFiveMinutesCompletes

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/closeout-timeout-bug-20261213-004.test.mjs",
  "method": "testSlowLintBeyondFixedFiveMinutesCompletes"
}
```

### EXPECT-02 真正挂死的命令保留有界超时

命令在时限内未退出时按超时终止（SIGTERM），验证以失败收场，不无限等待合回。依赖安装（npm install）与验证命令共用同一执行面，时限单独缺省 10 分钟（与发布链路安装时限同口径）。

豁免专用用例：本预期的可观察验收（有界终止、不无限等待）与 EXPECT-03 的结论契约由同一次后台合回执行承载——SC-02 的预期 1（任务以失败收场）即本预期验收，主分组在 EXPECT-03，统计只计一次，不另建重复用例。

### EXPECT-03 超时终止的结论明确且现场可重试

验证命令被超时终止（无正常退出码、以信号终止——即原生 spawn 超时的标准形态）时，失败结论必须点名：命令（如 npm run lint）、执行目录（工作区路径）、阶段（合回前验证 / 合回后复验 / 依赖安装）、时限数值。结论随回执原因与工作区记录落账；失败后工作区现场保留（记录不删除），可经既有重试入口（atb run autocommit / atb loop mergeback / 看板确认并继续 / 在当前 dev 上重新复验）重跑，重试时命令正常完成则合回照常完成。

#### 异常流程

##### SC-02 超时限终止的结论点名命令/工作区/阶段/时限且现场可重试

- 对应预期行为：EXPECT-02（有界终止）与 EXPECT-03（结论契约 + 现场保留 + 重试）。
- 前置数据：同 SC-01 的挂起现场；lint 替身挂起后一直不放行（真正挂死）。
- 真实入口操作：确认并继续启动后台合回；虚拟时钟推进到目标缺省时限（30 分钟）之后；随后 lint 替身改为正常完成并再次确认并继续（重试）。
- 预期（断言链）：
  1. 有界终止：任务以失败收场（result.ok 为 false），不无限等待——当前实现同样会终止（300 秒即杀），本断言为护栏性预期。
  2. 结论点名命令 npm run lint——当前实现结论只有「SIGTERM」，红灯落在本断言。
  3. 结论包含工作区路径——当前实现缺失，红灯落在本断言。
  4. 结论点名阶段（合回前验证）。
  5. 结论写明时限数值（分钟 / 秒 / 毫秒任一形态）——当前实现缺失，红灯落在本断言。
  6. 独立事实（现场保留）：工作区记录仍在且状态 merge-failed。
  7. 重试：lint 改为正常完成后再次确认并继续，新任务终态 result.ok 为 true、dev HEAD 前进、工作区记录删除（当前实现重试本身可行，本组断言守护「保留可重试现场」不因本单改动回退）。
- 实际文件 / 方法：scripts/tests/ui/tasks/closeout-timeout-bug-20261213-004.test.mjs / testTimeoutVerdictNamesCommandRootStageLimitAndRetries

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/closeout-timeout-bug-20261213-004.test.mjs",
  "method": "testTimeoutVerdictNamesCommandRootStageLimitAndRetries"
}
```

### EXPECT-04 同步与后台收口口径一致

同步收口（autocommit / loop mergeback 的合回）与后台收口（确认并继续、cron 空闲补做、在当前 dev 上重新复验）共用同一时限与超时结论构造；同步面同样不再固定 300 秒，超时结论与后台面同格式。

豁免专用用例：内存命令分派下 spawnSync 的超时由原生实现承担，虚拟命令的同步分派不含超时机制，同步面无法在测试世界黑盒复现「同步超时被杀」形态；两体共用同一实现点（scripts/lib/worktree-verification.mjs 的时限与结论构造，worktree.mjs 同步 / 异步孪生按「两体需同步维护」约定共享），异步面 SC-01 / SC-02 已验证该构造。

## 未覆盖范围

- 依赖安装（npm install）阶段的超时未单独建档用例：同一执行面、同一机制，覆盖安装需额外装配依赖变更现场；由同一实现点覆盖（时限单独缺省 10 分钟写入 README EXPECT-02，实现时随同一构造落地）。
- 同步收口面（atb run autocommit / atb loop mergeback 的合回前验证）的超时形态无法黑盒复现，见 EXPECT-04 豁免。
- 「在当前 dev 上重新复验」（POST /api/item/<ID>/worktree-cleanup）入口未单独建档：其复验命令与合回前验证同源（i_runCloseoutChecksAsync），时限与结论改动随同一实现点生效；本单两例已验证后台收口的可观察契约。
