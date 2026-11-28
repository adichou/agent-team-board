# 测试用例 — BUG-20261127-004 「确认并继续」授权补交闭环与记账一致性回归

> 本单为 Bug 分析轮：缺陷已由 BUG-20261013-001 的修复提交 `089c56f7` 顺带修复（给 `i_supplementCommitForRun` 签名补上 `summaryNote = null` 参数声明，消除未定义变量 ReferenceError）。因此本单**没有红灯用例**——用例按修复后口径编写，当前 HEAD 全绿；用例的有效性用「内存还原引入时形态 → 全红」的对照实验证明（见下）。回执以 `--no-red-tests` 声明，待人工核对，本文件不含 code-ref-js 红灯登记。

## 用例统计

新增登记 3 例：SC-B4-01、SC-B4-02、SC-B4-03，均为真实行为黑盒用例（真实页面 + 生产前后端 + 内存 git 仓库），无占位断言。EXPECT-04（测试复验口径）不新增用例，由 REQ-20261110-002 既有用例承载（见下表）。护栏类既有用例不登记、不重复。

| 预期行为 | 登记用例 | 数量 | 实际文件/方法（均在 `scripts/tests/ui/tasks/confirm-supplement-ledger-bug-20261127-004.test.mjs`） |
| --- | --- | --- | --- |
| EXPECT-01 点一次「确认并继续」就闭环 | SC-B4-01 | 1 | `test_SC_B4_01_一次确认闭环且补交真实入库` |
| EXPECT-02 核验通过且不泄漏程序内部报错 | SC-B4-02 | 1 | `test_SC_B4_02_核验通过且不泄漏内部报错` |
| EXPECT-03 补交记账三方一致 | SC-B4-03 | 1 | `test_SC_B4_03_补交记账三方一致` |
| EXPECT-04 测试复验口径不变（不新增） | SC-CF-02、SC-CF-03、SC-CF-04（既有承载） | 0 | `scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs` 对应具名用例 |

### 用例影响与修订依据（先记录，再改可执行文件）

| 用例 | 文件/方法 | 行为与输入影响 | 本轮动作及原因 |
| --- | --- | --- | --- |
| SC-B4-01～03 | 上表同名方法（新文件） | 本单新登记的回归口径（闭环 / 无内部报错泄漏 / 三方记账一致），此前无用例覆盖补交账本与内部报错泄漏面 | 新增：锁定「顺带修复」，防止签名参数再次被清理时无红灯 |
| 引入时因本 Bug 失败的 13 条既有用例（SC-CF-02；SC-CONFIRM-14、19；batch-autocommit 2 条；confirm-multi-instance 8 条） | 各自原文件原方法 | 预期行为与输入未变——它们断言的本就是修复后口径，只是当时被本 Bug 拖红 | 保留：不改断言与装配。2026-11-27 在当前 HEAD 实测 4 个文件重跑：除与本单无关的 SC-CONFIRM-11 外全部通过（confirms 30/31、confirm-scoped 4/4、batch-autocommit 9/9、confirm-multi-instance 13/13） |
| SC-CONFIRM-11（六十秒超时释放忙态） | `scripts/tests/ui/tasks/confirms.test.mjs` / `test_SC_CONFIRM_11_六十秒超时释放忙态` | 与本单根因无关（内存还原引入时形态后仍失败），原因尚未排查 | 保留原状：不由本单处理，列入未覆盖范围，待另单归因 |

### 入口与装配（ui 分区）

- 入口分区：ui。启动命令按 eslint 配置 `uiTest.startup = 'atb serve'`（`package.json` bin.atb → `scripts/atb.mjs`）；helper 链 `f_openSupplementScene` → `i_openConfirmation`（scripts/tests/lib/confirms-util.mjs）→ `i_openBoard`（scripts/tests/lib/lite-board.mjs）→ 真实浏览器导航 `http://127.0.0.1:{port}/?project=/mock/project`，随后进任务页打开确认面板。
- 环境边界（litenvi-node 0.1.0，`file:../litenvi-node`，本机可解析）：文件/进程经 lite-fs、lite-child_process（`t_reset` 逐例清零调用账本）；npm/node 测试复验命令经 `mgr.t_defineUserCommand` 显式用户命令替身（涉及用例退出码 0），不 Mock 任何自研业务函数、不预置业务结果；git 不打桩——用例经内存真实 git（atb-git-proxy `i_gitFace`）执行与观测（`i_log()` 基线后真实提交清单、`status --porcelain`）。每例环境由 lite 卷复位承接清理，无跨例残留。
- 断言全部用 `node:assert/strict`；等待用 `expect.poll` / locator 自动等待（真实任务完成信号），不用裸睡眠；「不出现」类断言先等相关任务达到可观察完成点（记录 resolved）再取页面正文与记录 JSON。

### 运行命令与实际结果

- 本单用例：`node --test scripts/tests/ui/tasks/confirm-supplement-ledger-bug-20261127-004.test.mjs` → 2026-11-27 在分析工作区（分支 atb/BUG-20261127-004，代码同 dev `4cb2322d`）实测 **3/3 通过**（pass 3、fail 0、skipped/todo/cancelled 均 0）。
- 既有承载用例：`node --test scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs`（4/4）。
- 静态扫描：`npm run lint`（项目 eslint.config.mjs，`--max-warnings 0`）→ 退出码 0（0 错误 0 警告，含本单新文件；未改任何规则/配置/忽略项）。

### 红灯有效性对照（为什么这 3 例全绿仍算数）

用 Node ESM 加载钩子（`module.register`）在**内存里**把 `scripts/lib/git-flow.mjs` 的签名 `run, include = [], summaryNote = null })` 替换回引入时形态 `run, include = [] })`（磁盘文件未改动，钩子脚本置于仓库外临时目录），重跑同一命令：**3 例全部失败**（`not ok` 1/2/3，failureType=testCodeFailure）——SC-B4-01/02/03 均卡在「确认记录未 resolved」的轮询超时，即原始缺陷「补交已入库但确认被拒」的复现；随后同命令去掉钩子重跑恢复 3/3 绿。该对照说明：若未来有人清掉 `summaryNote` 参数或破坏补交链，这 3 例会立刻转红。此对照为一次性验证证据，不登记为常驻用例、不进执行门禁。

### 未覆盖

- EXPECT-04 由既有用例承载（SC-CF-02 补交后只跑涉及用例并集、SC-CF-03 无涉及用例跳过、SC-CF-04 失败仍拦截），本单不重复；运行结果见上（4/4 通过）。
- 幂等与重复确认（resolved 后重复确认幂等拒绝不复活等待）、多实例并发确认、真实 worktree 合回路径：由 `confirm-multi-instance.test.mjs` 13 例与 REQ-20261125-005 自有用例承载，本单不重复。
- 真实 git 钩子、真实并发与跨进程竞争、真实 worktree 锁位置：内存世界证明不了，实施/验收时需人工在真实环境核对；本单不宣称跨环境已验证。
- 既有红灯 SC-CONFIRM-11（与本案无关）原因未排查，不在本单范围。
- 本单无新增取消 / 超时 / 竞态产品约定，沿用既有确认任务行为（verify-async、confirm-multi-instance 承载）。

## 具体用例

### EXPECT-01 点一次「确认并继续」就闭环

#### 正常流程

##### SC-B4-01 一次确认闭环且补交真实入库

- 对应预期行为：EXPECT-01（正常流程：补交入库、resolved、工作区转 clean、无重复提交）。
- 前置数据：`i_seedDevelopConfirm` 种子（REQ-20261008-001 的 waiting 确认记录与运行快照）+ 已入库涉及测试文件（setup 阶段以含单号消息真实提交，基线断言提交成功）+ 一个未入库候选测试文件（`??` 状态，落在「本单可归属」）；npm/node 替身退出码 0。
- 真实入口操作：任务页打开确认面板，点一次「确认并继续」。
- 明确预期与独立观测：记录 `state === 'resolved'`（确认记录账本）；git 历史恰一条补交提交、主题 `fix: 人工确认补交 REQ-20261008-001`、变更文件含候选文件、porcelain 中候选文件转 clean（三条均为 `env.git.i_log()` / `status --porcelain` 独立观测，不用记录自证）；面板消息区出现「已确认恢复：补交 1 组提交，核验通过，队列已恢复」（用户可见反馈）。
- 实际文件/方法：`scripts/tests/ui/tasks/confirm-supplement-ledger-bug-20261127-004.test.mjs` → `test_SC_B4_01_一次确认闭环且补交真实入库`。
- 实际结果：当前 HEAD 通过；引入时形态（内存还原）失败于记录未闭环。

### EXPECT-02 核验通过且不泄漏程序内部报错

#### 正常流程

##### SC-B4-02 核验通过且不泄漏内部报错

- 对应预期行为：EXPECT-02（正常流程：核验通过、无 error 字段、事件留痕写实际组数；异常面：内部报错不得冒充业务原因出现在页面与记录）。
- 前置数据与入口操作：同 SC-B4-01。
- 明确预期与独立观测：`verify.ok === true`、`reasons` 深等于空数组、记录无 `error` 字段（确认记录账本）；面板「最近核验」区显示「通过」（用户可见状态）；页面正文与确认记录 JSON 全文均不含「summaryNote」「is not defined」「补交失败」哨兵文字（在任务完成点之后采集，不空 DOM 假通过）；confirmed 事件文案恰为「确认并继续：1 组补交，核验通过，恢复队列」。
- 实际文件/方法：同文件 → `test_SC_B4_02_核验通过且不泄漏内部报错`。
- 实际结果：当前 HEAD 通过；引入时形态失败（记录停留 waiting，面板曾出现内部报错文案）。

#### 异常流程（不改变的行为，既有用例承载）

- 真实业务失败仍按业务口径拦截、原因可读且可重试：SC-CF-04（涉及用例失败 → 「测试未通过（<命令> 退出码 1）」）与 SC-CONFIRM-19 承载，本单不重复。

### EXPECT-03 补交记账三方一致

#### 正常流程

##### SC-B4-03 补交记账三方一致

- 对应预期行为：EXPECT-03（确认记录 ↔ auto-commit.json ↔ git 历史提交号一致；账本主记录同步落盘）。
- 前置数据与入口操作：同 SC-B4-01。
- 明确预期与独立观测：确认记录 `supplement.commits` 非空且每个提交号在 `env.git.i_log()` 真实存在、主题含「人工确认补交」与单号；`agent-team-board/runtime/dispatch/runs/run-mockconfirm1/auto-commit.json` 落盘且 `status === 'committed'`、`itemId`/`autoForRun` 归属本确认运行、`commits` 提交号集合与确认记录深比较一致、摘要含「人工确认补交」（本 Bug 原始现象即此账本未写入）；`runtime/commits/runs/<账本运行号>/run.json` 主记录存在且同单、`phase === 'committed'`。
- 实际文件/方法：同文件 → `test_SC_B4_03_补交记账三方一致`。
- 实际结果：当前 HEAD 通过；引入时形态失败（记录未闭环，账本未写）。

#### 异常流程（不改变的行为，既有用例承载）

- 无可归因路径时如实记 skipped / 0 组补交（幂等口径）与真实 git 失败落 failed + 完整错误、确认保持挂起：由 `batch-autocommit.test.mjs`、SC-CONFIRM 系列与 BUG-20261013-001 的 SC-LK-06（清理后重试仍失败留痕）承载，本单不重复。
