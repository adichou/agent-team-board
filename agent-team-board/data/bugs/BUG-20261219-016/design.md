# 设计 — BUG-20261219-016 定时任务静态检查段直启 eslint 报 spawn eslint ENOENT：lint 步骤应改回经 npm run 执行，上报收口 lint 也应经 i_stackOf 取栈对象调用

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261218-006（技术栈单文件接入：覆盖率运行与覆盖率表提取走栈目录；已 `atb show` 核验存在，状态 merged）

该需求规格 SPEC-03 把定时任务静态检查段从「固定 `npm run lint`」改为「栈 `lint` 方法返回的脚本步骤（同一脚本、不经 npm 包一层）」。改动前经 npm 执行，npm 会自动把项目的 `node_modules/.bin` 加进子进程 PATH，所以找得到 eslint；改动后直接启动脚本拆出的裸命令，这个前提消失了，缺陷随之暴露。

## 根因分析

lint 命令的生产方是 `scripts/lib/stack-support/js/lintest-info.mjs`（TS 栈复用同一实现）：

- `f_lintStepOf(root)` 读 `package.json` 的 lint 脚本，经 `f_scriptStep` 拆成裸命令 `{ command, args }`，本项目得到 `eslint . --max-warnings 0`（`lintest-info.mjs:141-142`）。
- `i_lint({ root })` 原样返回这个裸命令（`lintest-info.mjs:176-180`）。

两个消费方的用法不同：

| 消费方 | 取命令方式 | 实际执行 | 结果 |
| --- | --- | --- | --- |
| 定时任务静态检查段（`cron-tasks.mjs:2259-2274`） | 经 `i_stackOf` 取栈对象，调 `stack.lint({ root })`，把返回值直接交给 `f_spawnSegment` | `spawn('eslint', ['.', '--max-warnings', '0'])` | `f_spawnSegment` 只传 `cwd` 与 `detached`、不改 PATH（`cron-tasks.mjs:1859`），子进程 PATH 里没有 `node_modules/.bin`，报 ENOENT |
| 上报收口（`worktree-verification.mjs:235`、`:309`） | 没有取栈对象的 `lint`，直接写死 | `npm run lint` | 能跑，但与定时任务是两套口径，也不符合「测试执行一律经 `i_stackOf` 取栈对象再调方法」的约定 |

同一文件里的覆盖率命令（直启 `node`）和 Swift 栈 lint（直启 `swift`）没出问题，是因为 `node`、`swift` 都是全局命令；只有 eslint 这类只装在项目本地的命令会暴露。

为什么当时没测出来：REQ-20261218-006 的定时任务用例用的是放在 PATH 上的 eslint 替身，替身能被找到，真实项目「eslint 只在 `node_modules/.bin`」的形态没有被覆盖。

## 方案

人工已确认的方向（2026-12-19 讨论）：lint 改回经 `npm run` 执行；所有对测试用例的执行都应经 `scripts/lib/stack-support/lang-router.mjs` 的 `i_stackOf` 取对应栈实例，再调用相应方法。

1. **`lint` 方法返回 `npm run <脚本名>` 形态**（`stack-support/js/lintest-info.mjs`，TS 栈复用）：返回 `{ command: 'npm', args: ['run', 'lint'] }` 一类可直接执行的步骤；清单没有 lint 脚本时仍返回 `unavailable`。执行时 npm 负责把 `node_modules/.bin` 加进 PATH，脚本里的 `&&`、环境变量等写法也能照常生效。Swift 栈 `lint` 返回的是 `swift build` 之类全局命令，本单不改。
2. **定时任务静态检查段**（`cron-tasks.mjs`）：调用方式不变（经栈对象调 `lint`），只是拿到的命令变成可直接执行的形态；多栈去重键随新形态调整（同一 `npm run <脚本名>` 只执行一次）。
3. **上报收口的 lint**（`worktree-verification.mjs`）：把写死的 `'npm', ['run', 'lint']` 改为经 `i_stackOf` 取栈对象、调 `lint` 方法取步骤后执行；`unavailable` 时沿用现有「清单有 lint 脚本才跑」的跳过行为。合回前验证与人工重新复验两条路径同步修改。
4. **用例回退**：REQ-20261218-006 为 SPEC-03 修订过的定时任务用例（断言 `eslint` 命令、使用 eslint 替身的 `cron-rerun-paths-bug-20261204-006`、`cron-rerun-timeout-bug-20261204-006`、`cron-duration-qa-branches-bug-20261204-007` 等）按新命令形态修订；新增本单红灯用例覆盖「eslint 只在项目本地」的真实形态。具体清单在分析 / 开发阶段用 `grep` 核对后补全，以上文件名为登记时的初步定位。
5. **覆盖率测试段不改**：仍是直启 `node`（全局命令，未出问题），REQ-20261209-001 的两段编排保持。

不在本单范围（另行立项）：`case-run.mjs`、`refine-verification.mjs`、`confirm-store.mjs` 等 9 个文件直接 import 栈目录文件、未经 `i_stackOf` 的写法，属于「全部调用方迁移到路由」的整体需求，改动面大，单独立项。

**开源选型（REQ-20260909-015）**：本单只改既有代码里命令的形态与取用方式，不新增依赖、不需要引入开源库，不创建 licenses.md。

## 风险与边界

- **与 REQ-20261218-006 SPEC-03 冲突**：该规格写明「不经 npm 包一层」，本单按人工决策改回经 npm 执行，是对该规格的修订；该需求的文档不改写历史，由本单 design 留痕。
- **用例回退面**：REQ-20261218-006 修订过一批定时任务用例，本单要再改回来，改动集中在 `scripts/tests/ui/tasks/` 与 `scripts/tests/bin/tasks/`；遗漏会在全量测试里跑红，上报时以关联用例与 lint 为准，另建议人工跑一次全量确认。
- **多栈去重**：改成 `npm run <脚本名>` 后，两个栈的 lint 脚本若名字相同会被视为同一步骤只跑一次——与原「命令 + 参数」去重在常见项目里结果一致；脚本名不同仍各跑一次。
- **启动失败的落账口径不变**：npm 自身找不到等启动失败仍按「环境级启动失败」处理（失败落账、不自动提 Bug），只是不再因为找不到 eslint 触发。
- **Windows（已知限制，本单不处理，未在 Windows 上实测）**：Windows 上 npm 的可执行文件是 `npm.cmd`，不是 `npm.exe`。Node 的 `spawn('npm', …)` 不开 shell 时找不到 `.cmd` 文件，较新版本的 Node 出于安全原因（CVE-2024-27980 的修复）还要求 `.cmd` / `.bat` 必须经 shell 启动，否则直接报错。本仓库全部源码里没有任何 `npm.cmd` 或开 shell 启动 npm 的处理（`grep` 核对），也就是说 Windows 上凡直接 `spawn('npm', …)` 的地方（上报收口的 `npm run lint`、`npm install`、发布的 `npm pack` 等）在 REQ-20261218-006 之前就存在同样的问题，不是本单引入。本单恢复到改动前的形态，不新增平台分支；Windows 是否属于支持平台、要否统一加兼容（例如 Windows 上用 `npm.cmd` 并经 shell 启动），需要人工确认后另行立项。
