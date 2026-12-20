# 设计 — BUG-20261216-015 定时测试失败：SC-07 宿主插件技能改壳且清单指向壳目录 等 14 条用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由定时全量测试自动登记（REQ-20261030-001 的定时测试能力），登记时来源写「未定位」。分析阶段已把 14 条失败按根因分成六组，各组的引入点能落到具体历史单（均已合入 dev，经 git log 核实存在）：

- G1 用法文本带单号（6 条失败）：**BUG-20261216-004** 新增 `atb loop resume` 命令时把单号写进了 scripts/atb.mjs 主用法文本与 BATCH_USAGE 的示例行后缀，违反 REQ-20261207-005（用法无条目编号）与 BUG-20261212-009（CLI 输出无单号）的既有约定；行数基准（help-no-item-ids SC-02 的 110 行）也未随新增命令行同步。
- G2 环境穿透（1 条失败）：**REQ-20261211-001 / BUG-20261209-003** 建立的 serve 命令模块用例对发起进程环境不隔离——由在跑看板服务派生的定时测试进程带着 `ATB_PORT=8888 / ATB_MODE=beta / ATB_SERVICE_LOG`，经 litenvi liteProcess 世界环境（`t_mock` 缺省 `env ?? process.env`，与真实环境同源）穿透进「spawn 未传 env」的下发 serve 子进程，把缺省档 7777 判定污染成继承端口。该形态只在「定时测试由看板服务派生」时触发，开发者手动跑测试不可见，属测试装配缺陷。
- G3 门禁目标被删（1 条失败）：**REQ-20261215-004**（发布模块整体流程优化，提交 1d977638e，2026-12-16 14:28:58 +0800）把构建模块重构为发布模块，整批删除 scripts/tests/ui/build/ 旧测试，含门禁目标 build-review-approve-busy-bug-20261207-008.test.mjs；耗时门禁文件（timer-real-wait-gate-req-20261211-003）未同步。删除前文件里的目标用例 testReviewFailureReasonStaysBesideButtonAndRetry 验证「发布文档审核失败提示」；该行为的页面挂点 `data-review-error` 在现生产代码（scripts/web/、scripts/lib/）已不存在，全 UI 测试目录也不再引用——行为随模块下线取消，没有新形态承接。
- G4 技能壳漂移（1 条失败）：**REQ-20261215-003** 更新包内 skills/ 文档状态机文案后，壳 plugin/skills/ 的 description 未同步。分析复核时 dev 已修复（壳 description 已为「已合入」版），复跑绿。
- G5 打包文档带单号（1 条失败）：**REQ-20261215-003** 更新 skills/atb-req/ 三份文档时把规则来源单号写进正文。分析复核时 dev 已修复，复跑绿。
- G6 筛选档失效（4 条失败）：**REQ-20261215-003** 取消「待测试」（confirming）档后 product-docs 用例仍点旧档控件。已由并行条目 **BUG-20261216-008** 修复（同一轮定时测试登记的专用 Bug），复跑绿。

## 根因分析

六组根因互相独立，其中三组在分析复核时已被并行改动修复（G4、G5、G6），本单真正要收口的是三组（G1、G2、G3），处置分「开发修业务」与「分析修测试」两类：

1. **G1（开发修业务，本单红灯）**：scripts/atb.mjs 第 126 行（主用法）与第 1906 行（BATCH_USAGE，loop/run 的帮助与参数错误输出都引用它）的 resume 示例行带「（幂等；BUG-20261216-004）」单号后缀。去掉两处后缀即可让 5 条无单号断言转绿；行数不变，行数基准由测试侧同步（见下条）。教训：往用法文本加行时，单号出处应留在提交说明与条目文档，不进用户可见文本——REQ-20261207-005 的守卫用例本来就能拦住，BUG-20261216-004 合入时全量测试未跑到位（当次红灯直到定时测试才暴露）。
2. **G2（分析修测试装配）**：serve-command-module-mode 文件装配 `liteProcess.t_mock({ cwd: '/mock' })` 未传 env，世界环境与发起进程同源。修订：世界环境显式剔除 `ATB_PORT`、`ATB_MODE`、`ATB_SERVICE_LOG` 三个 ATB 语义变量（其余环境保持同源），`f_defaultServe` 的 baseEnv 同口径剔除，保证「缺省档 7777」判定只由被测逻辑决定。验证口径：剔除前 `ATB_PORT=8888 ATB_MODE=beta node --test` 复现 8888 !== 7777，剔除后同环境全绿；干净环境前后均绿（生产语义不变）。其余用例不受影响：断言里写死的 `ATB_PORT` 都来自显式传参（f_betaServe 的 env、f_armGateBySpawnPort 按 spawn 记录读端口），不依赖发起环境。
3. **G3（分析修测试，淘汰失效用例）**：v2 规范要求淘汰用例须由规格证明行为已取消并说明替代验证。依据：REQ-20261215-004 的发布模块重构下线了构建模块的审查弹窗，「审核失败提示」（挂点 data-review-error、错误文案自动消失行为）随之取消——生产代码无该挂点、UI 测试目录无其他引用；新发布模块的文档审核行为由 release-*.test.mjs 六个文件覆盖（替代验证），且那些用例运行耗时在既有门禁与 2000ms 登记例外体系内，不需要为它们新建耗时门禁。处置：删除 timer-real-wait-gate 的 SC-1 用例块与文件头对目标文件的描述，保留 SC-2（batch-commit-retire 目标仍存在、定时测试中该条通过）。

**调用链核查（步骤四）**：`atb loop resume` 示例行的写入点只有 atb.mjs 两处（主用法 f_USAGE 与 BATCH_USAGE）；`f_defaultServe` / `f_betaServe` 是该文件私有 helper，调用点仅本文件四个用例；timer 门禁仅引用两个目标文件（另一目标 batch-commit-retire.test.mjs 存在且绿）。无其他使用点需要同步修改。

## 方案

- 开发侧（本单唯一业务改动）：scripts/atb.mjs 两处示例行去除「；BUG-20261216-004」后缀，命令说明文字保持其余部分逐字不变（`atb loop resume --reason "核对结论"` 的说明「人工核对失败遗留改动后解除项目暂停（幂等）」保留）。（2026-12-17 再分析更新：该业务改动已由并行单 BUG-20261216-012 在 dev 合入落地，本单不再需要重复改动——上一轮开发对本单的同目标修复因合回冲突未落地，冲突处置见下文「再分析记录」。）
- 分析侧（本轮已完成的测试修订，见 test-cases.md 影响说明）：
  1. help-no-item-ids SC-02 行数断言 110 → 111，注释补充基准演进（107 + 合回/留痕/复跑三行 + resume 一行）。
  2. serve-command-module-mode 装配剔除三个 ATB 环境变量。
  3. timer-real-wait-gate 淘汰 SC-1，同步文件头注释。
- 不改 lint 配置与规则；不删其他既有用例。

**开源选型（REQ-20260909-015）**：本单为回归修复与测试修订，不引入新依赖，未使用开源库，不创建 licenses.md。

## 实施记录（开发阶段，dev-22）

开发侧实际改动只有一处文件：scripts/atb.mjs 两处示例行去除「；BUG-20261216-004」后缀，说明文字其余部分逐字不变——

- 第 126 行（主用法 f_USAGE）与第 1906 行（BATCH_USAGE）：「（幂等；BUG-20261216-004）」改为「（幂等）」。两处都只删后缀字符、不删行，行数不变，SC-06 的 111 行基准保持成立；行 2032 的源码注释带单号属开发注释、非用户可见文本，按方案保留。
- 分析阶段的三处测试修订（help SC-02 行数基准 110→111、serve 装配剔除三个 ATB 环境变量、timer 门禁淘汰 SC-1）已在领取工作区的停放提交（f9cd99340）中就位，开发阶段未再改测试文件、未新增用例。

验证记录（工作区根执行；lint 真实引擎、退出码 0）：

- `npm run lint`：通过（0 错误 0 警告）。
- `node --test scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs`：8/8 绿（基线复核时 4 红 4 绿，与修订后预期一致；修复后全绿）。
- `node --test scripts/tests/bin/commands/cli-copy-no-item-ids-bug-20261212-009.test.mjs`：2/2 绿。
- `ATB_PORT=8888 ATB_MODE=beta ATB_SERVICE_LOG=/tmp/agent-team-board.log node --test scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs`：4/4 绿；干净环境（`env -u` 剔除三变量）对照同文件同样 4/4 绿——污染环境复现不再发生、生产语义不变。
- `node --test scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs`：1/1 绿。
- `node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs`：7/7 绿。
- `node --test scripts/tests/config/package.test.mjs`：9/9 绿。
- `node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`：4/4 绿。

七项预期（EXPECT-01～EXPECT-07）对应证据齐备：EXPECT-01/02 由本次业务修复加既有测试修订转绿，EXPECT-04/05 由测试修订落地（本单未改业务），EXPECT-03/06/07 复核绿留作回归验收。未跑全量（v2 口径，只跑 lint 与本单关联用例）。

## 再分析记录（2026-12-17，run-20261217-013022-3196）

**退回原因**：上一轮开发（dev-22）上报成功，但合回落账失败——同步 dev 时 `scripts/tests/bin/commands/help-no-item-ids-req-20261207-005.test.mjs` 冲突：本单分析侧把 SC-02 行数基准修订为 111（归因 BUG-20261216-015），并行单 BUG-20261216-012 为同一缺陷（G1 用法文本带单号）在 dev 合入了同目的修复（去 atb.mjs 两处后缀 + 行数基准校准 111，归因 BUG-20261216-012），两侧改动落在同一用例的同一断言与注释上。dev 未更新、工作区遗留冲突标记，人工把条目退回已接受交回分析。

**处置**（本轮再分析完成）：

1. 冲突收敛：help 测试文件两处冲突取 dev 侧版本（归因 BUG-20261216-012，与已合入 dev 的实现一致），文件现与 dev 逐字一致（`git diff dev` 为空），合回冲突根因消除。上轮登记的 5 个引用块（help SC-01/05/07/08、cli-copy SC-02）照旧可唯一解析到具名用例。
2. G1 定性变化：业务缺陷已在 dev 修复，本单不再需要开发改业务；5 个引用块按「领取时已有登记」保留（逐字一致、不要求红灯、不执行），复核 8/8 与 2/2 全绿，转回归验收。EXPECT-01/02 落地归属相应改为 BUG-20261216-012。
3. 本单剩余落地范围（均已在工作区、随本单下一轮开发合回 dev）：G2 serve 装配隔离（`f_ISOLATED_ENV` 剔除 ATB_PORT/ATB_MODE/ATB_SERVICE_LOG，污染与干净环境复核 4/4 绿）与 G3 timer 门禁淘汰失效 SC-1（复核 1/1 绿）。两处 dev 现状仍失败（污染环境 serve 红、timer Cannot find module），dev 在停放合并后未再改动这两个文件，修订仍然有效。
4. 范围外新发现：package SC-PACK-01 预期 2 在当前 dev 与工作区均红，命中 REQ-20261216-002 新增的 skills/references/stack-support.md（提交 0750a6d7d，正文 12 处带完整单号）——不属本单六组根因，已另立单 BUG-20261217-003（dev 上复跑 8/9 与工作区一致），登记提交 205623a。本单 EXPECT-06 验收口径维持为原三份 atb-req 文档。

**本轮验证记录**（工作区根执行，2026-12-17）：

- help-no-item-ids 8/8 绿、cli-copy 2/2 绿（G1 复核）。
- serve 污染环境（ATB_PORT=8888 ATB_MODE=beta ATB_SERVICE_LOG=/tmp/agent-team-board.log）4/4 绿、干净环境（env -u 三变量）4/4 绿。
- timer-real-wait-gate 1/1 绿；skills-runtime-prompts 7/7 绿；product-docs 4/4 绿；package 8/9（唯一红为 UC-01 范围外违规）。
- ESLint（v9.39.4，--max-warnings 0）对四个本单测试文件（help、cli-copy、serve、timer）：0 错误 0 警告。
- 5 个领取时已有引用块经解析器核验唯一解析到具名用例。

## 实施记录（再分析后开发轮，dev-i，2026-12-17，run-20261217-1152）

本轮无业务代码改动，工作是恢复工作区现场并让分析侧修订随收口合回 dev：

1. **完成遗留合并**：工作区停着上一轮收口开始的「同步 dev」未完成合并（README.md 冲突未解决）。本轮按系统口径在工作区解决冲突后完成该合并——README.md 取本单新版（六组归纳 + EXPECT-01～07 结构）；dev 侧被合并进来的旧登记版 README 带有定时测试自动追加的「追加失败记录 2026-12-16T16:18」节，其 33 条失败已在再分析中逐条归属（范围外违规另立 BUG-20261217-003 等），新版 README 保留本单 14 条原始证据，故不保留该旧格式节。help 测试文件保持再分析轮收敛后的 dev 侧干净版（与 dev 逐字一致，归因 BUG-20261216-012），是合并完成后工作区唯一未提交改动，随本轮收口按 test 组提交。
2. **本单落地范围不变**：G2 serve-command-module-mode 装配剔除三个 ATB 变量（f_ISOLATED_ENV）与 G3 timer-real-wait-gate 淘汰失效 SC-1，均已在停放提交就位，本轮核对仍在位（merge 后与 dev 差异仅为这两处修订）。dev 在停放合并后未再改动这两个文件，修订有效。
3. **验证**（工作区根执行，2026-12-17 开发轮，与再分析复核结果一致）：`npm run lint` 通过（0 错误 0 警告，退出码 0）；help 8/8 绿、cli-copy 2/2 绿、serve 污染环境（ATB_PORT=8888 ATB_MODE=beta ATB_SERVICE_LOG=/tmp/agent-team-board.log）4/4 绿、serve 干净环境（env -u 三变量）对照 4/4 绿、timer 1/1 绿、skills 7/7 绿、product-docs 4/4 绿；package 8/9——唯一红为 SC-PACK-01 预期 2 命中范围外文件 skills/references/stack-support.md（另立单 BUG-20261217-003 承接，见 test-cases.md UC-01），本单范围（atb-req 三份文档）断言无单号。未新增用例，test-cases.md 登记（12 块）不变。未跑全量（v2 口径，只跑 lint 与本单关联用例）。

## 风险与边界

- G1 修复后 help-no-item-ids 全文件 8 例、cli-copy 全文件 2 例应全绿；若开发修复时顺手改动了命令说明文字以外的内容（行数、措辞），SC-02 的行数基准与 removed/revised 清单可能再红——开发以用例断言为准，不要为凑行数删行。
- G2 修订只隔离三个 ATB 语义变量；若未来看板服务再注入新的 ATB_ 变量并影响用例，按同一口径扩充剔除清单（该文件头部注释留了说明）。
- G3 淘汰依据是「行为随模块下线取消」；若后续发布模块重新引入审核失败提示形态，应在新条目里为新行为补新的耗时门禁，而不是恢复本条被淘汰的 SC-1（其目标文件已不存在）。
- 本单不处理当次运行的覆盖率下降告警（分支 45.39% 低于基准 47.97%）与 715 条耗时告警：失败用例修复后覆盖率自然回升，耗时告警已有登记例外体系承接，与本单根因无关。
