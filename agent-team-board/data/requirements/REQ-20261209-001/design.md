# 设计 — REQ-20261209-001 定时测试改为分步编排：先跑 lint，通过后再跑 test:coverage，恢复分支覆盖率采集

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

定时测试目前只执行一条 `npm test`（scripts/lib/cron-tasks.mjs 的 f_executeRun），lint 靠它的 pretest 钩子顺带跑，输出混在一段里，只能靠文字特征猜阶段分界。REQ-20261203-003 的分支覆盖率采集依赖测试命令带 Node 覆盖率参数；BUG-20261204-005 把参数从 `npm test` 挪到 `npm run test:coverage` 后，采集前提悄悄失效，每轮都「本次未采集到分支覆盖率」，下降告警随之失灵。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

本单不引入新的开源库：改动是把既有的 `liteChildProcess.spawn` 单进程编排改两次受控调用，用到的 cron-parser、litenvi-node 门面都是既有依赖，无合适现成库承担「项目自身脚本的顺序编排」这一业务职责。

**编排改造（scripts/lib/cron-tasks.mjs，f_executeRun 内）**：

1. 读 `${projectRoot}/package.json` 的 `scripts`，判定 `lint` 与 `test:coverage` 是否配置（fs 走 lite-fs 门面，未 mock 时透传原生）。缺失即按对应规格落失败账本并提 Bug，不 spawn 任何进程（SPEC-04 / SPEC-05）。
2. lint 段：`liteChildProcess.spawn('npm', ['run', 'lint'], { cwd: projectRoot, detached: 同现状 })`，等待 close；退出码非 0 走 SPEC-02 失败分支（摘要、阶段、提 Bug 口径同 README）。输出仍按 OUTPUT_MAX_CHARS 保存，但 lint 失败不再依赖「无 TAP 汇总」猜测——进程边界即结论（BUG-20261201-003 的「无法判断」分支在两段编排下不再有 lint/测试混流的形态，截断只影响保存与展示）。
3. 测试段：lint 退出码 0 后 spawn `['run', 'test:coverage']`；TAP 解析、失败归属、失败重跑、覆盖率与耗时采集全部沿用现有逻辑，只是输入源变为本进程输出（SPEC-03 的采集前提因此恢复）。
4. 阶段进度：lint 进程 close 即「静态检查」结论点，测试进程 spawn 即「全量测试」开始点——不再依赖 `f_isNpmTestBanner` / 「TAP version 13」文字特征识别分界（REQ-20261204-001 的阶段数据结构、落账节奏、终止语义不变，SPEC-06）。
5. 人工终止 / 服务关停沿用 f_ACTIVE 句柄的整组终止；handle.child 随两段推进先后指向当前子进程。

**文案（scripts/web/i18n.js）**：任务卡片说明「任务类型固定为「跑自动化测试（npm test）」…」改为「任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」…」，中英文同步，改后跑 i18n 相关测试。

**用例影响**：既有替身用例按「两段化」修订——npm 替身按 argv 分支回应（`['run','lint']` 段 / `['run','test:coverage']` 段）、世界内补 `/mock/project/package.json` 种子、命令断言改为两段序列；逐条清单见条目 test-cases.md「既有用例影响」。本需求不改 `npm test` 本身，`scripts/tests/config/package.test.mjs` 的护栏用例不动。

## 风险与边界

- 两段之间没有清理动作：lint 与测试是两个独立 npm 进程，失败重跑仍只重跑测试段的 `node --test`（不变）。
- `package.json` 缺失或损坏（JSON 解析失败）按「没有配置脚本」处理，走 SPEC-04 分支，不猜默认值。
- 项目用非 eslint 的 lint 工具时按退出码判定，输出摘要逻辑（取 error 行）照旧适用（SPEC-01 的既有口径）。
- 运行中 `package.json` 被改：判定发生在本轮启动前，跑中的轮次不受影响，下一轮按新配置判定。
- 真实执行用例（SPEC-07）受 refine 核验 60 秒窗与「全量套件套娃执行」限制，落在一个临时夹具项目上真实执行 npm 与两个脚本，契约（脚本名、覆盖率参数、真实输出）与本仓库一致；详见 test-cases.md 的用例说明。

## 实施记录（开发轮，2026-12-10）

**已实现的改动（全部在工作区，随收口提交）：**

- `scripts/lib/cron-tasks.mjs`：
  - 新增 `f_readPackageScripts`（读项目 package.json 的 scripts；缺失或 JSON 损坏按「没有配置脚本」处理）与 `f_spawnNpmSegment`（一段 npm 进程的受控 spawn 与等待，两段共用；detached 独立进程组与 `handle.child` 指向当前子进程的语义不变）。
  - `f_executeRun` 改为分步编排：先查脚本配置——缺 lint 记失败、不 spawn 任何进程（同轮缺 test:coverage 时两个提示一并出现，只提一个 Bug）；lint 段退出码非 0 即静态检查失败，测试段不启动、不重跑、自动提 Bug（输出截断只影响保存与展示，归因仍确定，正文不带「测试未运行」字样）；仅缺 test:coverage 时 lint 照常先跑并按通过收尾，随后记失败提 Bug，不回退 `npm test`；两段齐全时 lint 通过即结算「静态检查」阶段并即时落账「全量测试」进行中，再 spawn 测试段。测试段的 TAP 解析、失败归属、重跑、覆盖率与耗时采集沿用既有逻辑，输入源改为本段输出；启动失败、测试段输出截断且无用例行（如实记「无法判断」）等既有分支保留。
  - 删除 `f_isNpmTestBanner` 与输出逐行分界判定（阶段分界改按进程边界，SPEC-01/06）。
  - `f_ensureAutoBug` 增加 `missingNotes`（脚本缺失）与 `lintTruncated`（lint 输出截断）两种正文形态；「测试未运行」一行的话术从「npm test 前置检查」改为「lint 进程（npm run lint）」，去重判据（正文含「测试未运行」/「输出截断：」）不变，脚本缺失与 lint 失败共用同一条 Bug 规则（不重复提单）。
- `scripts/web/app.js` + `scripts/web/i18n.js`：卡片说明第一行改为「任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。」，英文词条同步（`The task type is fixed to "lint first (npm run lint), then run the coverage-enabled full test suite (npm run test:coverage)"; custom commands are not accepted.`）。i18n 专项测试（scripts/tests/ui/i18n/）4 条全过。

**验证结果：**

- 本单 10 条新用例（两个 ui 文件 + 真实执行 bin 文件）全部通过；修订过的既有用例文件里，cron-stage-marker / stage-view / stage-run、run-failure、coverage-duration / coverage-qa、truncated-output SC-TR-01/02、stage-verdict、failure-attribution / message / variants、rerun-paths / timeout、auto-bug-return、manual-dev ×3、duration ×2、tasks-result 系列、footer ×2、关停清理（shutdown-cleanup）等全部通过。
- lint：本单改动文件（cron-tasks.mjs、app.js、i18n.js 与三个新测试文件）零诊断；工作区分支基线上另有 35 条与本单无关的既有诊断（12 个测试文件，dev 上同批文件为 0 诊断，其中 cron-stage-qa 的 setImmediate 一条是分析修订把 queueMicrotask 改成 setImmediate 时带入的），未动、不在本单修改范围。

**交回分析（用例修订矛盾，开发不能自行改用例）：**

11 条修订后的既有用例自身矛盾、在任何符合规格的实现下都无法通过，已写进 run 目录 evidence.md 并按 worker-spec 交回分析：cron-stage-qa SC-13 / SC-15 / SC-17 / SC-21 / SC-24、cron-run-trigger SC-CR-03、cron-run-now SC-MR-06、cron-truncated-output SC-TR-03、cron-abort-group-kill SC-BUG6-01、cron-shutdown-paths SC-BUG6-QA05 / QA06。矛盾集中在三类：替身闸门的第一段现在是 lint 进程而命令断言仍按旧单进程写；「未记录」态已被本单设计取消但 SC-21 仍断言它；SC-TR-03 同时要求 lint.ok=false、界面不显示 lint 失败提示、Bug 正文不含「测试未运行」而正文里的结果摘要行又必然含它。

**交回分析续轮（run-20261210-072428-9c67，2026-12-10）：** 11 条矛盾用例已在工作区逐条修订（用例名 / 函数名不变，改到与 SPEC-01/02 及各文件自己的替身装配一致；逐条说明与实测见 test-cases.md「第 2 次交回分析修订」），六个测试文件全部通过、定向 lint 0 诊断；附随把 cron-stage-qa 替身的 spawnError 派发从 setImmediate 恢复为 queueMicrotask，清掉上一轮分析带入的那条 lint 诊断。实现文件未动。

**复工核验轮（run-20261210-898，2026-12-10）：** 实现未重写，与已确认规格逐项核对一致。本单 10 条 SC-2S 用例（3 个文件）与 6 个被修订测试文件（合计 40 例）复跑全绿；本单改动文件与 6 个修订文件定向 lint 0 错误 0 警告。全仓 lint 的 34 条错误全部位于分支基线上 12 个本单未触碰的他单测试文件——这些文件在本分支最后一次同步 dev 之后已由 dev 的 REQ-20261208-005 / 006 等提交重写修复（dev 上同批文件 0 诊断），report 同步 dev 后即消除，本单未改动它们。

**复工核验轮续（同日，dev 同步与交回分析）：** 上报时同步 dev 与 8 个本单已修订用例文件内容冲突（dev 侧为 REQ-20261208-006 的页面时钟统一与调度器重写）。已按系统指示在工作区解决全部冲突：保留本单已确认的两段编排断言值、采纳 dev 的 pageClock 装配与状态轮询结构，并把本单 2 个新测试文件迁到统一时钟口径（断言值未动）。合并后复跑：本单 10 条 SC-2S 用例与 8 个解冲突文件全绿；cron 相关 37 文件 182 例中 19 例失败——18 例为 dev 调度压缩后「终态晚于账本行一个事件轮」的观察时序（需把直接断言改为等价轮询，预期值不变）、1 例为 dev 新增 tick-idle 用例替身缺脚本种子。探针实测证明实现本身正确（调度触发 251ms 内正确落 failed、两段编排与摘要全对）。这些修复都要改已确认用例正文，按用例保护口径只能由分析轮修订登记，已交回分析（证据见 run-20261210-898/evidence.md）。
