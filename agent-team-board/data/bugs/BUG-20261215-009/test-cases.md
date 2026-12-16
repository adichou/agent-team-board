# 测试用例 — BUG-20261215-009 发布到 npm 时登录凭证失效只报 404：无登录态预检、文案误导、无看板内登录入口

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。全部用例为黑盒真实行为用例：经发布页签
> 驱动完整生产前后端（检查 → 二次确认 → 七步动作 → 失败后续跑 / 看板内登录），只控制 npm、
> git、终端命令三类环境边界。npm 登录态查询（whoami）、发布（publish）、登录（经伪终端的
> npm login）的回包都在命令边界模拟，看板怎么判定与呈现由真实产品代码完成。

## 用例统计

本条目登记 **9 例新行为红灯用例**（2026-12-15 实测，实现前有效断言红灯，非占位断言），集中在 1 个新测试文件：

| 预期行为 | 用例 | 文件与方法 |
| --- | --- | --- |
| EXPECT-01 发布前检查 npm 登录态 | 3 例（SC-01、SC-02、SC-03） | `scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs` 的 `testAuthCheckShowsAccountInConfirm`、`testAuthCheckBlocksWhenLoggedOut`、`testAuthCheckUnknownKeepsConfirm` |
| EXPECT-02 npm 失败区分「凭证失效」与「仓库明确拒绝」 | 2 例（SC-04、SC-05） | 同文件 `testRevokedToken404ClassifiedAsAuth`、`testNeedAuthPublishClassifiedAsAuth` |
| EXPECT-03 失败区「登录 npm」入口与看板内登录 | 4 例（SC-06、SC-07、SC-08、SC-09） | 同文件 `testLoginPanelShowsUrlAndAccountWithoutPersisting`、`testRetryAfterLoginRunsNpmStepOnly`、`testLoginCancelReturnsToFailedTerminal`、`testLoginFailureShowsNpmErrorAndTerminalHint` |

分区与入口：`ui/build` 分区——全部用例经 `i_openBuild` → `i_openBoard`（helper 链：`scripts/tests/lib/lite-build-util.mjs` → `scripts/tests/lib/lite-board.mjs` → `atb serve` 启动 + 共享浏览器导航 `http://127.0.0.1:{port}/?project=…`）满足 ui 入口。

环境边界与真实形状：

- **npm 命令边界**（`mgr.command('npm')` 钩子 + `t_after` 复位）：publish 按次数回包——首次回真实事故 404 形态（前置 30 行 Tarball Contents 清单噪声、`npm error code E404` 报错行在末尾，条目 README 复现现场原样；噪声形状同 BUG-20261210-004 已确认口径）或 ENEEDAUTH 形态，回落内置模拟仓库时上传成功；whoami 按登录态剧本回包（已登录回 `demo-user`、凭证失效回 `E401 Invalid or revoked token`、网络失败回 `EAI_AGAIN`），钩子把「已登录 → 上传被 404 拒 → 查询答复未登录 → 登录成功 → 恢复已登录」这一真实时序表达为回包剧本；view 不拦截、回落内置模拟仓库（查到回版本号、查不到回 E404）。
- **终端命令边界**（`mgr.t_defineUserCommand('script')` + 闸门 + `t_after` 复位）：看板内登录的「终端内 npm login」按 design.md 风险 2 的实测形态输出——`Login at: <网址>` 后等待回车；闸门挂起模拟等待用户在浏览器完成登录，放行后按退出码结算；取消经终止信号结束进程。
- **git 边界**：`scripts/tests/lib/publish-remote.mjs` 极简测试远端（推送账本可观测）。
- **独立观测**：npm 命令账本（`liteChildProcess.t_calls()`，经钩子返回值收集的 publish / whoami / script 调用参数）、发布运行记录落盘（`agent-team-board/runtime/builds/publish-runs/<BPUB>/run.json` 的 `status` / `npmPending` / `steps[npm]` / `error.stderr`）、版本计划落盘（`runtime/builds/versions/<BLD>/version.json` 的 `release.confirmedAt`）、发布页签与检查弹窗 DOM。

本轮执行命令（红灯验证与 lint）：

```
cd /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-009 && node --test scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs
cd /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-009 && npx eslint scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs --max-warnings 0
```

红灯与当前状态（实现前实测，2026-12-15）：**9/9 红**，退出码 1，失败类型均为 `ERR_ASSERTION` 断言红灯——SC-01 / SC-02 / SC-03 红在检查弹窗无「npm 登录态」行（现行 `i_precheck` 不执行 whoami），SC-04 / SC-05 红在失败文案仍是误导性的 404 / ENEEDAUTH 原文且失败区无「登录 npm」入口（现行 `f_publishNpm` 只有 EOTP / 结果不明 / 其余三类），SC-06～SC-09 红在失败区无「登录 npm」主入口（计数 0 ≠ 1，现行失败区只有「重试 / 查询版本」）。lint 通过（0 错误 0 警告，未调整任何规则 / 配置 / 忽略项）。

未覆盖范围（如实说明，实现落地后按下列口径补用例或另行登记）：

1. **预检「去登录」入口点击后的行为**：SC-02 只核入口存在。点击后的登录挂靠形态（EXPECT-03「自动检查入口未挂靠运行时，只展示网址与结果，不产生运行记录」分支）README 只给口径、交互细节依赖开发实测（design.md 风险 2：伪终端下 `npm login` 的实际输出与回车写入需真实账号跑通），实现落地后补交互用例。
2. **登录等待超时**（EXPECT-03 异常—超时）：等待上限与网页验证共用配置项与缺省值，时控行为需冻结页面与 Node 两侧时钟（沿 REQ-20261210-005 SC-8-01 的既有冻结模式），本单不重复登记，开发落地后按同模式补。
3. **EXPECT-02 的不误判面**（EPUBLISHCONFLICT / E403 / EOTP 保持现行文案与入口）：属既有行为保持，由 REQ-20261210-005、REQ-20261127-003、BUG-20261210-004 / 005 既有用例护栏——这些用例的错误桩形态均不含 `npm error code E401` / `ENEEDAUTH` 代码行（含「401 Unauthorized」文字但错误码词是 EOTP 或无 E 前缀），新分类按错误码词识别不会误伤（本节即核查依据）。
4. **验证码重试路径遇凭证失效**（`i_verifyNpmOtp` 的「其余」分支）：README EXPECT-02 的前置限定为「动作清单跑到『发布到 npm』」（`f_publishNpm` 主路径）；验证码重试是 REQ-20261210-005 增设的另一入口，本单沿用其现行「如实透出 npm 报错行」兜底、不扩大改动范围，如需同口径分类另行登记（上下文调用链核查结论，见 design.md「引入来源」节）。

### 既有用例影响核查（均保留、不修订）

按预期行为逐条反查了发布流相邻既有用例的输入、断言与入口：本单新增的是「预检新检查项 + npm 失败分类新分支 + 失败区新入口与登录面板」，不改动 EOTP 识别、结果不明对账（REQ-20261127-003）、重试预查（BUG-20261210-005）与 stderr 留痕（BUG-20261210-004）的既有分支；预检新增检查行后既有用例按行文本查找断言、不断言检查项集合，且其夹具未钩 whoami 时内置 npm 模拟回「该参数未实现内存语义」（状态 1、非 E401 / ENEEDAUTH），按 EXPECT-01「未能确认，登录态未知」的不阻断口径放行，既有断言不受影响。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-1-01～SC-8-01（EOTP 面板与两条验证出口、非规范 EOTP 形态） | `npm-otp-req-20261210-005.test.mjs` 各具名用例 | EXPECT-02 | 修复后在「其余」分支新拆凭证失效一类；EOTP 识别先于新分类，其规范形态仍进面板；三个非规范桩形态（`401 Unauthorized - OTP required` 等）不含 E401/ENEEDAUTH 错误码词，仍走既有明确失败路径 | 保留不修订：分支范围不交集，桩形态不误伤 | `node --test scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs` |
| SC-01～SC-05（待核对 / 明确失败形态的查询与重试） | `publish-reconcile-bug-20261210-005.test.mjs` 各具名用例 | 不涉及 | 对账口径（`npmPending`、view 查询、已成功步骤不重做）不变；其失败注入不经 whoami | 保留不修订：核查后确认无交集 | `node --test scripts/tests/ui/build/publish-reconcile-bug-20261210-005.test.mjs` |
| SC-NPM-01～09（npm 一步成功 / 超时对账 / 取消） | `publish-npm-req-20261127-003.test.mjs` 各具名用例 | EXPECT-01 / 02 | 修复后预检多一次 whoami（其夹具按回包会落入「未能确认」不阻断）；成功与对账路径的断言（上传账本、推送账本、落盘）不涉及新分支 | 保留不修订：新增检查行不改变其断言对象 | `node --test scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` |
| 预检检查项行断言（main 全量测试 / main 本地依赖 / 依赖版本） | `main-test-precheck-req-20261214-005.test.mjs`、`build-local-deps-req-20261116-003.test.mjs`、`dep-versions-req-20261213-004.test.mjs` 各具名用例 | EXPECT-01 | 新增「npm 登录态」检查行后检查列表多一行；这些用例按 `rows.find(row => row.includes('…'))` 或特定项文案断言，不断言行数与集合 | 保留不修订：行级查找断言对新行不敏感 | `node --test scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs`（其余同目录两文件各自单跑） |
| 写回 / 打包 / 推送 / 版本回写顺序用例 | `publish-writeback-order-req-20261212-005.test.mjs`、`publish-version-req-20261201-004.test.mjs`、`publish-push-req-20261201-010.test.mjs` 各具名用例 | 不涉及 | 本单不改动作清单步骤与执行顺序，不改写回 / 打包 / 推送分支 | 保留不修订：无交集 | 各文件单跑 |

护栏用例不登记、不写入本清单（如「登录态查询只读不改写 ~/.npmrc」「未登录不弹二次确认也不发 start」分别由 SC-02 的检查未通过断言与 SC-01 的 whoami 参数断言顺带覆盖）。

## 具体用例

### EXPECT-01 发布前检查 npm 登录态，未登录不启动动作清单

- 前置：项目 `package.json` 配置 `publishConfig.registry`（夹具为 `https://registry.example.test/`），版本已合并进入发布页签。
- 用户操作：点「发布」进入自动检查。
- 预期（正常—已登录）：检查通过进入二次确认，确认窗检查项含「npm 登录态」并展示账号名；后续流程与现状一致。
- 预期（异常—未登录 / 凭证失效）：检查列出「npm 未登录或登录凭证已失效（仓库：<地址>）」、不弹二次确认、动作清单零执行；检查行提供「去登录」入口。
- 预期（异常—查询失败）：登录态查询无明确答复时标注「未能确认，登录态未知」，不当作已登录、也不阻断用户知情后继续。
- 不可改变：登录态检查只查询、不改写本机 npm 配置；检查的是发布将要使用的仓库（`--registry` 指向 publishConfig.registry），不是本机默认仓库。

#### 正常流程

##### SC-01 已登录时检查通过且确认窗展示账号名

场景：whoami 在发布仓库回 `demo-user`，点「发布」走自动检查。实现前红灯：现行预检不执行 whoami，确认窗没有「npm 登录态」检查行，也没有账号名。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs",
  "method": "testAuthCheckShowsAccountInConfirm"
}
```

#### 异常流程

##### SC-02 未登录时自动检查拦住发布并给出登录入口

场景：whoami 在发布仓库回 E401（凭证失效答复），点「发布」走自动检查。实现前红灯：现行预检不执行 whoami，检查不弹失败、直接进入二次确认（与预期相反）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs",
  "method": "testAuthCheckBlocksWhenLoggedOut"
}
```

##### SC-03 登录态查询未能确认时标注结果且不阻断确认

场景：whoami 回网络类错误（EAI_AGAIN，既非已登录也非未登录），点「发布」走自动检查。实现前红灯：确认窗没有「登录态未知」标注（该检查行尚不存在）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs",
  "method": "testAuthCheckUnknownKeepsConfirm"
}
```

### EXPECT-02 npm 一步失败时把「凭证失效」和「包 / 版本不存在」区分开

- 前置：动作清单跑到「发布到 npm」，`npm publish` 非零退出（夹具经检查与二次确认后首次发布失败；预检时 whoami 尚为已登录，表达「检查通过后到 npm 一步之间 token 失效」的真实时序，与 EXPECT-01 互补）。
- 预期（正常—凭证失效）：失败输出为凭证类错误（`ENEEDAUTH` / `E401`，或发布被 404 拒绝且随后的登录态查询答复「未登录」）时，失败提示为「未登录或登录凭证已失效（仓库：<地址>）」并带「请登录后重试」指引，npm 一步带「需登录」标记（经失败区「登录 npm」入口核验，不绑定实现字段名），版本保持已发布、运行失败终态、重试资格不变。
- 预期（异常—判定不了）：失败输出既不是凭证类错误、登录态查询也无明确答复时沿用现状文案——本项为既有行为保持，由既有用例护栏（见统计节核查表），不单独登记。
- 不可改变：失败运行记录保留完整原始 stderr；结果不明对账口径不变。

#### 正常流程（凭证类失败被正确定性）

##### SC-04 失效token的404被拒定性为凭证失效并给出登录入口

场景：首次 publish 回真实事故 404 形态（清单噪声前置、报错在末尾），其后的 whoami 回 E401。实现前红灯：失败文案是误导性的 404 原文（现行「其余」分支原样透出），失败区无「登录 npm」入口。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs",
  "method": "testRevokedToken404ClassifiedAsAuth"
}
```

##### SC-05 未登录的ENEEDAUTH被拒同样定性为凭证失效

场景：首次 publish 回 ENEEDAUTH 形态（完全未登录，无需登录态查询佐证）。实现前红灯：失败文案透出 ENEEDAUTH 原文，失败区无「登录 npm」入口。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs",
  "method": "testNeedAuthPublishClassifiedAsAuth"
}
```

### EXPECT-03 失败区提供「登录 npm」入口，看板内完成登录后只补跑 npm 一步

- 前置：npm 一步因「需登录」失败（EXPECT-02 定性后）。
- 用户操作：点「登录 npm」→ 在浏览器完成登录 → 点「重试」。
- 预期（正常）：看板以终端方式执行 npm 登录（伪终端内 `npm login` 指向发布仓库），面板展示「请在浏览器打开」说明、登录网址与「取消」按钮；npm 登录退出 0 后展示「登录成功（账号：<npm whoami 结果>）」；登录成功后点「重试」沿用既有规则——已成功步骤不重做、只执行 npm 一步，上传成功即运行成功。
- 预期（异常—用户取消）：取消后运行回到失败终态、版本保持已发布，可再次登录或重试。
- 预期（异常—登录失败）：npm 登录非零退出时如实展示 npm 报错行；没有登录网址时提示改在终端执行 `npm login`。
- 不可改变：登录网址与凭证只留在内存，等待期间与登录成功后都不写入运行记录；看板不解析、不保存、不代填 token；登录成功不自动上传（npm 一步保持失败态，需点重试）。

#### 正常流程

##### SC-06 登录npm面板展示网址登录成功展示账号且网址不落盘

场景：凭证失效失败区点「登录 npm」，登录先挂起（网址已交出），断言面板与隐私边界后放行闸门（模拟浏览器登录完成、npm 退出 0），随后 whoami 恢复已登录。实现前红灯：失败区无「登录 npm」主入口（计数 0 ≠ 1），后续交互无法发生。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs",
  "method": "testLoginPanelShowsUrlAndAccountWithoutPersisting"
}
```

##### SC-07 登录成功后重试只补npm一步并发布成功

场景：同 SC-06 完成登录后点「重试」，重新检查（此时已登录）与二次确认后从 npm 一步继续，重试 publish 回落内置模拟仓库（上传成功）。实现前红灯：失败区无「登录 npm」主入口（计数 0 ≠ 1）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs",
  "method": "testRetryAfterLoginRunsNpmStepOnly"
}
```

#### 异常流程

##### SC-08 登录等待中取消回到失败终态且可再次登录

场景：登录面板等待期间点「取消」（登录进程经终止信号结束）。实现前红灯：失败区无「登录 npm」主入口（计数 0 ≠ 1）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs",
  "method": "testLoginCancelReturnsToFailedTerminal"
}
```

##### SC-09 登录命令失败如实展示报错并提示终端登录

场景：npm login 非零退出且未交出登录网址（输出 npm 报错行）。实现前红灯：失败区无「登录 npm」主入口（计数 0 ≠ 1）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs",
  "method": "testLoginFailureShowsNpmErrorAndTerminalHint"
}
```
