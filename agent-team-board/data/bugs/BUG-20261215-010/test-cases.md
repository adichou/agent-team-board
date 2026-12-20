# 用例 — BUG-20261215-010 npm 两步验证「浏览器验证」立即失败（script stdin 为套接字）且误报账号不支持

## 用例统计

- 总数：2 例，全部为本单新行为的红灯用例（修复实现开始前有效红灯，`refine done` 已核验引用与 lint；断言红灯见下方「当前结果」）。
- 按预期行为分布：
  - EXPECT-01（浏览器验证能拿到验证网址并等待完成；含 script 启动失败的明确提示）：SC-1-01、SC-2-01，共 2 例。
  - EXPECT-02（任何启动方式下浏览器验证可用）：由 SC-1-01 承接（该例同时断言 spawn 不接管 stdin 与完整成功链路，跨组只计一次）。
- 测试文件与方法：`scripts/tests/ui/build/npm-otp-web-auth-bug-20261215-010.test.mjs`
  - SC-1-01 → `testWebAuthSmokeFaithfulScriptDeliversUrlAndSucceeds`
  - SC-2-01 → `testScriptStartupFailureShowsDistinctGuidance`
- 当前结果（开发完成，dev-12）：两例已转绿（修复前为红灯、lint 0 错误 0 警告；红灯点见下）；稳定性复核单跑 10 遍与同族并行均全绿，明细见 design.md 实施记录与 test-report.md。
  - SC-1-01 红灯点：`scriptCall.options.stdio?.[0]` 为 undefined（实现未设 `ignore`）——正是本单根因所在的 spawn 形态。
  - SC-2-01 红灯点：面板错误区文案仍是「网页验证未完成：script: tcgetattr/ioctl: Operation not supported on socket。该账号可能仅支持验证器验证码，请改用验证码方式」（与 README 复现现象逐字一致），没有「无法启动终端包装命令 script」的明确提示。

### 用例影响与既有用例反查

被改动的入口是 `i_startNpmWebAuth`（`scripts/lib/build-publish.mjs` 约 473 行的 `spawn('script', …)` 与约 506–512 行的非零退出文案）。按该入口反查全部调用痕迹（`i_startNpmWebAuth`、`spawn('script'`、网页验证按钮 `data-rel-otp-web` 的测试引用），涉及 2 个既有测试文件、共 15 例，逐例核查结论：

| 用例编号与名称 | 实际文件/方法 | 对应变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-1-01 网页验证冒烟（新增） | 同上文件 `testWebAuthSmokeFaithfulScriptDeliversUrlAndSucceeds` | EXPECT-01 正常 + EXPECT-02 | 新增行为：spawn 不接管 stdin、网址呈现、运行成功 | 新增（红灯） | `node --test scripts/tests/ui/build/npm-otp-web-auth-bug-20261215-010.test.mjs` |
| SC-2-01 script 启动失败文案（新增） | 同上文件 `testScriptStartupFailureShowsDistinctGuidance` | EXPECT-01 异常—script 启动失败 | 新增行为：文案分流为「无法启动终端包装命令 script」 | 新增（红灯） | 同上 |
| SC-3-01 网页验证呈现网址并自动完成上传 | `scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` `testWebAuthPresentsUrlAndCompletesUpload` | spawn stdio 变化 | 无：桩在 script 命令边界（`f_installScriptNpm`），不感知 stdio；成功路径文案不变 | 保留 | `node --test scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` |
| SC-4-01 验证网址不落盘 | 同上 `testAuthUrlNeverPersistedAndClearedAfterRun` | 同上 | 无：隐私边界与 spawn 形态、失败文案无关 | 保留 | 同上 |
| SC-6-01 网页验证无网址退出后提示改用验证码 | 同上 `testWebAuthWithoutUrlFallsBackToCodeGuidance` | 失败文案分流 | 无：桩 stderr 为 npm 输出（`This operation requires…`，不以 `script:` 开头），新分流仍判「npm 已启动」、保留现行「该账号可能仅支持验证器验证码」文案，与 EXPECT-01「账号确实不支持网页验证」分支一致；断言 `toContainText('验证码')` 在两种文案下都成立 | 保留（design.md 已明确该例不改） | 同上 |
| SC-7-01 等待期间取消 | 同上 `testCancelWebAuthTerminatesNpmAndCancelsRun` | 同上 | 无：取消路径不涉 stdio 与失败文案 | 保留 | 同上 |
| SC-8-01 等待超时 | 同上 `testWebAuthWaitTimeoutFailsRunWithRetryHint` | 同上 | 无：超时路径不涉 stdio 与失败文案 | 保留 | 同上 |
| SC-1-01～04 / SC-2-01 / SC-5-01～02（REQ-20261210-005 其余 7 例） | 同上文件对应具名回调 | 同上 | 无：验证码路径与面板呈现逻辑，不涉网页验证入口 | 保留 | 同上 |
| EXPECT-01～03（BUG-20261215-011 查询/重试入口） | `scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs` 对应具名回调 | 同上 | 无：只覆盖 EOTP 面板的查询/重试入口，不点网页验证 | 保留 | `node --test scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs` |

另有一条开发阶段同步项：新增失败文案须在 `scripts/web/i18n.js` 登记英文动态条目（现文件已有「网页验证未完成：◇」与「…该账号可能仅支持验证器验证码…」两条同族键，BUG-20260912-001 中英文同步口径），i18n 相关用例由开发随本单执行；这是文案落地的配套改动，不影响上表任何断言。

### 场景登记

对象「网页验证入口」经过以下通道到达用户，逐通道登记（Bug 条目无规格清单，场景验收去向统一处置到 UC 项；括注的 README EXPECT 编号只作阅读指引）：

- SCEN-01 看板以接管 stdin 的方式启动 script（修复前的实现形态，README 预期 EXPECT-02）：macOS 27 上 script 启动即失败、npm 未被启动、面板误报账号不支持——修复后该形态被 SC-1 的 stdio 断言阻断（`stdio[0]` 必须为 `ignore`）。（处置：UC-01）
- SCEN-02 script 启动成功、npm 交出网址、用户在浏览器完成验证（README 预期 EXPECT-01 正常路径）：网址等待期呈现、自动继续上传、运行成功。（处置：UC-01）
- SCEN-03 script 自身启动失败，npm 未启动、输出只有 `script:` 报错行（README 预期 EXPECT-01 异常分支）：明确提示 + 终端替代做法 + 不误报 + 验证码入口可用。（处置：UC-01）
- SCEN-04 npm 已启动但没有网址——账号确实不支持网页验证（README 预期 EXPECT-01 异常分支）：保留现行「改用验证码」提示，由既有 SC-6-01（REQ-20261210-005）承接，本单不重复立例。（处置：UC-02）

### 未覆盖范围

- **UC-01 SCEN-01～03 的场景覆盖**。（结论：由本单新增红灯用例 SC-1、SC-2 守护——Bug 条目场景无法以 SPEC 编号闭合（核验器已知口径，BUG-20261215-002），对应关系在此留账：SC-1 对应 SCEN-01／SCEN-02（含 EXPECT-02 的 stdio 断言），SC-2 对应 SCEN-03；两例现红，修复后转绿即验收。）
- **UC-02 SCEN-04「账号不支持网页验证」分支**。（结论：不处理——既有 SC-6-01（REQ-20261210-005）已覆盖该形态；其桩 stderr 为 npm 输出、不以 `script:` 开头，新文案分流仍判「npm 已启动」并保留现行提示，该例断言与新口径一致、零修改。）
- **UC-03 真实 npm + 真实 script + 真实账号的端到端**：litenvi 内存世界不执行真实 OS 进程（命令集里也没有 macOS 特有的 `script`），两例分别以「忠实 stdin 形态分叉的用户级 script」与「仅接管网页验证形态的用户级 npm」承接。（结论：不列入登记用例——修复后须由开发在本机用真实账号完整走一次（design.md 风险 2）。）
- **UC-04 Linux 的 util-linux `script` 形态**。（结论：不处理——本单只承诺 macOS 实测（design.md 风险 3）；stdio 改法对 Linux 同样安全。）
- **UC-05 取消 / 超时 / 隐私边界**。（结论：不处理——口径与 REQ-20261210-005 现状一致且实现不改这些路径，由既有 SC-4-01 / SC-7-01 / SC-8-01 承接。）

## 具体用例

### EXPECT-01 浏览器验证能拿到验证网址并等待用户在浏览器完成

#### 正常流程

##### SC-1 网页验证冒烟：script 启动、交出网址、自动完成上传

- 对应预期行为：EXPECT-01 正常路径 + EXPECT-02（任何启动方式下行为一致）。
- 前置数据：发布夹具（九份发布文档 + `publishConfig.registry` + dev 分支）→ 发布被 EOTP 拒绝 → 验证面板呈现。
- 真实入口操作：面板点「用安全密钥完成验证（浏览器验证）」，放行闸门模拟用户在浏览器完成安全密钥验证。
- 明确预期与独立观测：
  1. 命令账本（`liteChildProcess.t_calls`）里 `script` 调用恰一次，且该次 spawn 的 `stdio[0]` 为 `ignore`（标准输入不接管——修复前为默认 pipe 形态，红灯点）；
  2. script 形态为 `-q /dev/null npm publish … --browser=false`；
  3. 等待期间验证网址呈现为链接且指向 npm 网址（`data-rel-otp-url a` 的 href）；
  4. 放行后主按钮变「已发布」、`run.json` 状态 `succeeded`、版本落盘已发布；
  5. 直接 npm 发布调用恰一次（网页验证的重试由 npm 内部完成）、网页验证路径的 npm 恰被启动一次。
- 环境边界（为什么这样装配）：既有 12 例全部在 `script` 命令边界打桩，spawn 形态是否正确在测试里不可见——这正是本 Bug 逃逸的原因。本例注册「行为忠实」的用户级 `script`：stdin 被接管时按 macOS 27 真实形态报 `tcgetattr/ioctl` 退出 1（npm 未被启动），未接管时嵌套启动 npm；npm 是唯一业务替身（用户级命令 `/mock/bin` 即 litenvi 的「夹具目录前置 PATH」形态，仅接管带 `--browser=false` 的网页验证形态，其余转发系统命令）。首次发布的 EOTP 回包钩子挂系统 npm 绝对路径（用户级命令的注册表条目跨用例存活，裸名配置寻址会被上一例的陈旧条目污染）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-web-auth-bug-20261215-010.test.mjs",
  "method": "testWebAuthSmokeFaithfulScriptDeliversUrlAndSucceeds"
}
```

#### 异常流程

##### SC-2 script 自身启动失败：明确提示、不误报账号、验证码入口可用

- 对应预期行为：EXPECT-01 异常—`script` 没有启动 npm 就退出。
- 前置数据：同 SC-1 的面板现场。
- 真实入口操作：点「用安全密钥完成验证（浏览器验证）」；script 夹具输出真实报错行（`script: tcgetattr/ioctl: Operation not supported on socket`）后立即退出 1，无任何 npm 输出。
- 明确预期与独立观测：
  1. 面板错误区（`data-rel-otp-error`，role=alert）含「无法启动终端包装命令 script」、script 的报错行、「请在终端执行 npm publish 完成验证」——修复前是误导文案，红灯点；
  2. 不含「该账号可能仅支持验证器验证码」；
  3. 面板保留、验证码输入与「验证并继续上传」按钮可用（可就地改走验证码）；
  4. 运行 `run.json` 为 `failed`、npm 步骤保留 `otpRequired` 标记；`script` 恰启动一次、npm 未被网页验证路径启动（直接发布仍只有首次被拒的一次）。
- 环境边界：失败形态夹具只注册 `script`（不注册 npm 替身）——「npm 未被启动」由直接发布计数独立观测。

```code-ref-js
{
  "path": "scripts/tests/ui/build/npm-otp-web-auth-bug-20261215-010.test.mjs",
  "method": "testScriptStartupFailureShowsDistinctGuidance"
}
```

### EXPECT-02 看板以任何方式启动服务都能完成浏览器验证

由 SC-1（主分组在 EXPECT-01）承接：`stdio[0]` 为 `ignore` 意味着 `script` 的标准输入不再连接看板进程的任何管道 / 套接字——服务进程自身 stdin 是终端、`/dev/null` 还是套接字都不再影响 `script` 启动；npm 只经 script 的伪终端收发，不会收到看板的半截输入。取消 / 超时口径与 REQ-20261210-005 现状一致（EXPECT-01「不可改变」条款），由既有 SC-7-01 / SC-8-01 承接。

## 执行命令（交接）

```bash
# 本单红灯用例（分析阶段当前 2 红；开发完成后应 2 绿）
node --test scripts/tests/ui/build/npm-otp-web-auth-bug-20261215-010.test.mjs
# 本单登记文件 lint
npx eslint scripts/tests/ui/build/npm-otp-web-auth-bug-20261215-010.test.mjs --max-warnings 0
# 开发阶段关联回归（同一入口既有用例，见影响反查表）
node --test scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs
node --test scripts/tests/ui/build/publish-otp-reconcile-bug-20261215-011.test.mjs
```
