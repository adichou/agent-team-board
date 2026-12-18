# 设计 — REQ-20261218-006 技术栈单文件接入：覆盖率运行与覆盖率表提取走栈目录

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

条目覆盖率（`scripts/lib/case-coverage.mjs`）与定时覆盖率（`scripts/lib/cron-tasks.mjs`）各自拼命令、各自从输出取覆盖率表；Node 之外的栈没有统一入口，定时覆盖率只认 `package.json` 的 `lint` / `test:coverage` 脚本，没有脚本的项目每轮失败并自动提 Bug。

## 方案

（技术选型、接口设计、影响面）

- **栈目录能力（静态路由口径，承接 REQ-20261218-011 已合入的栈目录骨架）**：三份 `stack-support/<lang>/lintest-info.mjs` 增加覆盖率相关能力，契约模块导出统一 i_ 前缀（既有导出保持不变），由 `lang-router.mjs` 静态导入并装配为栈对象上的裸名方法——
  - 可选 `i_extractCoverageTable(output)`（栈对象裸名 `extractCoverageTable`）：JS、TS 按 node:test `# start of coverage report` / `# end of coverage report` 起止标记截取（迁移 `case-coverage.mjs` 现有 `f_coverageTableOf` 逻辑）；无标记时返回完整输出（保留诊断）。Swift 不提供。
  - 可选**覆盖率运行方法**（接受文件范围入参，返回 `{ command, args }`；无法构成命令时按既有模板口径返回 `{ unavailable: true, reason }`，reason 中文点名原因）：实现取「`lintestAllWithCoverage` 加可选范围入参」或「另设覆盖率模板」其一（README SPEC-03，人工已确认两种形态任一即可）；Swift 栈以该方法声明覆盖率能力（沿用 V1 xccov / V2 插件输出路径，不提供 `extractCoverageTable`）。
  - 两个方法都是**可选方法，不进启动门禁必选方法表**：命令入口的门禁（`scripts/atb.mjs` 的 `f_ensureStackSupport`）按静态路由表只核对 `f_REQUIRED_STACK_METHODS` 里登记的必选方法（`lintest-info` → `testOne` / `testFile` / `testAll` / `lintestAll` / `lintestAllWithCoverage` / `parseResults`；`lint` 可选）。“本栈不支持覆盖率”的统一判定：语言未登记（`i_stackOf` 返回空）或栈对象**没有可用的覆盖率运行方法**（含无法识别栈的项目），不再看 `extractCoverageTable` 是否存在。
  - **新增栈文件类型的方式**：加栈目录文件（契约导出 i_ 前缀）+ lang-router 加一行静态导入与一个 case（裸名装配进栈对象）；有必选方法的文件类型在 `f_REQUIRED_STACK_METHODS` 登记后由启动门禁核对。不得出现运行时目录扫描、动态 `require` / `import()` 或语言登记表。
- **栈能力取用经路由（使用方接入迁移）**：`case-coverage.mjs` 与 `cron-tasks.mjs` 改经 `i_stackOf(language)` 取栈对象并调用裸名方法（覆盖率运行、`extractCoverageTable`、`lint`），删除对 `./stack-support/swift/lintest-info.mjs` 等契约文件的直接 import——这是 REQ-20261218-011 SPEC-03 明确留给使用方接入条目的调用方迁移，本单承担自己两个调用方。语言归属：条目覆盖率按引用文件所属栈（扩展名 / 栈归属），定时覆盖率按 `i_getLanguages` 命中的全部栈逐栈运行。
- **壳与栈分离**：`case-coverage.mjs` 保留语言无关部分——从 test-cases.md 全部语言引用块（`code-ref-js` / `code-ref-ts` / `code-ref-swift`，现行实现忽略 `code-ref-ts`）取运行文件、按文件所属栈分组、逐栈经栈对象调用覆盖率运行方法、计算本单新增行（逻辑与口径不变）、组织报告。多栈条目把各栈用例统计与覆盖率表合并进同一份 `coverage-report.md`（按栈分节），单栈条目报告结构与现状一致（回归要求）。
- **定时覆盖率**：`cron-tasks.mjs` 不再读 `package.json` 脚本名，覆盖率段改调栈对象覆盖率运行方法（全项目范围）、静态检查段改用栈对象 `lint` 方法（清单声明 lint 脚本时执行该脚本步骤，未声明时该段不执行）；能识别栈的项目创建任务不再走“缺脚本 409 + 脚本补写确认”（`i_cronTaskScriptGaps` 只保留在无法识别栈的项目残面，残面行为不变）；无脚本项目不再走“缺脚本失败 + 自动提 Bug”分支；栈不支持时记“不适用”并说明，不提 Bug。
- **TS 栈定向运行**：命令来自 ts 栈对象，在 JS 基础上加 `--import tsx`（与 REQ-20261218-005 SPEC-07 的 TS 模板同源）；引用文件按扩展名/栈归属路由到对应栈。

**开源选型（REQ-20260909-015）**：本单不引入新开源库——全部能力复用现有栈目录结构与 Node/Swift 既有工具链，无合适第三方库需要引入，无需 licenses.md。

## 影响的既有用例（回归面）

逐文件处置与修订依据见 test-cases.md「受影响既有用例处置表」；概要：

- `scripts/tests/ui/requirements/coverage-report-date-req-20261110-001.test.mjs`（JS 条目报告结构回归——行为不变，实现后作为回归验证）
- `scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs`（Swift 覆盖率回归，SC-08 / SC-09 / SC-10——行为不变）
- 定时任务用例组（`scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs`、`scripts/tests/ui/tasks/` 下断言两段 npm 命令对或缺脚本 409 / 补写确认的文件）：断言面随 SPEC-03 / SPEC-07 变化，实现时按处置表逐文件修订。

## 实施记录（开发轮，2026-12-18）

实现采用与 design 方案节一致的形态，落地时点选择与补充如下（均为已实现的现状，供评审核对）：

- **覆盖率模板另设**（SPEC-03 两形态取一）：JS / TS / Swift 三份 lintest-info 均新增可选方法 `i_coverageRun({ root, files, settings })`（栈对象裸名 `coverageRun`）——返回 `{ command, args }` 或按既有模板口径 `{ unavailable: true, reason }`；files 为项目根相对测试文件数组（条目覆盖率定向运行），省略时全量运行（定时覆盖率全项目范围）。JS / TS 的命令自带覆盖率统计范围排除旗标（`--test-coverage-exclude`，node_modules 与 litenvi 门面；逻辑自 case-coverage 迁入 JS 栈文件作 `i_coverageExcludeArgs` 包内协作者，ts 复用同一实现）。
- **覆盖率表提取**：JS 栈实现 `i_extractCoverageTable`（node:test 起止标记之间、含标记；无标记保留完整输出），TS 复用 JS 实现再导出；Swift 不提供（覆盖率输出本身是可读表格）。两方法均不进启动门禁必选方法表。
- **Swift 静态检查走栈**：Swift lintest-info 新增可选 `i_lint`——V1 返回 `swift build`（定时覆盖率「静态检查」段的命令来源），V2 返回 unavailable（插件命令一次完成，调用方记该段未执行），`f_executeSwiftRun` 改经栈对象取用；覆盖率命令经 `coverageRun` 取得。Swift 使用方协作方法（swiftModeOf / swiftRangeArgsOf / swiftLabel / parseSwiftFailures / swiftCaseExecuted）随栈对象装配，`i_swiftCoverageArgsOf` 因调用面收敛到栈文件内部降为私有 `f_`。
- **条目覆盖率（case-coverage.mjs 壳与栈分离）**：引用块解析扩展到全部语言（code-ref-js / code-ref-ts / code-ref-swift），引用文件所属栈经路由 `i_languageOfFilePath` 按扩展名归属（002 SPEC-07：识别收敛到 lang-router，避免在 stack-support 外做扩展名分流）；逐栈定向运行、报告按栈分节。项目无法识别栈（`i_getLanguages` 为空）或引用组所属栈没有可用覆盖率运行方法时返回 `{ ok: false, unsupported: true, error: '本栈不支持覆盖率：…' }`（HTTP 200，不运行命令、不写报告、不留痕提交）；Swift 组需 SwiftPM 项目，否则记「不参与」说明；TS 项目缺 tsx 时模板返回 unavailable，按可定位错误结束（UC-02 呈现口径）。多栈条目每栈一节（用例统计 → 测试范围 → 覆盖率 → 标准错误输出，Swift 节保持既有五节结构），单栈条目报告结构与现状一致；覆盖率围栏在有覆盖率表时保留栈对象提取的表格原文（含起止标记，SPEC-01），其后接本单口径的未覆盖行清单，无表时沿用占位说明。接口回包统一为 `{ coverage: … }`（与 /api/testing/case-report 同形）。
- **定时覆盖率（cron-tasks.mjs）**：node 系栈按 `i_getLanguages` 逐栈运行（js 先于 ts）；静态检查段执行各栈 lint 方法返回的脚本步骤（多栈命中同一脚本去重只执行一次，全部未声明 lint 时该段记 not-run、不判失败）；覆盖率测试段逐栈执行 coverageRun（全项目范围），任一栈无法构成命令（如 TS 缺 tsx）按项目配置问题失败收尾、不提 Bug；无法识别栈的项目记「不适用」失败收尾、不伪造数字、不提 Bug（SPEC-06 / SPEC-07）。摘要文案由「npm test 通过/失败」改为「覆盖率测试通过/失败」（段命令不再是 npm）；lint 段失败的既有文案「lint 失败，测试未运行」保持不变。sidecar reporter（REQ-20261211-004 用例耗时）只在该项目恰为单栈时附加（事件文件按单次运行写入，多栈进程共用会互相覆盖），多栈耗时统计回退 TAP 解析；多栈覆盖率指标取首个采集到的栈（js 优先），单栈行为与现状一致。
- **创建入口（SPEC-07）**：`i_cronTaskScriptGaps` 对能识别出栈的项目（package.json 或 Package.swift 任一存在）恒返回空缺脚本清单（直接创建、不进补写确认）；检测与确认流程只保留在无法识别栈的项目残面（行为不变）。保存按钮补防重守卫（口径同确认按钮——直接创建也经保存按钮发起，防双击重复建任务）。
- **界面（中英文同步）**：条目侧栈不支持时报告区域明确提示「本栈不支持覆盖率」并带原因（展示层内存态：生成接口回包带出、不落盘，刷新或生成成功后回既有空态），新增 i18n 词条；定时侧「不适用：…」随运行摘要展示（账本文字，与既有 cron 摘要同口径不翻译）。覆盖率报告保留原生表格后，未覆盖行清单的解析（「查看代码」「复制」）收紧为只认两列行，原生表格五列行不混入本单口径清单。

## 分析轮裁定与修订记录（交回分析处置，2026-12-18）

开发轮交回的两类受阻点在本轮裁定并落地，均为测试驱动与验证面修订，不改业务源码、不改 lint 规则。SC-2S-09 先按 run-20261218-143816-faef 改形处置，后经用户裁定改为删除（见第一节）；第二节各文件的驱动改写保持有效。

### 一、SC-2S-09：栈覆盖率命令的真实执行前提与 litenvi 世界能力冲突（用户裁定：删除用例）

**冲突点**：定时覆盖率的栈命令是全项目范围形态（`node --test --experimental-test-coverage`，无测试文件实参，cron-tasks 经栈对象 `coverageRun({ root })` 无 files 调用）；已发布的 litenvi-node 1.2.0 lite-cmd-node 的内置 `node --test` 运行器契约要求显式指定测试文件（FEATURE.md「lite-cmd-node」节；实现内 `--test 需要显式指定测试文件`），世界内任何合规实现都无法真实执行无文件实参的形态——回归用例 SC-2S-09（REQ-20261209-001）的验收前提与测试框架能力冲突，在当前环境必然红。

**处置（用户裁定，2026-12-18）**：交回分析轮（run-20261218-143816-faef）曾把该例改形为「命令形态断言 + 显式文件实参驱动真实执行」双断言面并跑绿；用户复核后裁定**该用例不需要，直接删除**——不向 litenvi 项目提需求，也不在测试框架里做替代覆盖。删除已随本裁定落地（测试文件与条目文档同步修订）。

**删除后的覆盖口径（如实描述，不虚构覆盖）**：

- 定时覆盖率「命令取自栈目录、全项目范围形态」的命令来源与形态，由本单登记用例 SC-04 的接口回包与命令账本断言承载（SC-04 与 SC-02 已覆盖定时、条目两个入口）；
- 该命令的端到端真实执行（原生测试文件发现、真实 TAP 与真实 V8 覆盖率产出）在已发布 litenvi-node 1.2.0 下不可自动化验证，不在本单范围；test-cases.md「未覆盖范围」UC-03 如实登记该缺口，由真实环境使用与全量回归观察兜底；
- 上游 litenvi 能力如后续支持无文件实参的发现形态，需要复验时另立单，不在本单展开。

### 二、旧编排形态场景按新分段语义的改写口径（逐条）

三文件为「npm test 前置检查」旧编排的深层场景用例，新两段编排（静态检查段 = 清单 lint 脚本步骤 eslint 形态；覆盖率测试段 = 栈目录 node 命令）下的改写口径如下，本轮已全部修订跑绿（修订依据 SPEC-03）：

| 文件 · 用例 | 驱动方式（改后） | 断言面（变化点） |
| ---- | ---- | ---- |
| `cron-rerun-paths-bug-20261204-006` QA01～03 | npm 替身退役；eslint 替身即时通过（静态检查段），node 命令钩子对覆盖率调用装配受控回包（首轮失败 TAP）；重跑闸门不变、重跑真实执行 | 断言全部不变（重跑语义不受命令源影响） |
| `cron-rerun-paths-bug-20261204-006` QA04（挂起形态） | 用户级 node 替身承接覆盖率调用——写出通过 TAP 后挂住不退出，人工终止按进程组结束；本例不进重跑，用户级替身不遮蔽重跑真实执行 | 断言全部不变 |
| `cron-rerun-timeout-bug-20261204-006` SC-BUG6-06 | 移除用户级 node 替身（它按 PATH 序遮蔽系统 node，重跑闸门的 runBuiltin 会落到替身而不是真实运行器）；覆盖率调用改由 node 命令钩子直接装配受控回包，重跑回落系统内置运行器真实执行 | 重跑 spawn 账本定位实参改按 `--test-name-pattern`（覆盖率段栈命令同样带 `--test`，原 `--test` 定位会错配到覆盖率调用） |
| `cron-duration-qa-branches-bug-20261204-007` SC-QA-05 | lint 失败注入点从「npm test 前置检查」改为静态检查段独立失败（eslint 替身闸门挂起 → 推进 10 分钟 → lint 报错输出退出码 1 放行） | 断言不变（lint.ok=false、测试未运行、提 1 Bug、耗时=静态检查段） |
| `cron-duration-qa-branches-bug-20261204-007` SC-QA-06 | 截断注入点从「npm test 前置 lint 输出」改为覆盖率命令输出（node 替身闸门放行 12 万字符以上无 TAP 报错、退出码 1） | `run.lint.ok` 由 null 改断 true——两段编排下静态检查段独立先行通过（SPEC-03），不再随测试段输出连带记未知 |
| `cron-duration-qa-branches-bug-20261204-007` SC-QA-07 | 启动失败注入点从「npm test 启动失败」改为覆盖率命令段启动失败（node 替身闸门挂起后直发 error 事件；本例不装重跑钩子——钩子的 runBuiltin 包装会把 error 转成退出码回包，只有直连替身能把 error 送达进程边界） | 断言不变（测试未运行、lint.error 含「启动失败」、不提 Bug、整轮耗时 0）；用例标题同步改为「覆盖率命令启动失败」 |

其余定时用例组（处置表 b 组与实现时新增修订文件）开发轮已修订跑绿；本轮对上表四文件复核全部通过（QA01～04、SC-BUG6-06、QA-05～07 及同文件其余用例）。

## 风险与边界

- 多栈合并报告的用例统计口径（各栈分别解析登记引用）需与检视报告口径一致，避免重复计数。
- 定时覆盖率不再要求 npm 脚本后，原先「脚本缺失 = 失败」的告警语义由「栈命令执行结果」承担；脚本齐备项目的静态检查段从「固定 `npm run lint`」改为「栈 `lint` 方法返回的脚本步骤」（同一脚本、不经 npm 包一层），相关 argv 断言随实现修订，修订依据按处置表留档。
- Java、Go 等未接入栈按 SPEC-06 明示不支持，不伪造数字。
