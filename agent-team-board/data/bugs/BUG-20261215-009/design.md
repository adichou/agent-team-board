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
