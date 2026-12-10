# 实施方案与边界

本次只修改测试与工程单据。生产业务源码、页面定位符、运行器及依赖均未修改。

## 黑盒入口

沿用 `blackbox/utils.mjs`：Playwright 操作完整生产页面，前端经真实 HTTP 处理链调用生产服务器。litenvi-node 只隔离文件、Git、进程、时钟与 HTTP 传输，不调用 action 导出、不替换业务函数、不注入成功回包。

按业务放入 requirements、build、commands、tasks、setting、project。新增16个测试文件、104个页面场景；全部黑盒共28个文件、199个注册场景，包含复用的既有需求与官网设置回归。每例保留编号、输入、预期、归属与来源；写后以文件/Git/请求流水和刷新重读验证。

所有用例使用 process 后端（2026-10-26 全量收口）：litenvi-node 原生试点补齐了虚拟 Node 子进程（fork 独立进程世界执行真实入口源码，fs/Git 快照进出回流）、injectFault 移除函数（Promise<remove>，经 removeFault IPC）、git.isCommitted/committed() 观测与 git ls-files -- 沙盒命令；60 秒级浏览器超时用例（SC-CONFIRM-11）经 openBoard 的 timeoutMs 透传抬高 IPC 预算后在 process 下通过。Codex 面板通过生产支持的存量schema v1浏览快照恢复，不向页面内部状态写值。

## 原场景对应与保留

原87个文件、377个场景逐项登记在 `scripts/tests/lib/blackbox-migration-ledger.json`，可读版本见 [test-cases.md](./test-cases.md)。242个场景有页面黑盒对应；135个场景仅保留原测试。混合场景中可达部分迁移，内部输入/精确返回值继续保留原断言。用户已明确同意此处理方式。

完成替换的5个原文件已删除：create-requirement、create-accept、plan-refresh、reject-requirement、unplan-requirement。其他82个文件保持原始输入与断言，按完整文件SHA-256校验。web-actions/utils.mjs仍供共同环境装配与旧用例使用；保留目录不冒称黑盒目录。

保留依据包括：

- files、oncall、marketing、旧release模块被HIDDEN_VIEWS隐藏，深链回落需求；分隔条退役。
- 质量开关/MEIT没有由当前设置页渲染控件；结构化测试证据action没有接入当前抽屉渲染。
- 直接调用工厂、替换组件、写内存Map/seq/状态容器、非法类型/未知ID、精确Promise返回值与回调顺序，真实页面不提供对应输入。
- vendor/license、CSS、i18n及接线源码契约仍保留原测试；可见富Markdown、真实Mermaid与错误回退另有页面回归。
- 确认差异成功路径需要 `git ls-files -- <path>`，当前Mock未声明该命令；保留正确黑盒红灯与原差异/核验测试。

## 迁移完整性校验

新增统一根用例 `blackbox-migration-req-20261025-001.test.mjs`，只校验来源合同，不重复执行浏览器。它检查377项不重不漏、目标用例存在、业务目录匹配、保留原因、旧文件SHA-256、已替换文件实际删除，以及黑盒测试和公共方法未绕过页面或拦截路由伪造成功。

该JSON是受版本管理的测试范围合同，不是条目目录的执行/覆盖率过程输出。未新增单文件包装器，既有blackbox聚合器会自动发现新增文件。原action迁移合同已复测，119条原断言合同继续通过。

## 验证和已知阻塞

正确业务期望暴露的BUG-20261025-003（版本保存/AI应用误传MouseEvent）、BUG-20261026-001（初始化预检按钮文案未更新）与BUG-20261026-002（切换项目未重置设置上下文）保留为红灯。不修改业务代码、不跳过、不标todo、不调整期望迁就现状。完整实测结果另见 [test-report.md](./test-report.md)。

测试未全绿前不执行report、不宣称分支覆盖率100%、不代人工推进条目状态。本轮用户明确要求提交代码，按该要求记录Git提交及真实失败结果，不推送。

## 2026-10-27 验证更新（run-20261027-460）

上述三个红灯的修复已由各自 Bug 单实施并存在于工作区（BUG-20261025-003 → scripts/web/build.js 点击接线；BUG-20261026-001/002 → scripts/web/actions/app.mjs，均未提交、归属各自单据），本单迁移用例的正确期望随之全部通过：

- **黑盒 199/199 全绿**：独立官方报告器实测（396s）与 npm test 套内执行各一次，total=199 passed=199 failed=0 skipped=0，exit 0；迁移完整性合同（377 场景）与原 action 迁移合同（13 文件 119 断言）在套内通过。日志见 runtime/dispatch/runs/run-20261027-460/blackbox.log、npm-test.log。
- **全量 452 文件 2 红，均为 HEAD（eefab17）既有、他单域、与本单改动无关**（干净 HEAD worktree 逐个复现证明；本单认领前工作区仅含上述他单修复与本单 5 个测试稳健性小改）：
  1. action-network-req-20261007-001.test.mjs：合同断言仍钉 action.test.mjs 旧内联 `'--require', networkGuard`，而装配已迁至 lib/test-case-spawn.mjs（BUG-20261024-001 提交 eefab17 重构）——已登记 BUG-20261027-003。
  2. bug-20260922-004.test.mjs S1：双服务夹具期望新进程启动即把遗留 running 任务标 interrupted，与 BUG-20261023-001 修复（1be307f）引入的属主存活核对语义冲突——归 BUG-20261027-001（确认任务重启标记）域对齐。
- **收口口径待人工决策**：本单验收第 7 条要求「黑盒及全量测试通过」；黑盒已全绿，全量红灯均在本单范围外。是否按「黑盒全绿 + 全量 450/452（2 红他单域既有）」report 收口，或待 BUG-20261027-003 / BUG-20261027-001 域修复后全量真绿再收口，已 `hold declare` 待人工裁定（REQ-20261011-007 流程）。report 未执行，覆盖率未声明。


## 2026-11-24 本轮分析交接

原方案中的 process 后端、blackbox 目录与迁移账本是历史实施记录。当前以现役 `scripts/tests/ui/`、`scripts/tests/lib/lite-board.mjs` 和现有 litenvi-node 装配为准，不恢复退役模块。本轮没有新增的用户行为规格，因而不生成伪红灯、不改已有用例或生产实现。复核重点是 25 个映射文件当前规模、真实页面测试结果以及历史和当前范围的区别。

依赖复用项目既有 `litenvi-node: file:../litenvi-node` 和 Playwright，没有新增库，也不需要新增许可证记录。初始 `npm run lint` 退出 0。关联范围为 test-cases.md 当前清单的 25 个文件，实际命令为 `node --test` 后顺序传入清单内所有路径；完整本地原始日志在 `/tmp/req-20261025-001-refine-tests.log`。本轮结果附在本节末尾，不写 test-report.md、不覆盖历史报告，也不把本轮抽验与历史全量结论混同。


### 本轮真实验证结果

25 个映射文件的执行退出码为 1：实际展开 342 例，338 通过、4 失败，无取消/跳过/待办。静态 test() 注册表达式有 339 个，参数化注册展开后的执行数与表达式数不同；总数以实际运行结果 342 为准。没有测量覆盖率，也没有运行全项目测试。

| 失败用例与实际方法 | 文件 | 本轮观察 | 处理边界 |
| --- | --- | --- | --- |
| SC-CMD-09 / test_SC_CMD_09_终端命令禁用与serve影响提示 | scripts/tests/ui/commands/commands.test.mjs | 预期无 cli install，页面实际有 1 项 | 后续终端命令规格域冲突待归属核实，不改断言掩盖 |
| SC-CONFIRM-11 / test_SC_CONFIRM_11_六十秒超时释放忙态 | scripts/tests/ui/tasks/confirms.test.mjs | 快进后预期超时提示，实际为空 | 调度已确认由 REQ-20261102-001 执行者修订/承接，不并行写共享文件 |
| SC-CONFIRM-19 / test_SC_CONFIRM_19_测试失败时继续被拒绝 | scripts/tests/ui/tasks/confirms.test.mjs | 预期 waiting，实际 resolved | 核验涉及用例范围已变化，需由相应规格条目核对，本单不修改 |
| SC-CONFIRM-33 / test_SC_CONFIRM_33_核验无涉及用例按_skipped_跳过 | scripts/tests/ui/tasks/confirms.test.mjs | 预期无涉及用例原因，实际为无 package.json | 记录输入与原因差异，归属待确认，不改断言 |

这些是现役历史承接集合的真实失败，不是本单新增迁移行为的红灯。没有新增产品功能、没有新待实现行为，不把上述红灯挪作本单新增验收用例；按 skill 的 --no-red-tests 途径声明，由人工核对，不声称开发可直接收口。测试文件未修改，输入和断言保持本轮领取时版本。复核期间其他子代理可能修订各自条目所属测试，以上结果仅代表本轮测试启动时的快照。

执行命令的完整路径参数来自 test-cases.md 的25文件清单，具体为 `node --test scripts/tests/ui/build/{build-answer,build-docs,build-edit,build-log,build-publish,build-rich,build-workflows}.test.mjs scripts/tests/ui/commands/commands.test.mjs scripts/tests/ui/project/project.test.mjs scripts/tests/ui/requirements/{requirements-batch,requirements-create,requirements-detail,requirements-edit,requirements-holds,requirements-lifecycle,requirements-list,requirements-policy,requirements-races,requirements-rich,requirements-tasks,requirements-transitions}.test.mjs scripts/tests/ui/setting/settings.test.mjs scripts/tests/ui/tasks/{confirms,dispatch,tasks}.test.mjs`（花括号由 Bash 展开）。

## 2026-11-24 开发轮验证记录（未 report）

本节记录 2026-11-24 开发轮（owner zcode-web-actions-migration，23:07 认领）的验证结果和没有执行 report 的原因。本轮没有新增或修改任何用例，也没有改生产实现，只做验证。

### 验证结果

- **lint**：`npm run lint`（全仓 `eslint . --max-warnings 0`）退出码 0。
- **本单关联用例**：`node --test` 传入上面 25 文件清单，退出码 1。实际展开 342 例，340 通过、2 失败，无取消、跳过、待办。原始日志在本地 `/tmp/req-20261025-001-scope-run.log`。
- 完善轮记录的 4 条失败里，SC-CONFIRM-19、SC-CONFIRM-33 在工作区已转绿；剩下 2 条见下表。两条都在被其他条目改过但尚未提交的文件里，用例本身位于他单在途改动的代码块内。

| 用例 | 文件 | 直接原因 | 归属 |
| --- | --- | --- | --- |
| SC-CMD-09 终端命令禁用与serve影响提示 | `scripts/tests/ui/commands/commands.test.mjs` | 用例已改成断言 `cli install` 等命令从目录退场，页面上该命令仍在 | REQ-20261116-001 的未提交用例改动。该单当前是已接受，产品侧改动不在工作区 |
| SC-CONFIRM-11 六十秒超时释放忙态 | `scripts/tests/ui/tasks/confirms.test.mjs` | 用例已改成用 page.clock 假时钟快进 60 秒触发超时，快进后提示文案为空 | REQ-20261102-001 的未提交改动（用例，以及同单号的 `lite-board.mjs`、`browser-signals.mjs`）。单独跑该文件、只跑该用例两次，共 3 次都失败，是确定性失败 |

- **对照验证**：在只含已提交代码的临时检出（HEAD 4a125d15）里运行这两个文件的已提交版本，44 例中 42 通过、2 失败（SC-CONFIRM-19、SC-CONFIRM-33）；SC-CMD-09 和 SC-CONFIRM-11 的已提交版本是通过的。HEAD 上这两条红来自 REQ-20261110-002：它的产品代码已提交，配套的 `confirms.test.mjs` 改动还在工作区没提交。

### 没有执行 report 的原因

系统的收口提交按「认领时的工作区快照」判断哪些文件属于本单。本单的手动认领记录 `agent-team-board/runtime/dispatch/runs/manual-REQ-20261025-001/run.json` 仍是 2026-10-26 那一轮的，本轮认领没有刷新快照。

按 `scripts/lib/git-flow.mjs` 的归因规则做了只读预演（只计算、不提交），两种情形都会把别的条目的在途改动错误地算到本单：

- 按现状 report：系统提交本单 4 个文档，同时把其他条目的 19 个未提交测试文件放进本单的 test 组提交。
- 把快照当作刚刷新：test 组为 0，但这 19 个文件被判为本单的「撤单重排遗留」而暂扣，收口挂起为「待人工确认提交」，并暂停整个项目的开发认领。

所以没有执行 report，并在看板声明了待人工决策。要走 report 收口，需要工作区里不再有其他条目未提交的测试文件，或先修复收口归因的缺陷（已登记 BUG-20261124-004）。

### 人工决策与收口方式

2026-11-24 23:31 人工在看板答复了第 2 轮的两个问题并复工，条目随后重新认领，回到开发中：

- 测试结论：同意按上面的结果如实记录，即本单范围 342 例 340 通过，2 条失败归属其他条目的在途改动。
- 收口方式：选择不走 report，由人工在看板直接确认完成；条目文档经文档提交通道另行提交。

因此本单没有系统收口提交，test-report.md 没有更新，仍是此前已提交的版本，内容是 2026-10-27 的结论；本轮的验证结果以本节为准。
