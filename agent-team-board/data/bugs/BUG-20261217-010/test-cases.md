# 用例 — BUG-20261217-010 交回分析后旧的「待人工确认提交」挂起不作废，条目无法重新认领

本单验证的行为：`atb return-analysis` 交回分析时，条目名下等待中的「待人工确认提交」挂起记录应随之一并作废（EXPECT-01，含作废失败的 fail-fast 异常流程）；挂起作废后条目重新排队，派发与认领不再被旧挂起拦截（EXPECT-02）。预期行为的完整文字见 README「期望行为」节。

## 用例统计

- 总数：3，全部为真实行为用例（无占位、无未覆盖项），均为本单新增的红灯用例。
- 分组与编号：
  - EXPECT-01 交回分析时一并作废过时的提交挂起（正常流程）→ SC-01（1 例）
  - EXPECT-01 异常流程：作废落账失败不产生半截状态 → SC-03（1 例）
  - EXPECT-02 重新排队后认领与派发不再被旧挂起拦截 → SC-02（1 例）
- 测试文件与方法（全部具名回调）：
  - `scripts/tests/bin/tasks/return-analysis-cancel-confirm-bug-20261217-010.test.mjs`
    - `test_SC_01_交回分析作废提交挂起并保留失败现场`
    - `test_SC_02_交回分析后重新排队派发与认领不再被旧挂起拦截`
    - `test_SC_03_作废落账失败交回分析不生效解除故障后重试成功`
- 入口与装配：命令行黑盒（bin 分区）——全部动作经真实 `atb` CLI（new / status / claim / return-analysis / loop next）由 litenvi 虚拟子进程执行（`scripts/tests/lib/installed-atb.mjs` 装的内存卷命令）；初始挂起现场按运行时账本形状播种（只写初始条件：`runtime/confirms/confirms.json` 里 `kind: "develop"`、`state: "waiting"` 记录），账本与状态文件的独立观测走 lite-fs 直读；作废落账失败用 `fs.t_inject` 对确认账本的原子落盘注入 EACCES（litenvi 的 renameSync 守卫只匹配改名源路径，matches 按含 confirms.json 的原子写 tmp 源路径命中）。入口信息：无端口、无页面，bin 入口为内存卷里安装的 `atb` 命令（helper 调用链：测试文件 → `installed-atb.mjs` 的 `i_installedAtbEnv` → 内存卷 atb）。
- 执行命令：
  - lint：`npm run lint`（当前通过，0 错误 0 警告）
  - 本单关联用例：`node --test scripts/tests/bin/tasks/return-analysis-cancel-confirm-bug-20261217-010.test.mjs`
- 红绿结果（第一轮分析，2026-12-17 实测）：上列 3 例全部红灯（均为断言失败，非装配错误）——SC-01 失败于「确认记录应作废：waiting（实际）≠ cancelled（预期）」；SC-02 失败于同一根因的前置断言；SC-03 失败于「交回分析应非零退出（实际退出码 0）」。红灯即开发输入：实现 design.md 方案后应全绿。
- 红绿结果（返工轮，2026-12-17 交回分析后修订 SC-03 注入形状并重测）：① 临时还原修复前 core.mjs（`git checkout HEAD~1 -- scripts/lib/core.mjs`，测后 `git checkout HEAD --` 原样恢复）实测红灯复现：3 例全红，SC-03 失败于「作废落账失败时交回分析应非零退出（实际退出码 0）」——修复前的交回分析根本不写确认账本，注入无从命中、命令成功退出；② 恢复开发侧实现后实测 3 例全绿（SC-03 在注入生效下走完「非零退出、报错含『作废失败』→ 无半截状态、挂起保持 waiting → 解除故障重试成功」全链路，证明注入真实命中原子写 tmp 源路径）；`npm run lint` 0 错误 0 警告。
- 命名口径说明：本单测试文件按仓库现行约定命名 `.test.mjs`——领取回执的「TypeScript 生成约定」是模板行，本仓技术栈对照表（根 AGENTS.md）、`npm test` 的发现规则（`scripts/tests/**/*.test.mjs`）与完善红灯核验的执行方式（node --test 直跑登记文件，本机 Node v22.12.0 无 tsx 加载器跑不了 .ts）钉住 `.test.mjs`（与 BUG-20261217-001 / BUG-20261217-002 同口径）。
- 用例影响（第一轮分析变更：全部新增，无修改 / 删除；返工轮仅修订 SC-03 的故障注入形状，预期语义不变，详见下「返工修订」）：

| 用例 | 实际文件/方法 | 对应预期行为 | 影响与修订动作 | 本轮执行命令 |
| --- | --- | --- | --- | --- |
| SC-01 | 上列文件 `test_SC_01_交回分析作废提交挂起并保留失败现场` | EXPECT-01 正常流程 | 新增：修复前记录保持 waiting，断言作废为红灯 | `node --test scripts/tests/bin/tasks/return-analysis-cancel-confirm-bug-20261217-010.test.mjs` |
| SC-03 | 上列文件 `test_SC_03_作废落账失败交回分析不生效解除故障后重试成功` | EXPECT-01 异常流程 | 新增：修复前交回分析不感知作废失败（退出 0），断言 fail-fast 为红灯；返工轮修订注入形状（matches 改为命中原子写 tmp 源路径），断言与预期语义不变 | 同上 |
| SC-02 | 上列文件 `test_SC_02_交回分析后重新排队派发与认领不再被旧挂起拦截` | EXPECT-02 | 新增：修复前派发与认领被旧挂起拦截，断言放行为红灯 | 同上 |

- 返工修订（2026-12-17 第二轮分析，本轮唯一受影响用例，先说明后修订）：
  - 受影响用例：SC-03 `test_SC_03_作废落账失败交回分析不生效解除故障后重试成功`（上列文件）。修订原因——初版故障注入 `matches` 写成 `endsWith('confirms.json')`，而 litenvi-node 1.2.0 的 renameSync 故障守卫只匹配改名源路径（lite-fs.mjs 里 `renameSync(from, to)` 只对 `from` 调守卫），确认账本原子写（`i_writeJsonAtomic`）先落 `confirms.json.<pid>.<时间戳>.tmp` 临时文件再改名，注入永不命中，「交回分析应非零退出」断言任何实现都无法满足（开发侧已探针实证并按流程交回分析，登记原因与真实原因不符）。修订内容——`matches` 改为按源路径含 `confirms.json` 命中原子写 tmp 文件（命中面核对：交回分析命令里含 confirms.json 的改名源只有确认账本原子写的 tmp 文件，状态文件 tmp 为 `<ID>.json.<pid>.<时间戳>.tmp` 不会误命中）；断言与预期语义全部不变，只修注入形状。
  - 不受影响核查：SC-01 / SC-02 不使用故障注入，不受本次修订影响；修订后已按上面返工轮红绿结果实测「修复前红灯复现 → 修复后全绿」。
- 受影响既有用例反查（被改入口：`i_returnItemToAnalysis`，唯一消费入口是 CLI `atb return-analysis`）：检索全部调用 return-analysis 的既有测试——`bin/agent/worktree-lifecycle-req-20261125-005`（SC-20/21/22）、`bin/agent/worktree-cleanup-release-bug-20261204-004`（SC-23，已合入条目被拒场景）、`bin/agent/baseline-stale-entries-bug-20261129-001`、`bin/agent/worktree-basecommit-reclaim-bug-20261210-002`、`bin/agent/report-confirmed-cases-req-20261125-001`、`bin/agent/deleted-case-file-bug-20261129-003`、`ui/tasks/cron-manual-dev-resolve-req-20261201-011`、`ui/requirements/parked-return-flag-bug-20261212-001`——核查依据：这些用例执行交回分析时条目名下均没有等待中的提交挂起记录（带挂起的场景分别走人工退回 / 解除挂起 / 重试入口，见 `bin/tasks/status-accepted-return-analysis-req-20261204-005` SC-06 与 `bin/tasks/confirm-cancel-return-planned-bug-20261128-006`），「无挂起时行为不变」是方案显式不变量，均不受本单影响；人工 `atb status` 直退已接受的作废口径已有既有用例覆盖，本单不改该入口。

## 具体用例

### EXPECT-01 交回分析时一并作废过时的提交挂起

#### 正常流程

##### SC-01 交回分析作废提交挂起并保留失败现场

对应预期行为：EXPECT-01 正常流程。前置数据：条目 A 已计划 → 认领（worker-a）→ 播种等待中的提交挂起记录（失败原因「同步 dev 冲突，收口提交被拒」与失败原文齐备）。真实入口操作：认领者执行 `atb return-analysis A --reason … --by worker-a`。明确预期：命令成功；A 退回已接受、认领者清空（既有行为不变）；确认记录转 `cancelled` 且事件含 `cancelled`；挂起原因与自动提交失败原文原样保留。独立观测：`runtime/status/<A>.json` 与 `runtime/confirms/confirms.json` 直读（不只看命令退出码）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/return-analysis-cancel-confirm-bug-20261217-010.test.mjs",
  "method": "test_SC_01_交回分析作废提交挂起并保留失败现场"
}
```

#### 异常流程

##### SC-03 作废落账失败交回分析不生效解除故障后重试成功

对应预期行为：EXPECT-01 异常流程。前置数据：同 SC-01 的挂起现场。真实入口操作：注入确认账本原子落盘失败（litenvi 的 renameSync 故障守卫只匹配改名源路径——原子写先落 `confirms.json.<pid>.<时间戳>.tmp` 再改名，matches 按源路径含 `confirms.json` 命中 tmp 文件报 EACCES；初版误用 `endsWith('confirms.json')` 永不命中，已交回分析修订）后执行同一 `atb return-analysis` 命令，移除注入后重试同一命令。明确预期：故障注入时命令非零退出且报错含「作废失败」；A 保持开发中、认领者不变（无半截状态）；挂起记录保持 `waiting`；故障解除后重试成功——记录转 `cancelled`、条目退回已接受（恢复路径可用）。独立观测：命令退出码与 stderr、状态文件、确认账本直读。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/return-analysis-cancel-confirm-bug-20261217-010.test.mjs",
  "method": "test_SC_03_作废落账失败交回分析不生效解除故障后重试成功"
}
```

### EXPECT-02 重新排队后认领与派发不再被旧挂起拦截

#### 正常流程

##### SC-02 交回分析后重新排队派发与认领不再被旧挂起拦截

对应预期行为：EXPECT-02。前置数据：SC-01 的挂起现场 → 交回分析（挂起随之作废，作前置断言）→ 人工移入计划。真实入口操作：派发通道 `atb loop next --by worker-b`；认领通道 `atb claim A --by worker-b`。明确预期：loop next 领到 A（不再被 waiting 记录剔除出候选）；claim 成功进入开发中、认领者 worker-b；确认记录保持 `cancelled` 不复活。独立观测：loop next 的 JSON 回执、状态文件与确认账本直读。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/return-analysis-cancel-confirm-bug-20261217-010.test.mjs",
  "method": "test_SC_02_交回分析后重新排队派发与认领不再被旧挂起拦截"
}
```
