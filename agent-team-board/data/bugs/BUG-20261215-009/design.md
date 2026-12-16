# 设计 — BUG-20261215-009 发布到 npm 时登录凭证失效只报 404：无登录态预检、文案误导、无看板内登录入口

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261201-010（编号已经 `atb list` 核验真实存在）。该需求引入「发布到 npm」这一步与它的失败分类：实现（scripts/lib/build-publish.mjs `f_publishNpm`）只区分三类——两步验证被拒（EOTP，REQ-20261210-005 后来补的识别）、结果不明（网络类错误，转对账）、其余一律按「仓库明确拒绝」透出 npm 报错行。登录凭证失效落进「其余」，既没有专门的识别与文案，动作清单里也没有登录态检查；REQ-20261210-005 的网页验证面板只在 EOTP 时出现，凭证失效这一更常见的情况没有看板内入口。

## 根因分析

以当前 dev 工作区源码为准，核对了四处：

1. **发布前不查登录态。** 动作清单七步（`f_STEP_KEYS`：main-test / writeback / pack / push-main / push-dev / released / npm）与 `i_start` 的预检都不执行 `npm whoami`；发布运行日志（`~/.npm/_logs/2026-12-14T23_52_27_852Z-debug-0.log`）显示流程一路跑到 `PUT https://registry.npmjs.org/agent-team-board` 才失败。
2. **失败分类没有「凭证失效」一类。** `f_publishNpm`（build-publish.mjs 约 375–400 行）：`pub.status!==0` 且不匹配 `f_NPM_UNKNOWN_RE` 时，只有 `f_isEotp` 命中才走验证面板，其余直接 `npm 发布失败：${f_npmReason(pub.stderr)}`。本次 stderr 是 `npm error code E404`，命中「其余」。
3. **npm 用 404 掩盖鉴权失败。** npm 官方仓库对带失效 token 的发布请求返回 `404 Not Found - PUT …`（不是 401），所以单看 404 无法与「包真的不存在」区分，必须配合登录态查询（`npm whoami` 回 `E401`）才能定性。只有完全不带 token 时 npm 才报 `ENEEDAUTH`。
4. **看板没有登录入口。** 现有的终端化执行只用于网页验证（`i_startNpmWebAuth`，`script -q /dev/null npm publish … --browser=false`），前提是 `otpRequired` 标记（`f_otpTargetRun` 校验）；凭证失效的运行没有这个标记，验证面板不会出现。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可与 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

方向（细节待开发阶段按确认用例落实，以下为登记时的分析，不是已定实现）：

- **登录态检查**：在 npm 发布将要使用的仓库上执行 `npm whoami --registry <仓库>`。退出 0 → 已登录（stdout 即账号名）；`E401` / `ENEEDAUTH` → 未登录或凭证失效；其余（网络类等）→ 未能确认。入口位置见「风险与边界」第 1 条，待人工确认。
- **失败分类**：`f_publishNpm` 的「其余」分支里，先看 stderr 是否 `ENEEDAUTH` / `E401`；不命中且是 `E404` 时补一次登录态查询，查询答复「未登录」才定性为凭证失效。定性后 npm 步骤带 `authRequired` 标记（与 `otpRequired` 同构：持久化、失败终态、版本保持已发布、重试资格不变），运行错误 `kind: 'npm-auth'`。
- **登录入口**：复用网页验证的终端化机制执行 `npm login --registry <仓库> --browser=false`，从输出解析登录网址（与 `f_authUrlOf` 同构，另写登录网址的解析式），网址只存内存、不落盘；退出 0 即登录完成，随后 `npm whoami` 取账号名展示。看板不接触 token，凭证由 npm 自己写进 `~/.npmrc`。只挂在两类场景：运行因 `authRequired` 失败（有运行编号，登录后「重试」只补 npm 一步，沿用已成功步骤不重做的规则）；自动检查报未登录（没有运行，只展示网址与结果）。
- **前端**：自动检查结果区加「npm 登录态」一行；发布页签失败区在 `authRequired` 时渲染「登录 npm」主按钮与明确文案；登录面板与网页验证面板共用状态接口附带返回网址的做法。
- **不引入新的开源库**：登录态查询与登录都直接调用本机 npm，伪终端沿用系统 `script` 命令，无进程内 PTY 库需求（与 REQ-20261210-005 同口径）。

## 风险与边界

1. **待人工确认 — 登录态检查放在哪。** 两个位置：①「发布」前的自动检查（EXPECT-01 的写法，推荐）：未登录时动作清单一步都不跑，不会出现「版本已置已发布、只剩 npm 没传」的半成品状态；代价是每次发布多一次 `npm whoami` 网络请求，且检查通过后到 npm 一步之间 token 仍可能失效（所以 npm 一步失败时的分类仍要做，两者是互补不是二选一）。②只放在 npm 一步执行前：改动小，但六步照跑。请在接受时表态。
2. **`npm login` 在伪终端下的实际输出需实测。** npm 10.9 的 `--browser=false` 行为：打印「Login at: <网址>」后仍提示「Press ENTER to open in the browser…」并等待回车，看板需在解析出网址后向子进程 stdin 写入换行（`--browser=false` 下回车不会真的开浏览器，只是继续轮询）。本机 npm 版本、账号 2FA 设置都会影响输出，开发阶段先用真实账号跑通再写用例断言，不用猜测的输出格式写死用例。
3. **仓库口径。** 登录态检查与登录必须针对 `package.json` 的 `publishConfig.registry`（没有时沿用项目 npm 配置），不能被本机默认镜像（如 `registry.npm.taobao.org`）误导——镜像站的登录态与发布无关。
4. **不改既有口径。** EOTP 验证面板、结果不明 / 待核对对账（REQ-20261127-003）、重试预查（BUG-20261210-005）、完整 stderr 留痕（BUG-20261210-004）全部保持；本单只在「仓库明确拒绝」里新拆出「凭证失效」一类并补登录入口。
5. **隐私边界。** 登录网址、账号名以外的任何凭证都不落盘；账号名可展示（`npm whoami` 的公开结果）。看板不读、不写、不展示 `~/.npmrc` 内容。
6. **非 npm 仓库。** 发布到其他兼容仓库（如 GitHub Packages、私有 registry）时 `npm whoami` / `npm login` 的行为可能不同；本单只保证 npm 官方源，其余仓库按「如实反馈 npm 输出」兜底，不做专门适配。

## 实施记录（2026-12-15，dev-11）

按 AI 分析确认的 9 个用例实现，验证只跑 lint 静态扫描与本单关联用例（v2 口径）。

**口径落定（风险 1）**：登录态检查放进「发布前的自动检查」（EXPECT-01 确认口径，已确认用例 SC-01～03 即按此驱动）；npm 一步失败时的凭证分类照做（SC-04 / 05），两处互补——预检未登录时动作清单一步都不跑；检查通过后 token 再失效由失败分类兜底。预检查询无明确答复按「未能确认，登录态未知」的提醒口径放行不阻断（SC-03）。

**后端（scripts/lib/build-publish.mjs）**：

- `f_npmWhoamiState`：在发布仓库上执行 `npm whoami --registry <仓库>`（经 f_npmExec 命令门面，命令账本可观测；30 秒短超时，预检不因网络悬挂拖住检查）。三态：退出 0 → 已登录（stdout 即账号）；错误码词 `E401` / `ENEEDAUTH`（f_NPM_AUTH_CODE_RE）→ 未登录；其余（网络类）→ 未能确认。只查询，不改写 `~/.npmrc`。
- `i_precheck` 新增「npm 登录态」检查项（仅 `publishConfig.registry` 配置了的项目）：已登录 ✓（明细含账号）、未登录 ✕（明细 `npm 未登录或登录凭证已失效（仓库：<地址>）`，检查行带 `authLogin` 标记供前端渲染「去登录」）、未能确认 △（advisory，不阻断）。
- `f_publishNpm` 凭证分类（EXPECT-02）：EOTP 识别先于新分类（既有口径不变）；错误码直接是 E401 / ENEEDAUTH 即定性凭证失效；报 E404 时单看输出与「包不存在」不可区分，补一次登录态查询、答复「未登录」才定性，不臆断。定性走 `f_markNpmAuth`：npm 步骤带 `authRequired` 标记（与 `otpRequired` 同构：持久化、失败终态、版本保持已发布、重试资格不变）、运行错误 `kind: 'npm-auth'`、完整原始 stderr 留痕（BUG-20261210-004 口径不变）、文案 `npm 发布失败：未登录或登录凭证已失效（仓库：<地址>），请登录后重试`。`i_verifyNpmOtp` 的验证码重试路径不扩大改动（test-cases.md 未覆盖范围 4 口径，沿用如实透出兜底）。
- 看板内登录（EXPECT-03）：`i_startNpmLogin` / `i_cancelNpmLogin` / `i_npmLoginStateOf`——复用网页验证的终端化机制（`script -q /dev/null npm login --registry <仓库> --browser=false`），解析出 `Login at: <网址>` 后向子进程 stdin 写入换行（design.md 风险 2 实测形态）；网址只存内存（`f_npmLogins`），取消（SIGTERM）即清除，等待上限沿用网页验证配置项与缺省值；退出 0 后 `npm whoami` 取账号名展示，非 0 退出如实反馈去网址行的 npm 报错。登录不写任何运行记录（失败区运行保持失败终态，重试只补 npm 一步）；仓库口径优先运行记录的发布仓库，其次 `publishConfig.registry`。`f_npmExec` 加可选 `timeoutMs`（缺省 600000 不变）。
- 开源选型：不引入新库（自研理由——登录态查询与登录直接调用本机 npm，伪终端沿用系统 `script` 命令，无进程内 PTY 需求，与 REQ-20261210-005 同口径；未创建 licenses.md）。

**接口（scripts/lib/build-publish-api.mjs）**：`GET /api/build-publish/run/<id>/login-state`（只读，登录网址与结果只在内存）、`POST …/login`（发起）、`POST …/login-cancel`（终止登录进程，不改写运行记录）。

**前端（scripts/web/actions/build.mjs、scripts/web/build.js）**：

- actions：`authTargetRun`（authRequired 的失败运行）、`doNpmLogin`（失败区「登录 npm」与检查弹窗「去登录」两个挂靠，弹窗登录存 flow、不挂靠运行记录）、`doNpmLoginCancel`、`closeNpmLoginPane`；`loginPoll` 100ms 一轮读登录状态接口（网址要在等待上限内呈现，沿 otpPoll 模式），离开发布步 / 切版本 / 切项目停轮询。
- build.js：检查弹窗「npm 登录态」行三态（✓ 账号 / ✕ +「去登录」/ △ 登录态未知）；失败区 authRequired 分支——红字 `✕ npm 上传未完成：<服务端凭证失效文案>`、灰字「登录只在本机完成 npm 登录，不会上传；重试只补做 npm 一步」、主按钮「登录 npm」、「重试」「查询版本」兜底入口沿用既有文案；登录面板三态（等待：`请在浏览器打开下面的网址完成 npm 登录` + 只读网址 + 复制 + 取消；成功：收起为一行 `登录成功（账号：<whoami 结果>）`，npm 一步保持失败态需点重试；失败：npm 报错原文 + 改在终端执行 `npm login --registry=<仓库>` 指引 + 关闭）。检查中占位按钮不再复用主按钮 id（bldRelGo），检查终态才出现主按钮——按可见等待 #bldRelGo 的用例不再命中「正在检查」过渡态。
- 网页验证面板（EOTP）与登录面板互斥：两面板由不同失败标记（otpRequired / authRequired）驱动，同一 npm 步骤只会带其一。

**i18n（scripts/web/i18n.js，BUG-20260912-001 中英同步）**：EN 静态词条 13 条（检查行名称与三态静态词、去登录 / 登录 npm、面板说明与状态词、复制反馈、终端指引静态段）+ EN_DYNAMIC 5 条（已登录（账号：◇）、npm 未登录或登录凭证已失效（仓库：◇）、npm 发布失败：未登录或登录凭证已失效（仓库：◇），请登录后重试、npm 登录未完成：◇、（账号：◇））；动态键按键长降序编译，整句优先于既有「npm 发布失败：◇」短模板命中。

**遗留说明（如实）**：`npm login` 在伪终端下的完整真机交互（真实账号 + 2FA 设置各异）未在本单重测——无真机账号操作环境；实现按 design.md 风险 2 的既有实测记录（npm 10.9 `Login at:` + `Press ENTER` 形态）落定，无网址 / 非零退出形态有如实兜底提示（SC-09）。预检「去登录」点击后的面板交互按 EXPECT-03「未挂靠运行时只展示网址与结果，不产生运行记录」实现，test-cases.md 未覆盖范围 1 的交互用例待后续补登记。

**验证记录**：`node --test scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs` 9/9 绿（单跑连续 6 轮全绿；与 npm-otp-req-20261210-005 同族并行跑 21/21 绿）；关联既有用例全绿——npm-otp 12、publish-reconcile 5、publish-npm-req 9、main-test-precheck 4、build-local-deps 15、dep-versions 9、publish-writeback-order 9、publish-version 32、publish-push 17、i18n-wiring 4、build-i18n 10；`npm run lint` 0 错误 0 警告（未调整任何规则 / 配置 / 忽略项）。

**复工复验记录（2026-12-16，dev-i1）**：上一轮（dev-11）上报后人工退回已计划重排，改动完整停放在本工作区分支（领先 dev 7 个提交，与 dev 同步无冲突），本轮未改代码、未删改用例，按 v2 口径复验全部通过：`npm run lint` 0 错误 0 警告；本单用例单跑 2 轮均 9/9 绿；与 npm-otp-req-20261210-005 同族并行 21/21 绿；11 个关联既有用例文件合并跑 126/126 绿。
