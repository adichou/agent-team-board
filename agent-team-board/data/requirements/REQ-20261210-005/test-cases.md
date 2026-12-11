# 测试用例 — REQ-20261210-005 看板发布到 npm 支持完成两步验证：网页验证（安全密钥）与验证器验证码

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。每节开头引用 README 的完整规格原文，随后给出该规格在测试里的落点与界面接缝。

## 用例统计

本条目登记 **12 例新行为用例**（首轮 9 例分析阶段红灯、实现后已转绿；共存轮 run-20261211-093001-2d1f 新增 SC-1-02/03/04 三例 SC-1 边界红灯用例），全部集中在 1 个新测试文件；既有 9 例无需修改（共存轮核查说明见下）。全部用例均为真实行为用例——经真实浏览器页面驱动完整生产前后端（`atb serve` 启动 + Playwright 页面导航），npm 仓库行为只控制「npm 命令」与「script 命令」两个环境边界，无 `assert.ok(false)` 占位、无源码字符串检查、无自研业务函数替身。

| 规格维度 | 用例 | 文件与方法 |
| --- | --- | --- |
| SC-1 EOTP 识别与验证面板（结构化标志口径） | 4 例（SC-1-01 正常；SC-1-02/03/04 异常边界） | `scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` 的 `testEotpFailureShowsTwoFactorPanel`、`testNonCanonicalEotpCodeStaysPlainFailure`、`test401PrefixedSentenceStaysPlainFailure`、`testAuthenticatorTextWithOtherCodeStaysPlainFailure` |
| SC-2 验证器验证码路径 | 1 例（SC-2-01） | 同文件 `testAuthenticatorCodeRetryUploadsWithOtp` |
| SC-3 网页验证路径 | 1 例（SC-3-01） | 同文件 `testWebAuthPresentsUrlAndCompletesUpload` |
| SC-4 隐私边界（网址不落盘、结束不返回） | 1 例（SC-4-01） | 同文件 `testAuthUrlNeverPersistedAndClearedAfterRun` |
| SC-5 验证码非法与错误输入 | 2 例（SC-5-01、SC-5-02） | 同文件 `testEmptyOtpSubmitRejectedWithoutNpm`、`testWrongOtpShowsNpmErrorAndCanBeRetried` |
| SC-6 网页验证无网址退出（经典 OTP 账号） | 1 例（SC-6-01） | 同文件 `testWebAuthWithoutUrlFallsBackToCodeGuidance` |
| SC-7 网页验证等待期间取消 | 1 例（SC-7-01） | 同文件 `testCancelWebAuthTerminatesNpmAndCancelsRun` |
| SC-8 网页验证等待超时 | 1 例（SC-8-01） | 同文件 `testWebAuthWaitTimeoutFailsRunWithRetryHint` |

护栏口径（README 中为无编号护栏条目、不登记用例）：无两步验证账号的发布行为零变化——「确认后恰好一次上传、成功落盘」由既有用例 SC-NPM-01（`publish-npm-req-20261127-003.test.mjs` 的 `testConfirmNpm`）覆盖；「成功路径无验证面板与 otpRequired 标记」由 SC-1-01 的反向事实覆盖（标记只在 EOTP 失败时写入，成功路径断言无标记）。护栏用例不登记、不写进条目用例。

分区与入口：`ui/build` 分区——全部用例经 `i_openBuild`（helper 链：`scripts/tests/lib/lite-build-util.mjs` → `scripts/tests/lib/lite-board.mjs` → `atb serve` 启动 + 共享浏览器导航 `http://127.0.0.1:{port}/?project=…`）满足 ui 入口。环境边界：npm 仓库行为用 `mgr.command('npm').t_onRun` 命令钩子模拟（`t.after` 复位；EOTP 错误输出按本机实测的真实 npm 输出形态，见条目 README 实测结论 1）；网页验证的「终端内 npm 发布」用 `mgr.t_defineUserCommand('script', …)` 注册用户级命令模拟（流式输出验证网址 + `ctx.onSignal` 观察终止信号 + 闸门控制完成时机；模拟的是 OS 命令执行边界，输出形态按条目 README 实测结论 3/4）；Git 推送用 `scripts/tests/lib/publish-remote.mjs` 极简远端。SC-4-01/08 另经 `fixture.environment.http.request` 直调状态与配置接口（与 `build-service-contract` 同口径：刷新后半空中无法表达的读取动作）。

超时与取消的时序控制：SC-7-01/08 不用裸睡眠——取消与超时都通过闸门挂起 npm 命令，断言用 `expect.poll` 等可观察完成信号（终止信号被记录、运行状态落盘为终态）；SC-8-01 的等待上限经发布配置注入 `npmWebAuthTimeoutMs: 200`（真实 200ms，属业务时限而非猜测时序）。

本轮执行命令（红灯验证）：

```
cd <工作区> && node --test scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs
cd <工作区> && npx eslint scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs --max-warnings 0
```

红灯现状（2026-12-11 实测，9/9 红、退出码 1、失败类型均为 ERR_ASSERTION 断言红灯）：所有用例统一失败在 `f_openEotpPanel` 内「EOTP 后发布页签应呈现两步验证面板」（面板元素数 0 ≠ 1）——现有实现 EOTP 失败只显示「npm 上传未完成」失败文案与「重试」按钮，没有任何验证面板、验证入口与 `otpRequired` 标记（SC-3-01 至 08 的网页验证入口是面板内元素，面板缺失即同样红灯）。测试与页面操作本身运行正常（首次上传、失败结果呈现、命令账本、落盘读取全部工作），红灯只来自本单行为未实现。

### 既有用例核查结论（无修改）

核查范围：`scripts/tests/ui/build/` 下发布相关测试（`publish-npm-req-20261127-003`、`build-publish`、`publish-version-req-20261201-004`、`publish-push-req-20261201-010`、`release-scope-autodone-req-20261210-003`）。结论：全部保留、不修改——本单不改「无两步验证账号发布成功」「仓库明确拒绝 / 结果不明区分」「前四步顺序与含义」「未配置 registry 只打本地包」这些既有行为（README「不可改变的行为」），SC-NPM-01/03/04/05/07/08 等用例验证的正是这些不变量；本单新增行为（验证面板、--otp 重试、网页验证）在现有用例中无对应断言，不会使其翻转。BUG-20261210-004（失败原因截断）是独立条目，本单验证面板自行提取 EOTP 文案，不依赖也不修改其用例。

### 交回分析轮修订记录（2026-12-11，run-20261211-090652-cda4）

开发轮（run-20261211-916）实现完成后 9 例中 4 例因**用例自身缺陷**无法转绿，按 REQ-20261125-005 交回分析（证据：主仓 `runtime/dispatch/runs/run-20261211-916/return-analysis-findings.md`）。本轮只修测试代码的取证方式，不动任何断言意图与规格：

| 用例编号与名称 | 实际文件/方法 | 对应规格 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-2-01 验证码重试只重跑 npm 步并成功落盘 | `npm-otp-req-20261210-005.test.mjs` 的 `testAuthenticatorCodeRetryUploadsWithOtp` | SC-2 | 「打包账本恰 1 次」断言读取命令账本的方式 | 修正 helper `f_calls`：命令账本（`liteChildProcess.t_calls()`）记录的参数字段是 `args` 不是 `argv`（litenvi-node `lite-child_process.mjs` 的 `calls.push({ command, args })`），读 `call.argv` 恒为 undefined、必抛 TypeError；按账本实际字段改读 `call.args[0]`。断言值（恰 1 次）不变 | 见下 |
| SC-6-01 网页验证无网址退出后提示改用验证码 | 同文件 `testWebAuthWithoutUrlFallsBackToCodeGuidance` | SC-6 | 第二段「改走验证码后运行成功」依赖的 npm 桩回包 | npm 桩原对所有 publish 调用恒回 EOTP，与用例自身文档「npm publish 带 --otp 回成功」及成功断言矛盾——恒回 EOTP 下无论实现如何都不可能成功；改为按调用参数区分（SC-5-02 同款）：`--otp=123456` 回成功、否则回 EOTP。桩语义与断言意图对齐，断言本身不变 | 见下 |
| SC-7-01 等待期间取消终止 npm 并取消运行 | 同文件 `testCancelWebAuthTerminatesNpmAndCancelsRun` | SC-7 | 「npm 进程收到 SIGTERM」的观测点 | 夹具 `f_installScriptNpm` 返回对象把闭包变量 `terminated` 按值快照（注册时恒为 null），信号回调里的赋值不会回写到 `web.terminated`，SIGTERM 断言永不可过；返回对象改为 getter 暴露闭包当前值。观测方式修正，断言（收到 SIGTERM）不变 | 见下 |
| SC-8-01 等待超时结束并提示可重试 | 同文件 `testWebAuthWaitTimeoutFailsRunWithRetryHint` | SC-8 | 同一 `terminated` 观测点 | 同 SC-7-01（同一夹具、同一缺陷）；修订后 SIGTERM 观测断言可正常执行 | 见下 |

修订后实测（2026-12-11）：`node --test scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` → 8/9 通过、退出码 1；`npx eslint <该文件> --max-warnings 0` → 退出码 0（0 错误 0 警告）。

**SC-8-01 剩余红灯是新发现的实现缺陷（非用例缺陷）**：SIGTERM 观测断言已可通过（夹具修订生效），但运行落盘为 `canceled` 而非规格 SC-8 要求的「failed 且原因含超时」。原因在 `scripts/lib/build-publish.mjs` 的 `i_startNpmWebAuth`：超时路径 `child.kill('SIGTERM')` 后子进程 close 事件带 `signal='SIGTERM'`，代码先进入 `if(signal)` 取消分支（置 canceled 并 return），其后的 `if(st.timedOut)` 超时分支不可达——超时被误判为取消。用例断言完全符合规格 SC-8（「运行置为失败并提示『验证等待超时，可重试或改用验证码』」），不修订；该红灯留作开发修复输入。开发轮证据中「SC-8-01 运行记录按预期落盘为 failed+超时」的推断不成立——开发轮该断言从未被执行到（此前 SIGTERM 观测点已超时失败）。

### 共存轮修订记录（2026-12-11，run-20261211-093001-2d1f）

复工轮（run-20261211-924）交回的「与 BUG-20261210-004/005 已确认用例存在 EOTP 触发口径冲突、无法调和」结论被本轮推翻。本轮核实（npm 10.9.0 源码 `lib/utils/error-message.js` 的 `case 'EOTP'` + 本机模拟仓库黑盒实验）：**真实 npm 对一切 EOTP 失败输出规范化错误文案**——`npm error code EOTP` 错误码行 + 规范句 `npm error This operation requires a one-time password from your authenticator.`（无验证码与错误验证码两种场景实测逐字一致，原始 401 文本被渲染器替换、不出现在 stderr）。因此把 SC-1 的面板触发条件收窄为「两个结构化标志同时出现」，只含「EOTP 字样 / one-time password 文案」的输出（bug-004/005 桩的三种形态都属此类、不可能出自真实 npm）按既有明确失败路径呈现——**BUG-20261210-004/005 的 7 例已确认用例零修改即可共存**（它们断言的正是收窄后的普通失败呈现）。依据详情与待开发修改点见 design.md「共存轮修订记录」。

**既有用例核查（无修改）**：本条目既有 9 例的 npm 桩全部为真实规范化形态（`f_EOTP_STDERR` 同时含错误码行与规范句），收窄后仍命中面板触发、断言不变；其代码引用块与领取时记录逐字一致，本轮不重跑红灯口径。对方条目用例（`publish-npm-reason-bug-20261210-004.test.mjs`、`publish-reconcile-bug-20261210-005.test.mjs`）只读未改。

本轮新增 3 例（SC-1 收窄的反向边界，收窄实现前红灯；npm 桩形态标注对应关系，便于开发收窄后与对方条目用例一并回归）：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-1-02 非规范 EOTP 形态不弹面板走既有失败横幅 | `npm-otp-req-20261210-005.test.mjs` 的 `testNonCanonicalEotpCodeStaysPlainFailure` | SC-1（收窄：触发改为结构化标志） | 输入：`code EOTP` 行 + `401 Unauthorized - OTP required`（bug-005 桩形态，无规范句）；预期：无面板、失败横幅含报错与重试入口、stderr 留痕、无 `otpRequired` | 新增——收窄后该形态必须落回既有明确失败路径；当前宽匹配误弹面板（红灯即开发收窄依据） | 见下 |
| SC-1-03 四〇一前缀规范句形态不弹面板并保留 stderr | 同文件 `test401PrefixedSentenceStaysPlainFailure` | SC-1（同上） | 输入：清单开头 + `code EOTP` + `401 ` 前缀规范句 + 日志行（bug-004 SC-01/04 桩形态）；预期：无面板、失败提示含 EOTP 与 one-time password 不含清单、运行记录保留清单片段与完整报错行 | 新增——同上；该形态的行结构非 npm 渲染器输出，收窄后 stderr 留痕正是 bug-004 期望 | 见下 |
| SC-1-04 其他错误码含 one-time password 文案不弹面板 | 同文件 `testAuthenticatorTextWithOtherCodeStaysPlainFailure` | SC-1（同上） | 输入：`code EAUTH` + 含 one-time password 的 401 说明（bug-004 SC-02 桩形态）；预期：无面板、失败提示含 EAUTH、重试保留、无 `otpRequired` | 新增——「one-time password」文案命中不算两步验证，错误码非 EOTP 即普通失败 | 见下 |

本轮执行命令与实测（2026-12-11）：

```
cd /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-005 && node --test scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs
# → 12 例：9 过 / 3 红（SC-1-02/03/04），失败类型均 ERR_ASSERTION（面板误现 1 !== 0）——红灯即收窄前的实现缺口
cd /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-005 && npx eslint scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs --max-warnings 0
# → 退出码 0（0 错误 0 警告）
```

## 具体用例

### SC-1 EOTP 识别与验证面板（结构化标志口径）

EOTP 识别与验证面板：npm 步骤按现状先无验证码执行一次；错误输出**同时含两个结构化标志**——`npm error code EOTP` 错误码行与 npm 规范句 `npm error This operation requires a one-time password from your authenticator.`（去除 ANSI 转义后按行匹配、不分先后，见背景实测结论 7）——时，npm 步骤在运行记录中标记「需要两步验证」（运行记录 npm 步骤带 `otpRequired: true`，重开页面仍在），发布页签结果区呈现两步验证面板：说明文案 + 两个入口（网页验证按钮、验证码输入与提交）。已成功的步骤与「版本计划已发布」状态保持不变；运行仍为失败终态，既有重试资格不变。面板错误区如实显示 npm 的 EOTP 提示文案（自行从错误输出提取，不依赖 BUG-20261210-004 的修复进度）。**不满足该结构化标志的错误输出一律不弹面板**——即使含「EOTP」字样或「one-time password」文案（该形态不可能出自真实 npm，见实测结论 7），仍按既有「仓库明确失败」路径呈现：失败横幅显示错误摘要、运行记录保留原始 stderr、重试入口不变（与 BUG-20261210-004 / BUG-20261210-005 的已确认用例在同一输入上共存，对方用例零修改）。

测试落点与界面接缝：面板容器 `[data-rel-otp-panel]`、网页验证按钮 `[data-rel-otp-web]`、验证码输入 `[data-rel-otp-code]`、提交 `[data-rel-otp-submit]`、错误区 `[data-rel-otp-error]`；SC-1-01 的 EOTP 输出形态取自本机实测（README 实测结论 1/7 的规范形态），错误区断言「one-time password from your authenticator」原句——该句不在既有「末两行」截断结果内，可区分面板自行提取与沿用截断文案。SC-1-02/03/04 验证收窄后的反向边界：三种「非真实 npm 形态」的桩（对应 BUG-20261210-004/005 已确认桩形态，见共存轮修订记录）必须走既有失败横幅——无面板、重试入口保留、运行记录留原始 stderr、npm 步骤无 `otpRequired` 标记。

#### 正常流程

##### SC-1-01 EOTP 后呈现两步验证面板并保持已发布

场景：发布到 npm 被 EOTP 拒绝后，发布页签呈现两步验证面板且前四步成果不受影响。输入：release-demo@1.2.3 已配置模拟仓库，确认发布，npm publish 首次调用返回真实 EOTP 错误输出。预期：面板含两个入口；npm 步骤 otpRequired=true 且保持失败样式、released 步保持完成、版本已落盘已发布、推送恰好各一次；错误区含 npm 原句。实现前红灯：EOTP 失败只有「npm 上传未完成」文案与「重试」，无面板、无 otpRequired 标记。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testEotpFailureShowsTwoFactorPanel"
}
```

#### 异常流程

##### SC-1-02 非规范 EOTP 形态不弹面板走既有失败横幅

场景：错误输出只有 `npm error code EOTP` 行、没有 npm 规范句（`401 Unauthorized - OTP required` 形态，bug-005 已确认桩形态，不可能出自真实 npm）——不满足 SC-1 结构化标志，不弹验证面板，走既有明确失败路径。输入：确认发布，npm publish 回该形态失败。预期：无面板；失败横幅含「npm 发布失败」与报错行、重试入口保留；运行失败终态、npm 步骤不带 `otpRequired`、运行记录保留原始 stderr；无验证码尝试恰好一次。收窄实现前红灯：宽匹配误弹面板（1 !== 0）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testNonCanonicalEotpCodeStaysPlainFailure"
}
```

##### SC-1-03 四〇一前缀规范句形态不弹面板并保留 stderr

场景：错误输出含规范句原文但该行带「401 」前缀且开头是文件清单（bug-004 SC-01/04 已确认桩形态；真实 npm 的 EOTP 渲染不会有这种行结构）——不弹面板，走既有明确失败路径。输入：确认发布，npm publish 回「清单 + code EOTP + 401 前缀规范句 + 日志行」失败。预期：无面板；失败提示含末尾报错（EOTP 与 one-time password）、不含开头清单；运行记录保留清单片段与末尾完整报错行；npm 步骤无 `otpRequired`；版本保持已发布。收窄实现前红灯：面板误现且 EOTP 分支不留 stderr。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "test401PrefixedSentenceStaysPlainFailure"
}
```

##### SC-1-04 其他错误码含 one-time password 文案不弹面板

场景：错误文案含「one-time password」但错误码是 EAUTH（bug-004 SC-02 已确认桩形态）——不是两步验证错误，不弹面板，走既有明确失败路径。输入：确认发布，npm publish 回「code EAUTH + 含 one-time password 的 401 说明」失败。预期：无面板；失败横幅含 EAUTH 报错、重试入口保留；运行失败终态、npm 步骤无 `otpRequired`、运行记录保留原始 stderr；无验证码尝试恰好一次。收窄实现前红灯：宽匹配按文案误弹面板。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testAuthenticatorTextWithOtherCodeStaysPlainFailure"
}
```

### SC-2 验证器验证码路径

验证器验证码路径：用户在面板输入验证码并提交（本地仅要求非空），看板以 `npm publish <同一产物> --registry <同一仓库> --otp=<验证码>` 只重跑 npm 步（专用接口，不重新预检、不重新二次确认——本运行的确认在发布时已完成、版本已是已发布）；npm 成功后运行落盘成功、npm 步骤完成。不重新打包（沿用同一 tarball）、不重跑前四步：全量测试与推送账本各恰好一次、发布确认恰好一次、打包恰好一次。验证执行期间运行回到「进行中」（npm 步骤进行中），结束后进入终态。

#### 正常流程

##### SC-2-01 验证码重试只重跑 npm 步并成功落盘

场景：面板输入 123456 提交后，npm 以 `--otp=123456` 与同一产物重试一次并成功。输入：EOTP 面板填码提交，npm 第二次 publish 调用回成功。预期：第二次调用带 `--otp=123456` 与同一 tarball；打包账本恰 1 次、推送恰各 1 次；运行成功、npm 步骤完成、版本落盘已发布。实现前红灯：面板与提交入口不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testAuthenticatorCodeRetryUploadsWithOtp"
}
```

### SC-3 网页验证路径

网页验证路径：用户点击「网页验证」入口，看板以「stdin 与 stdout 均为终端」的方式重新执行 npm 发布（macOS 经 `script -q /dev/null npm publish <同一产物> --registry <同一仓库> --browser=false`；`--browser=false` 让 npm 只交出网址、不自行打开浏览器；实现必须经 lite-child_process 命令门面、在命令账本可观测，不引入进程内 PTY 库）。看板从 npm 输出流中解析「Authenticate your account at:」之后的验证网址（容忍 ANSI 转义），在 npm 仍在等待时就把网址呈现为可点击链接（完整网址文本可见，新窗口打开 npm 验证页；等待期间网页验证按钮禁用、验证码提交禁用，避免并发两条发布进程）。用户点开或自行在浏览器完成安全密钥验证后，npm 自动继续上传并退出；npm 退出码 0 → 运行成功落盘、npm 步骤完成；已成功的步骤不重做，直接 npm 发布调用恰好一次（网页验证中的重试由 npm 内部完成）。

#### 正常流程

##### SC-3-01 网页验证呈现网址并自动完成上传

场景：点击网页验证 → 命令账本可见 script 形态调用（`-q /dev/null npm publish <同一产物> --registry <同一仓库> --browser=false`）→ npm 等待期间网址链接可见且 href 正确、两个入口禁用 → 闸门放行（模拟用户完成安全密钥验证）→ npm 退出 0 → 运行成功、直接 npm 发布调用恰 1 次。实现前红灯：面板与网页验证入口不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testWebAuthPresentsUrlAndCompletesUpload"
}
```

### SC-4 隐私边界

隐私边界：验证网址与验证码不写入任何磁盘文件（运行记录 run.json、运行目录、日志输出都不含其值）。验证网址只保存在内存用于等待期间呈现：等待期间状态接口（`/api/build-publish/state` 与 `/api/build-publish/run/<id>`）在在途运行对象上附带 `otp.url` 字段返回网址；运行结束（成功 / 失败 / 取消）或服务重启后不再附带该字段。

#### 正常流程

##### SC-4-01 验证网址不落盘且运行结束不再返回

场景：等待期间读运行记录文件（无网址）与状态接口（在途运行带 otp.url）；放行完成后状态接口不再含网址、磁盘仍无痕迹。验证码不落盘由 SC-5-02 关联断言（run.json 文本不含 000000）。实现前红灯：网页验证入口不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testAuthUrlNeverPersistedAndClearedAfterRun"
}
```

### SC-5 验证码非法与错误输入

验证码非法与错误输入：空输入提交不发 npm 命令、面板内提示需要输入；验证码错误或过期时 npm 再次 EOTP——面板保留、npm 错误文案如实显示、输入可改可再提交（重试次数不限，每次需当前有效验证码）；验证码值不落盘（SC-4 同口径）。

#### 异常流程

##### SC-5-01 空验证码提交不发 npm 并提示

场景：验证码留空直接提交，publish 账本仍为首次失败的 1 次、面板保留且出现需要输入验证码的提示。实现前红灯：提交入口不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testEmptyOtpSubmitRejectedWithoutNpm"
}
```

##### SC-5-02 错误验证码如实反馈不落盘且可再试

场景：提交 000000 → npm 再次 EOTP → 面板保留、错误区含 npm 原句、输入值保留、otpRequired 仍在、run.json 文本不含 000000 → 改提交 123456 → 成功落盘（上传调用恰三次：首次失败 + 错误码失败 + 正确码成功）。实现前红灯：面板不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testWrongOtpShowsNpmErrorAndCanBeRetried"
}
```

### SC-6 网页验证中 npm 未给出网址

网页验证中 npm 未给出网址（如账号仅支持验证器验证码）：网页验证执行后 npm 输出中没有验证网址且进程退出（无论成败，非 0 退出）时，看板不无限等待：如实显示 npm 输出错误，并提示「该账号可能仅支持验证器验证码，请改用验证码方式」；面板保留，可改走验证码路径完成上传。

#### 异常流程

##### SC-6-01 网页验证无网址退出后提示改用验证码

场景：script 命令输出「Enter OTP:」提示、无网址、退出 1（README 实测结论 4 的经典 OTP 形态）→ 失败反馈含改用验证码提示 → 改走验证码路径成功（publish 账本恰两次、script 恰一次）。实现前红灯：网页验证入口不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testWebAuthWithoutUrlFallsBackToCodeGuidance"
}
```

### SC-7 网页验证等待期间取消

网页验证等待期间取消：等待面板提供「取消等待」入口（调用既有运行取消动作）。取消后看板终止 npm 进程（进程收到终止信号并结束）、运行置为已取消并在发布页签如实呈现动作清单与验证面板；版本计划保持已发布（既有失败口径：置为已发布之后的取消不回退）；无重复上传（被拒绝的首次请求不算上传）；取消后可从面板重新发起验证（直接重跑 npm 步，不需要重新检查与确认）。

#### 异常流程

##### SC-7-01 等待期间取消终止 npm 并取消运行

场景：网页验证等待中点「取消等待」→ npm 进程收到 SIGTERM（script 夹具 ctx.onSignal 记录）→ 运行落盘 canceled、版本 release.confirmedAt 保持、publish 账本仍 1 次、面板保留可重新发起。实现前红灯：网页验证入口与取消按钮不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testCancelWebAuthTerminatesNpmAndCancelsRun"
}
```

### SC-8 网页验证等待超时

网页验证等待超时：等待上限可经发布配置注入（配置键 `npmWebAuthTimeoutMs`，毫秒，缺省 600000，与 npm 步既有命令超时一致）。到时后看板结束等待、终止 npm 进程，运行置为失败并提示「验证等待超时，可重试或改用验证码」；期间无成功上传时重试安全，若最后一次上传请求结果不明则按既有「结果待核对」口径先查询仓库再重试（不重复提交）。

#### 异常流程

##### SC-8-01 等待超时结束并提示可重试

场景：配置 npmWebAuthTimeoutMs=200 → 网页验证等待（npm 一直挂起）→ 约 200ms 后 npm 进程被终止、运行落盘 failed 且原因含「超时」、面板保留（otpRequired 仍在）、publish 账本仍 1 次。实现前红灯：网页验证入口不存在。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs",
  "method": "testWebAuthWaitTimeoutFailsRunWithRetryHint"
}
```

