# 设计 — REQ-20261210-005 看板发布到 npm 支持完成两步验证：网页验证（安全密钥）与验证器验证码

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

看板在本机非交互执行 `npm publish`（无终端），npm 账号开启两步验证时 npm 直接以 401 EOTP 失败，
发布闭环断裂（2.0.0 发布实测）。本单让 npm 步被 EOTP 拒绝后能在看板内完成两步验证：网页验证
（浏览器 + 安全密钥）与验证器验证码两种方式（背景与本机实测结论见 README）。

## 方案

**开源选型（REQ-20260909-015）**：未引入新的开源依赖——伪终端用 macOS 自带 `script` 命令（系统能力，
非第三方库），子进程执行全部经既有 `litenvi-node/lite-child_process` 门面；无需进程内 PTY 库，也无需
自研命令执行层。理由：引用了哪些库——仅既有 litenvi-node 门面，无新增 npm 依赖、不产生 licenses.md。

### 后端（scripts/lib/）

- **build-publish.mjs**
  - EOTP 识别：`f_EOTP_RE=/EOTP|one-time password/i`；`f_publishNpm` 与验证码重试在「非零退出且非
    结果不明」分支里先判 EOTP → `f_markEotp`：npm 步骤失败并补 `otpRequired:true`（步骤补丁不覆盖
    该标记，取消 / 超时后仍在），运行失败终态、`npmPending=false`、版本保持已发布。错误摘要
    `f_eotpReason` 取全部 `npm error` 行去前缀与错误码行（不沿用「末两行」截断，面板错误区要完整
    展示指引原句）；伪终端 ANSI 转义先经 `f_ANSI_RE` 去除。
  - 两步验证公共校验 `f_otpTargetRun`：仅 npm 被 EOTP 拒绝后可用（步骤带 otpRequired）、产物 tarball
    仍在（不重新打包）、经 `f_assertIdle` 互斥；`f_otpRestart` 把运行复位为进行中（npm 步进行中）。
  - 验证码路径 `i_verifyNpmOtp`（SC-2/SC-5）：`npm publish <同一产物> --registry <同一仓库>
    --otp=<验证码>` 只重跑 npm 步；验证码只进命令行参数、不写运行记录；成功走既有确认落账 +
    步完成 + succeeded；再 EOTP 走 `f_markEotp`（可换码重试）；结果不明走既有仓库对账。
  - 网页验证路径 `i_startNpmWebAuth`（SC-3/SC-6/SC-7/SC-8）：经 lite-child_process 门面 spawn
    `script -q /dev/null npm publish <同一产物> --registry <同一仓库> --browser=false`（命令账本
    可观测，不引入进程内 PTY 库）。流式读 stdout 解析「Authenticate your account at:」后的网址
    （容忍 ANSI），网址只存内存 `f_webAuths`（runId → {child,timer,url,timedOut}）；退出 0 → 既有
    确认落账 + 步完成 + succeeded（网页验证内重试由 npm 完成，直接上传恰好一次）；信号退出 → 运行
    已取消（已发布的确认回退为无操作）；超时（`f_webAuthTimeoutMs` 读发布配置
    `npmWebAuthTimeoutMs`，缺省 600000）→ SIGTERM 终止 + 运行失败提示可重试或改用验证码；非 0 退出
    → 清洗后的 npm 输出如实反馈（`f_sanitizedOutput` 丢弃网址相关行，SC-4 不落盘），无网址时附
    「仅支持验证器验证码，请改用验证码方式」（SC-6）。
  - `i_cancel` 扩展：等待中有网页验证进程（`f_webAuths` 命中）时 SIGTERM 终止并直接置为已取消、
    npm 步记「网页验证已取消」，面板可重新发起（SC-7）；无网页验证时行为零变化。
  - `i_otpStateOf`：在途网页验证的 `{url}`（未解析出为空对象）；不在等待返回 null。
- **build-publish-store.mjs**：`i_saveWebAuthTimeout`（正整数毫秒校验，非法整体拒绝；缺省不落盘由
  读取侧兜底）。
- **build-publish-api.mjs**：POST config 支持 `npmWebAuthTimeoutMs`（SC-8 配置注入）；GET state 与
  GET run 在在途运行上附 `otp` 字段（`f_attachOtp`，运行结束 / 服务重启后不附带——SC-4）；路由动作
  放宽为 `[a-z-]+` 并新增 `verify-otp`、`web-auth`；既有 start/retry/query/cancel 行为不变。

### 前端（scripts/web/）

- **build.js**：`renderOtpPanel`（动作清单下方面板：标题、说明、错误区 role=alert 显示 npm 原文、
  网页验证按钮、验证码输入与提交）。三处接缝：①npm 失败分支且 npm 步带 otpRequired → 呈现面板
  （替代「npm 上传未完成」块）；②执行中分支且在途运行带 `otp` → 等待态（网址链接 target=_blank
  rel=noopener、「取消等待」、两个入口禁用）；③已取消运行且 npm 步带 otpRequired → 动作清单 + 取消
  说明 + 面板保留（SC-7）。验证码输入草稿存 `rel.otpCode`（重渲染回填防丢字，错误码可改可再提交）、
  即时提示存 `rel.otpHint`（空输入不发 npm，SC-5-01）。绑定 otp-web / otp-submit / otp-cancel。
- **actions/build.mjs**：`doNpmWebAuth`（乐观置进行中切等待态 + 后台 POST，返回即刷新）、
  `doNpmOtpSubmit`（空输入本地提示；有码 POST verify-otp）、`doNpmWebAuthCancel`（POST 既有 cancel）；
  网页验证等待用 100ms 快轮询（`OTP_POLL_MS`，`otpPoll`）从运行接口取 `otp.url` 呈现链接——等待上限
  可低至数百毫秒，常规 3 秒发布轮询跟不上；`releasePoll` 同步合并 otp 变化；离开发布步 / 切换版本 /
  项目 / 运行到终态即停。验证网址与验证码值不进任何日志与磁盘文件。
- **i18n.js**：面板与等待态文案 12 条静态 EN 词条 + 5 条 EN_DYNAMIC 拼接句，中英同步。

## 风险与边界

- 等待超时缺省 600000ms 与 npm 步既有命令超时一致；配置键已定（`npmWebAuthTimeoutMs`），改值不改结构。
- PTY 方案按 macOS `script` 设计（与 Finder 打开目录同口径，本机发布面向 macOS）；Windows/Linux 覆盖
  待用户确认（README 待确认节）。
- 无两步验证账号发布行为零变化：EOTP 分支只在错误输出命中 `f_EOTP_RE` 时进入；护栏由既有
  SC-NPM-01 与 SC-1-01 反向断言覆盖。

## 实施记录（2026-12-11 开发轮，run-20261211-916）

- 按上节方案完成实现；`npx eslint`（7 个改动文件，--max-warnings 0）退出码 0。
- 关联用例 9 条：5 条通过（SC-1-01、SC-3-01、SC-4-01、SC-5-01、SC-5-02），4 条因**用例自身缺陷**
  无法通过，已交回分析（不自行改用例，REQ-20261125-005）：
  1. SC-2-01：`f_calls` 读 `call.argv`，而命令账本字段是 `call.args`（litenvi-node
     lite-child_process.mjs:559/896）→ TypeError，与实现无关；
  2. SC-6-01：npm 桩对全部调用恒回 EOTP（305 行），与自身断言/文档「带 --otp=123456 回成功」矛盾；
  3. SC-7-01：夹具返回对象把闭包变量 `terminated` 按值快照（144 行），`web.terminated` 恒为 null，
     SIGTERM 断言永不可过；
  4. SC-8-01：同一 `terminated` 观测点缺陷。
  证据与修订方向：runtime/dispatch/runs/run-20261211-916/return-analysis-findings.md。
- 既有相邻用例无回归：publish-npm-req-20261127-003 9/9、build-publish 10/10、publish-version + 
  publish-push 49/49、i18n-wiring 4/4 全部通过。
- 修复引入来源：本单为新增能力，无既有缺陷引入来源（非 Bug 单）。

## 分析轮修订记录（2026-12-11，run-20261211-090652-cda4）

按交回分析证据（run-20261211-916）修订 4 例用例的取证缺陷（3 处测试代码，断言意图不变）：`f_calls` 改读账本字段 `args`（原 `argv` 恒 undefined）；SC-6-01 npm 桩改为按 `--otp=123456` 参数区分回包（原恒回 EOTP 与自身成功断言矛盾）；夹具 `f_installScriptNpm` 的 `terminated` 改 getter（原按值快照恒 null）。修订后 8/9 通过、lint 0/0。

**遗留实现缺陷（SC-8-01 剩余红灯，交给开发）**：`i_startNpmWebAuth`（scripts/lib/build-publish.mjs）超时路径 `child.kill('SIGTERM')` 后 close 事件带 `signal='SIGTERM'`，先进入 `if(signal)` 取消分支置 `canceled` 并 return，`if(st.timedOut)` 超时分支不可达——超时被误判为取消，运行落盘 canceled 而非规格 SC-8 要求的 failed + 「验证等待超时」提示。修复方向：signal 分支先排除 `st.timedOut`（或超时时先落 failed 终态再终止进程），取消分支语义保持不变。用例断言符合规格，无需修订。

## 实施记录（2026-12-11 复工轮，run-20261211-924）

- **复工合并冲突解决**（3 处，未提交、随收口走）：`build-publish.mjs` 冲突 1 保留本单 EOTP 识别块、删除 HEAD 侧旧位置 `f_npmReason`（dev 的 BUG-20261210-004 已把它上移为 `f_commandReason(stderr,/npm error/,2)`，重复声明会语法错）；冲突 2 让 EOTP 早退分支（消息由 `f_eotpReason` 自行提取，SC-4 不落 stderr）与 dev 的非 EOTP 明确失败 `stderr` 留痕共存；`build.js` 冲突让 `otpRequired → renderOtpPanel` 早退分支与 dev 的 BUG-20261210-005 `flowOpenHere` 查询入口逻辑共存。
- **SC-8-01 修复**：`i_startNpmWebAuth` 里 `if(st.timedOut)` 超时分支移到 `if(signal)` 信号分支之前（超时 kill 后 close 同样带 signal，原顺序误落已取消）；SC-7 用户取消不受影响——`i_cancel` 同步置 canceled，close 延续先经 `cur.status!=='running'` 早退，信号取消分支语义不变。
- **验证**：lint（7 个相关文件，--max-warnings 0）退出码 0；本单 9 例 9/9 通过（含 SC-8-01）；既有相邻用例 publish-npm-req-20261127-003 9/9、build-publish 10/10、publish-version + publish-push + release-scope-autodone 56/56、i18n 4/4 通过。
- **交回分析（REQ-20261125-005）**：复工合并进来的 dev 带入并行批次 BUG-20261210-004 / BUG-20261210-005 的已确认用例，其 npm 桩「明确失败」输出全部为 EOTP / one-time password 形态，与本单 SC-1「该形态呈现两步验证面板」直接冲突——7 例红灯（bug-004 SC-01/02/04：面板消息替代「npm 发布失败 + EOTP 错误码 / stderr 留痕」断言；bug-005 SC-01/02/03/05：面板替代确定失败块，重试 / 查询按钮不存在）。触发条件与桩输出完全重叠，收窄触发即违反本单 SC-1-01，改对方用例违反「不得删改已确认用例」——无法在本单实现侧调和。证据：主仓 `runtime/dispatch/runs/run-20261211-924/return-analysis-findings.md`。修订方向参考：bug-005 明确拒绝桩可改非 EOTP 形态（如 E403）；bug-004 的 EOTP 场景按面板呈现修订断言（面板错误区仍完整展示 EOTP 原句，「用户看到真实报错」意图未破坏）。本单改动（冲突解决 + SC-8 修复）停放在工作区未提交改动里保留现场。

## 共存轮修订记录（2026-12-11，run-20261211-093001-2d1f）

上节交回的「不可调和」结论被本轮推翻：**真实 npm 的 EOTP 输出有可靠的结构化标志，收窄 SC-1 触发条件后与 BUG-20261210-004/005 已确认用例技术共存，对方用例零修改**。

### 口径依据（npm 10.9.0 源码 + 本机黑盒实验）

1. **npm 源码**（本机 `/usr/local/lib/node_modules/npm@10.9.0`）：`lib/utils/error-message.js` 的 `case 'EOTP'`——错误码为 EOTP（或 E401 且 message 含 one-time pass）时，npm 一律用**固定文案替换原始错误消息**输出：规范句 `This operation requires a one-time password from your authenticator.` + 指引句「You can provide a one-time password by passing --otp=<code> …」。原始 401 文本不会出现在 EOTP 失败的 stderr。`npm-registry-fetch/lib/check-response.js`——上传 401 且 `www-authenticate` 含 otp（或 body 含 one-time pass）时抛 `HttpErrorAuthOTP`（code=EOTP）。`lib/utils/auth.js` 的 `otplease`——stdin/stdout 任一非终端时原样重抛该错误。
2. **黑盒实验**（模拟仓库 401 OTP，真实 npm 发布，见文末「实验记录」）：无验证码与 `--otp=000000` 错误码两种场景的 stderr 逐字一致，均为规范形态（`npm error code EOTP` 行 + 规范句 + 指引句 + 日志行）。
3. **结论**：真实 EOTP stderr 必然同时含 `npm error code EOTP` 行与规范句行；BUG-20261210-004/005 桩的三种 EOTP 形态（bug-005：`code EOTP`+`401 Unauthorized - OTP required`，无规范句；bug-004 SC-01/04：`code EOTP`+`401 ` 前缀规范句，非 npm 渲染器形态；bug-004 SC-02：`EAUTH`+one-time password 文案，错误码非 EOTP）都**不可能出自真实 npm**，收窄后全部落回既有明确失败路径——这正是那两单用例期望的呈现（失败横幅、stderr 留痕、重试/查询入口）。已用签名判定脚本对全部 7 例桩输出 + 真实形态 + 本单桩逐一验证区分（面板：真实形态与本单桩；普通失败：7 例桩全数）。

### 待开发修改点（分析不改业务源码）

`scripts/lib/build-publish.mjs`——把宽匹配 `f_EOTP_RE=/EOTP|one-time password/i`（现第 169 行）替换为结构化标志判定，并同步两处调用点（`f_publishNpm` 内现第 265 行、`i_verifyNpmOtp` 内现第 317 行的 `f_EOTP_RE.test(pub.stderr)`）：

```js
// REQ-20261210-005（SC-1 共存轮收窄）：真实 npm 对一切 EOTP 失败输出规范化文案（error-message.js
// 用固定文案替换原始消息）——「code EOTP 行 + 规范句」同时出现才认定两步验证；只有 EOTP 字样 /
// one-time password 文案的输出不可能出自真实 npm，按既有明确失败路径呈现（与 BUG-20261210-004/005
// 已确认用例共存）。
const f_EOTP_CODE_RE=/^npm error code EOTP\b/m;
const f_EOTP_SUMMARY_RE=/^npm error This operation requires a one-time password from your authenticator\./m;
const f_isEotp=(stderr)=>{const s=String(stderr||'').replace(f_ANSI_RE,'');return f_EOTP_CODE_RE.test(s)&&f_EOTP_SUMMARY_RE.test(s);};
```

- 注意定义顺序：`f_ANSI_RE` 现定义在 `f_EOTP_RE` 之后（现第 171 行），`f_isEotp` 引用它，需把 `f_ANSI_RE` 上移到 `f_isEotp` 之前（或整块替换时一并重排）。
- 分支写法改为 `if(f_isEotp(pub.stderr))return f_markEotp(dataDir,id,pub.stderr);`；`f_markEotp` / `f_eotpReason` / 面板呈现逻辑不变——规范形态下 `f_eotpReason` 仍提取完整原句（含 authenticator 句），SC-1-01 的错误区断言不受影响；验证码重试路径（SC-5）同用 `f_isEotp`（错误验证码的真实输出同为规范形态，实验场景 B 已证）。
- **实现后验证清单（应全绿）**：本单 12 例 `scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs`（新增 SC-1-02/03/04 三例为收窄前红灯）；`publish-npm-reason-bug-20261210-004.test.mjs` 全部（含复工轮红灯的 SC-01/02/04）；`publish-reconcile-bug-20261210-005.test.mjs` 全部（含 SC-01/02/03/05）；既有相邻回归（publish-npm-req-20261127-003、build-publish、publish-version/publish-push/release-scope-autodone、i18n）。

### 实验记录（2026-12-11，本机 npm 10.9.0 / Node 22.12.0 / macOS）

模拟仓库对上传 PUT 回 `401` + `www-authenticate: OTP` + JSON body（含 authUrl/doneUrl），独立 userconfig 写入 token 后经 `execFile`（无终端）发布真实 tarball：

- 场景 A（无验证码）：退出码 1，stderr 关键行为 `npm error code EOTP` / `npm error This operation requires a one-time password from your authenticator.` / `npm error You can provide a one-time password by passing --otp=<code> to the command you ran.` / `npm error If you already provided a one-time password then it is likely that you either typoed` / `npm error it, or it timed out. Please try again.`。
- 场景 B（`--otp=000000`）：退出码 1，stderr 与场景 A 逐字一致（前缀 notice 清单相同）。

## 实施记录（2026-12-11 共存开发轮，run-20261211-928）

按上节「待开发修改点」完成 SC-1 面板触发的结构化标志收窄，全部改动只在 `scripts/lib/build-publish.mjs`：

- 宽匹配 `f_EOTP_RE=/EOTP|one-time password/i` 删除，替换为 `f_isEotp` 双正则判定：
  `f_EOTP_CODE_RE=/^npm error code EOTP\b/m`（错误码行）与
  `f_EOTP_SUMMARY_RE=/^npm error This operation requires a one-time password from your authenticator\./m`
  （规范句行），两行锚定、去除 ANSI 转义后按行匹配、不分先后——两者同时出现才认定两步验证。
- 定义顺序：`f_ANSI_RE` 上移到 `f_isEotp` 之前（原定义在其后，`f_isEotp` 引用它需先声明）。
- 两处调用点同步改用 `f_isEotp`：`f_publishNpm` 的 EOTP 早退分支与 `i_verifyNpmOtp` 的验证码重试
  EOTP 分支；`f_markEotp` / `f_eotpReason` / 面板呈现逻辑零改动——规范形态下错误区仍提取完整原句
  （含 authenticator 句），SC-1-01 断言不受影响；非规范形态（bug-004/005 桩的三种 EOTP 形态）落回
  既有明确失败路径，stderr 原文留痕、重试 / 查询入口不变。

验证（全部实跑，工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261210-005）：

- `npx eslint scripts/lib/build-publish.mjs scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs --max-warnings 0` → 退出码 0（0 错误 0 警告）。
- 本单 12 例 `node --test scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` → 12/12 通过
  （实现前红灯基线 9 过 / 3 红：SC-1-02/03/04 面板误现 1 !== 0，收窄后转绿）。
- 共存套件 12/12：`publish-npm-reason-bug-20261210-004.test.mjs` + `publish-reconcile-bug-20261210-005.test.mjs`
  （复工轮红灯的 bug-004 SC-01/02/04 与 bug-005 SC-01/02/03/05 全部通过，对方用例零修改）。
- 既有相邻回归 79/79：publish-npm-req-20261127-003、build-publish、publish-version、publish-push、
  release-scope-autodone、i18n-wiring。
- 修复引入来源：本单为新增能力，无既有缺陷引入来源（非 Bug 单）。
