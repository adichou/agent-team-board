# 测试用例 — REQ-20261130-004 支持定时任务立即运行

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本轮（第 2 轮，按人工答复补全规格）新登记 **10 个红灯用例**，全部是本单新行为的真实黑盒用例，没有占位用例。用例都在一个文件里：

`scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs`

| 规格维度 | 用例 | 数量 |
| --- | --- | --- |
| SPEC-01 任务行「立即运行」入口 | SC-MR-01 | 1 |
| SPEC-03 启动条件与拒绝原因 | SC-MR-02、SC-MR-03、SC-MR-06、SC-MR-07、SC-MR-08、SC-MR-10 | 6 |
| SPEC-04 复用自动运行流程 | SC-MR-04、SC-MR-05 | 2 |
| SPEC-05 账本与结果区标记 | SC-MR-09 | 1 |

SC-MR-01 同时覆盖 SPEC-04（走完整流程）和 SPEC-05（账本标记、行内说明），SC-MR-02 同时覆盖 SPEC-05（到点记录不带标记），统计时只计一次。SPEC-02（服务端接口）没有单独的用例，由 SC-MR-02、SC-MR-08、SC-MR-09、SC-MR-10 通过接口直接验证。

### 用例影响（核查过的既有用例）

核查范围：`scripts/tests/ui/tasks/` 下 5 个定时任务相关文件（`cron-tasks-ui-req-20261030-001`、`cron-run-trigger-req-20261030-001`、`cron-run-failure-req-20261030-001`、`cron-mutation-req-20261127-001`、`cron-footer-bug-20261130-001`），共 5 个文件里 REQ-20261030-001、REQ-20261127-001、BUG-20261130-001、BUG-20261130-002 名下的用例。逐项读过它们的输入、断言与入口后，**结论：没有需要修改的既有用例**。

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-CT-01～05（REQ-20261030-001，定时任务页签 CRUD 与任务行） | `cron-tasks-ui-req-20261030-001.test.mjs` | SPEC-01 在任务行操作区加一个按钮；SPEC-05 让停用任务也显示「最近一次」说明 | SC-CT-05 断言停用后行内不含「下次尝试」，新增的说明与提示不含这段文字；其余用例按名称、角色定位按钮，不按按钮数量定位 | 保留。新增按钮和说明不改变它们的断言 |
| SC-GT-01～05（REQ-20261030-001，全局结果区与复制） | 同上 | SPEC-05 摘要卡、历史行加「手动触发」小标记，复制文本触发时间行加后缀 | SC-GT-04/05 对复制文本用 `includes` 判断；它们的种子运行都没有 `trigger` 字段，按规格不带标记 | 保留。到点运行的展示与复制文本不变 |
| SC-CR-01～03、07、11、SC-TP-01（REQ-20261030-001 / BUG-20261130-002，到点触发、延后、终止、面板提示） | `cron-run-trigger-req-20261030-001.test.mjs` | SPEC-03 不改触发基线；SPEC-04 复用运行流程 | 都由到点触发或种子驱动，不经「立即运行」；账本字段只增不改 | 保留 |
| SC-CR-04～06、08～10、12～15（REQ-20261030-001，失败处理、重跑、终止） | `cron-run-failure-req-20261030-001.test.mjs` | SPEC-04 复用自动流程 | 手动运行只增加 `trigger` 字段，归属、重跑、提 Bug 规则不变 | 保留 |
| REQ-20261127-001 变异测试、BUG-20261130-001 页脚 | `cron-mutation-req-20261127-001.test.mjs`、`cron-footer-bug-20261130-001.test.mjs` | 无规格变化 | 不经手动入口 | 保留 |

### 测试入口与环境装配

- **入口分区**：`ui/`。每个用例经 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）启动真实命令 `node scripts/atb.mjs serve`（对应 `package.json` 的 `bin.atb`，与 `eslint.config.mjs` 的 `uiTest: { startup: 'atb serve' }` 一致），浏览器进入首页 `http://127.0.0.1:<port>/?project=<项目根>`，端口由装配动态取得；再从顶栏「任务」→「定时任务」页签操作。SC-MR-02、08、10 只用服务端公开接口（规格本身就是接口契约），但文件整体满足 UI 分区（真实启动 + 页面导航）。
- **helper 链**：`i_openBoard` → `i_boardData` / `i_item` / `i_seedHold`（种子条目与等待人工决策记录）/ `i_clipboard`（读剪贴板）。
- **环境边界（litenvi-node 0.1.0，项目清单已有依赖，无新增）**：
  - 命令：`lite-cmd-mgr` 的 `npm` 用户命令替身给出受控 TAP、退出码或闸门挂起；`node --test` 重跑进程经 `t_onRun` 给出受控结果。只替换子进程边界，调度、落账、归属、重跑判定、提 Bug 都由生产代码真实执行。
  - 时钟：`node:module` 加载钩子向 `scripts/lib/cron-tasks.mjs` 注入 `litenvi-node/lite-timer.mjs` 的时间绑定，`t_mock` / `t_advanceMs` 确定性推进到触发分钟；每例 `t_unmock` 清理（与 `cron-run-trigger` 同型）。
  - 轮询节奏：原生环境旋钮 `ATB_CRON_TICK_MS=100`，用例结束后恢复原值。
  - 文件与剪贴板：经 lite 内存卷和浏览器剪贴板读取，只读观测。
- **没有发现 litenvi 能力缺口**：本单需要的控制（命令输出、子进程挂起、时钟推进、并发请求）都能用现有公开接口完成。

### 运行命令与当前结果

- 本单用例：`node --test scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs`
- 静态检查：`npx eslint scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs --max-warnings 0`
- 回归（开发阶段跑）：`node --test scripts/tests/ui/tasks/*cron*.test.mjs`

本轮实跑（工作区尚无「立即运行」实现）：10 例全部红灯，均为 `ERR_ASSERTION`，0 取消、0 跳过、0 待办，耗时约 17 秒。lint 退出 0，0 错误、0 警告。

第 3 轮实跑（开发交回后，工作区已有开发实现）：`node --test scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs` 10 例全部通过，0 取消、0 跳过，耗时约 18 秒；修订前 SC-MR-02 失败。lint：`npx eslint <本文件> --max-warnings 0` 形式不可用，实际用 `--max-warnings 0`，退出 1，40 个错误、0 警告，全部是 `atb/no-unmocked-litenvi-in-test`（每个用例 4 条，认为 `lite-server / lite-fs / lite-child_process / lite-http` 的 `t_mock` 没有本例的 `t_unmock`）。这 4 个门面由公共装配 `scripts/tests/lib/lite-board.mjs` 在 `i_openBoard` 里装配，并在文件级 `after` 统一清理；同目录已在 dev 上的 `cron-run-trigger-req-20261030-001.test.mjs` 用同一装配，lint 结果同样是 40 个相同错误，所以不是本单用例引入的，本单不改 lint 规则，也不改公共装配。处理方式待人工确认。

### 第 4 轮复核记录（开发交回后再次进入分析）

**本轮目的**：开发的「已确认用例保护检查」用来对照的基准，停在第 3 轮修订之前的 SC-MR-02。基准记录里的分析运行编号（refineRunId）是空的，所以人工退回重排后基准一直没刷新，开发上报被拦（说明见停放工作区 `docs/agent-team-board/dispatch/runs/run-20261130-615/blocked.md`、`run-20261130-616/blocked.md`）。本轮走一次正式的分析运行并完成，让基准按修订后的测试文件重新留存。

**本轮做了什么、没做什么**：

- 规格与验收条件：未改。对照人工第 1 轮的四个答复逐条复核，README 的规格与答复一致。
- 测试文件 `cron-run-now-req-20261130-004.test.mjs`：未改。10 个用例的内容和本文 10 个引用块逐字保持不变；业务实现也未改。
- SC-MR-02 修订版已核实：同一份账本快照里按 `runId` 找出手动运行，另一条按到点运行比对；比修订前的写法更准确，与 SPEC-03「手动运行不改变下一次 cron 触发」、SPEC-05「到点记录不带 trigger」一致，保留。
- 上面各用例的「当前实际」一行写的是第 2 轮登记时的红灯现象，保留作登记依据；现在的真实结果见下一条。
- README 开头过时的「状态：accepted」一行已更正为「以看板为准」。

**本轮实跑（执行目录：本条目停放工作区）**：

| 命令 | 范围 | 结果 |
| --- | --- | --- |
| `node --test scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs` | 本单 10 例 | 10 通过，0 失败，0 取消，0 跳过，0 待办，约 18 秒 |
| `npx eslint scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs --max-warnings 0` | 本单测试文件 | 退出 1，30 个错误、0 警告 |

用例是绿的，因为工作区里已有做完的开发实现；这不代表开发已收口或人工已验收。

**lint 的 30 个错误不属于本单**：全部是 `atb/no-unmocked-litenvi-in-test`（每个用例 3 条，认为 `lite-fs`、`lite-child_process`、`lite-http` 的 `t_mock` 没有本例的 `t_unmock`）。这些门面由公共装配 `scripts/tests/lib/lite-board.mjs` 在 `i_openBoard` 里统一装配、在文件级 `after` 里统一清理。同目录已在 dev 上的 `cron-run-trigger-req-20261030-001.test.mjs` 用同一装配，本轮实跑同样是每个用例 3 条、共 30 个相同错误，所以这是仓库级的既有诊断，不是本单用例引入的。第 3 轮记录的 40 条（每例 4 条）与现在的 30 条（每例 3 条）不同，是规则或装配在这期间有变化，本轮未改规则、配置、忽略项和公共装配。本单 5 个业务文件的 lint 由开发验证为 0 错误 0 警告（见 blocked.md）。本单测试文件的 lint 要清零，需要先决定公共装配的清理方式，属于仓库级问题，待人工确认是否另立条目处理。

### 未覆盖范围

- 「在途的 AI 分析运行」「在途的 AI 开发运行」「等待人工确认」三种在途各自触发拒绝：只直接覆盖了「等待人工决策」（SC-MR-07）。理由是拒绝判定与 REQ-20261030-001 的空闲判定是同一套，后者的延后用例已分别覆盖这些来源；本单只验证「有在途就拒绝并显示来源」。
- 请求本身没送到服务端（网络错误）时的行内提示：需要注入传输层失败，本轮未写。
- 提交中按钮禁用与「提交中…」文字：需要把服务端响应挂起后再观察按钮，本轮未写，留作开发自测与评审核对。
- 手动运行失败自动提 Bug、lint 失败、变异测试：复用自动流程的既有用例已覆盖，本单只直接验证了失败重跑（SC-MR-04）。
- 手动运行进行中撞上 cron 触发点：README 已说明沿用既有规则，本单不改，不设用例。
- 页面停留在过时列表时点已删除任务的行内提示：SC-MR-10 只验证了接口层。

## 具体用例

### SPEC-01 任务行「立即运行」入口

#### 正常流程

##### SC-MR-01 空闲时立即运行直接提交并落账

- 对应规格：SPEC-01（按钮、无二次确认）、SPEC-02（接口受理）、SPEC-04（完整流程）、SPEC-05（账本与行内标记）。
- 前置数据：空闲看板；一条启用的任务「夜间全量测试」（`30 2 * * *`）；`npm` 替身返回 3 通过的 TAP。
- 入口操作：顶栏「任务」→「定时任务」页签 → 任务行「立即运行：夜间全量测试」。
- 预期：不出现对话框；账本新增一条 `ok` 记录，`trigger` 为 `manual`、`triggerAt` 为受理时刻、退出码 0、通过 3；`npm test` 恰一次；触发请求恰一次；行内说明含「手动触发」和「通过」；`GET /api/cron-tasks` 的 `lastRun.trigger` 为 `manual`。
- 观测：内存卷 `runtime/cron/runs.json`、服务端请求账本、页面任务行。
- 当前实际：任务行没有按钮（`count` 为 0），断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testManualRunStartsWhenIdle"}
```

### SPEC-03 启动条件与拒绝原因

#### 正常流程

##### SC-MR-02 手动运行不改变下一次 cron 触发

- 对应规格：SPEC-02（接口 200、响应含 `runId` 与 `trigger`）、SPEC-03（不写触发基线）、SPEC-05（到点记录不带 `trigger`）。
- 前置数据：虚拟时钟 10:00:30；每分钟任务；`npm` 替身成功。
- 入口操作：`POST /api/cron-tasks/<id>/run` → 推进 61 秒到 10:01:00。
- 预期：接口 200；手动运行后任务配置与运行前逐字段一致；到点后共两条运行，在同一次读出的账本快照里按受理响应的 `runId` 认出手动一条（`triggerAt` 为 10:00:30、`trigger` 为 `manual`），另一条为到点运行（`triggerAt` 为 10:01:00、没有 `trigger` 字段）；`npm` 两次 `['test']`。
- 第 3 轮修订（开发交回，意见成立）：原写法分两次读账本，并用「对象引用不等于手动记录」来找另一条；每次读账本都是重新解析出的新对象，手动记录自己也满足这个条件，结果把手动记录当成了到点记录去比时间。现改为同一份快照按 `runId` 区分，并补上两条记录编号不同的断言；时间、配置不变、调用次数的断言不变。
- 当前实际（第 3 轮，工作区已有开发实现）：通过。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testManualRunKeepsCronSchedule"}
```

##### SC-MR-03 停用任务立即运行后保持停用

- 对应规格：SPEC-03（停用可手动运行、运行后保持停用）、SPEC-05（停用任务也显示手动触发说明）。
- 前置数据：一条停用的任务；`npm` 替身成功。
- 入口操作：任务行「立即运行：停用的夜间任务」→ 推进 61 秒。
- 预期：账本一条 `manual` 的 `ok` 记录；配置 `enabled` 仍为 `false`；行内仍显示「已停用」且说明含「手动触发」；到点不自动触发（仍只有一条运行）。
- 当前实际：任务行没有按钮，断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testManualRunKeepsTaskDisabled"}
```

#### 异常流程

##### SC-MR-06 已有定时测试运行时拒绝并提示原因

- 对应规格：SPEC-01（运行中的行不显示「立即运行」）、SPEC-03 异常（已有运行时 409 与行内提示、不留痕）。
- 前置数据：任务 A「夜间全量测试」（每分钟）与任务 B「午间回归」；`npm` 替身挂起；时钟推进到 10:01 让 A 运行。
- 入口操作：任务 B 行「立即运行：午间回归」。
- 预期：A 行没有「立即运行」；B 行出现 `role="alert"` 提示，含「无法立即运行」「定时测试运行中」「夜间全量测试」「稍后重试」；按钮恢复可点；触发请求恰一次；账本只有 A 的一条记录；`npm` 只调一次；没有延后记录。
- 当前实际：B 行没有按钮，断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testManualRunRejectedWhileRunning"}
```

##### SC-MR-07 AI 任务在途时拒绝并写在途来源

- 对应规格：SPEC-03 异常（AI 在途时 409 与具体来源）。
- 前置数据：种子条目 REQ-20261001-001 处于等待人工决策；一条启用任务；`npm` 替身成功。
- 入口操作：任务行「立即运行：夜间全量测试」。
- 预期：行内提示含「无法立即运行」和「REQ-20261001-001」；账本文件不存在；`npm` 零调用。
- 当前实际：任务行没有按钮，断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testManualRunRejectedWhileAiInFlight"}
```

##### SC-MR-08 并发触发只启动一次运行

- 对应规格：SPEC-03 异常（重复提交与竞态）、SPEC-02（200 / 409 响应体）。
- 前置数据：一条启用任务；`npm` 替身挂起。
- 入口操作：并发两次 `POST /api/cron-tasks/<id>/run`。
- 预期：状态码为 `[200, 409]`；409 的 `error` 含「定时测试运行中」；账本恰一条 `running` 且 `trigger` 为 `manual`；`npm` 恰进入一次。
- 当前实际：两次都返回 404，断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testManualRunConcurrentStartsOnce"}
```

##### SC-MR-10 任务不存在时触发返回 400

- 对应规格：SPEC-02（任务不存在 400 与可读原因）。
- 前置数据：无任务；`npm` 替身成功。
- 入口操作：`POST /api/cron-tasks/ct-missing/run`。
- 预期：状态码 400；`error` 含「定时任务不存在」；账本文件不存在；`npm` 零调用。
- 当前实际：返回 404，断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testTriggerUnknownTask"}
```

### SPEC-04 手动运行完整复用自动运行流程

#### 正常流程

##### SC-MR-04 手动运行失败后复用重跑流程

- 对应规格：SPEC-04（失败重跑）。
- 前置数据：`npm` 替身退出码 1、TAP 含一条无法归属的失败用例「SC-B-01 偶发失败用例」；`node --test` 重跑替身返回通过 TAP。
- 入口操作：任务行「立即运行：夜间全量测试」。
- 预期：运行结果 `ok` 且 `trigger` 为 `manual`；`rerun.rounds` 为 1，`passedOnRerun` 含该用例；重跑只一轮；全量只跑一次。
- 当前实际：任务行没有按钮，断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testManualRunRerunsFailures"}
```

##### SC-MR-05 手动运行可人工终止

- 对应规格：SPEC-04（沿用既有终止入口）。
- 前置数据：已计划条目 REQ-20261001-001；`npm` 替身挂起。
- 入口操作：「立即运行」→ 行内「终止」→ 对话框「终止」。
- 预期：挂起期间行显示「运行中」与「手动触发」，没有「立即运行」；终止后账本 `aborted`、`trigger` 为 `manual`、摘要含「已人工终止」；任务列表接口 `running` 为 `null`（没有残留运行中状态）。
- 当前实际：任务行没有按钮，断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testManualRunCanBeAborted"}
```

### SPEC-05 账本与结果区标记「手动触发」

#### 正常流程

##### SC-MR-09 全局结果区标记手动触发与复制文本

- 对应规格：SPEC-05（接口展示面、摘要卡与历史行标记、复制文本）。
- 前置数据：每分钟任务；`npm` 替身成功；虚拟时钟 10:00:30。
- 入口操作：`POST …/run` 手动运行 → 推进到 10:01 让到点运行一次 → 顶栏「全局」→「复制结果与输出」→ 历史行「复制」。
- 预期：全局接口 `latest.trigger` 为空、`history[0].trigger` 为 `manual`；摘要卡不含「手动触发」；历史行含「手动触发」；最近一次的复制文本「触发时间：」行不带「手动触发」，历史行复制的文本该行带「（手动触发）」。
- 当前实际：触发接口返回 404，断言红灯。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs","method":"testGlobalResultsMarkManualRun"}
```
