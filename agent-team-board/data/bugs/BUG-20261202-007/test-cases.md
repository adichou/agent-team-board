# 用例 — BUG-20261202-007 重新复验不再冻结看板服务

本单验证的是一件事：**复验（lint + 本单登记用例）从「看板服务进程里同步等结果」改成「后台任务」，期间看板服务照常响应，结论口径一点不变。** 本文按 README 预期行为 EXPECT-01～05 分组列出用例，先正常后异常；复现步骤（README「复现步骤」节）是所有回归用例的统一输入与操作。

## 用例统计

- **总数：13**（SC-01～SC-13），均为黑盒行为用例，按预期行为分组：EXPECT-01 × 3、EXPECT-02 × 4、EXPECT-03 × 3、EXPECT-04 × 1、EXPECT-05 × 2。
- **本轮状态**：本单处于批量完善分析轮，本轮授权只补条目文档与演示（README、design.md、ui-demo.html、本文），**未新增可执行测试文件、未产生红灯用例**。以上用例是给开发阶段的落地清单：开发按 litenvi 流程把它们写成 `scripts/tests/` 下可执行用例（红灯先行），核心手法是**用可控替身子进程顶替 lint 和测试命令**（替身卡住 / 返回失败 / 返回成功三种模式），不再依赖真实 lint 的 1 分钟时长。
- **登记时已有引用块：无**（首次分析，本文不含 code-ref-js 引用）。
- **环境与入口**：用例走真实入口——看板服务接口 `POST /api/item/<编号>/worktree-cleanup`（`atCurrent: true` 走「在当前 dev 上重新复验」）、`GET /api/health`、条目详情提示条页面操作；独立观测走 `agent-team-board/runtime/commits/verification/<编号>/…/` 记录文件、任务账本与 Git 提交。lint / 测试命令通过测试装配替换为替身（控制时长与结果），看板服务本体、接口与页面逻辑不 Mock；自研业务函数不做替身。
- **既有用例影响**：核查了 `scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs`（SC-01～07）与 `scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs`（SC-08）。前者在 bin / 函数层验证复验判定规则（通过、失败留现场、作废、版本校验），不经看板服务请求处理，本单不影响其输入与预期，应保持通过。后者 SC-08 经 `worktree-cleanup` 接口发起复验，当前依赖「请求同步返回结果」的契约——接口改成立即返回任务后，该用例的等待方式需要适配（改为轮询任务结果），判定断言本身不变；修订动作：修改（适配响应契约，不弱化断言），由开发阶段随实现一并完成并在本文回填实际文件/方法。除此之外未发现其它受影响既有用例（按「worktree-cleanup / verifyMergedWorktree / runCloseoutChecks」检索 `scripts/tests/` 全量核对）。
- **未覆盖范围**：真实 lint 的执行时长与 lint 规则本身不在本单验证范围（design.md 风险与边界）；「确认并继续」重试合回的同步冻结点已核实同根因，但不在本单硬验收内（README「范围」节），本文不为其列用例。

## 具体用例

### EXPECT-01 复验期间看板照常响应

#### 正常流程

##### SC-01 替身卡住期间 /api/health 立即返回

- 对应预期：EXPECT-01。
- 前置数据：条目已合回、复验未通过、dev 在合回提交之后有新提交；lint 与测试命令已替换为「卡住不放」的替身。
- 入口操作：页面提示条点「在当前 dev 上重新复验」→ 确认框「开始复验」；随后立即 `curl http://127.0.0.1:8888/api/health`。
- 预期：health 请求毫秒级返回 200（登记证据里这个接口冻结期间挂 58 秒）；复验任务账本显示进行中、当前阶段 lint；`verification` 目录下 lint 步骤文件无「结束时间 + 结论」之外的提前写入。
- 独立观测：health 响应状态与耗时；任务账本内容；不读替身内部状态当结论。

##### SC-02 复验进行中切换页签与打开任务页正常

- 对应预期：EXPECT-01。
- 前置与入口：同 SC-01 的进行中状态；页面操作切换页签、打开「任务」页。
- 预期：两个页面正常渲染、数据接口即时返回；不出现「加载中…」长挂（登记截图 11:00:08 的现象不再出现）。
- 独立观测：页面可见内容与接口返回耗时。

#### 异常流程

##### SC-03 复验进行中的其它写请求不排队到复验结束

- 对应预期：EXPECT-01（异常面：并发写）。
- 前置与入口：同 SC-01 的进行中状态；从另一入口提交一次普通条目更新。
- 预期：更新请求即时完成并落盘；复验进行中状态不受影响；两者记录互不污染。
- 独立观测：条目数据文件、任务账本各自内容。

### EXPECT-02 进行中有反馈，不重复启动

#### 正常流程

##### SC-04 点「开始复验」后立即显示进行中与当前阶段

- 对应预期：EXPECT-02。
- 入口操作：同 SC-01，点完「开始复验」马上看提示条，然后刷新页面。
- 预期：提示条立即转为进行中并显示当前阶段（lint）；刷新后仍显示进行中（进度来自服务端账本，不是页面内存）；进行中不出现可点的复验按钮。
- 独立观测：页面提示条文本；任务账本中的阶段字段。

##### SC-05 阶段推进时提示条随之更新

- 对应预期：EXPECT-02。
- 前置：lint 替身放行、测试替身卡住。
- 入口操作：lint 结束进入测试阶段时观察提示条。
- 预期：阶段文字从 lint 变为登记用例测试，无需手动刷新。
- 独立观测：页面文本与账本阶段字段一致。

#### 异常流程

##### SC-06 进行中再次点击 / 再发请求不启动第二次复验

- 对应预期：EXPECT-02（互斥）。
- 前置与入口：进行中状态；再点一次复验入口，并直接 `POST /api/item/<编号>/worktree-cleanup` 一次。
- 预期：复验只启动一次；`verification` 目录不出现第二组并行步骤文件；接口对重复请求返回「已在进行中」类结果而不是新任务。
- 独立观测：记录文件清单、任务账本任务数、HTTP 响应体。

##### SC-07 复验结束后互斥释放，可再次复验

- 对应预期：EXPECT-02（互斥不泄漏）。
- 前置：一次复验已失败结束（替身返回失败）。
- 入口操作：再次点「在当前 dev 上重新复验」并确认。
- 预期：第二次复验正常启动并跑完；无「任务卡在进行中」残留。
- 独立观测：任务账本两次任务的终态与记录文件。

### EXPECT-03 复验结论不变

#### 正常流程

##### SC-08 替身失败时结论、记录、报告与修复前口径一致

- 对应预期：EXPECT-03。
- 前置：lint 或测试替身返回失败（非零退出）。
- 入口操作：发起「在当前 dev 上重新复验」并等结束。
- 预期：提示条显示失败原因；`verification/…/` 下步骤记录文件的格式与字段（步骤名、开始 / 结束时间、退出码、输出摘要）与修复前同步执行的记录一致；报告提交照旧产生；「收口待处理」不关闭；现场保留。
- 独立观测：记录文件内容逐字段比对（以修复前真实样例 0006.json / 0007.json 为基准形态）、Git 提交账本。

##### SC-09 替身全部通过时收口待处理关闭

- 对应预期：EXPECT-03。
- 前置：lint 与测试替身全部返回成功。
- 入口操作：同 SC-08。
- 预期：记录文件含通过结论；「收口待处理」按现有流程关闭；合回后的确认动作照旧触发（对应接口现状 `verifiedCloseout` 分支）。
- 独立观测：记录文件、条目提示条状态、确认流程状态。

#### 异常流程

##### SC-10 失败后再次复验不被上次残留阻塞

- 对应预期：EXPECT-03（恢复路径）。
- 前置：SC-08 失败后的现场。
- 入口操作：把替身改为返回成功，再次复验。
- 预期：第二次复验完整跑完并通过；上一次失败的记录文件保留、不被删除或改写。
- 独立观测：两组记录文件并存且内容完整。

### EXPECT-04 既有作废规则不变

#### 异常流程

##### SC-11 复验进行中 dev 前进，结果作废并提示

- 对应预期：EXPECT-04。
- 前置：替身卡住，复验进行中；操作期间让 dev 新增一次提交。
- 入口操作：发起复验 → dev 前进 → 替身放行等结束。
- 预期：本次结果作废并在提示条提示（BUG-20261129-008 规则），不记通过也不记失败；可在新版本上再次复验（接 SC-07）。
- 独立观测：记录文件中的作废标记、提示条文本；与既有 bin 层 SC-04「复验期间 dev 再次前进时本次结果作废」同口径。

### EXPECT-05 复验进行中看板服务重启的收场（分析结论）

#### 异常流程

##### SC-12 复验进行中服务重启，不记通过且条目仍可复验

- 对应预期：EXPECT-05。
- 前置：替身卡住，复验进行中。
- 入口操作：停止看板服务进程再重新启动，打开该条目详情。
- 预期：该次复验不记成通过、「收口待处理」不关闭、合回后确认不触发；阶段记录文件无「通过」结论（有中断痕迹或无结论）；提示条为「收口待处理」且复验按钮可点。
- 独立观测：重启后的任务账本 / 中断标记、记录文件、条目状态。

##### SC-13 中断后再次复验可完整走完

- 对应预期：EXPECT-05（恢复路径）。
- 前置：SC-12 之后的现场，替身改为返回成功。
- 入口操作：再次发起「在当前 dev 上重新复验」。
- 预期：完整跑完并通过，结论与记录口径同 SC-09；无中断任务残留影响新任务。
- 独立观测：任务账本中新旧任务各自终态、记录文件。

## 开发阶段落地清单（交接）

1. 替身装配：lint 与测试命令的可控替身（卡住 / 失败 / 成功三模式）需要测试环境支持按需阻塞子进程；现有测试环境能否这样卡住子进程在开发阶段核实（design.md 验证思路）。
2. 新增可执行用例落 `scripts/tests/`，文件名前缀带本单号小写（`bug-20261202-007`），红灯先行；既有 ui 层 SC-08 若响应契约变化按本文件影响说明适配。
3. 回归命令：`node --test scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs`（判定规则不回退）与本单新增用例；收口前 `npm test` 全量。

## 开发阶段落地（2026-12-03，run-20261202-669）

可执行用例落 `scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs`（8 例，覆盖 EXPECT-01～05 的核心路径；lint / 测试命令在外部命令边界用可控替身：同步上报面即时回包、异步复验面按闸门挂起/放行/失败三模式，不依赖真实 lint 时长）。先红后绿：实现前 SC-01 等例红在「接口同步等结果 / 提示条无进行中形态」，实现后 8/8 通过。既有用例：`scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs` SC-08（bin 层 SC-01～07 与 ui 层共 8 例）保持通过（本实现保持同步判定语义，该用例契约未破坏、未修改）。实测命令与结果（2026-12-03）：

- `node --test scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs` → 8 pass / 0 fail；
- `node --test scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs` → 7 pass / 0 fail；
- `node --test scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs` → 1 pass / 0 fail；
- 全部改动文件 `npx eslint --max-warnings 0` → 0 错误 0 警告。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs","method":"testHealthRespondsWhileLintHeld"}
```

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs","method":"testNoticeShowsRunningStageAcrossReload"}
```

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs","method":"testDuplicateRequestConflictsWhileRunning"}
```

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs","method":"testFailureVerdictAndRecordShapeUnchanged"}
```

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs","method":"testSuccessClosesCloseoutUnchanged"}
```

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs","method":"testResultVoidsWhenDevAdvancesDuringRun"}
```

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs","method":"testRestartInterruptsRunningTaskWithoutPass"}
```

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs","method":"testReverifyAfterInterruptCompletes"}
```
