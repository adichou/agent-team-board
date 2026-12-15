# 设计 — BUG-20261215-010 npm 两步验证「浏览器验证」立即失败：script: tcgetattr/ioctl: Operation not supported on socket（stdin 为套接字），且误报为账号不支持

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261210-005（编号已经 `atb list` 核验真实存在）。该需求的网页验证入口 `i_startNpmWebAuth`（scripts/lib/build-publish.mjs 约 473 行）用 `liteChildProcess.spawn('script', […], {cwd, encoding})` 启动 `script`，没有指定 stdio，走 Node 默认的管道；并用 `--browser=false` 让 npm 只交出网址。验证用例（scripts/tests/ui/build/npm-otp-req-20261210-005.test.mjs `f_installScriptNpm`）在 `script` 命令边界注册了用户级假命令，真实 `script` 从未被执行，stdin 形态问题在测试里不可见。

## 根因分析

以当前 dev 工作区源码与本机实测为准：

1. **Node 的 `'pipe'` 在 macOS 上是 Unix 套接字对，不是普通管道。** `child_process.spawn` 默认 stdio 为 `'pipe'`，libuv 用 `socketpair(AF_UNIX)` 实现。所以 `script` 的标准输入是一个套接字。
2. **新版 macOS 的 `script` 对这类 stdin 直接报错退出。** macOS 27.0.1 的 `script`（shell_cmds-334）启动时对自己的 stdin 调 `tcgetattr` / `ioctl(TIOCGWINSZ)`，失败且错误码不是 `ENOTTY`（不是终端）时就 `err` 退出；套接字上的错误码是「Operation not supported on socket」，所以看到的就是这条报错。普通管道 / `/dev/null` 上的错误码是 `ENOTTY`，被容忍。实测（Node 22.12.0 spawn）：

   | 子进程 stdin | 结果 |
   | --- | --- |
   | 套接字 | `script: tcgetattr/ioctl: Device not configured`，退出 1 |
   | `'pipe'`（默认） | `script: tcgetattr/ioctl: Operation not supported on socket`，退出 1（与看板报错逐字一致） |
   | `'ignore'`（`/dev/null`） | 正常，退出 0，输出 npm 结果 |

3. **`script` 不需要看板的输入。** 它的职责只是给 npm 分配伪终端并把 npm 的输出转给看板；网页验证期间 npm 不需要键盘输入——npm 10.9 的 `lib/utils/open-url.js` 在 `--browser=false` 时直接打印网址并跳过「按回车打开浏览器」的读取。所以 stdin 设为不接管不影响功能，实测 `script … </dev/null` 下 npm 正常运行到结束。
4. **文案误判。** `i_startNpmWebAuth` 收尾（约 506–512 行）在非零退出且没有解析到网址时，一律附「该账号可能仅支持验证器验证码」；`script` 自身失败（npm 未启动、无 npm 输出）与「npm 被启动但没有网址」被混为一谈。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可与 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

- **启动方式**：`i_startNpmWebAuth` 里 `spawn('script', …)` 显式指定 `stdio: ['ignore', 'pipe', 'pipe']`——`script` 的 stdin 接 `/dev/null`，输出仍由看板读取。同一改法适用于后续复用该机制的入口（BUG-20261215-009 的「登录 npm」）。
- **文案分流**：非零退出时先判断「npm 是否被启动」——输出里没有任何 npm 标识（没有 `npm` 字样 / 没有 `npm error` / `npm notice` 行）且 stderr 以 `script:` 开头时，按「终端包装命令启动失败」给出明确提示与终端替代做法；npm 已启动但无网址时才保留「该账号可能仅支持验证器验证码」。
- **用例**：既有 12 例用例全部在 `script` 命令边界打桩（`f_installScriptNpm`，7 处调用），没有任何一例执行真实 `script`，spawn 选项是否正确在测试里不可见——这是本 Bug 逃逸的直接原因（`npm` 是外部依赖，打桩合理；`script` 能否启动取决于看板自己的 spawn 方式，正是坏掉的那一行）。本单补一条走真实 `script` 的冒烟用例：**不打 `script` 的桩**，改为在夹具目录放一个名为 `npm` 的可执行脚本并前置到子进程 `PATH`（打印验证网址后按闸门退出 0），让真实 `script` 与看板真实的 spawn 路径都被执行，仍只有 npm 是替身。断言：验证网址出现在面板、运行成功、命令账本里 `script` 调用恰一次。该用例在修复前必须红灯（真实 `script` 以 `tcgetattr/ioctl` 退出、无网址），作为本单的复现证据。落位与写法按 ATB 测试用例编写规范，开发阶段先在本机跑通夹具再定稿。
- **规格修订**：REQ-20261210-005 的 SC-6 把「无网址且非零退出」一律归为「账号可能仅支持验证器验证码」，本次故障在规格上是合规行为、在事实上是误报。本单 README EXPECT-01 已把两种情况拆开（`script` 启动失败 / npm 已启动但无网址），本单用例按新口径立例，SC-6-01 既有用例不改（它验证的仍是「npm 被启动但无网址」形态，与新口径一致）。
- **不引入新的开源库**：仍用系统 `script`，不引入 node-pty 等进程内 PTY 库（与 REQ-20261210-005 的选型一致）。

## 风险与边界

1. **系统版本差异。** 旧版 macOS 的 `script` 对套接字 stdin 只静默忽略，所以 REQ-20261210-005 落地时在旧系统上可能可用；本单的改法在旧版上同样成立（`/dev/null` 一直是被容忍的形态），不引入版本判断。
2. **真实网页验证需实测。** 修复后要用真实账号完整走一次「点浏览器验证 → 出网址 → 浏览器完成安全密钥 → npm 自动上传」，确认 `script` 在 stdin 为 `/dev/null` 且长时间等待（分钟级）时保持运行、超时与取消的信号终止仍然生效。实测只能在开发阶段做。
3. **Linux 的 `script`。** 实现 `stdio` 改法对 Linux 的 util-linux `script` 同样安全（它从不依赖 stdin），但本单只承诺 macOS 实测，Linux 不做额外验证。
4. **文案判定依据。** 「npm 是否被启动」以输出里是否出现 npm 标识为准，是启发式；拿不准时退回现行文案（如实透出输出），不做更强的推断。
5. **当前运行中的看板服务**来自 REQ-20261214-007 的条目工作区（`agent-team-board-worktrees/REQ-20261214-007/scripts/server.mjs`，2026-12-14 启动）。本单修复合入后需重启服务才生效。
