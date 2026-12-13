# 设计 — BUG-20261213-004 合回验证的固定五分钟超时阻塞可通过的项目 lint

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261127-002（完善 worktree 合回前后验证并在条目详情展示自测报告）。该需求引入了收口验证的命令执行面 `i_closeoutCommand`（scripts/lib/worktree-verification.mjs），把 npm/node 子进程的 `timeout` 硬编码为 300_000 毫秒（引入提交 622e9c84，`git log -S '300_000' -- scripts/lib/worktree-verification.mjs` 可查）。
- 异步沿用：BUG-20261202-007（复验异步化，提交 8d785715）新增的异步孪生 `f_closeoutCommandAsync` 原样沿用同一固定 300 秒上限，把固定超时从命令行收口扩散到看板后台收口。
- 两个单号均经 `atb show` 核验真实存在（REQ-20261127-002 done；BUG-20261202-007 done）。

## 根因分析

调用链（谁调用它、它调用谁、同一能力还有哪些使用点）：

- 命令执行面：`i_closeoutCommand`（同步，spawnSync）与 `f_closeoutCommandAsync`（异步，spawn）——两者都以 `timeout: 300_000` 硬编码执行外部命令，超时由 Node 原生实现收场（实测形态：spawnSync 返回 `status: null`、`signal: 'SIGTERM'`、`error: Error('spawnSync npm ETIMEDOUT')`；spawn 以 SIGTERM 关闭、不发 error 事件）。
- 上游调用方（同一能力的使用点）：
  - 同步收口：`atb run autocommit` / `atb loop mergeback` → `i_retryAutoCommit` → `i_mergeBack`（worktree.mjs）→ 合回前验证 `i_runCloseoutChecks`；合回后复验 `f_verifyMergedWorktree` 同样经它。
  - 后台收口：看板「确认并继续」/ cron 空闲补做 → `i_mergeBackAsync` → `i_runCloseoutChecksAsync`；看板「在当前 dev 上重新复验」→ `f_retryWorktreeCleanupAsync` 同样经它。
  - 三类命令共用：合回前验证 / 合回后复验的 `npm run lint` 与 `node --test`、依赖安装 `npm install`（`i_runCloseoutChecks` 与 `i_closeoutCommand('依赖安装', … 'npm', ['install'])`）。

为什么误杀：300 秒是写死的常量，与项目实际 lint 耗时无关。本仓库这类全仓 ESLint 在常规机器上耗时可达数分钟量级（BUG-20261213-002 / BUG-20261212-008 现场：手动 lint 能退出 0，收口验证的 lint 在第 300 秒被杀）。同仓库其他验证类命令的时限先例都远宽于它：发布 main 全量测试缺省 30 分钟且可配（build-main-test.mjs `mainTestTimeoutMs`，安装 10 分钟）、开发 loop 合回后全量测试 30 分钟（batch.mjs `f_FULLTEST_TIMEOUT_MS`）——收口验证的 300 秒是唯一例外值。

为什么结论不可定位：超时被杀的命令退出码为空，`i_closeoutFailure` 对无 TAP 失败明细的条目回退取 `error / stderr / stdout / 退出码` 首个非空值——同步面拿到 `spawnSync npm ETIMEDOUT` 或信号文本，异步面拿到 `SIGTERM`；都不含命令全名、执行目录、阶段名与时限数值，合回以「合回前验证失败：SIGTERM」挂起，人工无法直接判断是超时还是别的失败、要等多久、能否重试。

结论：本单修（固定上限与结论构造都在同一实现点，两体共享），不另登记；同仓库其他验证类命令已是更宽的有界时限，不构成同类问题。

## 方案

方向（供开发落实施）：

1. **时限单点化并对齐先例**：把 `i_closeoutCommand` / `f_closeoutCommandAsync` 的固定 300_000 提为共享常量——验证类命令（lint、node --test）缺省 1_800_000 毫秒（30 分钟，与发布 main 全量测试、loop fulltest 同口径）；依赖安装单独缺省 600_000 毫秒（10 分钟，与发布链路安装时限同口径）。两个孪生（同步 / 异步）必须取同一来源，保持「同步及后台收口口径一致」。
2. **超时结论构造**：命令被超时终止（无正常退出码、以信号终止）时，失败结论明确写出命令全名（如 `npm run lint`）、执行目录（工作区路径）、阶段（合回前验证 / 合回后复验 / 依赖安装）与时限数值；同步与异步两条执行面共用同一构造（建议落在 worktree-verification.mjs 内，供 i_closeoutFailure 或其调用方使用）。
3. **现场保留不变**：超时失败仍走既有 f_fail / 挂起通道（工作区记录保留、reason 落账、autocommit / loop mergeback / 确认并继续 / 重新复验可重试），本单不改重试机制。
4. **实现注意**：登记用例验证（node --test）与 lint 命令共用同一时限；不改动验证范围与判定口径（lint 非零即停、用例失败即失败）；不改 lint 规则与测试装配。

**开源选型（REQ-20260909-015）**：本单为内部超时参数与结论构造调整，无需引入开源库（无合适库：时限常量与失败文案是本仓库自有约定，不存在可复用的第三方实现），不创建 licenses.md。

## 风险与边界

- 时限放宽后，真正挂死的合回验证最长占用 30 分钟才失败——有界可接受；看板后台收口本就异步（BUG-20261202-007 / BUG-20261210-001），不再冻结服务；同步收口（autocommit / loop mergeback）期间进程被占用是既有形态，不因时限放宽改变性质。
- 用例验证依赖 litenvi 超时钟（lite-child_process `t_mock({ timers })`）模拟「慢但能完成」与「真正超时」，不真实等待 5 分钟 / 30 分钟；同步收口面的超时形态在内存命令分派下无法黑盒复现（spawnSync 超时由原生实现承担），以异步面用例验证同源结论构造，已在 README EXPECT-04 豁免说明。
- 依赖安装阶段的超时未单独建档用例（同一执行面、同一机制，覆盖安装需额外装配依赖变更现场）；由同一实现点覆盖，见 test-cases.md 未覆盖范围。

## 实施记录（开发阶段补）

改动集中在两文件，全部落在方案指定的同一实现点：

- scripts/lib/worktree-verification.mjs：
  - 新增时限常量：`VERIFY_TIMEOUT_MS`（1_800_000，验证类命令 30 分钟，仅本文件使用——同步 / 异步两体的缺省同取此值）与导出常量 `i_INSTALL_TIMEOUT_MS`（600_000，依赖安装 10 分钟，供 worktree.mjs 两处安装调用点引用），作为两体的唯一时限来源。
  - `i_closeoutCommand`（spawnSync）与 `f_closeoutCommandAsync`（spawn）增加 `timeoutMs` 选项，缺省取验证类时限；返回值新增 `timedOut`（原生超时标准形态：无正常退出码、以信号终止——同步面以 spawnSync `error.code === 'ETIMEDOUT'` 判定，异步面以 close(code=null, signal) 判定）与 `timeoutMs`（实际生效时限），随内存结果带出、供超时结论构造使用；记录文件（<logDir>/NNNN.json）保持两体一致的基准字段不扩列——既有已合入用例 SC-08（BUG-20261202-007）钉住记录形态「与同步版一致」，且生产代码从不回读记录文件，结论只由内存条目构造，落盘超时标记无消费方。
  - 新增私有 `f_timeoutVerdict`：超时被杀条目的失败结论点名命令全名（如 `npm run lint`）、阶段（合回前验证 / 合回后复验 / 依赖安装）、时限数值与执行目录（工作区路径），并附既有重试入口提示；经 `i_closeoutFailure` 单点接入，同步收口（i_mergeBack）、后台收口（i_mergeBackAsync）、合回后复验（两体孪生）与依赖安装失败路径自动共用，不改重试机制与判定口径。
- scripts/lib/worktree.mjs：两处依赖安装调用（同步 / 异步孪生）显式传 `i_INSTALL_TIMEOUT_MS`；验证命令（lint、登记用例）走缺省时限，无调用点改动。

验证：红→绿。基线（改前）SC-01 断言 `task.result.ok` 为 false（lint 在 300 秒被杀）、SC-02 结论为「合回前验证失败：SIGTERM」；实现后 `node --test scripts/tests/ui/tasks/closeout-timeout-bug-20261213-004.test.mjs` 2 项全过，`npm run lint` 退出 0。
