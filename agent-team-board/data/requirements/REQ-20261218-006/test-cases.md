# 测试用例 — REQ-20261218-006 技术栈单文件接入：覆盖率运行与覆盖率表提取走栈目录

> 分析轮（litenvi v2，静态路由口径）：本文件 4 个登记红灯用例由上一登记轮产出，本轮领取时引用块原文逐字保留（按 REQ-20261125-004 SPEC-05，领取时已有的登记不重复执行红灯核验）。入口均为真实看板前后端（lite 链：lite-board 装配 + `/api/testing/case-coverage`、`/api/cron-tasks` 公开接口），外部 node 命令在命令边界装配输出与退出码，命令账本（argv、cwd）作「运行方式来自栈目录、逐栈定向」的观测面；栈能力断言全部经接口入口与命令账本，不直接引用生产侧 i_ 导出（`atb/no-out-of-level-access`）。全部 4 个登记红灯用例都在 `scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs`。

## 用例统计

- 总数：4 条登记红灯用例（测试文件内标签 SC-01 ～ SC-04，测试回调具名），护栏用例不登记不列出。
- 规格维度与用例对应：SPEC-01 → SC-01；SPEC-02 → SC-01、SC-02；SPEC-03 → SC-02、SC-04（另复用 SC-01）；SPEC-06 → SC-03；SPEC-07 → SC-04；SPEC-04、SPEC-05 写豁免（见各自条目）。
- 用户裁定（2026-12-18，对上一轮改形方案复核后改为删除）：**SC-2S-09 删除**（`scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs`，REQ-20261209-001 回归用例）——该例的验收前提是栈覆盖率命令的全项目范围形态（无测试文件实参）在 litenvi 世界内真实执行，而已发布 litenvi-node 1.2.0 lite-cmd-node 的内置 `node --test` 运行器要求显式测试文件实参，该形态在世界内必然被拒；上一轮（run-20261218-143816-faef）曾按「命令形态断言 + 显式文件实参驱动真实执行」改形跑绿，用户复核后裁定该用例不需要、直接删除，不向 litenvi 项目提需求、不虚设替代覆盖。同文件 SC-2S-10 与其余用例不受影响；删除产生的验证面变化见「未覆盖范围」UC-03。
- 上一轮（run-20261218-143816-faef，开发交回分析后的裁定轮）修订与依据——无新增登记用例（交回原因是既有用例的验证面与驱动修订，不是本单新行为；登记面不变），详见 design.md「分析轮裁定与修订记录」：
  - **旧编排形态场景按新分段语义改写驱动**（三文件，逐条改写口径见 design.md 第二节表格）：`cron-rerun-paths-bug-20261204-006`（QA01～04，栈命令替身接线）、`cron-rerun-timeout-bug-20261204-006`（SC-BUG6-06，移除遮蔽系统 node 的用户级替身使重跑回落真实运行器）、`cron-duration-qa-branches-bug-20261204-007`（SC-QA-05 / 06 / 07，lint 失败 / 截断 / 启动失败三个分支的注入点改到独立命令段；SC-QA-06 断言面随两段编排修订：run.lint.ok 由 null 改断 true）。修订依据：本单 SPEC-03。
- 上一轮（run-20261218-122444-c8d9）修订与依据：
  - 测试文件观测面修订一处：`f_isCoverageCall` 由「`argv[0] === '--test'` 且带覆盖率参数」改为「实参含 `--test` 且带 `--experimental-test-coverage`（顺序无关）」。依据：静态路由下 TS 栈覆盖率命令沿用 REQ-20261218-005 SPEC-07 形态（`--import tsx` 在前，如 `node --import tsx --test --experimental-test-coverage <file>`），原判定只认 JS 形态，实现后会漏配 TS 调用、SC-01 / SC-02 的绿灯不可达。
  - README 规格文字、design.md 方案按静态路由口径修订（契约导出 i_ 前缀、`i_stackOf` 路由栈对象取用、新增栈文件类型 = 加栈目录文件 + 路由加一行静态导入与一个 case）；上游依赖状态按实际改写（REQ-20261218-005 交付物已随 REQ-20261218-011 合回）。
  - 本轮无新增登记用例：本单新行为的红灯面（TS 引用定向运行、混合逐栈合并、无法识别栈明示不支持、无 npm 脚本项目定时走栈命令）已由上述 4 例完整覆盖。
- 用例影响：静态路由改版（REQ-20261218-011）对本条目用例无回落面（核对依据见处置表 a 组）；本单规格实现时的既有用例回归修订面见处置表 b 组，逐文件留档、实现时修订。
- 上一轮（run-20261218-122444-c8d9）实际执行（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-006`，开工即合并主分支 fix-timer——静态路由已并入，`scripts/lib/stack-support/` 为 lang-router + js/ts/swift 三份 lintest-info）：
  - `node --test --test-name-pattern`（4 例分两组执行）：4/4 `not ok`，`failureType: 'testCodeFailure'`、`code: 'ERR_ASSERTION'`（有效断言红灯，红灯点与各用例说明一致）。
  - `npx eslint scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs --max-warnings 0`：0 错 0 警。
- 本轮（run-20261218-143816-faef）实际执行（同一工作区，停放现场续跑；开发实现已保留）：
  - `node --test scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs`（--test-name-pattern "SC-2S-09|SC-2S-10"）：2/2 `ok`（SC-2S-09 按当轮裁定改形后转绿；SC-2S-10 保持通过。该例后经用户裁定删除，见上）。
  - `node --test scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs`：4/4 `ok`（QA01～04）。
  - `node --test scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs`：1/1 `ok`（SC-BUG6-06）。
  - `node --test scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs`：10/10 `ok`（含修订的 SC-QA-05 / 06 / 07 与同文件其余用例复核）。
  - 本单 4 条登记红灯用例复核：`node --test scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs` 4/4 `ok`；5 个涉改测试文件 `npx eslint … --max-warnings 0` 0 错 0 警（含 4 个登记用例所在文件）。
- 删除落地轮实际执行（用户裁定后，同一工作区续跑，SC-2S-09 及其专属代码已移除）：
  - `node --test scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs`：1/1 `ok`（SC-2S-10 保持通过）。
  - `npx eslint scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs --max-warnings 0`：0 错 0 警。

## 开发轮修订记录（run-20261218-1219）

开发按已确认用例实现跑绿：4 条登记红灯用例全部转绿（lint 0 错 0 警），无新增开发用例（未登记面不变，用例统计不变）；开发过程中补的断言写在既有用例体内、未抽 helper。处置表 b 组的既有用例按「修订依据 = 本单 SPEC-03 / SPEC-07」逐文件修订，修订内容归纳为三类（各文件按其断言面取用）：

1. **命令桩 wiring**：npm 两段替身（`['run','lint']` / `['run','test:coverage']` 命令对）改为栈命令替身——eslint 替身回应静态检查段（清单声明的 lint 脚本步骤），node 替身回应覆盖率测试段（`node --test --experimental-test-coverage` + 统计范围排除旗标 + REQ-20261211-004 sidecar 参数）；两段编排断言 helper（`f_assertTwoSegmentCalls`）随新形态修订。依据 SPEC-03。
2. **缺脚本语义翻转**：缺 lint / test:coverage 脚本的夹具由「失败落账 + 自动提 Bug」改为「对应段不执行 / 走栈命令照常运行、不提 Bug」。依据 SPEC-07。
3. **创建确认流收敛**：带清单夹具的「409 + 补写确认」断言改为「直接创建成功且不改写清单」；无法识别栈残面（无清单）用例不动。依据 SPEC-07。

### 处置表 b 组各文件修订结果

| 文件 | 修订结果 |
| ---- | ---- |
| `cron-create-script-setup-req-20261214-003.test.mjs` | 已修订：SC-CS-01～05 / 07 / 08 / 09 改断言直接创建成功且清单逐字节不变；SC-CS-06（无清单残面）不动；SC-G-01 / G-02 护栏保持通过 |
| `cron-two-step-scripts-req-20261209-001.test.mjs` | 已修订：SC-2S-03 / 04 改栈命令形态断言；SC-2S-05 / 07 / 08 按缺脚本语义翻转（缺 lint 段记未执行、缺 coverage 走栈命令、不提 Bug） |
| `cron-two-step-order-req-20261209-001.test.mjs` | 已修订：SC-2S-01 / 02 / 06 改栈命令形态断言（含闸门挂起与阶段窗口断言，语义不变） |
| `cron-real-two-step-req-20261209-001.test.mjs` | SC-2S-10 已修订（lint 失败路径走栈命令，标记文件断言成立），1/1 ok；**SC-2S-09 经用户裁定删除（2026-12-18）**——其验收前提（全项目范围形态栈覆盖率命令在世界内真实执行）与已发布 litenvi-node 1.2.0 内置运行器契约冲突、不可自动化验证；上一轮曾改形跑绿（run-20261218-143816-faef），删除决定与覆盖口径见 design.md「分析轮裁定与修订记录」与「未覆盖范围」UC-03 |
| `cron-stage-marker / cron-stage-run / cron-stage-view / cron-stage-qa / cron-stage-verdict` | 已修订：命令桩改栈命令替身（闸门与阶段窗口断言语义不变）；SC-23 的启动失败模拟随原语义只落在覆盖率测试段；stage-run 的重跑闸门匹配器排除覆盖率调用 |
| `cron-coverage-duration / cron-coverage-qa / cron-line-collect / cron-line-baseline` | 已修订：覆盖率段命令与输出来源改栈命令（输出仍为 node:test 覆盖率表，解析口径不变）；sidecar 事件写盘与耗时断言保持；DU-06 夹具按两段形态改为 lint 段失败；coverage-qa 的失败重跑替身并入 node 命令分流（覆盖率调用消耗序列、重跑调用回固定输出） |
| `cron-run-failure / cron-run-trigger / cron-run-now / cron-dispatch-history / cron-truncated-output` | 已修订：命令桩 wiring 改栈命令形态，函数型 stdout（按轮次出不同失败现场）保留 |
| `cron-skip-reason-bug-20261211-005.test.mjs` | 已按 SPEC-07 处置：可识别栈项目「缺 test:coverage 跳过」分支消失，相关断言随运行形态修订 |
| `cron-manual-dev-defer / cron-rerun-paths` | 已修订：409 断言（其他语义）不变，仅桩 wiring 随覆盖率命令形态调整 |
| `cron-tasks-ui-req-20261030-001.test.mjs`、`cron-tick-log-bug-20261211-005.test.mjs` | 实现后全量回归核对（夹具齐全脚本创建行为不变；头注释旧契约描述顺手更正） |
| `swift-scheduled-run-req-20261216-012.test.mjs` | 不修订（外部行为不变，Swift 通路改经栈对象取用）；回归通过 |
| `coverage-report-date / swift-run-coverage / swift-review-coverage / report-coverage / coverage-copy-align` | 不修订（JS 报告结构回归、Swift 覆盖率、报告拷贝对齐）；这 5 个文件本身回归通过，但「覆盖率围栏新增原生表格原文后既有断言全部保持通过」的说法不实——`case-count-consistency-bug-20261126-001.test.mjs` 的 SC-01（全绿空态断言）与本单新展示行为冲突、`scripts/tests/bin/tasks/` 下 4 个 cron/合回用例文件与 `req-detail-testcase` 的夹具也漏适配，合回后共 11 条既有用例稳定失败，由 BUG-20261218-017 补修（SC-01 空态断言与 TAB-06 的两条旧反断言「不含全量百分比列 / 不含 all files 行」均经用户裁定 2026-12-18 修订，其余为替身与夹具适配） |

### 实现时新增修订的文件（处置表未逐条列出，全量回归核对发现，修订依据同上三类）

`cron-auto-bug-dedup-bug-20261214-005`、`cron-auto-bug-return-req-20261207-001`、`cron-failure-attribution-bug-20261201-008`、`cron-failure-message-bug-20261205-005`、`cron-failure-message-variants-bug-20261205-005`、`cron-duration-whole-round-bug-20261204-007`、`cron-duration-qa-branches-bug-20261204-007`、`cron-rerun-pass-bug-req-20261215-001`、`cron-rerun-timeout-bug-20261204-006`、`cron-idle-catchup-stop-bug-20261212-008`、`cron-ai-banner-bug-20261212-007`、`cron-tasks-result-run / qa / link-i18n-req-20261204-002`、`cron-tick-idle-req-20261208-006`、`cron-slow-case-*`（manage / misc / file / register / verdict）等断言「npm test 通过/失败」摘要文案或 npm 命令对 wiring 的定时任务用例：摘要文案随 SPEC-03 改为「覆盖率测试…」、桩 wiring 改栈命令形态，断言口径不变。

### 本轮实际执行（开发轮）

- 本单 4 条登记红灯用例转绿：`node --test --test-name-pattern "只有 TS 引用|无法识别栈" …` 与 `"混合语言引用|无 npm 脚本" …` 各 2/2 `ok`。
- `npm run lint`：0 错 0 警。
- 回归面：处置表 b 组与实现时新增修订文件按上表修订后逐文件跑绿；`cron-real-two-step-req-20261209-001.test.mjs` SC-2S-09 受阻（原因见上表与 design.md「分析轮裁定与修订记录」），随回执交回分析。

### 剩余修订面处置结果（交回分析轮 run-20261218-143816-faef 已全部修订跑绿）

以下文件为处置表未逐条列出、开发轮全量回归核对发现的深层场景用例，夹具是「npm test 前置 lint 失败 / 输出截断 / 启动失败」等旧编排形态。本轮按新分段语义改写驱动并跑绿，逐条改写口径（驱动方式、断言面）留档于 design.md「分析轮裁定与修订记录」第二节：

- `cron-rerun-paths-bug-20261204-006.test.mjs`（QA01～QA04：重跑转通过 / 重跑超时 / 重跑期终止场景）——栈命令替身接线（eslint 静态检查段即时通过；覆盖率调用经 node 命令钩子装配受控回包；QA04 挂起形态由用户级 node 替身承接），重跑闸门与真实执行口径不变，断言全部不变。4/4 ok。
- `cron-rerun-timeout-bug-20261204-006.test.mjs`（SC-BUG6-06：重跑闸门计数断言随命令形态错位）——移除遮蔽系统 node 的用户级 node 替身（它会让重跑闸门的 runBuiltin 落到替身而不是内置运行器），覆盖率调用改由钩子直接装配受控回包；重跑 spawn 账本定位改按 `--test-name-pattern` 实参。1/1 ok。
- `cron-duration-qa-branches-bug-20261204-007.test.mjs`（SC-QA-05 / 06 / 07：lint 失败、输出截断、启动失败三场景的整轮耗时）——注入点分别改为静态检查段失败（eslint 替身闸门）、覆盖率命令输出截断、覆盖率命令启动失败；SC-QA-06 断言面随两段编排修订（run.lint.ok 由 null 改断 true——静态检查段独立先行通过，SPEC-03），SC-QA-07 标题同步改为「覆盖率命令启动失败」。3/3 ok（全文件 10/10 ok）。

另有 `cron-idle-catchup-stop-bug-20261212-008.test.mjs` 的 `liteTimer.t_pendingCount is not a function` 在基线（改动前）同样失败，属存量问题、与本单无关，不随本单修订。

### 执行命令

```bash
# 本单登记用例（SC-01 ～ SC-04）
node --test --test-name-pattern "只有 TS 引用|无法识别栈" scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs
node --test --test-name-pattern "混合语言引用|无 npm 脚本" scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs
npx eslint scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs --max-warnings 0
# 删除 SC-2S-09 后的既有用例回归（REQ-20261209-001 / BUG-20261204-006 / BUG-20261204-007 回归面）
node --test scripts/tests/bin/tasks/cron-real-two-step-req-20261209-001.test.mjs
node --test scripts/tests/ui/tasks/cron-rerun-paths-bug-20261204-006.test.mjs
node --test scripts/tests/ui/tasks/cron-rerun-timeout-bug-20261204-006.test.mjs
node --test scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs
```

## 场景登记

- SCEN-01 无法识别栈的项目（无 package.json 也无 Package.swift）经条目覆盖率入口触发「本栈不支持覆盖率」（对应：SPEC-06 SC-03）
- SCEN-02 无 npm 脚本项目的定时覆盖率创建与运行，同一栈命令行为在定时入口的独立观测（对应：SPEC-07 SC-04）
- SCEN-03 混合语言条目逐栈运行并合并报告，单栈条目保持现状结构（对应：SPEC-02 SC-02）
- SCEN-04 定时任务侧「栈不支持记不适用」分支需第四语言栈夹具才能触发（处置：UC-01）

## 具体用例

### SPEC-01 覆盖率表提取方法

覆盖率表提取方法：栈目录三份 `lintest-info.mjs` 契约文件提供可选的覆盖率表提取方法——契约模块导出 `i_extractCoverageTable(output)`，由 lang-router 静态导入装配为栈对象上的裸名方法 `extractCoverageTable`（REQ-20261218-011 静态路由口径），返回输出里覆盖率表的文字；JS、TS 按 node:test 的 `# start of coverage report` / `# end of coverage report` 起止标记截取（含标记），没有覆盖率表时保留完整输出，不静默丢弃诊断信息；Swift 不提供该方法（其覆盖率输出本身是可读表格）。

提取行为经条目覆盖率报告的黑盒结果核验：报告「覆盖率」节应保留起止标记之间的表格文字；栈方法本身可测入口在使用方（本单经条目覆盖率入口），测试不直接引用生产 i_ 导出。

#### 正常流程

##### SC-01 只有 TS 引用的条目按 TS 栈定向运行并保留覆盖率表

- 对应规格：SPEC-01（报告保留起止标记之间的表格文字）、SPEC-02（逐栈定向运行）。
- 前置数据：项目根 package.json 声明 tsx 依赖、tests/demo.test.ts 含具名用例；条目只登记一个 code-ref-ts 引用；node 命令边界对覆盖率调用装配通过输出（TAP + 覆盖率表）。
- 真实入口操作：POST `/api/testing/case-coverage`（条目详情「代码检视」同一接口）。
- 预期：覆盖率生成成功；node 账本出现实参显式含被引 TS 文件且带 `--import tsx` 的覆盖率调用（TS 栈形态，`--import` 在前）；coverage-report.md 落盘且含起止标记；当前实现忽略 TS 引用报「没有 code-ref-js / code-ref-swift 引用」→ 断言红灯。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs",
  "method": "testTsOnlyRefsRunTargetedTsCoverage"
}
```

### SPEC-02 运行范围取全部语言、逐栈定向运行

运行范围取全部语言、逐栈定向运行：条目覆盖率按 `test-cases.md` 里全部语言的引用块（`code-ref-js`、`code-ref-ts`、`code-ref-swift`）确定运行文件（现行实现忽略 `code-ref-ts` 引用），按引用文件所属栈逐栈**定向运行引用文件**（JS、TS 走 node 通路，Swift 走 swift 通路），不做全量运行后再按引用筛选报告。

#### 正常流程

##### SC-02 混合语言引用逐栈各自运行并合并为一份报告

- 对应规格：SPEC-02（逐栈定向运行）、SPEC-03（多栈合并报告）。
- 前置数据：条目同时登记 code-ref-js（scripts/tests/demo.test.mjs）与 code-ref-ts（tests/other.test.ts）引用，两个文件真实存在；node 命令边界分别装配带与不带 `--import tsx` 的通过输出。
- 真实入口操作：POST `/api/testing/case-coverage`。
- 预期：出现 JS 调用（含 demo.test.mjs、不含 tsx）与 TS 调用（含 other.test.ts、带 tsx）两条覆盖率调用；报告同时包含两个引用文件；当前实现只解析 code-ref-js、单次运行 → 断言红灯。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs",
  "method": "testMixedRefsRunPerStackAndMergeReport"
}
```

SPEC-02 的单栈定向形态另由 SC-01（同文件 `testTsOnlyRefsRunTargetedTsCoverage`，登记于 SPEC-01 条目）共同验证。

### SPEC-03 覆盖率运行与静态检查命令取自栈目录

覆盖率运行与静态检查命令取自栈目录：栈目录经语言路由栈对象（`i_stackOf(language)` 返回的栈对象，方法名为裸名）提供**接受文件范围**的覆盖率运行方法（`lintestAllWithCoverage` 模板加可选范围入参，或另设覆盖率运行模板，实现取其一；无法构成命令时按既有模板口径返回不可用与中文原因）；条目覆盖率与定时覆盖率任务的覆盖率段与静态检查段都取自栈对象（静态检查用栈对象的 `lint` 方法：清单声明 lint 脚本时执行该脚本步骤，未声明时该段不执行），不再读 `package.json` 的 `lint` / `test:coverage` 脚本名。混合语言条目逐栈各自运行，把各栈的用例统计与覆盖率表合并进同一份 `coverage-report.md`（按栈分节）；单栈条目的报告结构与现状一致。

#### 正常流程

##### SC-04 无 npm 脚本项目定时覆盖率走栈命令不提 Bug

- 对应规格：SPEC-03（定时覆盖率使用栈目录命令）、SPEC-07（不再因缺 npm 脚本失败、不提 Bug）。
- 前置数据：项目根 package.json 只有名称（无 lint / test:coverage 脚本）与可通过的测试样例；node 命令边界对覆盖率调用装配通过输出。
- 真实入口操作：POST `/api/cron-tasks` 创建任务 → POST `/api/cron-tasks/{id}/run` 手动触发 → 轮询运行账本落终态。
- 预期：任务直接创建成功（不再 409）；运行通过、测试段记已运行、bugIds 为空；node 账本出现栈命令形态覆盖率调用（含 `--test` 与 `--experimental-test-coverage`，而非 npm run test:coverage）；当前实现创建 409、运行失败并提 Bug → 断言红灯。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs",
  "method": "testScheduledCoverageWithoutNpmScriptsUsesStackCommand"
}
```

条目覆盖率侧「命令取自栈目录、合并报告按栈分节」由 SC-01 / SC-02 共同验证；SC-04 与 SC-02 是同一行为在两个入口（定时任务、条目检视）的独立观测，登记内容相同、各自计数。

豁免专用用例：SPEC-03 的「栈目录提供接受文件范围的覆盖率运行方式」属实现形态选择（模板加范围入参或另设模板任一），黑盒上由 SC-02 / SC-04 的命令形态断言承载，不另设独立说明块。

### SPEC-04 壳与栈分离

壳与栈分离：`case-coverage.mjs` 与 `cron-tasks.mjs` 只保留语言无关的部分（确定范围、经栈对象调用栈运行方式、计算新增行、组织报告、两段编排与落账）；运行命令与覆盖率表提取由栈目录提供——两个调用方改经语言路由栈对象取用栈能力（REQ-20261218-011 SPEC-03 留给使用方接入条目的迁移由本单承担），不再直接 import 栈目录契约文件的 i_ 协作函数。

#### 正常流程

##### SC-05 壳与栈分离后的条目覆盖率仍按规格产出报告

- 对应规格：SPEC-04（壳与栈分离）。
- 前置数据与操作：同 SC-01 / SC-02（TS 引用定向运行、混合引用逐栈合并的真实接口操作）。
- 预期：分离后的外部行为与 SC-01 / SC-02 一致（定向运行、逐栈合并、报告结构不变）——分离是内部结构重构，黑盒经同一批用例核验；「调用方经栈对象取用、不直接 import 契约文件」属静态装配结构，由评审核对实现与 design（lint 规则承载导出级别与访问边界），不设运行时红灯。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs",
  "method": "testTsOnlyRefsRunTargetedTsCoverage"
}
```

豁免专用用例：壳与栈分离是内部结构重构、无独立用户可见行为；黑盒行为由 SC-01 / SC-02 承载，结构层面的回归由既有覆盖率用例（coverage-report-date、swift-run-coverage 两文件）在实现后一起验证，不另设独立红灯。

### SPEC-05 三个内置栈

三个内置栈：JS、TS 栈提供 `extractCoverageTable` 与覆盖率运行方法（TS 命令在 JS 基础上加 `--import tsx`，与已合入的 REQ-20261218-005 SPEC-07 TS 模板同源）；Swift 栈以覆盖率运行方法声明覆盖率能力（沿用现有 Swift 覆盖率实现——V1 `xcrun xccov` 表、V2 插件覆盖率输出，本身就是可读表格），不提供、也不需要 `extractCoverageTable` 转表。覆盖率方法为可选方法，不进启动门禁的必选方法表（门禁按 REQ-20261218-011 SPEC-04 只核对必选方法，`lint` 本就可选）。

#### 正常流程

##### SC-06 JS 栈提供覆盖率表提取、Swift 沿用原路径

- 对应规格：SPEC-05（三个内置栈的能力分工）。
- 前置数据与操作：同 SC-01（JS/TS 提供 extractCoverageTable 的黑盒效果——报告保留表格文字）。
- 预期：JS、TS 条目报告含起止标记间的覆盖率表；Swift 行为不变（由既有用例回归）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs",
  "method": "testTsOnlyRefsRunTargetedTsCoverage"
}
```

豁免专用用例：Swift 行为本单不变（沿用 V1 xccov / V2 插件输出），回归由既有 `swift-run-coverage-req-20261216-012.test.mjs`（SC-08 / SC-10）覆盖；本条目不新增 Swift 红灯，上面引用仅证明 JS 栈侧的提取行为已由 SC-01 覆盖。

### SPEC-06 不支持要明示（按能力声明判定）

不支持要明示（按能力声明判定）：“本栈不支持覆盖率”的判定经语言路由做出——语言未登记（`i_stackOf` 返回空）或栈对象**没有可用的覆盖率运行方法**（SPEC-03）时按不支持处理，不以 `extractCoverageTable` 是否存在判定（否则会误伤 Swift）；无法识别出已接入栈的项目（如既无 `package.json` 也无 `Package.swift`）同样按不支持处理。栈不支持时，条目覆盖率接口返回不支持结果与原因、不写 `coverage-report.md`、不留痕提交、不显示覆盖率数字；定时覆盖率不伪造数字、不空转通过。

#### 正常流程

##### SC-03 无法识别栈时条目覆盖率明示不支持

- 对应规格：SPEC-06（不支持明示、按能力声明判定）。
- 前置数据：项目根无 package.json 也无 Package.swift；条目登记 code-ref-js 引用，被引文件真实存在。
- 真实入口操作：POST `/api/testing/case-coverage`。
- 预期：coverage.unsupported 为 true 且说明含「本栈不支持覆盖率」；不发起覆盖率命令；不写 coverage-report.md、不留痕提交；当前实现按 Node 项目照跑并生成报告 → 断言红灯。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs",
  "method": "testUnknownStackReportsUnsupported"
}
```

### SPEC-07 定时覆盖率不再因缺 npm 脚本而失败

定时覆盖率不再因缺 npm 脚本而失败：能识别出栈的项目（有 `package.json` 或 `Package.swift` 任一）按 SPEC-03 走栈目录命令，创建定时任务不再因缺 `lint` / `test:coverage` 脚本被拦，也不再进入脚本补写确认（REQ-20261214-003 的确认流程只保留在无法识别栈的项目这一残面，残面行为不变）；栈不支持覆盖率时记为“不适用”并说明原因，不自动提 Bug。

#### 正常流程

##### SC-04 无 npm 脚本项目定时覆盖率走栈命令不提 Bug

- 对应规格：SPEC-07（不再因缺 npm 脚本失败、不提 Bug）、SPEC-03（定时覆盖率使用栈目录命令）。
- 前置数据、操作与预期：见 SPEC-03 条目下的 SC-04 说明块（同一条用例在本规格的观测面为「创建不再 409、运行通过、不提 Bug」）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs",
  "method": "testScheduledCoverageWithoutNpmScriptsUsesStackCommand"
}
```

## 未覆盖范围

- **UC-01 定时任务侧「栈不支持记不适用」分支**：内置三栈实现后都声明覆盖率运行方法，「栈不支持覆盖率」在定时入口的运行态只能由第四语言栈或无法识别栈的项目触发（后者按 SPEC-07 残面读法被创建拦截挡住，不可达）——该分支本轮无合规可红灯入口。承接方式：分支判定与条目入口为同一路由能力判定，入口侧已由 SC-03 证明；定时侧展示形态随实现全量回归核对，出现第四语言栈时另立单补用例。（结论：不做——判定主路径已由 SC-03 覆盖，定时侧无可达触发面，不虚设红灯）
- **UC-02 项目级不可用与栈级不支持的呈现差异**：TS 项目未声明 tsx 时覆盖率运行方法按模板口径返回不可用与中文原因（SPEC-03），接口对「项目级不可用」与「本栈不支持覆盖率」的呈现差异需实现后观察。承接方式：本轮规格只钉栈级判定（SPEC-06）与模板 unavailable 口径（SPEC-03）；呈现随实现全量回归核对，产生实际差异问题时另立单。（结论：不做——无独立规格承诺，不虚构红灯）
- **UC-03 定时覆盖率栈命令的端到端真实执行（SC-2S-09 删除后不再覆盖，2026-12-18 用户裁定）**：原回归用例 SC-2S-09（REQ-20261209-001）真实执行定时覆盖率的栈命令、断言读到真实分支覆盖率；该命令是全项目范围形态（无测试文件实参），已发布 litenvi-node 1.2.0 lite-cmd-node 的内置 `node --test` 运行器要求显式测试文件实参，该形态在世界内无法真实执行——该场景在已发布依赖下不可自动化验证。曾按「命令形态断言 + 显式文件实参驱动真实执行」改形（run-20261218-143816-faef），用户复核后裁定删除该用例，不向 litenvi 项目提需求。承接方式：定时覆盖率「命令取自栈目录、全项目范围形态」由 SC-04 的接口回包与命令账本断言承载；端到端真实执行（原生测试文件发现、真实 TAP 与真实 V8 覆盖率产出）不在 litenvi 世界内验证，由真实环境使用与全量回归观察兜底，不虚设替代覆盖。（结论：不做——用户裁定删除该用例；属世界能力缺口、非本单规格缺口，上游能力变化后如需复验另立单）
