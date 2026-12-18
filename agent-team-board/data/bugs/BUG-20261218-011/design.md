# 设计 — BUG-20261218-011 JS 用例（.mjs/.js）逐用例运行不带项目 test 脚本的 TypeScript 加载器，与 npm test 口径不一致导致合回前验证误报

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261216-009（TypeScript 用例运行器按测试文件扩展名分流：`.ts` 经 `i_tsTestRunnerOf` 推导加载器，`.mjs` / `.js` 沿 REQ-20261107-001 的裸 `node --test` 原样保留，未把项目 test 脚本口径纳入 JS 分支——分流本身是本单偏差的形成点；经条目与用例登记记录核验该需求真实存在）
- 备查：REQ-20261107-001 确立 JS 单用例裸 `node --test` 形态时项目尚无 TS 加载器诉求，当时不算偏差；REQ-20261216-009 引入 TS 推导后两者口径分裂才成为问题。

## 根因分析

逐用例 / 逐文件运行的命令构造分散在 7 处（清单见 README 影响面），全部按同一错误规则选运行器：只看测试文件自身扩展名。`.ts` 走 `i_tsTestRunnerOf`（任务设置 tsTestCommand 显式声明优先 → 清单声明 tsx 按默认形态 `node --import tsx --test` → 都不可用报「无法运行」）；`.mjs` / `.js` 一律拼裸 `node --test`，不读项目 test 脚本。Node v22 默认不能加载 .ts，项目 test 脚本统一声明加载器（如 `node --import tsx --test …`）时，.mjs 用例只要直接或间接 import 了 .ts 文件，逐用例运行即报 `ERR_UNKNOWN_FILE_EXTENSION` 判失败，而 npm test 通过——两个口径对同一提交给出相反结论，合回前验证据此稳定误拦（重试无效，因为命令形态每次相同）。

关键代码位置：

- scripts/lib/case-run.mjs `i_runCase` 第 82 行：非 .ts 分支 `baseArgs: ['--test', '--test-name-pattern', pattern]`。
- scripts/lib/worktree-verification.mjs 第 232 / 304 行：`cases.files` 组裸 `node --test …`（本单实测现场）。
- scripts/lib/stack-support/js/lintest-info.mjs `i_testOne` 第 79 行：JS 栈「唯一事实源」模板也是裸形态，且上述调用点并未消费它（各自拼命令）——运行器推导没有唯一事实源，是口径分裂的结构性原因。

## 方案

要点（细节以实现设计为准，README「修复方案」节为验收口径）：

- 在 JS 栈目录（stack-support/js/lintest-info.mjs）补「项目口径运行器推导」：test 脚本为 node --test 形态且声明 TS 加载器时前置同一加载器；否则维持裸 `node --test`。装配与 TS 栈 `f_tsRunnerOf` 同构（显式声明优先、脚本推导次之、回退既有形态），并让 7 处使用点统一消费栈推导（lang-router 静态路由装配，不新增动态加载）。
- 同步 / 异步两体（i_runCloseoutChecks 与 i_runCloseoutChecksAsync、i_closeoutCommand 与 f_closeoutCommandAsync）、单跑与整文件跑保持同一形态。
- 判定口径、执行目录、`--test-name-pattern` 精确匹配均不变；复合脚本与非 node --test 形态不映射（安全边界）。

**开源选型（REQ-20260909-015）**：无需引入第三方库——修复复用本项目内栈目录既有推导装配（TS 栈已有同构实现可参照），无成熟开源库对应此项目内约定；不复制任何库源码。

## 实现口径（开发补充，2026-12-18）

与「方案」节的差异与落地细节，供复核：

- 推导函数为 JS 栈 `lintest-info.mjs` 新增的 `i_jsTestRunnerOf(root, settings)`（i_ 前缀包内协作导出）：任务设置 `tsTestCommand` 显式声明优先（复用既有 TypeScript 测试命令声明，不新增设置字段与界面）、清单 test 脚本推导次之、都推导不出回退裸 `node --test`。可安全映射的判定：命令为 `node`、实参含 `--test`、不含 shell 操作符（`&&` / `||` / `;` / `|` / `&`，复合脚本不映射）；加载器实参取 `--test` 之前的段（如 `node --import tsx --test …` 取 `--import tsx`）。显式声明为裸 `node --test`（无加载器）时按声明优先原则回裸形态，不再读清单。
- 7 处使用点全部消费同一推导：case-run `i_runCase` 非 .ts 分支、worktree-verification 同步 / 异步两体的 files 组（`i_closeoutCases` 收集时一次推导，结果随 `cases.jsRunner` 带出）、confirm-store `i_runProjectTestsAsync` 的 js 组、test-rerun 与 cron-tasks 的失败重跑、refine-verification 红灯核验、JS 栈模板 `i_testOne` / `i_testFile`（签名增加可选 `settings`）。cron-tasks 按其文件头「栈能力一律经 i_stackOf 取用」的约定，经栈对象新装配的 `testRunner` 方法取用；其余使用点沿 `i_tsTestRunnerOf` 既有先例直接从栈文件导入。
- 范围边界：失败重跑（test-rerun / cron-tasks）与红灯核验（refine-verification）的文件组可能含非 JS 扩展名，仅 JS 文件（经 `i_languageOfFilePath` 路由判定）应用推导运行器，其余扩展名维持既有裸 `node --test` 不变（不在本单登记范围）。重跑两处未接任务设置显式声明通道（重跑对齐 npm test 所用清单口径即可；红灯核验已接，与登记用例运行入口同源）。JS 覆盖率运行命令（`i_coverageRun`）不在本单影响面清单，未改动。

## 风险与边界

- 映射错误风险：把非 node --test 形态的 test 脚本（vitest、复合命令）误当运行器会执行错误命令——以「可安全映射」为前置条件，映射不出来一律回退裸形态。
- 既有行为回归风险：反查确认现行测试夹具均未播种带加载器的 test 脚本，ATB 本体自身 test 脚本为裸 `node --test`，兼容边界（README EXPECT-03）保证既有用例不受影响；开发合回后须跑全量确认。
- 影响面收敛风险：7 处使用点若只改登记用例覆盖的两处，其余入口（确认复验、重跑、定时、红灯核验）仍会误报——验收以「全部调用点统一走栈推导」为准，开发须逐点反查留档。
