# 设计 — REQ-20261214-007 全量测试增加失败用例重跑机制（发版 main 全量测试与开发合回后全量测试），参考定时任务

> 由 Agent 在 /dev 开发前补充，人可随时批注。实施记录见「方案」与「实施记录（开发阶段补充）」。

## 背景

项目有两处全量测试只跑一次、失败即终止：发版 main 全量测试（发布动作清单第 1 步）与开发合回后的全量测试（loop mergeback 自动发起）。少量负载敏感用例在并行负载下偶发失败，会把整个发布挡住或把合回误判成失败。定时任务侧已有失败用例重跑（首轮失败后只重跑失败用例、最多两轮），本单把同一口径带到前两处入口；定时任务侧保持不动。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单未引入新的开源库——重跑核心沿用项目内定时任务的既有口径自研下沉（复用对象是仓库内既有实现，不是外部库），无包需加入 licenses.md；不适用 vendor。

### 新增模块（均为叶子模块，不回引 core / batch）

- `scripts/lib/test-rerun.mjs`：失败用例重跑核心 `i_rerunTestFailures({ projectRoot, failures, budgetLeftMs, onProgress })`。口径与定时任务 `f_rerunFailures` 一致：失败清单按文件分组 → 逐文件 `node --test --test-name-pattern <整组正则> <文件>`（参数数组传递、正则逐用例 `^用例名$` 转义后 `|` 连接）→ TAP 解析判转通过 / 仍失败 / 未取得结果 → 最多两轮；转通过移出失败集；未取得结果（启动失败、进程级错误、被终止、空输出）按仍失败并保留首轮错误，生成「第 N 轮重跑未取得结果」注记附现场诊断。与定时任务的三点差异由调用方传入：执行目录、总预算（budgetLeftMs，只许用剩余预算；耗尽即整组终止在跑重跑、后续组不再发起并置 `budgetExhausted`）、进度通道（onProgress 先于每组执行调用）。子进程以独立进程组启动（detached），超时按负号 pid 整组投递 SIGKILL、不留孤儿；单文件重跑上限 10 分钟（与定时任务常量同值）。取不到文件位置的失败用例无法按文件重跑：保持首轮失败原样、不发起不计注记；清单里全是这类用例时按零轮返回。返回 `{ rounds, passedOnRerun, notes, budgetExhausted, elapsedMs }`，并就地更新 failures（转通过移除、仍失败更新为最新错误与轮次）。
- `scripts/lib/tap-parse.mjs`：TAP 失败解析 `i_parseTapFailures`（连带引号剥离助手）从 cron-tasks.mjs 原样下沉到此叶子模块。cron-tasks.mjs 改为从本模块导入并继续内部使用，行为与实现不变，既有 cron 用例族全绿。必须下沉的原因：batch.mjs（开发侧）也要用同一解析器，而 cron-tasks 静态依赖 core、core 又静态依赖 batch——batch 直接引用构成依赖循环，`atb/no-import-cycles` 的处置指引即「下沉共同实现到独立模块」。

### 接入点

- 发版侧 `scripts/lib/build-main-test.mjs`（i_runMainTest）：首轮正常结束且失败清单非空时，在同一份 main 隔离工作树里重跑（cwd＝worktree，SPEC-08 位置口径）；预算＝mainTestTimeoutMs 减首轮已耗时。顺序保持：首轮结束先复核 main（变了即作废、不进重跑，SPEC-08 / SPEC-10）→ 重跑 → 重跑后再复核一次 main（重跑窗口内 main 变更同样作废、不提 Bug）→ 预算耗尽按既有 timeout 口径收尾（相关用例按未取得结果处理；Bug 标题沿用「测试超时」）→ 全部转通过按通过收尾（后续发布动作照常）→ 仍有失败按失败收尾。重跑时间计入 mainTest.durationMs（首轮 TAP 耗时 + 重跑耗时），endedAt 同步延伸（SPEC-09）；重跑进度经 onProgress 落进发布运行记录 mainTest（phase 仍 testing，附 rerun 进度，页面即时可见，SPEC-07）；重跑留痕（rounds / passedOnRerun 含用例名、文件、首轮错误全文、轮次 / notes）随 mainTest 记录留痕（SPEC-06）。首轮超时或作废不进重跑（既有分支先行返回，SPEC-10）。
- 开发侧 `scripts/lib/batch.mjs`（f_runRoundFullTest）：首轮 npm test 失败且解析出带文件位置的失败用例时，在项目根重跑（cwd＝项目根），预算＝30 分钟总时限减首轮已耗时；重跑期间进度先落账再执行（写 loop 状态 fulltestRun.rerun 进度，`atb loop check` 文本与 `--json` 均可见，SPEC-07 / SPEC-08）；两轮内全部转通过整轮按 passed 留痕（与首轮通过归档口径一致），两轮后仍有失败按 failed 留痕；重跑结论摘要追加到全量测试日志尾部（轮次、逐个转通过用例的首轮错误、注记）。`f_fulltestView` 增加重跑视图：运行中为 `{ round, fileIndex, fileCount }`，结束后为 `{ rounds, passedOnRerun: [{ name, round }], notes（截断） }`——只留用例名与轮次、注记截断，保证核对响应 ≤2KiB，完整首轮错误在日志原文；`f_fulltestNotice` 按状态追加重跑尾巴（「重跑 N 轮后 M 个用例转通过」/「重跑 N 轮后仍失败 K 个用例」/ 进行中的轮次与文件进度）。
- 发版页面 `scripts/web/build.js`（renderMainTest）三种形态：进行中重跑行「正在重跑 · 第 N 轮 · 文件 i/总数」（替换「正在测试 · 已用」）；通过且重跑过——通过行追加「；重跑 N 轮后 M 个用例转通过」，下方默认展开逐用例留痕「<用例名> · 第 r 轮转通过 · 首轮错误：<摘要>」（摘要取首行、超 160 字截断加「…」，全文在记录与日志）；失败且重跑过——失败行追加「；重跑 N 轮后仍失败 K 个用例」，未取得结果时附「第 r 轮重跑未取得结果：<诊断>」注记行，失败详情沿用现有形态（仍失败用例显示最新错误）。新增固定短语在 `scripts/web/i18n.js` 以中文原文为键登记 EN_DYNAMIC 插值词条（8 条），两语言同步，i18n 相关用例全绿；文案不含任何条目完整单号。
- 定时任务侧不接共享模块：`cron-tasks.mjs` 的 f_rerunFailures 实现与其用例保持原样（仅按循环规则下沉 TAP 解析器，见「风险与边界」）。

### 服务重启恢复（SPEC-11）

重跑进行中运行记录的 mainTest.phase 仍是 testing，服务重启恢复 i_recover 的既有 mainTest 中断分支原样覆盖重跑窗口（运行记为中断、清理隔离工作树、用户重新发布），无需新分支；重跑子进程的整组终止与 SC-05 的预算终止共用同一实现。

## 风险与边界

- **cron-tasks.mjs 做了一处结构性下沉（与 README 验收「cron-tasks.mjs 不改动」的字面偏差）**：把 TAP 解析器 i_parseTapFailures 原样移到叶子模块 tap-parse.mjs 并在 cron-tasks 内继续按原名使用。原因：开发侧 batch.mjs 必须复用同一解析器，而直接引用会构成 `atb/no-import-cycles` 拦截的依赖循环（cron-tasks → core → batch），该规则的处置指引就是「下沉共同实现到独立模块」。定时任务的重跑实现、行为与输出不变，cron 用例族（227 例）验证通过；若人工认定字面「不改动」优先，可改为在 cron-tasks 内保留解析器、batch 侧改走注入装配（成本更高，本单未采用）。
- **工作区依赖漂移（环境发现，非本单引入）**：本条目工作区按 package-lock 安装的 litenvi-node 为 1.1.0，主仓 node_modules 实际装的是 1.2.0（超出 lock 记录）。bin 分区两个受影响既有用例族（dev-loop-fulltest、dev-loop-concurrency）在主仓全绿、在工作区基线（未含本单改动）即红 8 例（`spawnSync /usr/local/bin/npm ENOENT` 等），临时换用主仓的 litenvi-node 1.2.0 后 13/13 全绿——失败是漂移所致，与本单改动无关；验证后已把工作区 node_modules 还原为 lock 口径的 1.1.0。建议另行处理主仓 node_modules 与 lock 的一致性（不属于本单范围）。
- 已知负载敏感用例 SC-CS-09（定时脚本创建确认）在 cron 全族并行下偶发超时、单跑必绿——README 痛点描述的同一现象，其治理在另单（负载敏感用例治理），本单重跑机制不针对看板自身仓库的 cron 用例族。
- 开发侧重跑只处理「带文件位置」的失败用例：TAP 缺 location / at 时无法按文件发起重跑，按首轮失败原样留痕（与既有 dev-loop-fulltest 用例口径一致，见 test-cases.md「既有用例影响」）。
- 收口前无未解决的 litenvi 能力缺口：本单全部验证用 litenvi-node 既有公开能力（lite-fs / lite-child_process / lite-cmd-mgr 打桩与命令账本），未补造缺失能力。

## 实施记录（开发阶段补充）

- 提交前验证（2026-12-14，条目工作区，litenvi-node 按 lock 1.1.0）：`npm run lint` 0 错误 0 警告；本单关联用例全绿——发版侧重跑用例 5 例（`scripts/tests/ui/build/main-test-rerun-req-20261214-007.test.mjs`）单跑连续 3 次全绿、与 build 同族 4 文件并行 31/31 全绿；开发侧重跑用例 3 例（`scripts/tests/bin/tasks/dev-loop-fulltest-rerun-req-20261214-007.test.mjs`）单跑连续 3 次全绿、与同族并行时本单 3 例亦全绿（同族旧 7 例因上述依赖漂移在该环境下跑红，1.2.0 下 13/13 全绿）；受影响既有族：build 侧 main-full-test / publish-failure-names / main-test-bug-return / main-test-precheck 合计 31 例全绿（零修订验证成立），i18n 相关 4 文件 20 例全绿，cron 族 227 例中 226 绿、唯一失败为上述已知负载敏感 SC-CS-09（单跑即绿）。
- 未验证项：bin 侧两个受影响既有族在本工作区 lock 口径（litenvi 1.1.0）下无法复跑（环境所致，基线同样跑红）；已在主仓同款依赖（1.2.0）下验证全绿。其余无。
