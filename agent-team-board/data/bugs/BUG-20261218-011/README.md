# BUG-20261218-011 JS 用例（.mjs/.js）逐用例运行不带项目 test 脚本的 TypeScript 加载器，与 npm test 口径不一致导致合回前验证误报

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261216-009（TypeScript 用例运行器按测试文件扩展名分流，.mjs / .js 分支未把项目 test 脚本口径纳入推导；归因说明见 design.md）
- 创建：2026-12-18T01:29:41.426Z

## 问题现象

结论先说：ATB 逐用例 / 逐文件运行登记的 JS 用例（.mjs / .js）时，命令固定用裸 `node --test`，只有 .ts 用例才推导 TypeScript 加载器。当项目的 test 脚本对所有测试文件统一声明了 TS 加载器（如 `node --import tsx --test …`），而登记的 .mjs 用例直接或间接 import 了 .ts 文件时，逐用例运行的命令缺加载器，Node 报 `ERR_UNKNOWN_FILE_EXTENSION` 判失败；同一提交跑 `npm test` 是通过的。两边结论相反——合回前验证被稳定误拦（重试无效），看板测试卡「运行」、确认复验等同一口径的入口同样误报失败。

### 实测（idiom-defense，2026-12-18，BUG-20261217-002 合回）

- 失败用例：tests/ui/diagnostics-prod.test.mjs 的「正式构建不暴露诊断入口（serve /diagnostics.html 404）」。
- 系统验证命令（verification/BUG-20261217-002/1797557014855-fe7dca49/0004.json）：`node --test --test-name-pattern ^(?:…)$ tests/ui/diagnostics-prod.test.mjs`，没有 --import tsx。
- 报错：`TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".ts"` for …/scripts/serve-preview.ts。原因是 litenvi-node 的虚拟 node 在宿主进程内 import 执行项目 bin，bin 是带 strip-types shebang 的 .ts，宿主 node v22.12.0 默认不能加载。
- 开发子代理用 `node --import tsx --test tests/ui/diagnostics-prod.test.mjs` 跑同一提交的同一用例：ok 1。两次系统验证（revision e3d4ab5、0a7779b）与子代理运行之间只有 test-report.md 的 doc 提交差异，被测代码相同。
- 该条目其余 27 例关联用例不经宿主加载 .ts，均通过。

### 最小复现实测（本机，2026-12-18，node v22.12.0）

临时目录构造最小项目（package.json `type: module`，test 脚本 `node --import tsx --test …`；tests/unit/api.test.mjs 顶部 `import { caseConfig } from '../support/config.ts'`；support/config.ts 为带 interface 与类型标注的 TS 支持文件）：

- 裸 `node --test --test-name-pattern '^…$' tests/unit/api.test.mjs`（现行逐用例口径）：`TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".ts"`，退出码 1，无用例级 ok 行——只有文件级包装 `not ok 1 - tests/unit/api.test.mjs`。
- 同一命令前置 TS 加载器（本机未装 tsx，用 `node --experimental-strip-types --test …` 等价演示加载器的作用）：pass 1 / fail 0。

即：缺的只是命令里的加载器参数，用例本身没有问题。

## 复现步骤

1. 项目 package.json：`scripts.test` 对 .mjs 与 .ts 测试统一带 TS 加载器（如 `node --import tsx --test "tests/**/*.test.ts" "tests/**/*.test.mjs"`），devDependencies 声明 tsx。
2. 写一个 .test.mjs 用例，执行过程中会在当前进程里 import 一个 .ts 文件（直接 import，或经会这样做的依赖）。
3. `npm test` 通过（test 脚本带加载器，能加载 .ts）。
4. 把该用例登记到条目 test-cases.md（code-ref-js 引用块），上报后合回：合回前验证对该用例执行裸 `node --test --test-name-pattern …`（不带加载器）→ 报 ERR_UNKNOWN_FILE_EXTENSION，合回失败；`atb run autocommit` 重试同样失败。
5. 同一提交在看板测试卡点「运行」（POST /api/testing/case-run）→ `passed=false`，同样报错；确认页「重新核验」对本单涉及的该 .mjs 文件同理误报失败。

## 期望行为

### EXPECT-01 单用例运行与项目 test 脚本口径一致

项目 test 脚本统一声明 TS 加载器时，看板测试卡「运行」（POST /api/testing/case-run）对登记的 .mjs / .js 用例按同一运行器形态执行——把项目口径声明的加载器（如 `--import tsx`）前置到 `node --test`，保留 `--test-name-pattern` 精确匹配与项目根执行目录不变；用例能真实执行并通过时判定通过，与 npm test 结论一致。加载器的来源（test 脚本推导或任务设置显式声明）以实现设计为准，本验收只约束最终命令形态与判定结论。

### EXPECT-02 合回前验证 / 合回后复验同口径

合回前验证与合回后复验对登记的 .mjs / .js 关联用例按 EXPECT-01 的同一运行器形态执行（i_runCloseoutChecks / i_runCloseoutChecksAsync 的 files 组），不再因缺加载器把「npm test 能通过」的用例误判失败、误拦合回。

### EXPECT-03 兼容边界：推导不出来时维持既有裸形态

项目清单没有 test 脚本、脚本不是可安全映射的 node --test 形态（如 vitest 等异构命令或复合命令）、或脚本未声明 TS 加载器时，JS 用例维持既有裸 `node --test` 口径不变。反查确认：现行 scripts/tests 全部夹具均未播种带加载器的 test 脚本（含 ts-closeout-req-20261216-009 SC-03 的「JS 维持裸 node --test」断言），ATB 本体自身 test 脚本也是裸 `node --test` 形态——本条保证这些既有行为不受影响。

### 界面展示

不涉及界面改动。

## 根因

一句话：逐用例 / 逐文件运行入口只按测试文件自身的扩展名选运行器——`.ts` 走 `i_tsTestRunnerOf` 推导加载器，`.mjs` / `.js` 一律拼裸 `node --test`，没有任何一个入口参考项目 test 脚本实际声明的运行器形态；于是「项目对所有测试文件统一带 TS 加载器」这一真实口径在 JS 分支上被丢弃，缺加载器的子进程加载不了 .ts 依赖，结论与 npm test 相反。

## 影响面（同一口径的全部使用点，已按调用链反查）

构造「JS 用例裸 `node --test`」命令的全部位置（修复须统一收敛，不能只改其中一处）：

| 使用点 | 位置 | 用户入口 |
| --- | --- | --- |
| 单用例运行 | scripts/lib/case-run.mjs `i_runCase` 非 .ts 分支（第 82 行） | 看板测试卡「运行」（POST /api/testing/case-run） |
| 合回前验证 / 合回后复验 | scripts/lib/worktree-verification.mjs `i_runCloseoutChecks`（第 232 行）与 `i_runCloseoutChecksAsync`（第 304 行）的 `cases.files` 组 | 合回链路验证 |
| 确认复验 | scripts/lib/confirm-store.mjs `i_runProjectTestsAsync` 的 js 组（第 312 行） | 确认页「重新核验」 |
| 失败用例重跑 | scripts/lib/test-rerun.mjs（第 73 行） | 看板失败用例重跑 |
| 定时重跑 | scripts/lib/cron-tasks.mjs（第 1157 行） | 定时任务 |
| 分析红灯核验 | scripts/lib/refine-verification.mjs（第 238 行） | `atb refine done` |
| JS 栈命令模板 | scripts/lib/stack-support/js/lintest-info.mjs `i_testOne`（第 79 行）/ `i_testFile` | 栈目录静态路由装配（lang-router） |

对照不受影响的两类：`build-publish.mjs` 的失败用例重跑走 `npm test -- --test-name-pattern=…`（经 npm test，自带项目口径）；合回后全量测试本身也走 npm test。两类都天然带项目加载器，不在本单范围。

既有用例反查结论：现行 scripts/tests 下没有任何夹具播种了带加载器的 test 脚本，EXPECT-03 的兼容边界保证上述使用点现行断言不受影响。

## 修复方案（要点，供开发；以实现设计为准）

- 运行器推导收敛到栈目录（按最新「栈目录静态路由」设计，不回到动态加载 / exports 旧方案）：在 scripts/lib/stack-support/js/lintest-info.mjs 增加 JS 用例运行器推导——项目 test 脚本是 node --test 形态且声明了 TS 加载器（如 `node --import tsx --test …`）时，JS 用例运行器前置同一加载器；否则维持裸 `node --test`。推导读 test 脚本与任务设置声明，装配形态与 TS 栈 `f_tsRunnerOf` 同构（显式声明优先、test 脚本推导次之、都不可用回退既有形态）。
- 上表全部使用点消费同一推导，不再各自拼命令；`i_runCase` 与合回验证两体、同步与异步两体保持同一形态。
- 不改变 TAP 判定口径（退出码 + 顶层 ok 行精确匹配 + 无 SKIP/TODO）与 `--test-name-pattern` 精确匹配；不改变执行目录（项目根 / 条目工作区根）。
- 安全边界：复合脚本（含 `&&`、`npm run` 间接层）与非 node --test 形态一律不映射，回退既有裸形态；不为映射引入 shell 执行。

## 验收说明

- SC-01、SC-02 红灯用例转绿（见 test-cases.md；登记范围即本单新行为）。
- 影响面表中的全部使用点统一走栈目录推导（开发须反查全部调用点并留档核对记录，不能只改登记用例覆盖的两处）。
- `npm run lint` 0 错误 0 警告；关联用例与本单用例真实执行。
- 不新增 ESLint 禁词类源码检查；不放宽或修改现行 lint 规则。

## 关联

- BUG-20261218-005：本次实测两次误拦的直接诱因（合回后依赖安装把本地调试链接换回 npm 版插件，npm test 经 pretest lint 失败与逐用例加载器问题在此叠加暴露）。本单与它无依赖关系。
