# 测试用例 — REQ-20261201-009 发布前在 main 分支跑全量测试，不通过时显示错误并自动提 Bug

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本轮登记 8 个浏览器黑盒用例，全部在 `scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`。**用例现状（2026-12-01 再分析轮）**：实现已由上一开发轮停放在本工作区（完整、lint 通过），8 例全部通过；本轮按开发交回分析的结论修订了 3 个用例自身的缺陷（SC-02、SC-05、SC-08，见下方用例影响），不涉及规格变化，也没有新增登记用例。用例与规格的对应如下（一个用例可覆盖多条规格，统计时只计一次）：

| 用例 | 名称 | 覆盖的规格 | 方法 |
| --- | --- | --- | --- |
| SC-01 | 确认发布后先在 main 隔离工作树跑全量测试，通过才发布 | SPEC-01、SPEC-02、SPEC-03 | `testMainFullTestPassesThenPublishes` |
| SC-02 | main 全量测试失败时停止发布、列出失败用例并自动提 Bug | SPEC-04 | `testMainFullTestFailureStopsPublishAndFilesBug` |
| SC-03 | 同版本重跑仍失败不重复提 Bug 只追加记录 | SPEC-04-1 | `testRerunFailuresAppendToSameBug` |
| SC-04 | 测试进行中显示进度、禁止重复触发且离开再返回可见 | SPEC-05 | `testTestingProgressAndNoDuplicate` |
| SC-05 | 测试期间 main 有新提交时发布作废 | SPEC-06 | `testPublishVoidsWhenMainMovesDuringTest` |
| SC-08 | 测试超过时限按失败处理并在 Bug 里注明超时 | SPEC-07 | `testTimeoutTreatedAsFailureWithBug` |
| SC-06 | 没有 test 脚本的项目跳过全量测试并注明 | SPEC-08 | `testSkipsWhenNoTestScript` |
| SC-07 | 没有 package.json 的项目跳过全量测试并注明 | SPEC-08 | `testSkipsWhenNoPackageJson` |

各规格用例数：SPEC-01 1、SPEC-02 1、SPEC-03 1、SPEC-04 1、SPEC-04-1 1、SPEC-05 1、SPEC-06 1、SPEC-07 1、SPEC-08 2。真实行为用例 8 个，占位 0 个。未覆盖范围：SPEC-07 里的「服务重启导致中断」一段（超时一段已由 SC-08 覆盖），原因见 SPEC-07 一节。

**测试入口与装配**（项目启用 `atb/no-undeclared-entry-in-test`）：
- 分区：`scripts/tests/ui/`。清单入口 `uiTest.startup`（`scripts/atb.mjs serve`），页面首页 `http://127.0.0.1:{port}/?project=…`。
- helper 链：`i_openBuild`（`scripts/tests/lib/lite-build-util.mjs`）→ `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）：t_mock lite-fs / lite-server / lite-child_process / lite-http，`t_install` 内存 git 与 node/npm/os 命令集，spawn `atb serve` 起进程内服务，lite-browser 打开页面。每例结束由夹具复位卷与命令配置；本文件自己装的 npm 命令闸门用 `t.after(() => npm.t_onRun(null))` 撤销。
- 环境边界：git 走内存 Git（`git worktree add/remove` 真实执行）；`npm install / npm test` 在命令边界用 `mgr.command('npm').t_onRun` 打桩，返回 `node --test` 的 TAP 输出（非 TTY 下 `npm test` 的真实输出形态），或用 Promise 闸门挂起。不 Mock 任何自研业务函数，不预置发布运行或 Bug 的结果。SC-08 的超时走子进程真实的 `timeout` 计时（配置 80 毫秒），用例等的是可观察的流程落定，不是睡眠。
- 文案改动涉及界面，开发时须同步 `scripts/web/i18n.js` 两语言并跑 i18n 相关测试（BUG-20260912-001）。

**用例影响（本轮修订，依据开发轮 run-20261201-645 交回分析）**：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-02 main 全量测试失败时停止发布、列出失败用例并自动提 Bug | `main-full-test-req-20261201-009.test.mjs` / `testMainFullTestFailureStopsPublishAndFilesBug` | 无（SPEC-04 不变） | 原断言要求 Bug README 首行无 Markdown 前缀，与看板统一格式冲突（`core.mjs f_bugReadme` 固定生成 `# <编号> <标题>`） | 首行断言改为 `# <编号> <标题>` 整行精确比对，标题文字仍按规格逐字核对；强度不减 | `node --test scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs` |
| SC-05 测试期间 main 有新提交时发布作废 | `main-full-test-req-20261201-009.test.mjs` / `testPublishVoidsWhenMainMovesDuringTest` | 无（SPEC-06 不变） | 调用了夹具不存在的 `fs.existsSync`（`lite-board.mjs` 只提供 `exists`），断言未执行 | `existsSync` 改为夹具已有的 `exists`，断言内容不变 | 同上 |
| SC-08 测试超过时限按失败处理并在 Bug 里注明超时 | `main-full-test-req-20261201-009.test.mjs` / `testTimeoutTreatedAsFailureWithBug` | 无（SPEC-07 不变） | 首行断言同 SC-02（夹具 `exists` 用法开发轮已在该例修正） | 首行断言改为 `# <编号> <标题>` 整行精确比对；强度不减 | 同上 |

修订均为用例自身缺陷修正：不改规格、不放宽断言（标题仍整行精确比对、目录仍断言不存在），修订前 SC-02/SC-05/SC-08 在失败点之前的业务断言已由开发轮确认通过。

**用例影响（既有用例核查）**：
- 核查范围：所有点「确认发布」走完整发布的既有用例——`scripts/tests/ui/build/build-publish.test.mjs`（SC-BUILD-PUBLISH-01～07 及 main/master 循环）、`publish-npm-req-20261127-003.test.mjs`（SC-NPM-01～05）、`build-local-deps-req-20261116-003.test.mjs`（发布检查 4 例，只到预检不确认）。
- 结论：**无既有用例需要修改**。这些夹具的 main 要么没有 `package.json`，要么 `package.json` 没有 `scripts.test`，按 SPEC-08 跳过全量测试，发布行为与现在一致；发布检查类用例停在预检，不触发本单。
- 特别说明：`build-publish.test.mjs` 的 SC-BUILD-PUBLISH-06「发布零 git 工作区操作」断言的是 checkout / switch / push / pull / reset / revert / merge 调用为 0 且当前分支仍是 dev。本单新增的 `git worktree add/remove` 不在它的清单里，它验证的「不切分支、不推送」行为本单也保持，用例不改。开发时如果发现它变红，说明实现切了用户分支，应改实现而不是改用例。

运行命令：

```bash
node --test scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs
npx eslint scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs --max-warnings 0
```

本轮实际结果（2026-12-01 再分析轮，工作区 `agent-team-board-worktrees/REQ-20261201-009`，实现已停放）：修订 3 例后实跑 `node --test scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`——8 例全部通过（# pass 8 / # fail 0）；`npx eslint scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs --max-warnings 0` 退出码 0（0 错误 0 警告）。登记引用与领取时逐字一致，无新增红灯登记；开发收口后随实现合入跑绿。

**2026-12-02 复核轮（run-20261202-225858-f0c8）**：重新实跑同一命令，8 例中 4 红 4 绿。红的 4 例（SC-01、SC-04、SC-06、SC-07）失败点均为「测试通过后应置为已发布」：本工作区停放的实现来自上一开发轮，其后 dev 上合入了 REQ-20261201-010 相关的发布流程改动，停放实现未同步，属**实现落后于 dev 的漂移**，不是规格或用例缺陷——绿着的 SC-02/03/05/08（含本轮修订的 3 例）覆盖失败提 Bug、追加、作废、超时等核心异常路径仍按规格成立。对开发的要求：实施本单时先同步工作区（停放实现基线过期），以 dev 当前发布流程为起点落地 SPEC-01/03/05/08，不得照搬停放实现；用例不需要改。本轮无新增登记引用；lint 0 错 0 警告。

## 具体用例

按规格分组，先正常流程（SPEC-01～03），后异常与边界流程（SPEC-04 起）。每项规格文字与 README「规格」逐字一致。

**正常流程**

### SPEC-01 触发时机。

前置环境：版本计划已合并，点「发布」后发布前检查全部通过，页面停在「发布二次确认」弹窗。 操作：点「确认发布」。 预期结果：先对本地 main 跑一次全量测试，通过后才执行后面的发布动作（目前是把版本计划置为「已发布」；REQ-20261201-010 加入推送和发 npm 后，同样排在测试之后串行执行）。进入「发布」步、或点「发布」做发布前检查时，都不跑全量测试。测试命令取 main 上 `package.json` 的 `scripts.test`，也就是 `npm test`（与 `npm run test` 等价，都执行同一个脚本），和开发时用的完全一致，不另写一套测试命令。

#### SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布

- 对应规格：SPEC-01
- 输入与预期：main 带 test 脚本。进入发布步、检查通过停在二次确认时都没有全量测试命令；点「确认发布」后命令账本顺序为 建隔离目录 → 安装依赖 → 测试 → 清理 各一次，隔离目录检出的是 main、在项目目录之外，安装与测试的工作目录就是隔离目录，结束后目录已清理；用户工作区仍在 dev；版本落盘已发布、无 Bug；页面显示「通过 · 12 个用例 · 耗时 4s」。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testMainFullTestPassesThenPublishes`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testMainFullTestPassesThenPublishes"}
```

### SPEC-02 在哪里跑。

前置环境：main 上有 `test` 脚本；用户当前工作区在任意分支（通常是 dev），可能有未提交的改动。 操作：系统执行全量测试。 预期结果：用 `git worktree add` 把 main 的当前提交检出到一个项目目录之外的独立目录，在这个目录里先安装依赖（`npm install` 或 `npm ci`），再跑测试。全程不 checkout / switch 用户的工作区分支，不改动工作区里的任何文件。跑完以后（无论通过、失败还是作废）用 `git worktree remove` 把这个目录清掉，不残留。

#### SC-10 安装依赖失败时发布停止且不误报测试结果

- 对应规格：SPEC-02（安装依赖一步的失败分支，安装失败按环境错误处理、未进入测试）
- 输入与预期：main 带 test 脚本，npm install 退出码 1（命令边界打桩）。发布停止、版本保持未发布，页面显示「安装依赖失败」原因；不执行全量测试命令；隔离工作树建了并已清理；不自动提测试失败 Bug（安装失败不是测试失败）。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testInstallFailureStopsPublish`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testInstallFailureStopsPublish"}
```

#### SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布

- 对应规格：SPEC-02
- 输入与预期：main 带 test 脚本。进入发布步、检查通过停在二次确认时都没有全量测试命令；点「确认发布」后命令账本顺序为 建隔离目录 → 安装依赖 → 测试 → 清理 各一次，隔离目录检出的是 main、在项目目录之外，安装与测试的工作目录就是隔离目录，结束后目录已清理；用户工作区仍在 dev；版本落盘已发布、无 Bug；页面显示「通过 · 12 个用例 · 耗时 4s」。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testMainFullTestPassesThenPublishes`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testMainFullTestPassesThenPublishes"}
```

### SPEC-03 通过。

前置环境：全量测试命令退出码为 0。 操作：系统读取测试输出里的用例数与耗时。 预期结果：页面「main 全量测试」一行显示「通过 · N 个用例 · 耗时 X」（X 不足 1 分钟按整秒显示，如「4s」；满 1 分钟显示「3m12s」），随后自动继续后面的发布动作，把版本计划置为「已发布」。不提 Bug。发布成功后的结果面板仍能看到这一行的通过结果。

#### SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布

- 对应规格：SPEC-03
- 输入与预期：main 带 test 脚本。进入发布步、检查通过停在二次确认时都没有全量测试命令；点「确认发布」后命令账本顺序为 建隔离目录 → 安装依赖 → 测试 → 清理 各一次，隔离目录检出的是 main、在项目目录之外，安装与测试的工作目录就是隔离目录，结束后目录已清理；用户工作区仍在 dev；版本落盘已发布、无 Bug；页面显示「通过 · 12 个用例 · 耗时 4s」。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testMainFullTestPassesThenPublishes`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testMainFullTestPassesThenPublishes"}
```

**异常与边界流程**

### SPEC-04 不通过。

前置环境：全量测试命令退出码不为 0。 操作：系统读取测试输出里的失败用例。 预期结果：「main 全量测试」一行显示「失败 N 个用例 · 已提 BUG-…」，发布到此停止，后面的动作都不执行，版本保持未发布。页面列出每个失败用例的用例名、所在测试文件、错误原因。同时自动提一条 Bug：状态为待接受；标题为「发布前 main 全量测试失败（v版本号，N 个用例）」；正文写明版本号和失败清单（用例名、文件、错误原因）。隔离目录照样清理。失败面板提供「重试」作为「重跑」入口：重新走发布流程（检查 → 二次确认 → 全量测试），不跳过确认。

#### SC-13 失败详情默认展开且可收起再展开

- 对应规格：SPEC-04（界面设计「查看失败详情」：按测试文件分组展开、再点收起）
- 输入与预期：npm test 退出码 1 输出 1 条 not ok，走完失败流程。默认展开（能看到失败用例所在文件、按钮为「收起失败详情」）；点收起后明细不可见、按钮变「查看失败详情」、失败行本身保留；再点一次明细恢复可见。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testFailureDetailToggleCollapse`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testFailureDetailToggleCollapse"}
```

#### SC-02 main 全量测试失败时停止发布、列出失败用例并自动提 Bug

- 对应规格：SPEC-04
- 输入与预期：npm test 退出码 1，输出 1 条 not ok。页面显示「失败 1 个用例」、用例名、文件、错误原因；版本未发布；自动 Bug 恰好 1 条、状态 submitted、README 首行为「# <编号> 发布前 main 全量测试失败（v1.2.3，1 个用例）」（看板统一 Markdown 标题格式，`core.mjs f_bugReadme` 生成）、正文含版本号与失败清单；隔离目录已清理。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testMainFullTestFailureStopsPublishAndFilesBug`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testMainFullTestFailureStopsPublishAndFilesBug"}
```

### SPEC-04-1 重跑后不重复提 Bug。

前置环境：同一版本已经因为全量测试失败提过 Bug，且该 Bug 还没置为完成。 操作：重跑后全量测试仍然失败（失败用例可以相同，也可以不同）。 预期结果：不新建 Bug，把这次的失败清单作为一条新的失败记录追加到原来那条 Bug 的正文里。

#### SC-03 同版本重跑仍失败不重复提 Bug 只追加记录

- 对应规格：SPEC-04-1
- 输入与预期：第一次失败提 1 条 Bug；点「重试」重新走检查 → 确认，同样失败再跑一次，Bug 仍 1 条且正文多 1 条「追加失败记录」；第三次换一条用例失败，Bug 仍 1 条、正文同时含两条失败用例；版本始终未发布。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testRerunFailuresAppendToSameBug`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testRerunFailuresAppendToSameBug"}
```

### SPEC-05 耗时与进度。

前置环境：全量测试可能跑十几分钟。 操作：测试进行中，用户看页面；或切到别的步骤再回到「发布」步。 预期结果：页面显示「main 全量测试 正在测试 · 已用 XmYs」，已用时间随时间刷新。期间「发布」主按钮显示「发布中…」并禁用，弹窗里的「确认发布」「取消」也禁用，不能重复触发。离开再回来，仍能看到进行中的状态；测试结束后回到「发布」步能看到结果（通过或失败）。服务端同样拒绝同一版本在测试进行中的再次发布启动。

#### SC-09 服务端拒绝同一版本测试进行中的再次发布启动

- 对应规格：SPEC-05（末句：服务端同样拒绝同一版本在测试进行中的再次发布启动）
- 输入与预期：测试命令挂起期间，取页面首次 start 请求的路径与请求体原样重发一次（绕过禁用的弹窗按钮）。服务端拒绝（非 2xx，错误说明已有发布进行中）；放行后原流程正常发布成功，全程只跑一次测试、只建一个隔离工作树。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testServerRejectsSecondStartWhileTesting`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testServerRejectsSecondStartWhileTesting"}
```

#### SC-04 测试进行中显示进度、禁止重复触发且离开再返回可见

- 对应规格：SPEC-05
- 输入与预期：测试命令被闸门挂起。挂起期间页面显示「正在测试」与「已用 Ns」，发布按钮禁用且显示「发布中…」；切到「选择条目与提交」步再回「发布」步，仍显示进行中、按钮仍禁用；放行后置为已发布，全程只跑了 1 次测试、只建了 1 次隔离目录。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testTestingProgressAndNoDuplicate`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testTestingProgressAndNoDuplicate"}
```

### SPEC-06 测试与发布之间 main 不能变。

前置环境：全量测试正在跑。 操作：期间 main 有了新提交（别人合并了条目、或手动提交）。 预期结果：即使测试通过，本次发布也作废：运行记为失败，页面提示「main 在测试期间有新提交，本次发布作废，请重新点击「发布」」，版本保持未发布。这不是测试失败，不提 Bug。隔离目录照样清理。

#### SC-05 测试期间 main 有新提交时发布作废

- 对应规格：SPEC-06
- 输入与预期：测试命令挂起期间在 main 追加一个提交，再放行（测试通过）。页面提示「本次发布作废」和「重新点击「发布」」；版本未发布；没有 Bug；隔离目录已清理。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testPublishVoidsWhenMainMovesDuringTest`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testPublishVoidsWhenMainMovesDuringTest"}
```

### SPEC-07 超时与中断。

前置环境：全量测试超过时限仍未结束。时限从发布配置（`~/.agent-team-board/build-publish.json`）的 `mainTestTimeoutMs` 字段读取，单位毫秒，没配置时默认 1800000（30 分钟）。 操作：系统终止测试命令。 预期结果：按失败处理，与 SPEC-04 相同——发布停止、版本保持未发布、自动提一条 Bug（同版本已有未完成的此类 Bug 则追加）。因为没拿到用例结果，标题写「发布前 main 全量测试失败（v版本号，测试超时）」，正文注明「测试超时未完成」，页面这一行显示「测试超时未完成 · 已提 BUG-…」。另一种中断——服务重启导致测试没跑完时（看板服务重新启动，发现某个发布运行停在测试中）：把该运行记为失败，原因写「服务重启，main 全量测试中断，请重新发布」，页面上这一项回到未测试状态，不显示通过或失败的用例数，不提 Bug。

#### SC-11 超时提 Bug 后重跑通过则发布成功且原 Bug 保留

- 对应规格：SPEC-07（超时提 Bug 后的重跑路径）与 SPEC-04-1（重跑走完整流程不跳过确认）
- 输入与预期：发布配置 mainTestTimeoutMs=80，第一次 npm test 挂起超时提 1 条 Bug；点「重试」重新走检查 → 确认，这次测试通过。发布成功置为已发布；原超时 Bug 仍是 1 条且保持待接受，不被删除也不新建；隔离工作树已清理。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testRerunAfterTimeoutSucceedsKeepsBug`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testRerunAfterTimeoutSucceedsKeepsBug"}
```

#### SC-12 失败提 Bug 后重跑超时追加到同一 Bug

- 对应规格：SPEC-07（「同版本已有未完成的此类 Bug 则追加」——失败 Bug 之后重跑超时的追加分支）
- 输入与预期：发布配置 mainTestTimeoutMs=80，第一次 npm test 快速返回 1 条失败提 Bug（标题为用例数口径）；重跑时 npm test 挂起超时。不新建 Bug，超时作为新的「追加失败记录」落在原 Bug 正文并注明「测试超时未完成」；版本保持未发布；页面显示「测试超时未完成 · 已提 BUG-…」；隔离工作树已清理。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testTimeoutAfterFailureAppendsToSameBug`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testTimeoutAfterFailureAppendsToSameBug"}
```

#### SC-08 测试超过时限按失败处理并在 Bug 里注明超时

- 对应规格：SPEC-07
- 输入与预期：发布配置 `mainTestTimeoutMs` 设为 80，npm test 挂起不返回。页面「main 全量测试」行显示「测试超时未完成」与「已提 BUG-…」；版本未发布；Bug 恰好 1 条，README 首行为「# <编号> 发布前 main 全量测试失败（v1.2.3，测试超时）」（看板统一 Markdown 标题格式），正文含「测试超时未完成」；隔离目录已清理。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testTimeoutTreatedAsFailureWithBug`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testTimeoutTreatedAsFailureWithBug"}
```

**本项覆盖范围说明。** SC-08 覆盖「超时」一段。「服务重启导致中断」一段没有可执行用例：要构造「服务重启时运行停在测试中」，需要先让一次运行卡在测试中、再重启进程内服务并保留同一数据卷；现有夹具每次打开都重建内存卷，无法跨重启保留运行账本，运行记录里测试进度的落盘形态也由实现决定。间接保证：服务启动时的回收入口是发布运行已有的 `i_recover`（把停在进行中的运行记为失败），由 `scripts/tests/ui/build/build-publish.test.mjs` 的发布流程用例间接保证该入口仍在服务启动时执行。验收时请人工核对：测试进行中重启 `atb serve`，观察页面回到未测试状态、不显示用例数。待夹具支持保留卷重启后补用例。

### SPEC-08 项目没有 test 脚本。

前置环境：main 上没有 `package.json`，或有 `package.json` 但没有 `scripts.test`。 操作：点「确认发布」。 预期结果：跳过这一项：不建隔离目录、不安装依赖、不跑命令。「main 全量测试」一行显示「已跳过 · 项目未配置 test 脚本，未做全量测试」，然后直接继续后面的发布动作。其余发布行为与现在完全一致。

#### SC-06 没有 test 脚本的项目跳过全量测试并注明

- 对应规格：SPEC-08
- 输入与预期：main 的 package.json 没有 scripts.test。直接置为已发布；没有 worktree add、没有安装依赖、没有测试命令；页面「main 全量测试」行注明「项目未配置 test 脚本，未做全量测试」。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testSkipsWhenNoTestScript`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testSkipsWhenNoTestScript"}
```

#### SC-07 没有 package.json 的项目跳过全量测试并注明

- 对应规格：SPEC-08
- 输入与预期：main 没有 package.json。直接置为已发布；没有 worktree add、没有任何 npm 命令；页面注明「项目未配置 test 脚本，未做全量测试」。
- 文件：`scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`
- 方法：`testSkipsWhenNoPackageJson`

```code-ref-js
{"path":"scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs","method":"testSkipsWhenNoPackageJson"}
```

**2026-12-03 交回分析裁决轮（run-20261203-082713-c8ba，开发 run 前实测发现）**：开发接续同步 dev 后实跑 8 例——SC-01/04/06/07 红于「测试通过后应置为已发布」，其余 4 例绿。诊断（publish run 账本）：main-test 通过后 push-main 失败「项目没有名为 origin 的远端」——dev 已合入 REQ-20261201-010（b9df4cca），发布动作清单为先推 main、dev 到 origin 才置已发布；本文件夹具 `f_openPublish` 建于 010 合入之前，git 命令边界没挂测试远端，世界与「通过 → 已发布」断言矛盾。属用例世界落后于 dev 的装配缺陷，断言不改（规格 SPEC-01「REQ-20261201-010 加入推送后排在测试之后串行执行」的既定口径）。

| 用例 | 裁决 | 修订动作 | 修订后结果 |
| --- | --- | --- | --- |
| SC-01 / SC-04 / SC-06 / SC-07（共用 f_openPublish 世界） | **用例装配缺陷**：夹具无 origin，010 的推送步骤必败 | `f_openPublish` 的 setup 里按 build-publish.test.mjs 同口径挂 `i_createPublishRemote` + `i_installPublishRemote`（git 命令边界的极简测试远端），用例断言一字未动 | 绿（8/8，`node --test scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs`） |

同轮回归：`build-publish.test.mjs`（既有发布用例，含 SC-BUILD-PUBLISH-06 零 git 工作区操作护栏）在本工作区 10/10 绿；改动文件 eslint 0 错误 0 警告。无新增登记引用；已有引用块与领取时逐字一致，本轮无红灯要求。
