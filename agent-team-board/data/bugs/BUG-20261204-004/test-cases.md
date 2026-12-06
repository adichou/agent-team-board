# 测试用例 — BUG-20261204-004 残留清理记录没有清除入口（自举死锁）

本单是流程缺陷：修复代码不在 dev 上时，清理记录挡住认领，而消除清理记录的两条路又都要先复验通过，绕成一圈。用例从真实入口（atb 命令行、看板页面）走完整流程，验证修复后的解除入口能解开死锁，同时确认既有保护不被绕过。

## 用例统计

**总数：27 条** = 分析阶段登记的 14 条（登记即红灯，无占位、无跳过；护栏与回归补充不登记、不计数）+ AI 测试 2026-12-06 补充的 13 条（SC-15～SC-28，补规格缺口与路径分支，见文末「AI 测试补充用例」）。按预期行为分组（括号内为补充用例数）：

| 预期行为 | 用例 | 数量 |
| --- | --- | --- |
| EXPECT-01 命令行解除入口 | SC-01、SC-02、SC-03（+SC-15～SC-22） | 11 |
| EXPECT-02 解除后重新认领与正常收口 | SC-04、SC-05、SC-06 | 3 |
| EXPECT-03 解除是人工专属（守卫拦截） | SC-07、SC-08 | 2 |
| EXPECT-04 被挡住的提示都指向解除入口 | SC-09 | 1 |
| EXPECT-05 看板「解除清理记录」入口与确认框 | SC-11、SC-12、SC-13（+SC-25～SC-28） | 7 |
| EXPECT-06 已合回待清理的工作区不再被停放 | SC-10（+SC-23、SC-24） | 3 |
| EXPECT-07 界面文案中英文同步 | SC-14 | 1 |
| EXPECT-08 不变的部分（既有保护不回退） | 无专用用例（由 SC-09、SC-06 顺带断言） | 0 |

**涉及文件与方法**：

- `scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs` —— SC-01～SC-10，方法 `testReleaseKeepsWorktreeAndRecordsTrace`、`testReleaseRequiresReason`、`testReleaseRefusedWhileCloseoutBusy`、`testClaimReusesWorktreeAfterRelease`、`testFixLandsInDevAfterRelease`、`testReleaseDoesNotBypassCommitConfirm`、`testAgentReleaseCommandIsBlocked`、`testAgentReleaseHttpIsBlocked`、`testBlockedEntriesPointToRelease`、`testParkLeavesMergedWorktreeUntouched`。命令行走 lite 虚拟环境的真实 atb 入口，Git 走内存 Git（支持 worktree），工作区路径一律取自 `atb show --json`。
- `scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs` —— SC-11～SC-14，方法 `testBoardReleasesCleanupRecord`、`testBoardReleaseFailureKeepsReasonAndRetries`、`testBoardShowsPendingForLegacyParkedRecord`、`testBoardReleaseEntryIsTranslated`。看板服务起真实 `atb serve`，页面只做人工的真实点击；复验用例的进程结果只在外部命令边界控制。

**执行命令**：

```
node --test scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs
node --test scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs
```

**红灯口径**：以上用例在未实现解除入口的当前基线上全部失败，且失败点都是 `ERR_ASSERTION` 断言红灯（2026-12-04 实测：bin 侧 10 条、UI 侧 4 条全红）。红灯落点与缺口一一对应——SC-01/04/05/06/07 死在「解除命令应成功 / Agent 应被拦」（当前命令不认识 `--release`，直接走到重试收口并被 dev 前进拒绝）；SC-02/03 死在「拒绝提示未说明解除原因要求 / 未说明收口进行中」（当前提示是通用文案）；SC-08 死在「HTTP 解除接口应被守卫拦截」（当前守卫放行）；SC-09 死在「被拒提示未给出解除命令」；SC-10/SC-13 死在「停放与展示仍把已合回工作区改写／显示为已停放」；SC-11/12/14 死在「提示条上没有解除清理记录按钮」。开发实现后，这些用例应转绿；若实现只做了部分入口，对应断言会指明缺哪一处。

**用例影响（既有用例核查与修订）**：

- **修改**：`scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs` 的 SC-04（`testNoticeShowsRunningStageAcrossReload`）。修订依据：EXPECT-05 正常流程第 1 条要求「解除清理记录」与「重试收口」「在当前 dev 上重新复验」互斥——收口任务进行中时不显示。修订动作：在该用例「进行中不出现可点按钮」断言组追加一条（进行中「解除清理记录」按钮数量为 0），场景注释同步标注归属。该断言在未实现版本下天然成立（按钮尚不存在），属回归护栏，不登记为本单红灯；已实跑确认修改后用例仍绿。
- **核查后不修改**（本单规格不影响其结论）：`scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs`——认领被拒断言用 `match(/已合回但尚未完成清理/)`，重试被拒断言 `reason.includes('… --at-current')`；本单只在人读输出追加解除指引、不改 `--json` 的 `reason`，追加文字不破坏这些断言。`scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` 与 `scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs`——对提示条按钮只做「指定按钮存在」断言（count === 1），不断言按钮总数，新增第三个按钮不破坏；对收口流程的断言不受解除入口影响。

**未覆盖范围**（分析阶段口径，两处已由 2026-12-06 的 AI 测试补充用例补上）：EXPECT-05 状态表中「请求进行中时取消与确认按钮置灰」原未单独立例，现由 SC-25 覆盖（请求挂起后放行）；EXPECT-01 中「不带 `--by` 时操作者取当前会话名」原未单独立例，现由 SC-18 覆盖。仍未立论的点：EXPECT-06 里「开发执行者交受阻回执」「分析收尾」两条停放入口（批量运行通道，装配成本高，与 SC-10／SC-23／SC-24 走的是同一个停放函数）；解除留痕账本文件内容损坏时的处理（规格未写明，见 AI 测试回执）。

## 具体用例

### EXPECT-01 人工可以在命令行解除清理记录：`atb worktree-cleanup <ID> --release --reason "原因"`，解除后工作区与分支保留、留痕可查，不跑复验、不新增提交

解除只动工作区记录：清理记录消失、记录改为已停放并写「清理记录已解除：<原因>」，留痕进记录字段与运行数据账本；不跑 lint 和关联用例，不新增提交，dev、工作区目录、工作分支、条目状态、认领锁都不动。正常流程见 SC-01；原因缺失与收口互斥冲突的异常见 SC-02、SC-03。

#### 正常流程

##### SC-01 人工解除清理记录后工作区与分支保留且留痕可查

前置：走到自举死锁现场——认领、登记用例、上报（主工作区复验失败，修复不在 dev）、人工退回已计划、dev 前进；操作前基线断言工作区记录为 cleanup-pending。操作：人工终端执行 `atb worktree-cleanup <ID> --release --reason "修复需要重新开发才能进入 dev" --by human-ops`。预期：退出码 0 并回显解除与原因；记录里清理记录消失、状态 parked、`releasedCleanup` 带原因/操作者/时间/原合回提交/提交清单；`atb show --json` 同步可查；运行数据 `<ID>.releases.json` 追加一条留痕；关联用例与 lint 运行次数不变；dev、本单提交、工作区目录与分支指向不变；条目仍已计划、无认领锁。文件：bin 测试 `testReleaseKeepsWorktreeAndRecordsTrace`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseKeepsWorktreeAndRecordsTrace"}
```

#### 异常流程

##### SC-02 解除原因为空时拒绝且现场不变

前置：同 SC-01 现场。操作：人工终端先执行 `--release --reason "   "`（纯空白），再执行不带 `--reason` 的同一条命令。预期：两次都非 0 退出，提示说明必须写原因并给出完整解除命令；清理记录、解除留痕账本、条目状态、工作区目录、关联用例运行次数都不变。文件：bin 测试 `testReleaseRequiresReason`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseRequiresReason"}
```

##### SC-03 收口处理进行中时拒绝解除，结束后可解除并输出结果对象

前置：同 SC-01 现场；预先放置该条目的收口互斥锁文件（模拟另一进程正在重试收口）。操作：人工终端执行解除（应被拒）；删除锁文件后再执行 `--release --reason … --by human-ops --json`。预期：进行中非 0 退出且提示「收口处理正在进行中」，现场不变；锁释放后退出码 0，`--json` 结果对象 `status: released`、`reason: null`、`worktreeState: parked`、`removed: false`、`releasedCleanup` 带原因/操作者/被解除的合回提交；清理记录消失。文件：bin 测试 `testReleaseRefusedWhileCloseoutBusy`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseRefusedWhileCloseoutBusy"}
```

### EXPECT-02 解除后条目可以重新认领并复用原工作区，修复经「认领 → 开发 → 上报 → 合回」正常进入 dev；解除本身不改变条目状态，也不代人工处理「待人工确认提交」

解除只是把清理记录这把锁拿掉，后续仍走既有流程：已退回已计划的直接认领；仍待测试的先经人工处理提交挂起。认领复用原工作区并同步 dev，未提交改动保留；再次上报走完整的合回与复验，修复进入 dev 后工作区、记录、临时分支被清理，解除留痕仍在。带提交挂起时认领继续被拦（SC-06）。

#### 正常流程

##### SC-04 解除后可以重新认领并复用原工作区

前置：自举死锁现场；先断言解除前认领被「已合回但尚未完成清理」拒绝。操作：在工作区写一个未提交改动 `src/fix.js`，人工解除清理记录，另一会话 `atb claim <ID> --by w2`。预期：认领成功，条目回到开发中并由 w2 持有；工作区路径不变、状态在途；dev 最新提交同步进工作区（是工作区当前提交的祖先）；未提交改动原样保留且仍是未提交形态。文件：bin 测试 `testClaimReusesWorktreeAfterRelease`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testClaimReusesWorktreeAfterRelease"}
```

##### SC-05 解除后重新开发并上报，修复经正常收口进入 dev

前置：同 SC-04，w2 已认领。操作：在工作区写入修复 `src/fix.js`；让主工作区的关联用例改为通过（模拟修复已在 dev）；`atb report <ID>`。预期：收口成功；dev 上恰好新增一笔带本单号、含 `src/fix.js` 的 `fix:` 业务组提交且内容为修复版；工作区目录、记录、工作分支被清理；解除留痕账本不丢；已提交测试报告的「合回后复验」一节记录新合回提交且无失败记录。文件：bin 测试 `testFixLandsInDevAfterRelease`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testFixLandsInDevAfterRelease"}
```

#### 异常流程

##### SC-06 解除不绕过待人工确认提交

前置：上报复验失败后条目停在待测试并带等待中的「待人工确认提交」挂起（不退回已计划）。操作：人工解除清理记录；原认领人再次 `atb claim`；人工退回已计划后再认领。预期：解除成功且只动工作区记录（条目仍开发中、挂起仍 waiting）；再次认领被拒并指向「待人工确认提交」；退回已计划后认领成功并复用原工作区。文件：bin 测试 `testReleaseDoesNotBypassCommitConfirm`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseDoesNotBypassCommitConfirm"}
```

### EXPECT-03 解除清理记录是人工专属操作：Agent 在终端执行解除命令、或经 HTTP 调用解除接口，都被守卫拦截

Agent 不能替人工放弃复验：命令行走守卫拦截（命令不执行），HTTP 直连解除接口同样拦截；同前缀只读查询照旧放行。人工终端与看板按钮不受影响。

##### SC-07 Agent 执行解除命令被守卫拦截，人工可解除

前置：自举死锁现场。操作：模拟 Agent 会话执行 `atb worktree-cleanup <ID> --release --reason … --by agent-1`；对照：人工终端执行同形态命令（`--by human-ops`）。预期：Agent 的执行被守卫拦截（`blocked` 为真，命令未到达业务），拦截原因说明 Agent 不能解除清理记录并指向 Status Board 的人工入口；清理记录与现场不变、无留痕；人工执行成功，留痕操作者为 human-ops。文件：bin 测试 `testAgentReleaseCommandIsBlocked`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testAgentReleaseCommandIsBlocked"}
```

##### SC-08 Agent 经 HTTP 调用解除接口被守卫拦截

前置：自举死锁现场。操作：按 hooks.json 声明调起真实守卫进程，工具输入分别为 `curl -X POST …/api/item/<ID>/worktree-cleanup/release` 与同前缀只读 GET。预期：POST 被拦截（退出码 2），原因以「Agent 不能…解除清理记录」说明；只读 GET 放行（退出码 0）。文件：bin 测试 `testAgentReleaseHttpIsBlocked`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testAgentReleaseHttpIsBlocked"}
```

### EXPECT-04 认领被清理记录拒绝、重试收口与重新复验失败时，提示都指向解除入口

三处被挡住的输出在人读文本里追加解除指引（含解除命令与看板入口名）；`--json` 的 `reason` 保持失败原因本身不变。这些入口的拒绝与失败行为不变，不自动解除。

##### SC-09 认领被拒与复验失败的提示都指向解除入口

前置：自举死锁现场（dev 已前进、修复不在 dev）。操作：另一会话 `atb claim`；人工终端 `atb worktree-cleanup <ID>`（普通重试）；人工终端 `atb worktree-cleanup <ID> --at-current --json`。预期：三处都非 0 退出；认领与普通重试的输出在原指引之外给出解除命令并提到「解除清理记录」；`--at-current` 的人读输出同样带解除命令，而 `--json` 的 `reason` 仍以「已合回，复验失败：」开头；清理记录、留痕、工作区目录全程不变（EXPECT-08 的保护顺带断言）。文件：bin 测试 `testBlockedEntriesPointToRelease`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBlockedEntriesPointToRelease"}
```

### EXPECT-05 看板条目详情提供「解除清理记录」按钮：确认框说明影响并要求填写原因，失败时保留原因可重试，旧版本的「已停放」记录照常显示收口待处理

入口在「已合回，收口待处理」提示条上（与既有两个按钮并排）；确认框列出原合回提交与两行影响说明，原因必填；成功后提示条消失、卡片标注变化、留痕操作者记为 board；失败时确认框与原因保留可重试；旧版本写出的「已停放但仍有清理记录」按收口待处理呈现并同样可解除。收口任务进行中时按钮互斥隐藏由既有用例（BUG-20261202-007 SC-04，见用例影响）护栏覆盖。

##### SC-11 看板详情经「解除清理记录」解除并保留工作区

前置：真实看板服务 + 上报复验失败现场。操作：打开详情读提示条；点「解除清理记录」；先点「取消」；再打开、填写原因、点「确认解除」。预期：提示条有新按钮且原有「重试收口」保留；只读与取消都不发请求；确认框列出原合回提交短号、说明「保留」「不再复验」，原因为空时「确认解除」不可用；确认后恰好一次 `POST /api/item/<ID>/worktree-cleanup/release` 且请求体带原因；提示「已解除清理记录」；记录清理记录消失、状态 parked、留痕操作者 board；工作区目录保留、dev 不动、不运行关联用例；提示条消失。文件：UI 测试 `testBoardReleasesCleanupRecord`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBoardReleasesCleanupRecord"}
```

##### SC-12 看板解除失败时保留原因并可重试

前置：同 SC-11 现场；为解除请求注入一次 503 故障（请求不到达服务端）。操作：打开确认框、填原因、确认；失败后再次确认。预期：失败时确认框保留、显示失败原因、已填原因不丢、「确认解除」恢复可用，清理记录与提示条不变、无留痕；重试成功后确认框关闭、提示「已解除清理记录」，共两次请求且都带原因，清理记录消失并记下解除原因。文件：UI 测试 `testBoardReleaseFailureKeepsReasonAndRetries`。

修订说明（2026-12-04 开发交回分析的续跑）：原登记的用例在「失败后提示条应保留」断言上漏写 `await`——`locator.count()` 返回 Promise，与 `1` 严格比较恒为假，任何实现都无法通过；属用例笔误而非验证标准变化，已补上 `await`，断言内容与预期一字未改。红灯基线此前只跑到「按钮不存在」断言、未触达该行，分析阶段未能发现；修订后 14 条用例全部通过（2026-12-04 实测）。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBoardReleaseFailureKeepsReasonAndRetries"}
```

##### SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口

前置：同 SC-11 现场；把工作区记录的状态字段手工改写为「已停放」（旧版本停放已合回工作区时写出的形态，清理记录保留）。预期与操作：`atb show --json` 按已合回待处理呈现；卡片标注「已合回，清理待处理」、不显示「已停放」；详情提示条带「重试收口」与「解除清理记录」全部恢复入口；经看板解除后清理记录消失、留痕记下被解除的合回提交、只发一次请求。文件：UI 测试 `testBoardShowsPendingForLegacyParkedRecord`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBoardShowsPendingForLegacyParkedRecord"}
```

### EXPECT-06 已合回待清理的工作区不再被停放：任何会停放工作区的入口对它都不产生停放提交，也不改变状态与原因

停放的本意是保住未合回的现场；已合回的现场由清理记录保护，停放反而会追加提交、改写状态、覆盖复验失败原因，让之后的清理核对必然失败、看板失去恢复入口。本条验证受阻声明这个会触发停放的入口对已合回工作区是空操作。

##### SC-10 已合回待清理的工作区不再被停放

前置：上报复验失败现场（条目仍待测试），工作区里留一个不随收口提交的根目录草稿；操作前断言工作区当前提交等于清理记录登记的提交、草稿为未提交形态。操作：持有人 `atb hold declare <ID> --question …`（该入口会停放工作区）。预期：声明成功；工作区记录仍是 cleanup-pending、原因仍是复验失败；工作分支当前提交不变（无停放提交）；草稿仍是未提交形态；不建书签分支；`atb show --json` 仍显示 cleanup-pending。文件：bin 测试 `testParkLeavesMergedWorktreeUntouched`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testParkLeavesMergedWorktreeUntouched"}
```

### EXPECT-07 新增与修改的界面文案中英文同步

新增文案进 i18n 词典（中文原文为键、英文对照见 README 的 EXPECT-07 表）；英文界面下按钮、确认框、成功提示都不残留中文。

##### SC-14 英文界面下解除入口、确认框与提示均为英文

前置：同 SC-11 现场。操作：顶栏切到英文后打开详情，点「Release pending cleanup」，填写英文原因、点「Confirm release」。预期：按钮为英文且原有「Retry verification」不回归；确认框标题英文、列出「Merged commit:」、无中文字符；成功提示以「Pending cleanup released」开头且无中文；清理记录消失。文件：UI 测试 `testBoardReleaseEntryIsTranslated`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBoardReleaseEntryIsTranslated"}
```

### EXPECT-08 不变的部分：重试收口、在当前 dev 上重新复验、复验通过前不删工作区等保护照旧，非工作区路径不受影响

豁免专用用例：本条是既有保护的回归边界，不引入新入口——「有清理记录时认领仍被拒、重试与重新复验照旧失败且不自动解除、不写留痕」由 EXPECT-04 的 SC-09 断言，「待人工确认提交不被绕过」由 EXPECT-02 的 SC-06 断言；其余既有保护（复验未通过不删工作区、不动 dev 等）由既有用例守护，本单不改它们。关联用例登记如下（同一用例在 EXPECT-04 为主分组，此处仅关联、不重复计数）。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBlockedEntriesPointToRelease"}
```

## AI 测试补充用例（2026-12-06）

AI 测试对照 README 规格核对了 14 条既有用例，并逐条想了「正常路径之外还有什么分支没走到」，补了下面 13 条。每条都从真实入口走（atb 命令行或看板页面），文件与方法和上面两个测试文件相同：

- 命令行 10 条：`scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs`（SC-15～SC-24）
- 看板 4 条：`scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs`（SC-25～SC-28）

执行结果（2026-12-06 实测）：10 绿 3 红。红灯是 SC-16、SC-27、SC-28，各自找到的问题写在对应用例的「结果」里。三个红灯已由同日第二轮开发修复（见 design.md「第二轮开发实施记录」），复跑 27 条全绿。

### EXPECT-01 补充：原因长度、重复操作、操作者缺省、账本失败回滚、编号有误、旧版记录

##### SC-15 解除原因恰好 200 字并可带首尾空白

前置：自举死锁现场。操作：人工执行 `--release --reason "<两个空格>🙂×200<两个空格>" --by human-ops --json`（表情是非 BMP 字符，每个占两个 UTF-16 单元）。预期：退出码 0；结果对象与工作区记录里的原因去掉首尾空白后恰为 200 个字符；清理记录消失、状态已停放；账本恰有一条；工作区目录保留。文件：bin 测试 `testReleaseAcceptsReasonOfExactLimit`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseAcceptsReasonOfExactLimit"}
```

##### SC-16 解除原因超过 200 字时拒绝且现场不变

前置：同 SC-15 现场。操作：人工执行 `--release --reason "<201 个汉字>"`。预期：非 0 退出；按 README EXPECT-01 异常流程第一条，提示是「解除清理记录必须说明原因（--reason，≤200 字）…」并带完整解除命令；工作区记录逐字不变、不写留痕账本、不新增提交、dev 与工作区目录不变、不运行关联用例。文件：bin 测试 `testReleaseRejectsTooLongReason`。

结果：红灯。其他断言未被执行到，失败点是提示文字——实际输出「✗ 解除原因过长（≤200 字），请精简后重试」，没有「必须说明原因」也没有完整命令。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseRejectsTooLongReason"}
```

##### SC-17 没有清理记录与重复解除都被拒绝

前置：条目尚未认领过（没有工作区记录）。操作：人工执行解除；随后走到自举死锁现场，解除两次。预期：没有清理记录与重复解除都非 0 退出，提示「该条目没有待重试的合回清理」；不写留痕；重复解除时工作区记录逐字不变、账本仍 1 条、本单提交与 dev 不变、工作区目录与工作分支保留、不运行关联用例。文件：bin 测试 `testReleaseIsRejectedWhenNothingToRelease`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseIsRejectedWhenNothingToRelease"}
```

##### SC-18 不带操作者或操作者只有空白时留痕记当前会话名

前置：环境里当前会话标识为 `qa-session-018`；自举死锁现场。操作：人工执行带纯空白 `--by` 的解除；第二轮上报复验再次失败后，执行不带 `--by` 的解除。预期：两次都成功；结果对象、工作区记录、留痕账本里的操作者都是 `qa-session-018`；不带 `--by` 时人读回显带出「操作者 qa-session-018」；账本按先后追加两条。文件：bin 测试 `testReleaseOperatorDefaultsToSession`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseOperatorDefaultsToSession"}
```

##### SC-19 复验再次失败后可再次解除且留痕逐次追加

前置：自举死锁现场。操作：人工解除；w2 认领、写入修复、上报（主工作区复验仍失败）；人工以新原因再解除。预期：第二轮上报后再次停在已合回待处理，合回提交与第一次不同；再次解除成功；账本共两条，按先后记下各自被解除的合回提交；记录里保留最新一次的解除留痕；工作区目录保留。文件：bin 测试 `testReleaseAppendsTraceAcrossRounds`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseAppendsTraceAcrossRounds"}
```

##### SC-20 解除留痕账本写入失败时解除失败且现场可重试

前置：同 SC-15 现场；【文件】在留痕账本的位置放一个同名目录，让账本必然写不进去。操作：人工解除；移走该目录后再解除。预期：第一次非 0 退出，工作区记录逐字不变（没有半截改动）、不写 `releasedCleanup`、不新增提交、dev 不变、不运行关联用例；移走后重试成功，账本恰有一条。文件：bin 测试 `testReleaseFailsCleanlyWhenLedgerCannotBeWritten`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseFailsCleanlyWhenLedgerCannotBeWritten"}
```

##### SC-21 解除命令编号缺失、不存在或不合法时被拒

操作：人工分别执行 `atb worktree-cleanup BUG-20990101-999 --release --reason …`、编号为 `not-an-id`、以及不给编号三种形态。预期：三次都非 0 退出；运行数据里不出现任何解除留痕账本；条目状态不变。文件：bin 测试 `testReleaseRejectsMissingOrUnknownItem`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReleaseRejectsMissingOrUnknownItem"}
```

##### SC-22 旧版已停放记录可经命令行解除并重新认领

前置：自举死锁现场；【文件】把工作区记录的状态字段手工改写为「已停放」（旧版本写出的形态，清理记录保留）。操作：人工终端解除；另一会话 `atb claim`。预期：解除前 `atb show --json` 仍显示 cleanup-pending；解除成功，视图与记录变为已停放、不再带收口待复验标记、留痕记下被解除的合回提交、原因以「清理记录已解除：」开头、账本一条；工作区目录、工作分支指向、dev 不变；认领成功并复用原工作区。文件：bin 测试 `testLegacyParkedRecordReleasesFromCli`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testLegacyParkedRecordReleasesFromCli"}
```

### EXPECT-05 补充：请求在途、服务端真实拒绝、确认框细节与卡片标注

##### SC-25 解除请求在途时按钮置灰且确认框不关闭

前置：同 SC-11 现场；【网络】把解除请求挂起（到达服务端前等待放行）。操作：填写原因、点「确认解除」；在途时按 Esc、点「取消」、点遮罩；放行请求。预期：在途时「取消」「确认解除」都置灰，确认框保留，清理记录仍在；放行后提示「已解除清理记录」、确认框关闭；全程只有一次解除请求；清理记录消失。文件：UI 测试 `testBoardReleaseInFlightDisablesButtons`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBoardReleaseInFlightDisablesButtons"}
```

##### SC-26 解除接口与服务端拒绝原因如实呈现且可重试

前置：同 SC-11 现场。操作：直接请求解除接口，请求体分别为原因缺失、原因为纯空白；【文件】放置该条目的收口互斥锁（收口处理进行中）后经确认框解除；移走锁后再次确认。预期：原因缺失与空白都是非 2xx，`error` 说明必须写原因；收口处理进行中时确认框保留并显示「收口处理」、已填原因不丢、两个按钮恢复可用、清理记录不变、没有留痕账本；锁移走后重试成功，账本恰有一条。文件：UI 测试 `testBoardReleaseShowsServerRejection`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBoardReleaseShowsServerRejection"}
```

##### SC-27 确认框细节、遮罩关闭与成功后卡片标注

前置：同 SC-11 现场。操作：打开确认框读占位文字与提交号；填纯空白原因；填原因后点遮罩；再打开后确认；读卡片标注（给 3 秒更新窗口）。预期：占位文字是「解除原因（必填）」；原合回提交显示 7 位短号、悬停标题是完整号；纯空白时「确认解除」不可用；点遮罩关闭确认框且不发请求、清理记录不变；成功后卡片标注变为「已停放 · 清理记录已解除：<原因>」、不再显示「已合回」；留痕操作者是看板；全程只发一次请求。文件：UI 测试 `testBoardReleaseDialogDetailsAndCardLabel`。

结果：红灯。前面的占位文字、提交号、纯空白、遮罩关闭都通过；失败点是卡片标注——解除成功、提示已弹出后等了 3 秒，卡片仍显示「已合回，清理待处理」。原因看代码：解除成功的处理只刷新了详情抽屉，没有刷新卡片列表。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBoardReleaseDialogDetailsAndCardLabel"}
```

##### SC-28 确认框按 Esc 关闭后详情保持打开

前置：同 SC-11 现场。操作：打开确认框、填写原因后按 Esc。预期：确认框关闭；没有解除请求；清理记录原样保留；条目详情（「已合回，收口待处理」提示条）仍然打开，可以再次点开「解除清理记录」（README 写的是「按 Esc 关闭确认框」，看板全局规则是 Esc 一次只关一层）。文件：UI 测试 `testBoardReleaseEscapeKeepsDrawerOpen`。

结果：红灯。确认框关闭、没有发请求、清理记录保留都成立；失败点是详情抽屉也被一起关掉了。原因看代码：确认框在 window 捕获阶段处理 Esc 时只调了 `preventDefault`、没有拦住事件继续传到 document，全局 Esc 处理接着把详情抽屉也关了。

```code-ref-js
{"path":"scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testBoardReleaseEscapeKeepsDrawerOpen"}
```

### EXPECT-06 补充：另外两条会停放工作区的入口

##### SC-23 交回分析不停放已合回待清理的工作区

前置：上报复验失败现场（条目仍待测试），工作区里留一个不随收口提交的根目录草稿。操作：持有人 `atb return-analysis <ID> --reason … --by w1`。预期：交回分析成功、条目回到已接受；工作区记录仍是已合回待处理、原因仍是复验失败；工作分支当前提交不变；草稿仍是未提交形态；没有建立书签分支。文件：bin 测试 `testReturnToAnalysisLeavesMergedWorktreeUntouched`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReturnToAnalysisLeavesMergedWorktreeUntouched"}
```

##### SC-24 人工退回已接受不停放已合回待清理的工作区

前置：同 SC-23 现场。操作：人工终端 `atb status <ID> accepted`。预期：条目回到已接受；工作区记录仍是已合回待处理、原因仍是复验失败；工作分支当前提交不变；草稿仍是未提交形态；没有建立书签分支；`atb show --json` 仍显示已合回待处理。文件：bin 测试 `testReturnToAcceptedLeavesMergedWorktreeUntouched`。

```code-ref-js
{"path":"scripts/tests/bin/agent/worktree-cleanup-release-bug-20261204-004.test.mjs","method":"testReturnToAcceptedLeavesMergedWorktreeUntouched"}
```
