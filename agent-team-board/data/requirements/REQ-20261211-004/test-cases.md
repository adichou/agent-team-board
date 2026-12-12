# 测试用例 — REQ-20261211-004 定时任务的用例耗时告警支持登记例外：分析清楚的用例在登记的上限内不告警

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

**总用例数：16 条**（首轮分析登记，登记时全部为真实行为红灯用例；开发轮已按本规格完成实现，当前本单用例与受影响既有用例修订后全部跑绿——修订过程与依据见下方「用例影响」与「复工轮修订记录」）。全部用例为浏览器黑盒（lite 链：真实页面 + 生产前后端），环境边界只用 litenvi-node 门面替身：npm 用户命令替身产出受控 TAP stdout 与 sidecar 事件文件（命令边界），目标项目 Git 用内存真实 git（验证留痕提交），时钟经 node:module register 注入 lite-timer（与 cron-coverage-duration-req-20261203-003 同型装配），不 Mock 自研业务逻辑。

| 规格维度 | 用例编号 | 数量 | 文件与方法 |
| --- | --- | --- | --- |
| SPEC-01 文件名采集 | SC-01、SC-02 | 2 | cron-slow-case-file-req-20261211-004.test.mjs（testSlowCaseDurationsCarryFile、testSlowCaseSidecarMissingFallsBack） |
| SPEC-02 例外登记 | SC-03、SC-04、SC-05 | 3 | cron-slow-case-register-req-20261211-004.test.mjs（testSlowExceptionRegisterPersistsAndTraces、testSlowExceptionPrefillEditable、testSlowExceptionRegisterDuplicateRejected） |
| SPEC-03 判定规则 | SC-06、SC-07、SC-08、SC-09 | 4 | cron-slow-case-verdict-req-20261211-004.test.mjs（testSlowCaseUnregisteredAlertsOverTwoSeconds、testSlowExceptionWithinLimitNotAlerted、testSlowExceptionOverLimitStillAlerts、testSlowExceptionMatchesFileAndName） |
| SPEC-04 合理例外可见 | SC-07（共用） | — | cron-slow-case-verdict-req-20261211-004.test.mjs（testSlowExceptionWithinLimitNotAlerted 同时覆盖） |
| SPEC-05 清单管理 | SC-10、SC-11、SC-12 | 3 | cron-slow-case-manage-req-20261211-004.test.mjs（testSlowExceptionListEditAndTrace、testSlowExceptionRevokeAndNextRun、testSlowExceptionNonGitRepoStillSaves） |
| SPEC-06 历史运行 | SC-13 | 1 | cron-slow-case-misc-req-20261211-004.test.mjs（testSlowExceptionHistoryKeepsSnapshot） |
| SPEC-07 输入校验 | SC-14、SC-15 | 2 | cron-slow-case-misc-req-20261211-004.test.mjs（testSlowExceptionRejectsBadLimit、testSlowExceptionRejectsEmptyReason） |
| SPEC-08 降级与容错 | SC-02、SC-05、SC-12（共用） | — | 分别见 SPEC-01 / SPEC-02 / SPEC-05 条目 |
| SPEC-09 文案中英文同步 | SC-16 | 1 | cron-slow-case-misc-req-20261211-004.test.mjs（testSlowExceptionEnglishTexts） |

未覆盖范围：登记弹窗的键盘可达性、清单并发读写竞争（低频人工操作，设计不做文件锁），均不在本单规格内。

### 用例影响（既有用例修订，规格变化驱动）

本单规格落地后，`slowCases` 元素新增 `file` 字段、告警首行文案从「超过 2 秒」改为「超过上限」、页脚功能说明第三条改写，且测试段命令经 `--` 附加 sidecar reporter 参数（SPEC-01）。首轮分析修订了下表 7 项；复工轮（run-20261212-072056-d4b0，2026-12-12）实跑复核发现首轮「不受影响」核查漏了「对 npm 替身 calls 做精确 argv 相等」的一批断言（SPEC-01 附加参数使其变红）与一处文案断言（SC-02 首行由渲染层生成、非种子透传），一并修订——扩充表与修订依据见下方「复工轮修订记录」。以下既有用例按新规格直接修订（断言意图不放宽：只是把期望对象补上规格新增的字段、文案与参数形态），修订后当前全部跑绿。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响断言 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-DU-01 用例超过 2 秒时告警 | scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs / testCronSlowCaseAlert | SPEC-01（元素带 file）、SPEC-03（首行「超过上限」） | `deepEqual(run.slowCases)` 与摘要正则「超过 2 秒」 | 期望对象补 `file` 字段、摘要改「超过上限」；登记时未执行到该断言（首轮实现前为红） | `node --test scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs` |
| SC-DU-04 失败重跑通过后仍按首轮统计耗时 | 同上 / testCronSlowCaseWithRerunPass | 同上 | 同上 | 同上 | 同上 |
| SC-DU-05 失败用例自身超时也应计入耗时告警 | 同上 / testCronSlowCaseIncludesFailingCase | 同上 | 同上 | 同上 | 同上 |
| QA-CV-11 失败运行照常记录展示覆盖率与耗时但不作基准 | scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs / testCronFailedRunRecordsStatsButNotBaseline | 同上 | `deepEqual(failed.slowCases)` 与摘要正则 | 同上 | `node --test scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs` |
| QA-DU-08 刚超过 2 秒与多条超时用例逐条告警 | 同上 / testCronSlowCaseJustOverAndMultiple | 同上，另告警行新增登记按钮 | `deepEqual`、摘要正则、首行 `toContainText`、行 `toHaveText`（按钮会使整行文本变长） | 期望补 `file`、文案改「超过上限」、行断言改 `toContainText`（按钮并入行内元素，文本含按钮文字） | 同上 |
| QA-UI-01 历史运行展开里展示覆盖率行与耗时告警块 | 同上 / testCronHistoryDetailShowsStats | SPEC-03（首行文案） | 首行 `toHaveText` 写死「超过 2 秒」 | 文案改「超过上限」；种子数据无 file 的历史行不渲染按钮，行文本断言不变 | 同上 |
| 页脚功能说明（cron-footer 文案守护） | scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs / 页脚常量与渲染断言 | SPEC-09（页脚第三条改写为反映例外机制） | f_FOOTER_ZH / f_FOOTER_EN 第三条 | 常量与断言同步新说法（判定规则变化的如实更新，不放宽） | `node --test scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs` |

不受影响（已核查；含复工轮勘误）：SC-DU-02 / SC-DU-03 / SC-DU-06（空数组与 lint 失败分支断言不含 file 与首行文案）、QA-DU-07（属性断言 `some(c => c.name === …)` 不严格比较元素）、cron-tasks-result-req-20261204-002 的面板一致性对比断言（两侧同源不写死文案）、QA-CV-08/09/10（覆盖率维度）、cron-stage-verdict-bug-20261207-003 的 `slowCases: []` 种子空数据行、各文件的 lint-only 段断言（`[['run','lint']]`）与空 calls 断言（lint 失败 / 缺脚本场景测试段不启动，不带附加参数，不受 SPEC-01 影响）。~~cron-tasks-result SC-02 不受影响~~——该判断有误（复工轮勘误）：其常显摘要的耗时告警首行由渲染层按该轮 `slowCases` 数据生成（首行「超过上限」），不是种子账本 summary 字段的透传，已列入复工轮修订记录 A 节修订。

### 复工轮修订记录（run-20261212-072056-d4b0，2026-12-12）

开发轮按本单规格完成实现后，发现两类用例问题交回分析：本单新用例自身的用例代码缺陷，以及首轮分析漏登记的既有用例受 SPEC-01 / SPEC-03 影响的断言。以下修订全部不放宽业务语义（每处写明修订前后该断言钉住了什么），修订后本单用例与受影响既有用例全部跑绿。

#### A. 既有用例受 SPEC-01 / SPEC-03 影响的断言修订（首轮「不受影响」核查勘误）

**argv 断言（13 个文件、35 处）。** SPEC-01 让测试段命令经 npm `--` 恰好附加 4 个参数（`--test-reporter=tap`、`--test-reporter-destination=stdout`、`--test-reporter=<…/runtime/cron/slow-case-reporter.mjs>`、`--test-reporter-destination=<…/runtime/cron/tmp-case-events-<运行 id>.jsonl>`）。这些文件原有的 `assert.deepEqual(calls, [['run','lint'], ['run','test:coverage']], …)` 是「整段 argv 精确相等」，附加参数一出现必然失败。

修订动作：统一替换为文件内 helper `f_assertTwoSegmentCalls`（每文件末尾定义）——段序列仍钉死（lint / test:coverage 交替成对、段名不变）；test:coverage 段钉住：参数总数恰为 7、`--` 后前两个参数精确等于 tap→stdout（stdout 输出与既有口径一致的契约仍在）、reporter 模块与事件文件按「目录 + 文件名形态」正则断言（位于 runtime/cron 运行产物目录，文件名分别为 slow-case-reporter.mjs 与 tmp-case-events-*.jsonl）。**为何仍有约束力**：命令结构（先 lint 后 test:coverage 各一次、不回退 npm test）与 SPEC-01 的附加参数形态（恰好 4 个、tap 保留、reporter 与事件文件落在运行产物目录）全部受约束；只放开了「含运行 id 与绝对数据目录的完整路径字面量」——它每次运行都不同，本来就不是用例可预知的稳定契约，旧断言也从未验证过它。

| 文件 | 修订处数（两段/四段） |
| --- | --- |
| cron-coverage-duration-req-20261203-003 | 1/0 |
| cron-run-now-req-20261130-004 | 3/1 |
| cron-two-step-order-req-20261209-001 | 2/0 |
| cron-two-step-scripts-req-20261209-001 | 3/0 |
| cron-run-trigger-req-20261030-001 | 4/0 |
| cron-run-failure-req-20261030-001 | 2/0 |
| cron-stage-marker-req-20261204-001 | 2/0 |
| cron-stage-run-req-20261204-001 | 1/0 |
| cron-stage-qa-req-20261204-001 | 8/0 |
| cron-stage-view-req-20261204-001 | 0/1 |
| cron-stage-verdict-bug-20261207-003 | 1/0 |
| cron-truncated-output-bug-20261201-003 | 2/0 |
| cron-dispatch-history-bug-20261130-004 | 4/0 |

修订前留证（2026-12-12，工作区，7 文件一批）：56 tests / 18 fail，失败全部落在上述 argv 断言或其所在用例更早的同根断言；修订后各文件逐文件串行复跑全部通过（D 节所列无关既有失败除外）。

**文案断言（1 处）。** cron-tasks-result-req-20261204-002 SC-02（testLatestRunSummaryAndDetail）：常显摘要期望行「用例耗时告警：2 条用例超过 2 秒」改为「用例耗时告警：2 条用例超过上限」。依据：SPEC-03 把摘要首行固定为「超过上限」口径，且实现由渲染层按该轮 slowCases 数据生成该行（种子里 summary 字段的文字不再透传到这一行）；断言语义不变——摘要仍须显示耗时告警行且条数为 2（种子 slowCases 两条告警）。这也是首轮把 SC-02 判为「不受影响（透传）」的勘误原因。

#### B. 本单新用例自身的用例代码缺陷修订（10 条，实现无需返工）

根因：用例代码漏了「点击」步骤或用了过期定位，交互链断裂导致红灯（SC-05 则是撞上行内静态文案假绿）。用例文档描述的交互意图是明确的（点「登记为例外」→ 弹窗），实现已按规格提供该交互，故只修用例代码、断言预期不变。

| 用例 | 缺陷 | 修订 | 依据 |
| --- | --- | --- | --- |
| SC-03 | 断言「登记为例外」按钮存在后未点击，直接等登记弹窗（永不出现） | 补按钮点击 | 弹窗只能由点击触发；断言语义不变 |
| SC-04 | 辅助函数 f_registerException 同样缺按钮 click | 同上 | 同上 |
| SC-05 | 未点击；原「绿」是全页 getByText 撞上合理例外行内的静态提示（同文案）假绿，并未覆盖重复登记交互 | 补点击；提示断言改定位 `#toast` | 点击后 toast 才是「已登记并引导走修改」的真实反馈通道；行内静态提示与本提示同文案，全页匹配会在未点击时假通过——定位收紧而非语义放宽。点击后清单仍一条、无新增留痕提交的断言不变 |
| SC-10 / SC-11 | 断言「查看全部例外（1 条）」入口存在后未点击，直接等清单弹窗 | 补入口点击；入口断言改等待式 `toHaveCount(1)` | 打开面板后例外计数异步加载，同步 `count()` 在数据返回前偶发为 0——用等待原语替代即时读取，「恰一个入口」的精确计数语义保留 |
| SC-12 | 同 SC-04（f_registerException 缺 click） | 同上 | 同 SC-04 |
| SC-13 | 同 SC-04 | 同上 | 同上 |
| SC-14 / SC-15 | 内联断言按钮存在后未点击，直接等弹窗 | 补点击；按钮断言改等待式 `toHaveCount(1)` | 同 SC-03 / SC-10 |
| SC-16 | 切英文后顶栏页签按钮名按 i18n 同步为「Tasks」，用例仍按中文「任务」定位，必然超时 | 按当前语言定位（切英文后取「Tasks」） | 语言切换后按钮名变化正是 SPEC-09 要求的中英文同步行为；页脚英文断言不变 |

**git 观测通道修订（SC-03 / SC-10 的「留痕提交只圈清单文件」断言）。** 观测命令从 `git show --stat --format= --name-only HEAD` 改为 `git diff-tree --no-commit-id --name-only -r HEAD`。依据：测试环境的 git 是 litenvi 内存实现，其 `show` 只解析 `--format=`，`--stat` / `--name-only` 标志被忽略、只输出 format 结果（实测恒为空行），不能作为文件列表观测通道；`diff-tree --no-commit-id --name-only -r` 是该实现明确支持、且共享观测句柄 i_gitFace.i_log 已在使用的口径。断言语义不变——仍钉住「最新提交只涉及清单文件」。

#### C. 等待式断言说明

SC-10 / SC-11 / SC-14 / SC-15 原用同步 `locator.count()` 断言「入口 / 按钮已出现」，该读取不等待，单独跑或负载低时数据先到故偶有通过，并发批跑时偶发为 0（本轮留证批跑即命中）。修订为 Playwright 等待原语 `expect(...).toHaveCount(1)`（窗口内轮询重试），未用固定睡眠；「恰一个」的计数约束保留。

#### D. 与本单无关的既有失败（勿并入本单修订，已在主仓 dev（ca4fd95a）逐一对照复现）

以下用例在主仓 dev 上同样失败（同断言、同形态），属其他条目的验收口径，本单不代为修订：

| 用例 | 文件 | dev 对照 |
| --- | --- | --- |
| SC-MR-01 空闲时立即运行直接提交并落账 | cron-run-now-req-20261130-004 | 同红：`triggerAt 应为受理时刻`（记录时刻晚于虚拟时钟受理时刻数秒） |
| SC-2S-01 先执行 lint 通过后再执行 test:coverage | cron-two-step-order-req-20261209-001 | 同红：`静态检查开始时间应为运行开始时刻`（同族时刻口径） |
| SC-08 npm 静默时全量测试在 lint 进程结束后开始 | cron-stage-marker-req-20261204-001 | 同红：阶段时刻断言偏移（同族） |
| SC-01 运行中显示当前阶段与已用时间 | cron-stage-run-req-20261204-001 | 同红（同族时刻断言） |
| SC-01 运行结果区位于任务卡片与底部说明之间 | cron-tasks-result-req-20261204-002 | 同红：「AI 测试」页签缺失（REQ-20261210-011 徽标下线后的遗留，交回分析证据已注明） |

另：并发批跑（node --test 一次传多文件）时曾观察到 cron-run-trigger SC-08 假失败，逐文件串行复跑该文件 10/10 全绿——共享浏览器 / 服务实例的并发干扰，非用例或实现问题；本单验证一律以逐文件串行结果为准。

#### E. 与 BUG-20261211-001 用例正文的并存结论（run-20261212-075522-481b，2026-12-12）

第二次复工的原因：并行条目 BUG-20261211-001 已合入 dev，它改写了本单也修订过的同一个用例文件 `cron-truncated-output-bug-20261201-003.test.mjs`（SC-TR-01 / SC-TR-02 用例正文），report 收口的用例保护按「工作区对 dev 新基线」拆用例时，把本单 A 节已确认修订误判为本单修改而拦下。本节确认两侧修订在合并后的工作区（停放点 a5fc7ef1）里**并存且无冲突**，两侧原文都完整保留，互不覆盖，不需要任何一侧再改。

**两侧各改了什么（同一文件，改的都是 SC-TR-01 / SC-TR-02，但断言对象不同）：**

- BUG-20261211-001 侧（其 test 提交 51b4168e，属他人条目已确认内容）：把两条用例的通过/失败计数断言从「汇总行被截掉时记 null」改为「取完整输出的 TAP 汇总」（SC-TR-01 钉 `[0, 2]`、SC-TR-02 钉 `[40, 0]`），新增保存输出仍按 120000 字符截断的断言，界面计数行 `.cron-counts` 从「不显示」改为「显示真实计数」；另在文件头补了修订说明注释。断言对象是**运行账本的计数字段与界面计数显示**。
- 本单侧（A 节已确认修订，保存在上报前现场 65c13c31）：把两条用例里对 npm 替身 calls 的**整段 argv 精确相等断言**替换为结构化 helper `f_assertTwoSegmentCalls`（SC-TR-01 / SC-TR-02 各一处），并在文件末尾追加该 helper 定义。断言对象是 **npm 替身收到的命令行 argv 形态**（lint / test:coverage 成对、test:coverage 段经 `--` 恰附加 4 个 SPEC-01 sidecar reporter 参数）。

**为什么互不覆盖：** 两侧没有改动同一行，也没有对同一事实提出不同要求——本单侧只约束「命令怎么发」，BUG-001 侧只约束「计数怎么解析、界面怎么显示」。合并后逐行核对：BUG-001 的头部注释、两条用例的计数/截断/界面断言全部在位；本单的两处 helper 调用与文件尾 helper 定义全部在位，无冲突标记。两者还在同一条链上互补：本单 SPEC-01 给 test:coverage 段附加 reporter 参数后，本文件的 npm 替身并不写 sidecar 事件文件，计数走 TAP 回退解析——这正是 BUG-001 修复后的「从完整输出解析计数」路径；helper 钉住的 argv 恰为 7 个元素（含 4 个附加参数），两侧语义正交且相容。

**后续处理：** 本单不需要再修订任何用例；下次认领时系统以合并后的工作区当前状态重留基线，A 节修订即成为基线的一部分，用例保护不会再把它们误判为本单对他人条目的修改。

## 具体用例

### SPEC-01 每条用例的耗时统计都带有用例所在文件的相对路径

每条用例的耗时统计都带有用例所在文件的相对路径（定时任务每轮全量测试结束时系统触发）：测试命令在原样执行项目 `npm run test:coverage` 的基础上经 `--` 附加一路 `node:test` 自定义 sidecar reporter（`--test-reporter=tap --test-reporter-destination=stdout --test-reporter=<sidecar 模块> --test-reporter-destination=<事件文件>`），从 `test:pass` / `test:fail` 事件读取「文件 + 用例名 + 耗时」，文件路径归一为相对项目根的正斜杠相对路径，stdout 的 TAP 输出与现状完全一致；运行账本 `slowCases` 元素因此从 `{ name, durationMs }` 扩展为带 `file` 字段。

##### SC-01 sidecar 事件落位且耗时元素带文件

场景：全量通过，npm 替身同时产出 TAP stdout 与 sidecar 事件文件（两条用例，其中一条超 2 秒且同名用例出现在另一个文件）。
输入：【命令】npm 替身退出码 0，argv 记录 + 按收到的 `--test-reporter-destination` 参数写事件文件。
预期：npm 替身收到的测试段 argv 含 `--` 后附加的 `--test-reporter=tap --test-reporter-destination=stdout` 与 `--test-reporter=<runtime/cron 下的 sidecar 模块路径> --test-reporter-destination=<事件文件路径>`；账本 `slowCases` 恰含超 2 秒那条且元素为 `{ file: 'scripts/tests/slow/one.test.mjs', name: 'SC-X 慢用例', durationMs: 2450 }`（同名另一文件那条 300ms 不在）；摘要点名该用例与耗时。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-file-req-20261211-004.test.mjs", "method": "testSlowCaseDurationsCarryFile"}
```

##### SC-02 事件文件缺失时回退 TAP 解析

场景：npm 替身不写事件文件（模拟项目脚本不接受附加参数、reporter 写文件失败）。
输入：【命令】npm 替身退出码 0、只产出 TAP stdout（含一条 2450ms 用例）。
预期：运行照常落通过终态；`slowCases` 仍按 TAP 解析出该条（name 与 durationMs 正确、无 file 字段）；摘要含「用例耗时告警：1 条用例超过上限」；运行成败与告警不受 sidecar 缺失影响。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-file-req-20261211-004.test.mjs", "method": "testSlowCaseSidecarMissingFallsBack"}
```

修订引用（既有用例按新规格修订，见影响表）：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs", "method": "testCronSlowCaseAlert"}
```

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs", "method": "testCronFailedRunRecordsStatsButNotBaseline"}
```

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs", "method": "testCronSlowCaseJustOverAndMultiple"}
```

### SPEC-02 人工可以把一条告警用例登记为耗时例外

人工可以把一条告警用例登记为耗时例外（前置：该轮有带文件的告警用例）：在定时任务页签（或全局面板）的耗时告警块上点该行「登记为例外」，弹窗内自动带入并只读显示用例名与文件相对路径；上限输入框预填「该用例在该轮的耗时 + 3000 毫秒」换算成秒显示（保留一位小数，预填只是建议值可改），登记上限必须大于 2000 毫秒；理由必填（说明为什么这个耗时合理）；登记人与登记时间由系统自动记录（看板网页端没有账号体系，登记人自动记为入口标识 `web`，时间记 ISO 格式）。保存成功后例外清单多出该条目，并产生一次 Git 留痕提交（pathspec 只圈清单文件，只 commit 不 push、不切分支），提交主题含「登记」动作与用例标识。

##### SC-03 登记成功落清单并留痕提交

场景：一轮有带文件的告警用例（2450ms），在任务页签告警行点「登记为例外」，预填 5.5 秒，填理由保存。
输入：【页面】告警行按钮 + 弹窗表单；【文件】清单 `<dataDir>/agent-team-board/data/cron/slow-case-exceptions.json`；【Git】目标项目内存真实 git。
预期：弹窗只读显示用例名与文件路径、上限预填 5.5（2450+3000=5450→5.5 秒四舍五入一位小数）；保存成功后清单文件恰含新条目（file、name、limitMs=5500、reason、createdBy=web、createdAt 为 ISO 时间）；`git log --format=%s` 最新提交主题含「登记」与该用例名；`git show --stat --format=` 最新提交只含清单文件；界面告警块刷新（清单入口计数 +1）。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-register-req-20261211-004.test.mjs", "method": "testSlowExceptionRegisterPersistsAndTraces"}
```

##### SC-04 上限预填可改

场景：同上，但把预填 5.5 改为 9 秒再保存。
输入：【页面】弹窗上限输入框改为 9。
预期：清单条目 limitMs=9000（不是预填值），Git 留痕主题仍含「登记」。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-register-req-20261211-004.test.mjs", "method": "testSlowExceptionPrefillEditable"}
```

##### SC-05 重复登记不创建重复条目

场景：对已在清单的用例再次点「登记为例外」保存。
输入：【文件】预置清单含该用例的例外条目。
预期：返回「已登记」提示并引导走修改，清单仍只有一条该用例的例外（不新增），Git 无新增留痕提交。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-register-req-20261211-004.test.mjs", "method": "testSlowExceptionRegisterDuplicateRejected"}
```

### SPEC-03 定时任务每轮结束时按登记当时的清单对每条用例判定

定时任务每轮结束时按登记当时的清单对每条用例判定（系统触发）：未登记例外的用例保持现状，严格大于 2000 毫秒即告警；已登记例外且耗时不超过登记上限的视为合理、不进告警（记进该轮账本 `slowExceptionsOk`，元素含文件、用例名、耗时与上限）；已登记例外且超过上限的照常告警，行尾注明「（已登记例外，上限 X 秒）」（账本该元素带 `exceptionLimitMs`）；匹配键是「文件相对路径 + 用例名」精确相等，不同文件的同名用例互不影响，同一文件内的同名用例视为同一用例、共用同一条例外（无法再区分，等价合并）；摘要首行固定为「用例耗时告警：N 条用例超过上限」，N 只计真正告警的条数（合理例外不计入）。

##### SC-06 未登记用例严格大于 2000ms 照常告警

场景：清单为空，一条 2450ms、一条 300ms（均带文件）。
输入：【命令】npm 替身 TAP + 事件文件。
预期：`slowCases` 只含 2450ms 那条（无 exceptionLimitMs）；摘要首行「用例耗时告警：1 条用例超过上限」；界面告警首行同文案。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-verdict-req-20261211-004.test.mjs", "method": "testSlowCaseUnregisteredAlertsOverTwoSeconds"}
```

##### SC-07 已登记例外在合理耗时内不告警且能看到

场景：清单登记 A 用例上限 6000ms；本轮 A=4600ms、B=2450ms（未登记）。
输入：【文件】预置清单 A 的例外。
预期：告警只含 B（首行 N=1）；账本 `slowExceptionsOk` 恰含 A（file、name、durationMs=4600、limitMs=6000）；界面告警块下有「另有 1 条已登记例外在合理耗时内」，展开后列出「A 用例名 · 4600ms（上限 6 秒）」；该行不是告警样式（无 cron-slow-case 类名）。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-verdict-req-20261211-004.test.mjs", "method": "testSlowExceptionWithinLimitNotAlerted"}
```

（本用例同时覆盖 SPEC-04 的「另有 M 条」展示要求。）

##### SC-08 已登记例外超上限照常告警并注明

场景：清单登记 A 用例上限 4000ms；本轮 A=5300ms、B=3100ms（B 已登记上限 4000ms，在合理内）。
输入：【文件】预置清单 A、B 两条例外。
预期：告警恰含 A（首行 N=1 只计 A）；A 行尾带「（已登记例外，上限 4 秒）」；账本 A 元素带 exceptionLimitMs=4000；`slowExceptionsOk` 恰含 B。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-verdict-req-20261211-004.test.mjs", "method": "testSlowExceptionOverLimitStillAlerts"}
```

##### SC-09 同名用例按「文件 + 用例名」精确命中

场景：a.test.mjs 与 b.test.mjs 各有同名慢用例（都 2450ms），清单只登记 a 文件那条（上限 5000ms）。
输入：【命令】事件文件两条同名用例（file 不同）；【文件】清单只含 a 的例外。
预期：a 那条不告警（进 `slowExceptionsOk`）；b 那条照常告警（无 exceptionLimitMs）；首行 N=1。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-verdict-req-20261211-004.test.mjs", "method": "testSlowExceptionMatchesFileAndName"}
```

修订引用（既有用例按新规格修订，见影响表）：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs", "method": "testCronSlowCaseWithRerunPass"}
```

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs", "method": "testCronSlowCaseIncludesFailingCase"}
```

### SPEC-04 不告警的合理例外要能看到

不告警的合理例外要能看到：本轮存在「已登记例外且在合理耗时内」的用例时，运行明细的耗时告警块下显示一行非告警样式的文字「另有 M 条已登记例外在合理耗时内」，提供展开入口，展开后逐条列出「用例名 · 耗时 ms（上限 X 秒）」；M 为 0 时整行不显示。

豁免专用用例：由 SPEC-03 的 SC-07 同一用例覆盖（同一轮运行同时断言账本与「另有 M 条」展示及展开明细，拆开反而重复同一驱动路径）。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-verdict-req-20261211-004.test.mjs", "method": "testSlowExceptionWithinLimitNotAlerted"}
```

##### SC-07 已登记例外在合理耗时内不告警且能看到

同 SPEC-03 的 SC-07：展开明细、非告警样式与 M 计数在该用例内断言。

### SPEC-05 例外清单可管理且每次变动都留痕

例外清单可管理且每次变动都留痕：定时任务页签提供「查看全部例外（K 条）」入口，打开清单可见每条的文件、用例名、上限、理由与登记时间；每条可修改上限与理由（复用登记弹窗，预填现值）、可撤销登记（撤销前确认）；撤销后该用例下一轮起回到按 2000 毫秒判定；登记、修改、撤销每次保存清单成功后各产生一次 Git 留痕提交（pathspec 只圈清单文件，只 commit 不 push），提交主题含对应动作与用例标识。

##### SC-10 清单查看与修改并留痕

场景：预置清单一条例外，打开「查看全部例外（1 条）」，可见文件、用例名、上限、理由、登记时间；点「修改」把上限 6 秒改为 3.5 秒、理由改写后保存。
输入：【页面】清单弹窗 + 修改弹窗；【Git】内存真实 git。
预期：修改弹窗预填现值；保存成功后清单条目 limitMs=3500、理由为新文字、updatedAt 更新；`git log` 新增一次留痕提交且主题含「修改」；告警标注同步新上限。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-manage-req-20261211-004.test.mjs", "method": "testSlowExceptionListEditAndTrace"}
```

##### SC-11 撤销登记留痕且下一轮回到 2000 判定

场景：预置清单一条例外（上限 5000ms），第一轮该用例 2450ms 不告警；撤销登记（确认）后第二轮同耗时再跑。
输入：【页面】清单撤销 + 确认框；【命令】两轮受控输出。
预期：撤销需确认；撤销后清单为空且 `git log` 含「撤销」留痕提交；第一轮 `slowExceptionsOk` 含该条、第二轮起 `slowCases` 含该条（2450ms>2000 告警）且 `slowExceptionsOk` 为空——判定回到 2000 口径。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-manage-req-20261211-004.test.mjs", "method": "testSlowExceptionRevokeAndNextRun"}
```

##### SC-12 非 git 仓库登记不阻断

场景：目标项目目录不是 git 仓库，登记一条例外保存。
输入：【环境】项目无 .git。
预期：保存成功、清单文件已写入；操作结果提示「Git 留痕未完成：非 git 仓库」类可读原因；不抛错、不回滚。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-manage-req-20261211-004.test.mjs", "method": "testSlowExceptionNonGitRepoStillSaves"}
```

### SPEC-06 历史运行显示当时判定

历史运行显示当时判定：例外判定在每轮运行结束时按当时的清单完成并随该轮账本落快照（告警条目的例外标注、合理例外清单都在账本里），之后查看历史运行显示的是当时判定的结果，不因之后登记或撤销例外而改变，也不需要重算。

##### SC-13 历史轮显示登记前的当时判定

场景：第一轮无例外清单（A=2450ms 告警）；随后登记 A 例外（上限 5000ms）；第二轮 A=2450ms 不告警；展开历史第一轮明细。
输入：【命令】两轮受控输出 + 页面登记操作。
预期：历史第一轮展开仍显示「用例耗时告警：1 条用例超过上限」与 A 的告警行（当时判定），无「另有 M 条」行；最近一轮显示合理例外说明——历史展示不随清单重算。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-misc-req-20261211-004.test.mjs", "method": "testSlowExceptionHistoryKeepsSnapshot"}
```

### SPEC-07 登记与修改的输入校验

登记与修改的输入校验：上限换算成毫秒后不是整数、或不大于 2000 的，拒绝保存并给出「上限必须大于 2 秒」的行内提示；理由为空的拒绝保存并提示「理由不能为空」；两种情况下清单保持不变（界面行内红字提示 + 服务端 API 同样校验返回 400 与可读原因），修正输入后可重新保存。

##### SC-14 上限不大于 2000ms 拒绝保存

场景：登记弹窗把上限改为 2（=2000ms）保存。
输入：【页面】上限输入 2、理由已填。
预期：保存被拒，上限行下方红字「上限必须大于 2 秒」，弹窗不关闭、已填内容保留；清单文件不变、无 Git 留痕提交。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-misc-req-20261211-004.test.mjs", "method": "testSlowExceptionRejectsBadLimit"}
```

##### SC-15 理由为空拒绝保存

场景：登记弹窗保持理由为空保存。
输入：【页面】上限预填不动、理由清空。
预期：保存被拒，理由行下方红字「理由不能为空」；清单不变、无 Git 留痕提交。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-misc-req-20261211-004.test.mjs", "method": "testSlowExceptionRejectsEmptyReason"}
```

### SPEC-08 降级与容错

降级与容错：测试命令拿不到 sidecar 事件文件（项目脚本不接受附加参数、reporter 写文件失败等）时，耗时统计回退到现有 TAP 解析——告警照常但元素不带文件，界面这类行不显示「登记为例外」按钮，运行成败与现有告警行为不受影响；目标项目不是 git 仓库、清单被 .gitignore 忽略或留痕提交失败时，清单保存本身不回滚，操作结果与界面说明「Git 留痕未完成」及原因，不阻断登记、修改、撤销；对已在清单的用例重复点登记时提示已登记并引导走修改，不创建重复条目。

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-file-req-20261211-004.test.mjs", "method": "testSlowCaseSidecarMissingFallsBack"}
```

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-manage-req-20261211-004.test.mjs", "method": "testSlowExceptionNonGitRepoStillSaves"}
```

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-register-req-20261211-004.test.mjs", "method": "testSlowExceptionRegisterDuplicateRejected"}
```

##### SC-02 事件文件缺失时回退 TAP 解析

同 SPEC-01 的 SC-02：回退后告警照常、运行成败不受影响。

##### SC-05 重复登记不创建重复条目

同 SPEC-02 的 SC-05：重复登记提示已登记、不重复创建。

##### SC-12 非 git 仓库登记不阻断

同 SPEC-05 的 SC-12：清单保存不回滚、留痕未完成有说明。

### SPEC-09 界面与摘要的全部新增、变更文案中英文同步

界面与摘要的全部新增、变更文案中英文同步（中文原文为键登记进 `scripts/web/i18n.js`，静态词条精确 EN）：告警首行「用例耗时告警：◇ 条用例超过上限」、例外标注、另有 M 条说明、清单管理与登记弹窗文案、定时任务页脚功能说明（原「有用例执行超过 2 秒也告警」改为反映例外机制的准确说法）都提供对应英文词条，界面切英文后显示英文。

##### SC-16 英文界面显示对应英文文案

场景：界面语言切到 EN，一轮有告警（含超限例外标注）与合理例外。
输入：【页面】语言切换 + 受控一轮输出。
预期：告警首行、例外标注、另有 M 条说明、登记按钮 title 与页脚功能说明均显示对应英文（词条与中文同源存在，无中文残留）。
```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-slow-case-misc-req-20261211-004.test.mjs", "method": "testSlowExceptionEnglishTexts"}
```

修订引用（页脚功能说明按新说法修订，见影响表）：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs", "method": "testCronFooterZhFiveLinesWithTask"}
```

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-footer-bug-20261201-004.test.mjs", "method": "testCronFooterEnFiveLinesFollowsLanguage"}
```

修订引用（QA-UI-01 历史展开首行文案修订，见影响表）：

```code-ref-js
{"path": "scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs", "method": "testCronHistoryDetailShowsStats"}
```
