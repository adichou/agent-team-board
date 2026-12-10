# 测试用例 — REQ-20261129-003 带独立工作区的条目：执行者以工作区为工作目录，误写进主仓的源码被拦下，遗留文件在上报时提醒

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。本文的用例都通过真实入口（守卫钩子、atb 命令行、看板页面与真实调度）驱动，不替换业务函数。

## 用例统计

**总数：登记 9 例（全部是本单新行为的红灯用例），另有 2 例护栏（不登记，只守住既有行为）。** 分析阶段 9 例全部红灯（功能未实现），lint 0 错误 0 警告。

| 规格维度 | 用例 | 数量 | 测试文件 |
| --- | --- | --- | --- |
| SPEC-01 执行者以工作区为工作目录 | SC-06、SC-07、SC-08（子代理模式）、SC-09（codex 模式） | 4 | `scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs`、`scripts/tests/ui/tasks/codex-workdir-req-20261129-003.test.mjs` |
| SPEC-02 误写当场拦下 | SC-01、SC-02、SC-03 | 3 | `scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs` |
| SPEC-03 遗留有人看见 | SC-04、SC-05 | 2 | `scripts/tests/bin/agent/worktree-stray-reminder-req-20261129-003.test.mjs` |

**测试入口分区与 helper 链**（项目启用 `atb/no-undeclared-entry-in-test`）：

- `bin/agent/` 三个文件：经 lite 虚拟 node 子进程运行真实入口 `scripts/atb.mjs`（`package.json` 的 bin 声明）；守卫用例另按 `hooks/hooks.json` 声明的 process 型命令调起 `scripts/state-guard.mjs` 副本。helper 链：`i_createMockAgent`（lib/mock-agent.mjs）→ `i_installedAtbEnv`；`i_gitFace`（lib/atb-git-proxy.mjs）。
- `ui/tasks/` 一个文件：`i_openBoard`（lib/lite-board.mjs）经 `atb serve` 启动看板并导航到 `http://127.0.0.1:{port}/?project=<根>`（首页 `/`，端口取自装配结果），再切换到派发视图；`i_installDispatchHook`、`i_dataDirOf`、`i_runsRootOf`（lib/dispatch-world.mjs）只做装配与读取；worker 假 CLI 是命令边界上的环境替身，上报动作仍走真实 atb CLI。
- litenvi 装配：文件、子进程、Git、系统命令均走 lite 门面；`litenvi-node` 复用项目已有依赖（0.1.0），未新增依赖。未发现 litenvi 能力缺口。

**用例影响与变更（第 4 轮，开发交回后修订 2 例）**：第 3 轮只做了静态检索；开发实现后实际运行，发现下列 2 例与规格或产品既有口径对不上。逐项对照产品代码与用户已确认的答复后，两条交回意见都成立，修订如下。本单 9 个 code-ref 引用块（文件与方法）保持不变。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-08 分析派发提示词开头与领取回执写明工作目录规则 | `scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs` / `testRefinePromptAndReceiptStateWorkdirRule` | SPEC-01 / AC-02、AC-03（规格不变） | 前置从「Git 项目」改为「Git 项目且已引入 litenvi」。产品只为 litenvi 项目或已有工作区记录的条目创建分析工作区（`i_nextRefineItem`），原前置下 `atb show --json` 的 worktree 为 null，回执断言无从成立 | 修改：只补前置，断言不动。把前置改成所有 Git 项目都建分析工作区属于规格新增，不在本单范围，不采用 | `node --test scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs` |
| SC-DISPATCH-20 超时强杀：SIGINT 回收、failed(timeout) 落账、不重派不阻塞（既有用例，来源 REQ-20260906-003 / BUG-20260906-006 / BUG-20260910-012） | `scripts/tests/ui/tasks/dispatch-timeout.test.mjs` / `test_SC_DISPATCH_20_超时强杀_SIGINT_回收_failed_timeout_落账_不重派不阻塞` | SPEC-01 / AC-01：调度器先以条目编号认领，再启动执行者 | 三处「条目保持 planned」改为「in-progress 且 owner 为条目编号」（执行者启动时、超时结算后、后续条目派发后）；运行目录清单改为只数 `run-` 前缀目录，因为任何认领都会在运行目录下落一个手工收口账本目录 `manual-<条目编号>`。超时落账、信号、尝试预算、不重派、不阻塞等断言全部保留 | 修改：原用例守的是「执行器不能伪造认领」，新顺序下由调度器认领，旧断言与 AC-01 直接矛盾；其余行为经验证未变 | `node --test --test-timeout=120000 scripts/tests/ui/tasks/dispatch-timeout.test.mjs` |

第 3 轮的静态核查结论（未修改的既有用例）：

| 核查范围 | 结论 |
| --- | --- |
| `worktree-guard-req-20261125-005`、`worktree-guard-cd-relative-bug-20261126-006`（守卫） | 这些用例在写主仓源码前都先清空了认领锁，或只写工作区；SPEC-02 的触发条件（在途工作区条目）不成立，预期不变 |
| `worktree-lifecycle-req-20261125-005` 及同目录收口用例 | 用文件门面直接写主仓，不经守卫；SC-05 等在上报时主仓有 `src/others.js`，SPEC-03 会让回执多一行提醒，但这些用例不断言回执全文，预期不变 |
| `ui/tasks/dispatch-*.test.mjs`、`ui/batch/batch-agent.test.mjs`（调度与批次） | worker 假 CLI 以条目编号为 owner 认领；SPEC-01 改为调度器先认领后，同身份续认幂等，上报链不变。这些用例的项目根多为非 Git（无工作区），工作目录仍是项目根。开发时须实际运行确认 |
| 断言 `atb batch next` / `refine next` 文本回执的用例 | 检索「分析工作区：」「在此读取代码、修订用例」无命中，回执改词不影响 |

**未覆盖范围**（如实列出，未写成通过）：

- SPEC-01 codex 模式的工作区创建失败、启动失败、续跑时工作区失效三条异常分支：需要独立的故障注入场景，本轮未写。
- SPEC-01 非 Git 项目在 codex 模式下仍以项目根为工作目录：由既有调度用例间接覆盖，本单未单列。
- SPEC-03 批量运行 `report --run` 回执路径与合回挂起时不打印提醒：本轮只覆盖手工 `atb report`（不带 `--run`）。
- SPEC-02 守卫读取锁失败时的保守口径：纯防御分支，未单列。
- 开发报告的 16 例与本单无关的既有失败用例（见上方第 5 轮说明）：不属于本单规格，未复核、未修改。

**运行命令**：

```bash
node --test scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs
node --test scripts/tests/bin/agent/worktree-stray-reminder-req-20261129-003.test.mjs
node --test scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs
node --test --test-timeout=90000 scripts/tests/ui/tasks/codex-workdir-req-20261129-003.test.mjs
npx eslint --max-warnings 0 scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs scripts/tests/bin/agent/worktree-stray-reminder-req-20261129-003.test.mjs scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs scripts/tests/ui/tasks/codex-workdir-req-20261129-003.test.mjs
```

第 3 轮分析阶段结果：9 例登记用例全部红灯（失败点均为规格断言本身，不是装配错误），2 例护栏通过；lint 0 错误 0 警告。

第 4 轮（开发交回后）结果：工作区里留着开发的实现，因此本单用例是绿的，不代表分析结论——SC-08 修订前置后通过；SC-DISPATCH-20 按原用例在当前实现下失败于「条目保持 planned」，修订后通过。开发交回时报告其余 8 例登记用例与 3 例护栏通过，本轮只重跑了受影响的 2 个文件。

第 5 轮（第 4 轮草稿回执未记成，条目再次进入分析）：没有新的交回意见，也没有新的人工作答，沿用第 4 轮草稿不重写。本轮对照停放工作区里的实现复核了两条修订的依据，都成立：`scripts/lib/refine-store.mjs` 的 `i_nextRefineItem` 确实只在「条目已有工作区记录」或「项目清单已引入 litenvi」时创建分析工作区；`scripts/lib/scheduler.mjs` 确实由调度器先以条目编号认领再启动执行者（`f_claimForRun`），`scripts/lib/codex-adapter.mjs` 以 `workDir` 作为进程工作目录与 `-C` 参数。重跑受影响的 2 个文件：`subagent-workdir-req-20261129-003` 3/3、`dispatch-timeout` 1/1 通过（工作区里留着开发的实现，绿是预期，不代表分析结论）；2 个被改测试文件 `npx eslint --max-warnings 0` 0 错误 0 警告。其余 7 例登记用例本轮未重跑。

开发交回时另报告：检索命中的既有用例里有 16 例在未改动的 dev 上同样失败（`case-registration-req-20261125-004` 4 例、`refine-verification-req-20261124-002` 10 例、`worktree-records-req-20261125-005` 2 例，看到的原因是临时项目里的示例测试被 lint 规则 `atb/no-missing-test-comment` 判错）。这是开发的观察，本轮未复核，不归本单用例影响，列入下方「未覆盖范围」供人工知悉。

## 具体用例

### SPEC-01 执行者以工作区为工作目录

#### 正常流程

##### SC-06 开发派发提示词开头写明以条目工作区为工作目录

- 对应规格：SPEC-01 / AC-02。
- 前置：Git 项目，一条已计划条目。
- 操作：`atb batch create --json`，取返回的 prompt，看第一个空行之前的开头段。
- 预期：开头段含「工作区」、`cd `、「绝对路径」、「显式」四项。
- 独立观测：回执 JSON 的 prompt 字段。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs","method":"testBatchDispatchPromptStartsWithWorkdirRule"}
```

##### SC-07 开发领取回执给出工作区绝对路径与进入工作目录的要求

- 对应规格：SPEC-01 / AC-03。
- 前置：`atb batch create` 已建批次。
- 操作：`atb batch next --by w1`（文本回执）；同一 owner 认领后 `atb show --json` 取 worktree.path。
- 预期：回执含 `cd <worktree.path>`（逐字相同）、「绝对路径」、「显式」。
- 独立观测：命令输出与 `atb show --json` 的工作区路径。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs","method":"testBatchNextReceiptGivesWorkdirInstruction"}
```

##### SC-08 分析派发提示词开头与领取回执写明工作目录规则

- 对应规格：SPEC-01 / AC-02、AC-03。
- 前置：Git 项目且 `package.json` 已声明 `litenvi-node` 依赖（分析领取只在这类项目里创建工作区，产品既有口径），一条已接受条目。
- 操作：`atb refine create --ids <编号> --json`；`atb refine next --by refine-1`；`atb show --json` 取 worktree.path。
- 预期：提示词开头段含 `cd `、「绝对路径」、「显式」；领取回执含 `cd <worktree.path>`、「绝对路径」、「显式」。
- 独立观测：两个命令的输出与 `atb show --json`。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/subagent-workdir-req-20261129-003.test.mjs","method":"testRefinePromptAndReceiptStateWorkdirRule"}
```

##### SC-09 Codex 模式先认领并以条目工作区为工作目录启动执行者

- 对应规格：SPEC-01 / AC-01。
- 前置：Git 项目，一条已计划条目，明确 CLI 与模型；worker 假 CLI 在命令边界记录启动参数与工作目录，并在启动时用 `atb show --json` 只读记下当时的工作区。
- 操作：看板派发视图勾选开启自动派发，等运行上报完成。
- 预期：执行者启动那一刻条目已有独立工作区（show 返回路径而不是 null）；codex 进程只启动一次，工作目录等于该路径；参数里 `-C` 的下一个参数等于该路径；落盘 prompt.md 含该路径；条目 owner 为编号且已上报。
- 独立观测：worker 记录的 argv 与 cwd、运行目录的 prompt.md、条目状态文件。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/codex-workdir-req-20261129-003.test.mjs","method":"testCodexProcessStartsInItemWorktree"}
```

#### 异常流程

本轮未登记 SPEC-01 的异常用例，原因见「未覆盖范围」。

### SPEC-02 误写当场拦下

#### 正常流程

##### SC-01 有带独立工作区的在途条目时，往主仓写源码被拦下并给出工作区路径

- 对应规格：SPEC-02 / AC-04（Write）、AC-05（单个条目）。
- 前置：真实 CLI 认领一个条目，工作区与新鲜认领锁都在；宿主工作目录在主仓。
- 操作：按 `hooks/hooks.json` 声明调起守卫 `file` 模式，模拟 Write 工具写主仓 `scripts/web/app.js`。
- 预期：退出码 2；stderr 提示含条目编号和工作区绝对路径；主仓文件内容不变。
- 独立观测：守卫退出码与 stderr、主仓文件内容。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs","method":"testMainRepoWriteDeniedWhenWorktreeItemInFlight"}
```

##### SC-02 多个带工作区的在途条目并存时，拦截提示列出全部条目与工作区路径

- 对应规格：SPEC-02 / AC-05（Edit 写法 + 多条目）。
- 前置：真实 CLI 认领一个条目；再按产品落盘形态播种第二个在途条目（Git 建工作区、工作区记录 active、新鲜认领锁）——真实认领受「同一项目同时只能实施一项」限制，无法直接认领两个。
- 操作：守卫 `file` 模式模拟 Edit 工具改主仓 `scripts/web/app.js`。
- 预期：退出码 2；提示同时含两个条目编号和两个工作区绝对路径；文件不变。
- 独立观测：守卫 stderr、主仓文件内容。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs","method":"testMainRepoWriteDeniedListsEveryWorktreeItem"}
```

##### SC-03 有带独立工作区的在途条目时，用 Bash 往主仓写源码同样被拦下

- 对应规格：SPEC-02 / AC-04（Bash 相对路径与绝对路径两种写法）。
- 前置：同 SC-01。
- 操作：守卫 `bash` 模式模拟 `echo x > scripts/web/app.js`，再模拟 `echo x > <主仓绝对路径>/scripts/web/app.js`。
- 预期：两次都退出码 2；提示含条目编号与工作区绝对路径；文件不变。
- 独立观测：守卫退出码与 stderr、主仓文件内容。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs","method":"testMainRepoBashRewriteDeniedWhenWorktreeItemInFlight"}
```

#### 异常流程

非在途（锁过期、记录已停放）不触发拦截，由同文件的护栏用例守住（见文末「护栏」），不登记。

### SPEC-03 遗留有人看见

#### 正常流程

##### SC-04 上报时主仓里的遗留改动与未跟踪文件被逐个列进提醒

- 对应规格：SPEC-03 / AC-06。
- 前置：Git 项目，两个条目、基线文件 `src/legacy.js`；认领后往主仓写未跟踪的 `src/draft.js`、改 `src/legacy.js`、追加另一个条目目录的 README、写被忽略的 `node_modules/scratch.txt`；只在工作区写实现 `src/fix.js`。
- 操作：`atb report <编号> --summary 完成 --by w1`。
- 预期：退出码 0；回执有一行含「⚠」「主仓遗留」和 `src/draft.js` 的提醒，同时含 `src/legacy.js`，不含另一个条目目录的 README 与 `scratch.txt`；两份遗留文件内容原样；草稿未被提交；对照 `src/fix.js` 已随收口提交。
- 独立观测：命令输出、主仓文件内容、Git 提交状态。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-stray-reminder-req-20261129-003.test.mjs","method":"testReportListsStraySourceChangesOutsideItemDirs"}
```

##### SC-05 遗留文件超过 5 个时提醒给出总数

- 对应规格：SPEC-03 / AC-07。
- 前置：认领后往主仓写 7 份未跟踪草稿 `src/draft-01.js`～`src/draft-07.js`；只在工作区写实现。
- 操作：`atb report`。
- 预期：退出码 0；「主仓遗留」提醒列出前 5 个路径并含「等 7 个」；7 份草稿都仍在主仓。
- 独立观测：命令输出、主仓文件是否存在。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-stray-reminder-req-20261129-003.test.mjs","method":"testStrayNoticeCapsListAndReportsTotal"}
```

#### 异常流程

合回挂起不打印、Git 状态读取失败静默跳过、`report --run` 路径：本轮未覆盖，见「未覆盖范围」。

### 护栏（不登记为条目用例，守住既有行为）

- `worktree-main-guard-req-20261129-003.test.mjs` 的「护栏：非在途工作区不触发主仓拦截，看板数据、根发布文档与工作区写入不受影响」：在途条目存在时，主仓看板数据、根 `README.md`、本条目工作区里的源码仍可写；工作区条目的认领锁过期、或工作区记录已停放时，不因它拦截主仓写入。
- `worktree-stray-reminder-req-20261129-003.test.mjs` 的「护栏：主仓没有遗留文件时上报回执不出主仓遗留提醒」。
