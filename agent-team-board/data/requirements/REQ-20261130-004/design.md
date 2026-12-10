# 设计 — REQ-20261130-004 支持定时任务立即运行

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

维护者想在看板上点一下，就让某条定时任务立刻按完整流程跑一次（刚改完配置想验证，或排查失败后想重跑）。现在定时任务只会到点自动触发，手动在终端跑测试的结果又不进看板。本单要加一个「立即运行」入口，并让这次运行在账本和结果区里能和到点运行区分开。本轮只补文档、测试与界面演示，不实现业务；下文的文件名是分析时读到的现状，供开发定位。

## 方案

### 一句话

给服务端加一个「让某条任务现在跑一次」的接口，页面任务行加一个按钮调用它；接口先做和到点触发相同的空闲判断，能跑就调用现有的启动函数，并给这次的运行记录打上「手动触发」标记。执行流程本身一行不改。

### 改哪里（影响面）

1. **服务端执行模块** `scripts/lib/cron-tasks.mjs`：新增一个内部函数「立即运行」：
   - 先读账本，已有 `running` 记录就拒绝（原因「定时测试运行中：<任务名>」）；再用现有的空闲判定（`f_findCronBlocker`）找在途来源，有就拒绝（原因用它返回的文字）。
   - 通过后调用现有的 `f_startRun`，把 `triggerAt` 记为受理时刻，并在运行记录上多写一个 `trigger: "manual"`。**不要**改任务的 `lastHandledAt` / `activatedAt` / `pendingRetry`，这样下一次 cron 触发不受影响。
   - `f_runView` 带出 `trigger`（缺失为空字符串），任务列表和全局结果接口自然带出。
   - 拒绝用带可读原因的错误抛出（与任务不存在同一类），接口层映射成 409。
2. **服务端路由** `scripts/server.mjs` 的 `/api/cron-tasks/<id>/run`（POST）：在现有的 `(\/abort)?` 正则里加上 `run`；受理返回 200 `{ ok, runId, taskId, trigger }`，不等待运行结束；接口末尾照既有做法确保到期检查循环在跑。任务不存在沿用 400。
3. **页面动作** `scripts/web/actions/tasks.mjs`：加 `triggerCronRun(components, id)`，调上面的接口。
4. **页面视图与绑定** `scripts/web/app.js`：
   - 任务行操作区在启停开关后加「立即运行」（`data-cron-run`、可访问名「立即运行：<任务名>」），运行中的行不渲染它。
   - 点击：先把按钮置为「提交中…」并禁用，再发请求；成功后立即刷新定时任务列表，失败（409 / 400 / 网络错误）把原因写进页面状态里该任务的错误提示，下一次点击或受理成功时清掉。提示块用 `role="alert"`、`data-cron-run-error`，放在任务行的说明位置。
   - 行内「运行中」提示和「最近一次」说明加「手动触发」前缀；「最近一次」说明对停用任务也显示（徽标仍是「已停用」）。
   - 全局结果区：摘要卡和历史行的结果徽标旁加小标记；复制文本的「触发时间」行在手动运行时加「（手动触发）」。
5. **文案** `scripts/web/i18n.js`：新增文案全部登记中文键和英文（静态或动态词条），并跑 i18n 相关测试。
6. **样式** `scripts/web/style.css`：复用 `.btn`、`.cron-badge`、`.notice warn`；如需要，给「手动触发」小标记加一个灰色胶囊样式。

### 为什么这样能解决问题

- 复用 `f_startRun` 意味着手动运行和自动运行走同一条代码路径，失败重跑、变异测试、自动提 Bug、人工终止都不需要再做一遍，也不会出现两套结果口径。
- 空闲判断复用现有函数，保证「有 AI 任务在途就不跑」和到点触发一致；区别只在于到点触发是延后重试，手动触发是直接拒绝并告诉原因（人工答复 q4）。
- 不写触发基线，所以 cron 的下一次触发计算完全看不到手动运行，天然满足「不改变下一次触发时间」（人工答复 q3）。
- 在运行记录上加一个字段而不是另开一份账本，结果区、复制、保留上限裁剪都沿用现有逻辑；老记录没有这个字段，按到点处理即可。

### 并发与竞态

同一个项目同时到达的两个触发请求：两个请求都在 `f_startRun` 之前读账本，可能都认为空闲。`f_startRun` 开头已有「同项目一次只跑一个」的双保险判断，但它也是先读后写。开发需要保证「检查 + 写入 running 记录」在同一次事件循环内同步完成（例如把判断与落账放在没有 `await` 的同一段里，或用现有的活动运行表 `f_ACTIVE` 先占位），否则 SC-MR-08 会看到两条运行记录。

### 测试接线

用例在 `scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs`，沿用 REQ-20261030-001 的装配：真实 `atb serve` + 浏览器页面，`npm` 与 `node --test` 子进程在 litenvi 命令边界受控，`scripts/lib/cron-tasks.mjs` 的时间绑定经加载钩子落在 `lite-timer`。实现时如果新建了别的模块来放「立即运行」逻辑，而那个模块自己读时钟或起定时器，只需把测试里的加载钩子指向调整到新模块，不要改验收断言。

复用项目可解析的 litenvi-node 0.1.0（清单 `dependencies`），没有新增依赖、没有复制库源码，没有发现 litenvi 能力缺口。

**开源选型（REQ-20260909-015）**：本单是在现有定时任务模块上加一个入口，不需要新的库；cron 解析继续用 REQ-20261030-001 已引入的 cron-parser。不新引入开源库，所以本条目不创建 licenses.md。

## 风险与边界

- **并发请求的双启动**：见上节，是本单唯一需要开发专门留意的实现点，有用例 SC-MR-08 守护。
- **停用任务的展示变化**：为了让停用任务手动跑完后能看到结果，规格让「最近一次」说明对停用任务也显示（以前停用任务只显示「已停用」徽标）。核查过既有用例（见 test-cases.md 用例影响表），没有断言依赖旧行为；如果人工不希望停用任务显示这一行，只需在 README 的 SPEC-05 把这句删掉，并同步调整 SC-MR-03 的对应断言。
- **页面过时数据**：用户停留在旧页面时任务可能已被删除，接口返回 400，行内提示原因，随后轮询刷新列表。
- **不做的事**（人工确认）：命令行或对外 API 触发、新增终止功能、排队或延后手动运行。手动运行进行中撞上 cron 触发点，沿用既有「错过即跳过」规则，本单不改。
- **文案双语**：新增文案必须同步 `scripts/web/i18n.js` 并跑 i18n 相关测试，否则会触发 BUG-20260912-001 的回归。

## 实施记录

### 业务实现（第 3 轮开发）

按上文方案实现完毕：`scripts/lib/cron-tasks.mjs` 新增内部函数「立即运行」并在运行记录上写 `trigger: "manual"`；`scripts/server.mjs` 增加 `POST /api/cron-tasks/<id>/run`；`scripts/web/actions/tasks.mjs`、`scripts/web/app.js`、`scripts/web/i18n.js` 完成按钮、行内与全局结果区标记及中英文案。「检查 + 写入运行中记录」放在同一次同步调用里完成，中间没有 `await`，所以并发请求只启动一次。本轮没有再改业务代码。

### 全仓 lint 清理（用户授权，2026-11-30）

- **为什么做**：上报后的自动收口要先跑全仓 `npm run lint`，全仓有 2192 条报错，收口被拦。用户授权在修本单的同时顺带清理。
- **根因与改法**：绝大多数报错（1990 条 `atb/no-unmocked-litenvi-in-test`）来自两个公共测试装配只装配、不收尾：`scripts/tests/lib/lite-board.mjs` 打开看板时装配了文件、子进程、进程、网络四个「环境替身」，文件结束时没有交还；`scripts/tests/lib/mock-agent.mjs` 装配虚拟子进程后同样没交还。改法是在这两个文件的文件级 `after` 里补上对应的 `t_unmock`，位置排在关浏览器、复位 lite-server 之后。合计消掉 1972 条。
- **本单测试文件**：上一轮在本单测试文件里加的那段文件级收尾已由公共装配覆盖，本轮删掉了，所以本单测试文件相对 dev 没有变化。
- **为什么不影响用例**：只动了测试辅助代码的收尾，没有进任何 `test(...)` 正文，输入、预期、断言一字未动；lint 规则、配置、豁免都没碰。实测 170 个依赖这两个装配的测试文件：157 个全部通过，13 个有失败，逐个在 dev 上对照，通过/失败数完全一致，说明失败是既有的，不是这次改动带来的。
- **进程状态恢复（用户授权，2026-12-01）**：规则 `atb/no-unrestored-process-state-in-test` 剩 7 条，集中在两个文件。原因一样：用例里改了进程环境变量，但只在「文件结束」时才恢复。规则要求「谁改谁在用例内恢复」——文件级 `after` 要等整个文件跑完才执行，中间的其他用例看到的是被改过的值，所以不算数。改法只补装配：`scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs` 的 SC-01…SC-04 都经辅助函数 `f_freezeClockAt` 改 `process.env.TZ`，现在在该函数里先存原值、再改，并把「原值不存在就删除、存在就写回」登记进本用例的 `t.after`；`scripts/tests/ui/requirements/req-ui-demo-embed-routes.test.mjs` 的「demo-embed 项目解析守卫」一例三次改写 `ATB_REGISTRY`，原来 `finally` 里只是删除、不还原宿主值，现在用例开头存原值、`t.after` 等价还原。两处文件级 `after` 原样保留，多一层保险。用例的输入、预期、断言、名称、注释都没动。实测：两个文件 lint 零诊断，`node --test` 12 例全过（4 + 8，与改前数量一致）；全仓 `npx eslint . --max-warnings 0` 36 → 29，该规则归 0；本单 `cron-run-now-req-20261130-004.test.mjs` 10 例全过。同文件「demo-embed 默认注册表路径回退」一例也会删 `ATB_REGISTRY` / `HOME`，规则未报，未改。
- **故障注入的卸载（Spike，有效）**：`lite-board.mjs` 的注入包装原来把移除函数存进数组、等下一个用例开头才清，lint 规则认不出这算「本例已清理」。改成每扇门面各一个小函数，移除函数一拿到就直接交给用例的 `t.after`。只改了这一个辅助文件，没有进用例正文；消掉 148 条，故障改为本例结束时移除。170 个依赖文件复跑结果与改前、与 dev 一致。
- **剩下 72 条没有修**：都需要写进用例正文（例内登记注入的移除、例内恢复环境变量、改用例的驱动入口），其中多数还要改用例的驱动或验证方式。另外 `atb report` 的「已确认用例保护检查」会把用例正文逐字对照认领时的版本，正文一改就拦下上报，所以在本单里修这些也过不了收口。逐类清单与建议见同目录 `lint-full-repo-stats.md`，等人工决定。

### Hook 配置守护用例移到 config 分区（用户授权，2026-12-01）

- **为什么做**：lint 规则 `atb/no-missing-config-tests` 只在 `scripts/tests/config/` 目录里按约定文件名找配置守护测试。`hooks/` 目录下有三份配置（`hooks.json`、`claude.json`、`codex.json`），它们的「读配置、断言关键字段」都写在 `scripts/tests/bin/agent/` 的行为用例里，所以规则报「守护测试文件不存在」3 条。
- **怎么改**：新建 `scripts/tests/config/hooks.test.mjs`、`claude.test.mjs`、`codex.test.mjs` 三个守护文件。`hooks.json` 那条用例是从 `bin/agent/hooks.test.mjs` 整条搬过来（用例名、断言不变，其余 S1–S12 不动）；`claude.json`、`codex.json` 的原用例各拆成两条——配置断言放到 config 分区的新用例，原用例保留原名、只留「驱动守卫 → 被拦截 → 文件不变」。Claude 那条后半段要用配置里的命令拼启动命令，所以留了一处只作装配的读取（私有函数 `f_guardCommand`），不再对配置字段做断言；原来这两处是直接读真实文件，现在按 config 分区惯例包了文件门面的装配。
- **没有动的东西**：所有断言原文一字未改；lint 规则、配置、豁免注释没碰；没有 skip/only。
- **用例登记**：三条新用例登记在各自原单的 test-cases.md——`hooks.json`、`codex.json` 两条在 BUG-20261117-001，`claude.json` 一条在 REQ-20261126-001（原用例是该单开发阶段新增、此前未登记）；REQ-20261126-004 的修订说明里补了一句指向。没有登记到本单。
- **结果**：`no-missing-config-tests` 3 → 0，全仓 52 条（分布见 `lint-full-repo-stats.md`）；6 个相关测试文件 18 例全过，本单 UI 用例 10 例全过。
- **需要人工知道**：`bin/agent/` 三个文件里三条用例的正文变了（删断言、挪位置），上报时「已确认用例保护检查」很可能按正文逐字对照拦下；这次移动是用户明确授权的，拦下时请按授权放行。

### config/package.test.mjs 的 4 条关键字段断言诊断（用户授权，2026-12-01，核查后未改）

- **结论**：这 4 条用例本身就不验证 package.json 的关键字段（规则认的关键字段是 `name`、`exports`），规则要求和用例目的对不上。按「不凭空加断言糊弄规则」的要求，这次一条都没改，交回人工决定。
- **核实过程**：先读规则证据代码 `config-test-analysis.mjs`。它认的读取形态是用例正文里直接调文件门面的 `readFileSync` / `readFile` 读 `package.json`，或直接 import 它；中间套 `JSON.parse` 它能追过去（同文件第 1 条用例就是这样写的，没有报错）。它认的断言形态是 `node:assert` 调用的前两个参数里出现 `.name` / `.exports` 成员访问。所以「JSON.parse 一层认不出」的推测不成立。
- **4 条各自的原因**：`bin 命令入口是可执行 Shell 启动器` 读取形态没问题，但只断言 `bin.atb`、入口文件首行和权限，没有 `name` / `exports`；其余 3 条（`testManifestRegistersBothDependencyForms`、`testManifestRegistrationGuidesReleaseSwitch`、`testManifestRegistrationMatchesRealDependencies`）读的是顶层 `"//"` 登记键，同样没有 `name` / `exports`。这 3 条还经私有函数 `f_readManifest()` 取清单，规则追不进函数返回值，所以连「读了配置」也没记上——不过就算改成例内直接读取，缺关键字段断言的问题仍在，诊断不会消。
- **验证（改前改后相同，因为没改）**：`npx eslint scripts/tests/config/package.test.mjs --max-warnings 0` 退出码 1、4 条；`node --test scripts/tests/config/package.test.mjs` 退出码 0、5 例全过；全仓 `npx eslint . --max-warnings 0` 退出码 1、52 条，分布与上次一致。
- **待人工决定**：要么给这 4 条各补一条确有意义的 `name` / `exports` 断言（属于改已确认用例，需走分析修订），要么认可这几条守护用例的目的不是关键字段、由规则侧处理。

### npm pack 认定与打包用例的装配清理（用户授权，2026-12-01）

- **规则新增了什么**：lint 规则 `atb/no-undeclared-entry-in-test` 过去只认「调用了 package.json bin 或 hook 声明的命令」才算走过入口。但旧的 `atb pack` 命令已经删除，打包现在由外部工具 `npm pack` 完成，本产品不提供打包入口，所以 9 条「执行打包、再检查产物」的用例一直被误报为「缺少入口」。规则仓库 atb-eslint-plugin 现在补充认定：bin 分区里经子进程执行 `npm pack` 的用例算走过入口。只认 `pack` 这一个子命令，`npm install` 等不算；其他分区不认。
- **本单改了什么**：`scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs` 的 SC-NPM-01 / 02 / 03 原来调用公共装配 `f_setup(t)`，它会顺带创建一个 mock Agent，但这三条用例从没用过它（它们直接调用打包辅助函数 `i_packAtbSnapshot()`）。新增文件私有的 `f_setupPack(t)`，只做环境复位和清理登记，这三条改用它；`f_setup` 原样保留给真正需要 Agent 的 SC-NPM-04 / 05。只改了装配调用（文件内新增 7 行装配函数、改 3 处调用），没有进任何用例的输入、预期、断言、用例名和单号注释，SC-NPM-04 / 05 及其他用例未动。lint 规则、配置和豁免注释都没碰。
- **为什么不影响断言**：去掉的只是一个创建后从未被使用的对象；环境复位（`i_resetHookWorld`、进程目录装配）和三项清理登记与原来逐行相同。实测该文件 11 例全过，单文件 lint 诊断 9 → 0。
- **全仓结果**：`npx eslint . --max-warnings 0` 52 → 36 条，`no-undeclared-entry-in-test` 26 → 10；减少的正好是本文件的 9 条，其余文件逐条对照没有变化（清单见 `lint-full-repo-stats.md`）。

### 补齐 4 条门面 / 注入装配（用户授权，2026-12-01）

- **改了什么**：4 个用例文件各补一处装配，用例的输入、预期、断言、用例名和单号注释都没动，业务代码没动。
  - `ui/requirements/req-ui-demo.test.mjs`（SC-REQ-DEMO-05）、`ui/site/site-nav.test.mjs`（SC-SITE-12）：这两例是静态读真实仓库文件。例内读取前加 `liteFs.t_mock({ exclude: [仓库根] })` 并登记 `t.after(() => liteFs.t_unmock())`——先开内存卷、同时让真实仓库根透传，所以读到的仍是原来的真实文件，内容不变；用例结束卸载。各新增 3 行。
  - `ui/tasks/browser-timer.test.mjs`（「模块故障」）：用例中途自己建了一个内存卷，原来没有随用例卸载。在 `t_mock` 之后登记一行 `t.after(() => liteFs.t_unmock())`。
  - `bin/agent/delete-worktree-req-20261126-005.test.mjs`（SC-02）：故障注入其实一直在辅助函数 `f_rejectedWithWorktree` 的 `finally` 里移除，运行时没有泄漏；但规则认不出「`条件 ? 注入(...) : null`」这种写法和移除函数的关系。改成 `let` 加 `if (parkFault)` 直接赋值，`try/finally` 不变。只有 SC-02 传了 `parkFault`，其他调用方走原路径（值为 `null`，`if` 不执行），行为一致。
- **验证**：`npx eslint <这 4 个文件> --max-warnings 0` 退出码 1，4 条目标诊断归零，只剩 2 条 `no-undeclared-entry-in-test`（req-ui-demo 第 5 行、site-nav 第 6 行，missingStartupCall，属于另一个问题，本次不处理、没有为此启动服务）。`node --test <这 4 个文件>` 退出码 1：18 例中 17 过 1 败，败的是 `browser-timer.test.mjs` 的「确认超时：page.clock 触发、释放忙态与重试落盘」——改前同样 17/1，在 dev 主工作区（该文件与 HEAD 无差异）单跑也是 2 过 1 败、同一断言，属于既有失败，与本次改动无关。本单用例 `cron-run-now-req-20261130-004.test.mjs` 10 例全过（退出码 0）。
- **全仓**：`npx eslint . --max-warnings 0` 29 → 25 条（退出码 1），`no-unmocked-litenvi-in-test` 18 → 15、`no-uncleanup-injection-in-test` 1 → 0、`no-undeclared-entry-in-test` 10 不变，与预估一致；剩余清单见 `lint-full-repo-stats.md`。

### 两个账本黑盒用例迁进内存世界（用户授权，2026-12-01）

- **为什么迁**：`scripts/tests/bin/batch/batch-receipt.test.mjs`（SC-BATCH-47…51，5 例）和 `scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs`（SC-01…03，3 例）导入了 lite-fs / lite-child_process 门面却不装配，靠「未 mock 时透传原生」在真实磁盘的临时目录里建项目、用真实子进程跑 `atb`。lint 规则 `atb/no-unmocked-litenvi-in-test` 因此报 15 条（missingSwitch）。用户决定不给规则留口子，把装配迁进 litenvi 内存世界。
- **怎么迁**（只改文件头注释和辅助函数，另见下一条的用例正文改动）：
  - 项目根从 `mkdtemp` 的真实临时目录改为内存卷路径 `/mock/atb-bug-20260919/p<N>`、`/mock/atb-bug-20261128-006/p<N>`（N 为文件内计数），先在卷内建好根目录再跑 `atb init`。
  - `f_mkProject` 里显式 `fs.t_mock({ exclude: [仓库根, litenvi-node 源码目录] })` + `liteChildProcess.t_mock()`，导入时 `t_install()` 虚拟 node/npm 命令集；atb 命令由 `i_installedAtbEnv`（既有 helper，只依赖两个门面，不含宿主/钩子逻辑）在内存卷里 `npm install -g` 装好，PATH 指向它。没有使用 `mock-agent.mjs` 的 `i_createHumanTerminal` / `i_createMockAgent`，没有新建共享 helper。
  - 内存世界的虚拟 node 命令不支持同步执行（报「node 入口的同步执行未实现，请改用 spawn」），所以驱动函数 `f_atb` / `f_atbJson` / `f_atbFail` 从 `spawnSync` 改为 `spawn` + `waitForClose` 的异步函数，返回值形状（status / signal / stdout / stderr）不变。
  - 「人工直改账本」的 `f_backdate`、`f_forceResurrect`、`f_seedCommitConfirm`、`f_markInProgress` 和 SC-BATCH-49 正文里直写 `impl.lock` 本来就经 lite-fs 门面，mock 后自然落在内存卷，代码未改。
  - `f_cleanup` 从删除真实临时目录改为卸载两个门面（内存卷随卸载丢弃）。batch 文件的世界装配 `f_mountWorld` 在卷已存在时直接复用（SC-BATCH-48 同卷建两个项目）。
- **用例正文被改动的行（人工核对用）**：
  - batch-receipt：78 行只加了 `await`（其中 9 行因 `.batchId` 取属性写成 `(await f_atbJson(…)).batchId`）；SC-BATCH-49 删去 4 行旧装配（3 行解释临时目录排除的注释 + 1 行 `fs.t_mock({ exclude: [tmpdir…] })`）并从 finally 里去掉 `fs.t_unmock()`（1 行改写）。回调原本就是 async，未改。
  - confirm-cancel-return-planned：30 行只加了 `await`；3 个用例声明的 `function` 改为 `async function`。
  - 断言、期望值、用例名、单号注释、输入步骤一行未改（确认方法：`assert.` 行数改前改后 48 / 48 与 36 / 36，`git diff` 里没有任何含 `assert.` 的增删行；按用例名计数 5 / 5、3 / 3；把「加 await / 加 async」归一化后与 HEAD 逐行比对，除上述 SC-BATCH-49 的 5 行外无其他差异）。
- **为什么断言不受影响**：断言读的都是账本 JSON（`batch.json` / `run.json` / `impl.lock` / `status/*.json` / `confirms.json`）的字段和 atb 命令的 stdout / stderr / 退出码；迁移只换了「项目建在哪、atb 命令怎么跑」，账本由同一份 atb 源码经同一 CLI 入口写出，直读路径随项目根一起落到内存卷。
- **验证**：两个文件 `npx eslint <文件> --max-warnings 0` 退出码 0（15 → 0）。`node --test` 改前基线 5 过 0 败、3 过 0 败，改后相同（合计 8 过 0 败，退出码 0）。本单 `cron-run-now-req-20261130-004.test.mjs` 10 例全过。全仓 `npx eslint . --max-warnings 0` 25 → 10 条（退出码 1），`no-unmocked-litenvi-in-test` 15 → 0，剩余 10 条全是 `no-undeclared-entry-in-test`，清单见 `lint-full-repo-stats.md`。
- **没迁成的用例**：无，8 例全部在内存世界跑通。
- **需要人工知道**：用例正文有改动（见上），`atb report` 的已确认用例保护检查按原文逐字对照，大概率拦下，需按本次授权放行。

### 删除两条夹具自检用例（用户授权，2026-12-01）

- **删了什么**：两条用例，都叫「未登记的宿主协议在创建时明确报错」。一条在 `scripts/tests/bin/agent/lite-ai-agent-req-20261126-004.test.mjs`（REQ-20261126-004 的 SC-06，连注释块删 17 行）；一条在 `scripts/tests/bin/agent/mock-agent-init-adapter-req-20261130-002.test.mjs`（REQ-20261130-002 的 SC-18，连注释块删 8 行）。只删了这两条，其他用例、辅助函数、导入都没动；删后没有导入变成未使用，所以也没有移除任何导入。
- **为什么删**：这两条验证的是测试夹具 `i_createMockAgent` 自己的参数校验（创建 mock Agent 时对未登记的协议抛错），整个过程没有执行任何本产品的代码。它们在 `bin/` 分区里又没有走 `atb` 命令入口，所以一直被 lint 规则 `atb/no-undeclared-entry-in-test` 报「缺少入口」，而这正好是只有改用例正文才能消的那类。
- **替代覆盖在哪**：同一场景由 litenvi-node 仓库 `scripts/tests/export/lite-ai-agent.test.mjs` 第 99 行「初始化配置读取与校验」用例在 initAdapter 层覆盖。
- **需要知道的覆盖现状**：夹具 `scripts/tests/lib/mock-agent.mjs` 第 207 行的协议校验（`if (!f_PROTOCOLS.includes(protocol)) throw …`）原样保留，没有改。但删掉这两条后，atb 仓库里不再有任何用例断言「未支持宿主协议」这条报错（检索 `未支持宿主协议` 只命中夹具源码这一处；检索测试里传入非 zcode / codex 协议的调用也没有命中）。也就是说，夹具这层校验在 atb 里现在只被间接执行（每个创建 mock Agent 的用例都会经过这个判断，只是协议都是合法的），报错分支本身没有 atb 用例覆盖。
- **验证**：两个文件 `npx eslint <文件> --max-warnings 0` 各由 1 条（missingBinEntry，分别在原第 158 行、原第 398 行）降到 0，退出码 0；`node --test` 由 7 过 0 败降到 6 过 0 败、19 过 0 败降到 18 过 0 败，退出码 0。全仓 `npx eslint . --max-warnings 0` 7 → 5 条（退出码 1），全是 `no-undeclared-entry-in-test`，清单见 `lint-full-repo-stats.md`。本单 `cron-run-now-req-20261130-004.test.mjs` 10 例全过。
- **文档同步**：两个原单的 test-cases.md 已把这两条标为已删除并写明原因，引用块已移除，统计已更新；REQ-20261126-004 的 README 验收标准补了一句「校验与测试现由 litenvi-node 的 initAdapter 承接」。

### 删除两条读源码做检查的用例（用户授权，2026-12-01）

- **删了什么**：两条用例。`scripts/tests/ui/requirements/req-ui-demo.test.mjs` 的「SC-REQ-DEMO-05 演示工件单文件契约」（REQ-20260928-002），连场景注释和前面的空行删 26 行；`scripts/tests/ui/site/site-nav.test.mjs` 的「SC-SITE-12 CI 回退资产 absence 契约」（REQ-20260908-004），同样删 32 行。只删了这两条，其余用例（SC-REQ-DEMO-01…04、SC-SITE-11）正文一行未动。
- **为什么删**：这两条都是把仓库里的源码文件读成文本，再用正则表达式检查里面有没有某些字符串；全程不启动 `atb serve`、不开浏览器、不做任何用户看得见的操作。这违反项目测试规范「测试只测用户可见的业务规格，不做源码检查；写法约束交给 ESLint 等静态分析」，放在 ui 分区里也不满足「每条用例启动服务并访问首页」的入口要求，所以一直被 lint 规则 `atb/no-undeclared-entry-in-test` 报「缺少启动调用」。今天早些时候给它们补的文件门面装配（`liteFs.t_mock({ exclude: [仓库根] })` 与 `t.after(() => liteFs.t_unmock())`）随用例一起删除。
- **顺带移除的东西**：这两条用例是文件里唯一读源码的地方，删掉后以下声明就没有任何使用者了，一并移除，否则 lint 会报未使用。
  - req-ui-demo：`liteFs` 的 import、`readFileSync / statSync / existsSync` 解构、常量 `f_REPO_ROOT`。`f_DEMO_FILE` 还被其余四条用例用来定位演示页，保留，只是把原来引用 `f_REPO_ROOT` 的地方改写成直接算仓库根（值不变）。`path`、`fileURLToPath`、`pathToFileURL` 仍在使用，保留。
  - site-nav：`liteFs` 的 import、`existsSync / readFileSync` 解构、`path` 和 `fileURLToPath` 的 import、常量 `f_REPO_ROOT`、辅助函数 `f_read`。文件头注释里描述「CI absence 契约随附」的两句同步删去。
- **覆盖现状（请人工知悉）**：
  - 「导航里无 CI 页签、切换各页签无 ci 视图容器」由同文件 SC-SITE-11 继续覆盖。「端口解析为 `ATB_PORT || 8888`」由 `bin/tasks/service-lifecycle.test.mjs`、`bin/tasks/confirm-multi-instance.test.mjs` 从行为上覆盖。
  - **删掉后在 atb 仓库里不再有任何用例检查的部分**：（1）`ci-store.mjs`、`web/ci.js`、`ci-board.test.mjs` 三个文件已删除；（2）`app.js` / `server.mjs` / `style.css` 里无 CI 残留、`/api/ci/*` 请求返回 404；（3）本单演示页 `ui-demo.html` 是单文件、无外链、含条目编号、README 有相对链接且文件大小合理。任务说明里写「页面零外链请求已由 SC-REQ-DEMO-01 的资源账本覆盖」，但核对代码：SC-REQ-DEMO-01 正文和公共装配 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）里都没有网络请求账本，只有徽标、拖拽相关断言。也就是说，演示页「零外链请求」目前同样没有用例覆盖。
- **验证**：两个文件 `npx eslint <文件> --max-warnings 0` 由各 1 条（missingStartupCall）降到 0，退出码 0；`node --test` 改前合计 7 过 0 败，改后 6 过 0 败（5 + 1），退出码 0。本单 `cron-run-now-req-20261130-004.test.mjs` 10 例全过。全仓 `npx eslint . --max-warnings 0` 5 → 3 条（退出码 1），全是 `no-undeclared-entry-in-test`，清单见 `lint-full-repo-stats.md`。
- **文档同步**：两个原单的 test-cases.md 里原本没有这两条用例的说明、代码引用块和统计，所以只在文末补了一段删除说明；两个 README 的验收标准相关句后各补一句承接说明。

### 删除 Claude hook 守卫行为用例（用户决定，2026-12-01）

- **删了什么**：整个文件 `scripts/tests/bin/agent/claude.test.mjs`。它只有一条用例「Claude command hook 按配置执行守卫并拦截状态直写」（属于 REQ-20261126-001，是开发阶段新增、此前未在 test-cases.md 登记的用例）。今天早些时候已把它的「读配置、断言关键字段」部分拆到 `scripts/tests/config/claude.test.mjs`，那个文件没动。
- **为什么删**：这条用例自己解析 `hooks/claude.json` 里的守卫命令，再直接启动复制到临时目录的守卫副本；这个驱动目标不在 npm 包的命令声明里，也不在 hook 命令声明里，所以一直被 lint 规则 `atb/no-undeclared-entry-in-test` 报 undeclaredEntry。`codex.test.mjs` 那样改成经宿主实例驱动的路子在这里走不通，因为 litenvi-node 的 lite-ai-agent 没有 Claude 适配器。另外 `hooks/claude.json` 将由 BUG-20261201-001 删除，届时不再有需要这条用例守卫的配置。
- **为什么没动 `scripts/tests/config/claude.test.mjs`**：只要 `hooks/claude.json` 还在，规则 `atb/no-missing-config-tests` 就要求 `scripts/tests/config/` 下有它的守护文件；该配置删除时再随那个条目一起处理。
- **覆盖现状（请人工知悉）**：「按配置里的命令驱动守卫 → 退出码 2、原因可读、状态文件不变」这段行为，删后在 atb 仓库里不再有针对 Claude hook 的用例；守卫本身的拦截行为仍由 `bin/agent/hooks.test.mjs` 等用例覆盖，配置字段由 `config/claude.test.mjs` 检查。
- **别处引用**：没有代码 import 这个文件。文字提及（历史记录，未改）：本单 `test-report.md` 第 85–86 行的一份早期 lint 输出、REQ-20261126-001 的 `dev-changes.md`（系统生成的变更记录）。
- **验证**：删除前 `npx eslint scripts/tests/bin/agent/claude.test.mjs --max-warnings 0` 报 1 条（第 28 行 undeclaredEntry，退出码 1），`node --test` 1 过 0 败。删除后全仓 `npx eslint . --max-warnings 0` 3 → 1 条（退出码 1），只剩 `bin/tasks/case-registration-req-20261125-004.test.mjs` 第 489 行 missingBinEntry，清单见 `lint-full-repo-stats.md`。`scripts/tests/config/claude.test.mjs` lint 0 条（退出码 0）、`node --test` 1 过 0 败；本单 `cron-run-now-req-20261130-004.test.mjs` 10 过 0 败。
- **文档同步**：REQ-20261126-001 的 test-cases.md 在「开发新增」一节标注原用例已随文件删除并写明原因，开头的统计补了一句；那条 config 新用例的登记没动。该条目的 `dev-changes.md` 是系统生成的变更记录（含 JSON 块），没有改。

### SC-11 开发技能守护用例迁到 config 分区（用户决定，2026-12-01）

- **为什么做**：`bin/tasks/case-registration-req-20261125-004.test.mjs` 里的 SC-11「打包的开发技能要求新增用例登记」只读取 `skills/litenvi-dev/SKILL.md` 的原文、用正则断言文字要求，不执行任何 atb 命令，所以被 lint 规则 `atb/no-undeclared-entry-in-test` 报 missingBinEntry（全仓最后 1 条诊断）。用户决定：技能文件是交付给 Agent 的配置，这条用例应当归 config 分区。
- **规则侧前提**：规则仓库 atb-eslint-plugin 新增工厂参数 `skillsDir`（缺省 `''` 不启用）。启用后 `skills/<name>/SKILL.md` 登记为 config 分区可测配置，守护用例约定名为 `<name>.test.mjs`，要求真实读取并对读到的原文断言；`skillsDir` 只传给 `no-undeclared-entry-in-test`，不传给 `no-missing-config-tests`，即不强制每个技能都有守护测试。规则仓库 `npm test` 1127 过 0 败、`npm run lint` 退出码 0；本次只验证，没改规则仓库代码。
- **怎么改**：新建 `scripts/tests/config/litenvi-dev.test.mjs`（写法照 `config/package.test.mjs`：文件门面装配、`try/finally` 卸载、按 `new URL(...)` 读取），把 SC-11 的三条断言原样搬过去；用例名、回调名 `testPackedDevSkillRequiresRegistration`、单号 REQ-20261125-004 都不变。`eslint.config.mjs` 的 `createConfig` 调用加 `skillsDir: 'skills'`。原文件删掉 SC-11 用例及其注释块，没有导入、常量或辅助函数因此变成未使用（`f_REPOSITORY`、`path`、`fileURLToPath` 其余用例仍在用）。
- **结果**：新文件 lint 0 条（退出码 0）、`node --test` 1 过 0 败；原文件 lint 由 1 条降到 0（退出码 0），`node --test` 19 例 15 过 4 败 → 18 例 14 过 4 败——少的是搬走的 SC-11，失败的仍是搬之前就失败的 SC-07、SC-17、SC-18、SC-19（与本次无关，未处理）。全仓 `npx eslint . --max-warnings 0` 1 → 0 条（退出码 0）。本单 `cron-run-now-req-20261130-004.test.mjs` 10 过 0 败。
- **需要人工知道**：原文件删了一条用例，上报时「已确认用例保护检查」可能拦下；这次迁移是用户明确决定的，拦下时请按决定放行。

### 去掉夹具的协议校验（用户决定，2026-12-01）

- **删了什么**：`scripts/tests/lib/mock-agent.mjs` 的 `i_createMockAgent` 里那一行「协议不在 `zcode` / `codex` 里就抛 `未支持宿主协议`」的校验（原第 207 行）。其他逻辑没动。校验删掉后常量 `f_PROTOCOLS` 在文件里没有任何引用，仓库 lint 规则 `atb/no-unused-file-private-codes` 立刻报 1 条错误，所以把这个常量的声明也一并删了（它是死代码，不被 `f_HOOK_CONFIG_FILES` 或任何协议分支使用）。文件头和函数里各补了一行注释，说明未登记协议由 litenvi-node 的 `initAdapter` 报错。
- **为什么删**：REQ-20261126-004 的设计本来写的就是「协议名直接交给宿主，夹具不再自己校验」；litenvi-node 的 `initAdapter` 有同样的检查，文案只多一个 `lite-ai-agent：` 前缀，并由该仓库 `scripts/tests/export/lite-ai-agent.test.mjs` 第 99 行覆盖。早上已删掉 atb 里专测这行的两条用例，这行校验留下来就是没有用例覆盖的重复检查。
- **行为变化（如实说明）**：报错时机从「创建 mock Agent 时」推迟到「第一次调用工具时」，因为宿主实例是在首次用工具时才创建的（懒创建）。实测传入 `protocol: 'unknown'`：创建不再抛错；调用 `read` / `write` / `bash` 或取 `adapter` 时抛 `TypeError: lite-ai-agent：未支持宿主协议「unknown」，可用：zcode、codex`（原来是 `未支持宿主协议「unknown」，可用：zcode、codex`，少了前缀）。**还有一处要先知道**：如果不显式传 `hooks`，夹具会先按协议到 `f_HOOK_CONFIG_FILES` 里取默认钩子配置，未登记协议取到 `undefined`，于是先抛 `TypeError: The "path" argument must be of type string. Received undefined`，轮不到 initAdapter 的协议报错；只有显式传了 `hooks` 才会看到上面那条「未支持宿主协议」。两种情况都仍然报错、不会静默退回 zcode，只是文案不同。没有为此改代码。
- **验证**：`npx eslint scripts/tests/lib/mock-agent.mjs --max-warnings 0` 退出码 0。导入该夹具的测试文件共 56 个（`grep -rln "lib/mock-agent.mjs" scripts`），逐个 `node --test`，改前改后各跑一遍（每批 5 个并行）：每个文件的退出码、通过数、失败数完全一致，合计 425 例、390 过、35 败。35 败是改前就有的，分布在 6 个文件：`bin/tasks/refine-autocommit-bug-20261125-001`（1 过 11 败：SC-01…SC-12 中除一个外的 11 条）、`bin/tasks/case-registration-req-20261125-004`（14 过 4 败：SC-07、SC-17、SC-18、SC-19）、`bin/tasks/refine-verification-req-20261124-002`（21 过 10 败：SC-10、SC-12、SC-15、SC-18、SC-20、SC-22、SC-23、SC-24、SC-25、SC-29）、`ui/requirements/analysis-test-result-req-20261124-007`（2 过 2 败：SC-01、SC-02）、`ui/requirements/test-change-details-req-20261125-002`（0 过 6 败：一条「用例外代码判定护栏保留文件归类和计数」加 SC-01…SC-05）、`ui/tasks/worktree-records-req-20261125-005`（1 过 2 败：SC-40、SC-42）。全仓 `npx eslint . --max-warnings 0` 退出码 0、0 条。本单 `cron-run-now-req-20261130-004.test.mjs` 10 过 0 败，退出码 0。
- **文档同步**：REQ-20261126-004 的 `design.md` 第 27 行后补了一句落实说明；该单 `README.md` 第 54 行验收条后补了报错时机与文案变化的说明（原句未删）。`README.md` 第 107 行验收项里同样写着「未登记协议在创建时报错」，按任务范围没有改，请人工决定是否同步。

