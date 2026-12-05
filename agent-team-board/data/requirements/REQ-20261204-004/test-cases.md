# 测试用例 — REQ-20261204-004 AI 测试支持指定条目

> TDD 流程：先在这里列出用例并登记（code-ref-js），实现前全部跑红，开发完成后跑绿。

## 用例统计

**总数：10 条，全部为本轮新增，全部是预期红灯用例**（指定条目能力尚未实现：现状 `atb test next <条目ID>` 的位置参数被忽略、等价于自动领取，队列行也没有按条目入口，因此每条用例按规格预期执行都应失败）。红灯是开发输入，不是测试事故；开发完成后同一批用例应转绿。

各规格维度与用例分布：

| 规格维度 | 用例 | 文件 / 方法 |
| --- | --- | --- |
| SPEC-01 CLI 指定领取 | SC-01（1 条） | scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs · test_spec01_sc01_指定领取只领到该条目 |
| SPEC-02 CLI 指定提示词 | SC-02（1 条） | 同上文件 · test_spec02_sc02_指定提示词带条目编号与指定指令 |
| SPEC-03 看板按条目发起 | SC-09（1 条） | scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs · test_spec03_sc09_队列行按条目发起并复制指定提示词 |
| SPEC-04 指定轮处理完即结束 | SC-10（1 条） | scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs · test_spec04_sc10_指定条目收尾后本轮自动结束 |
| SPEC-05 指定条目不可领时明确报错 | SC-03、SC-04、SC-05、SC-06、SC-07（5 条） | scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs · test_spec05_sc03…sc07 五个具名用例 |
| SPEC-06 定时测试运行中指定领取暂缓 | SC-08（1 条） | 同上文件 · test_spec06_sc08_定时测试运行中指定领取暂缓并写明编号 |

用例影响（全部为新增，无既有用例被修改或删除）：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 指定领取只领到该条目 | scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs · test_spec01_sc01_指定领取只领到该条目 | SPEC-01 新增行为：带条目编号领取只领该条 | 输入含条目编号位置参数；预期领到指定条目、其他条目零改动 | 新增（本单新行为，无既有用例覆盖） | node --test scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs |
| SC-02 指定提示词带条目编号与指定指令 | 同上文件 · test_spec02_sc02_指定提示词带条目编号与指定指令 | SPEC-02 新增行为：提示词带编号与指定指令 | 输入 `test prompt <条目ID>`；预期提示词含编号、领取命令与收尾说明 | 新增（同上） | 同上 |
| SC-03 不在待测试队列或不存在时明确报错 | 同上文件 · test_spec05_sc03_不在待测试队列或不存在时明确报错 | SPEC-05 新增行为：不可领明确报错不改装 | 未上报条目、不存在编号、`test prompt <条目ID>` 报错；自动模式照常领最旧 | 新增（同上；含 SPEC-02 的报错分支关联断言） | 同上 |
| SC-04 挂起待人工的条目明确报错 | 同上文件 · test_spec05_sc04_挂起待人工的条目明确报错 | SPEC-05 新增行为：挂人工条目指定时报错 | 挂「待人工确认提交」记录的条目；预期编号+原因、自动模式照常领 B | 新增（同上） | 同上 |
| SC-05 认领锁被持有的条目明确报错 | 同上文件 · test_spec05_sc05_认领锁被持有的条目明确报错 | SPEC-05 新增行为：锁被持有时报错 | 预置 fresh 认领锁；预期编号+原因、不建运行记录、不改装 | 新增（同上） | 同上 |
| SC-06 在途运行中指定领取明确报错 | 同上文件 · test_spec05_sc06_在途运行中指定领取明确报错 | SPEC-05 新增行为：在途互斥对指定领取报错 | 在途 A 之外指定 B；预期非 0 退出+编号+原因（不是 stop busy 的退出码 0） | 新增（同上） | 同上 |
| SC-07 本轮已终止后指定领取明确报错 | 同上文件 · test_spec05_sc07_本轮已终止后指定领取明确报错 | SPEC-05 新增行为：终止后指定领取报错 | abort 后指定 B；预期非 0 退出+编号+终止原因、在途 A 不受影响 | 新增（同上） | 同上 |
| SC-08 定时测试运行中指定领取暂缓并写明编号 | 同上文件 · test_spec06_sc08_定时测试运行中指定领取暂缓并写明编号 | SPEC-06 新增行为：cron 暂缓提示带条目编号 | cron 运行中指定 B；现状提示已含「定时测试运行中」但缺编号——编号断言为红灯点 | 新增（同上） | 同上 |
| SC-09 队列行按条目发起并复制指定提示词 | scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs · test_spec03_sc09_队列行按条目发起并复制指定提示词 | SPEC-03 新增行为：看板按条目入口与指定提示词 | 队列行「按条目发起」按钮、按条目启动请求、提示词含编号；本轮状态落盘 | 新增（同上；浏览器黑盒） | node --test scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs |
| SC-10 指定条目收尾后本轮自动结束 | scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs · test_spec04_sc10_指定条目收尾后本轮自动结束 | SPEC-04 新增行为：指定轮收尾自动结束可再开始 | 按条目发起 → CLI 指定领取 B → 失败回执 → 本轮 finishedAt → 再点开始成功、A 保持待测试 | 新增（同上；浏览器黑盒 + 真实 CLI） | node --test scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs |

既有用例核查范围与结论：scripts/tests/bin/test/ 与 scripts/tests/ui/tasks/ 下全部 AI 测试相关既有用例（REQ-20260908-024 的 test-next / test-done / test-prompt / test-loop-defer / test-loop-panel）验证的都是不带条目编号的自动模式行为；本单规格明确「未指定时自动模式不变」，故没有既有用例受影响，不修改任何既有用例。

测试入口归类（litenvi Node 项目）：

- CLI 用例文件属 `bin/` 分区：入口为 package.json `bin.atb`（scripts/atb.mjs）。调用链：用例 → i_createMockAgent（scripts/tests/lib/mock-agent.mjs，命令串以 `atb` 开头、经宿主 Bash 工具与看板守卫）→ i_qaWorld / i_qaItem（scripts/tests/lib/qa-loop-world.mjs，atb 经 lite 虚拟 node 子进程执行真实入口，Git 走内存 Git）。无 UI 首跳。
- 两个 UI 用例文件属 `ui/` 分区：启动命令与首页由 lite-board 夹具承接（uiTest.startup = scripts/atb.mjs serve，首页 `/` 带 project 参数）。调用链：用例 → i_openBoard / i_item / i_boardData / i_readItems（scripts/tests/lib/lite-board.mjs，真实页面 + 生产前后端）→ 页面导航到 `/` 后进任务页签「AI 测试」分区；SC-10 另经真实 atb CLI（liteChildProcess.spawn node scripts/atb.mjs）执行指定领取与回执。

lint 命令：`npm run lint`（以仓库 eslint.config.mjs 实际规则为准；本轮不修改任何规则、配置或忽略项）。

未覆盖范围（如实说明）：SPEC-05 的其余不可领原因（工作区登记失效、本轮已交失败回执、本次上报已做过 AI 测试、合回待处理）与四类必答原因共用同一报错通道，未逐条单独立用例；SPEC-03 的队列空态、加载中、读取失败文案沿用现状（REQ-20260908-024 既有 UI 用例已守护），本单不新增空态用例。以上在实现后由 AI 测试 loop 按条目头脑风暴补漏。

## 具体用例

### SPEC-01 CLI 指定领取

CLI 指定领取：`atb test next <条目ID>` 只领取并测试该条目——领到的是指定条目而不是队列最旧条目，工作区准备、基线冻结、QA 指引与运行记录沿用自动领取同一机制，队列其他条目不被领取、状态与顺序不变。

#### 正常流程

##### SC-01 指定领取只领到该条目

- 对应规格：SPEC-01。
- 前置：A、B 两条已上报条目（A 上报更早）；无在途 AI 测试运行。
- 输入：`atb test next <B> --by qa-1 --json`。
- 预期：领到 B 而非最旧的 A；回执带运行编号、条目目录、工作区与 QA 指引；运行记录在途且指向 B；A 无认领锁、状态与上报标记不变；运行账本只有 B 的一条记录；工作区真实存在、合回目标分支 dev。
- 独立观测：命令 JSON 回执 + runtime/test/runs/ 的运行记录 + runtime/.locks 锁文件 + 条目状态文件。
- 现状（红灯点）：位置参数被忽略，领到的是最旧的 A。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec01_sc01_指定领取只领到该条目"}
```

### SPEC-02 CLI 指定提示词

CLI 指定提示词：`atb test prompt <条目ID>` 生成指定条目的调度提示词——提示词包含该条目编号、「本轮只领取并测试该条目、该条收尾后结束本轮」的指令和带该条目编号的领取命令，不带条目编号时输出现有通用提示词。

#### 正常流程

##### SC-02 指定提示词带条目编号与指定指令

- 对应规格：SPEC-02。
- 前置：A、B 两条已上报条目。
- 输入：`atb test prompt <B> --json`，随后 `atb test prompt --json`（不带编号）。
- 预期：指定提示词含 B 的编号、`test next <B>` 领取命令与「只领取该条目 / 收尾后结束」说明；不带编号时仍是不绑定条目的通用提示词。
- 独立观测：命令 JSON 输出的 prompt 文本。
- 现状（红灯点）：位置参数被忽略，提示词不含条目编号。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec02_sc02_指定提示词带条目编号与指定指令"}
```

#### 异常流程

（指定不在队列的条目生成提示词时报错，由 SC-03 的 prompt 断言关联覆盖，见 SPEC-05。）

### SPEC-03 看板按条目发起

看板按条目发起：看板任务页「AI 测试」分区（未运行启动区的队列预览与运行中「队列」页签共用同一段队列列表）的可领条目行提供「按条目发起」入口——点击后按该条目做准入校验，通过则开一轮并复制带该条目编号的调度提示词，同一时间仍只有一轮执行，现有整体「开始」按钮与队列行为不变，不新增独立页面。

#### 正常流程

##### SC-09 队列行按条目发起并复制指定提示词

- 对应规格：SPEC-03。
- 前置：A、B 两条待测试条目；看板「AI 测试」分区处于启动区。
- 输入：点击 B 行「按条目发起」按钮。
- 预期：A、B 可领行各有一个「按条目发起」按钮；点击后发出按条目启动请求（200，请求带条目编号），返回提示词含 B 编号、`test next <B>` 领取命令与只领该条说明；本轮状态落盘（startedAt）。
- 独立观测：页面可见控件（getByRole 按钮）+ POST /api/test/create 请求账本 + runtime/test/loop.json。
- 现状（红灯点）：队列行没有按条目按钮（按钮计数为 0）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/test-per-item-entry-req-20261204-004.test.mjs","method":"test_spec03_sc09_队列行按条目发起并复制指定提示词"}
```

### SPEC-04 指定轮处理完即结束

指定轮处理完即结束：指定条目收尾（完成、失败或释放回执）后本轮自动结束——面板回到可再点「开始」的状态，不再卡在「已有进行中的任务」提示，指定会话之外的其他待测试条目保持待测试、顺序不变。

#### 正常流程

##### SC-10 指定条目收尾后本轮自动结束

- 对应规格：SPEC-04。
- 前置：A、B 两条待测试条目；已从看板点 B 行「按条目发起」开指定轮。
- 输入：真实 CLI `atb test next <B> --by qa-1 --json` 指定领取，再 `atb test fail <RUN-ID>` 交失败回执。
- 预期：指定领取领到 B；回执后本轮自动结束（loop.json 落 finishedAt）；再点「开始」启动请求返回 200；A 仍 in-progress 且上报标记不变。
- 独立观测：CLI 输出 + runtime/test/loop.json + POST /api/test/create 请求账本 + 条目状态文件。
- 现状（红灯点）：按条目入口不存在（先在按钮断言处红灯；实现后若指定领取缺失则再在领取断言处红灯）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/test-per-item-round-req-20261204-004.test.mjs","method":"test_spec04_sc10_指定条目收尾后本轮自动结束"}
```

### SPEC-05 指定条目不可领时明确报错

指定条目不可领时明确报错：指定条目当下领不了时（条目不存在、不在待测试队列、挂着待人工确认提交、条目认领锁被其他会话持有、已有在途 AI 测试运行、本轮已被人工终止），命令明确报错——退出码非 0，输出写明该条目编号与具体不可领原因，不创建运行记录、不自动改领其他条目；不带条目编号的自动模式沿用现有换单逻辑（stop busy/aborted/finished 按退出码 0 返回），本单不改变自动模式行为。

#### 异常流程

##### SC-03 不在待测试队列或不存在时明确报错

- 对应规格：SPEC-05（关联 SPEC-02 的报错分支）。
- 前置：A 已上报；C 开发中未上报。
- 输入：`atb test next <C> --by qa-1 --json`；`atb test next REQ-20261204-999 --by qa-1 --json`；`atb test prompt <C> --json`；随后 `atb test next --by qa-2 --json`（自动模式）。
- 预期：三种指定形式都失败退出（非 0），输出含条目编号与「不在待测试」原因；不建运行记录、A 无锁；自动模式照常领到 A。
- 独立观测：退出码与输出文本 + 运行账本 + 锁文件。
- 现状（红灯点）：指定被忽略，命令以退出码 0 领到 A。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc03_不在待测试队列或不存在时明确报错"}
```

##### SC-04 挂起待人工的条目明确报错

- 对应规格：SPEC-05。
- 前置：A 挂着「待人工确认提交」的提交记录；B 正常待测试。
- 输入：`atb test next <A> --by qa-1 --json`；随后 `atb test next --by qa-2 --json`。
- 预期：指定 A 失败（非 0），输出含 A 编号与待人工原因；不建运行记录；自动模式照常领到 B。
- 独立观测：退出码与输出文本 + 运行账本。
- 现状（红灯点）：指定被忽略，命令以退出码 0 领到 B。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc04_挂起待人工的条目明确报错"}
```

##### SC-05 认领锁被持有的条目明确报错

- 对应规格：SPEC-05。
- 前置：A、B 已上报；B 的认领锁被 manual:human 新近持有（未过期）。
- 输入：`atb test next <B> --by qa-1 --json`。
- 预期：失败（非 0），输出含 B 编号与锁被持有原因；不建运行记录；更早的 A 不被改领。
- 独立观测：退出码与输出文本 + 运行账本 + A 的锁文件不存在。
- 现状（红灯点）：指定被忽略，命令以退出码 0 领到 A。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc05_认领锁被持有的条目明确报错"}
```

##### SC-06 在途运行中指定领取明确报错

- 对应规格：SPEC-05。
- 前置：自动领取 A（在途未收尾）。
- 输入：`atb test next <B> --by qa-2 --json`。
- 预期：失败（非 0，不是自动模式 stop busy 的退出码 0），输出含 B 编号与在途原因；运行账本仍只有 A 的一条在途记录。
- 独立观测：退出码与输出文本 + 运行账本。
- 现状（红灯点）：返回 stop busy（退出码 0）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc06_在途运行中指定领取明确报错"}
```

##### SC-07 本轮已终止后指定领取明确报错

- 对应规格：SPEC-05。
- 前置：自动领取 A 后执行 `atb test abort`。
- 输入：`atb test next <B> --by qa-1 --json`。
- 预期：失败（非 0，不是自动模式 stop aborted 的退出码 0），输出含 B 编号与终止原因；不为 B 建运行记录；在途 A 的运行记录与认领锁逐字不变。
- 独立观测：退出码与输出文本 + 运行账本 + 运行/锁文件内容比对。
- 现状（红灯点）：返回 stop aborted（退出码 0）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec05_sc07_本轮已终止后指定领取明确报错"}
```

### SPEC-06 定时测试运行中指定领取同样暂缓

定时测试运行中指定领取同样暂缓：定时测试运行期间指定领取立即返回——退出码非 0，提示写明「定时测试运行中」与该条目编号，不产生条目认领锁、不创建运行记录、不改条目状态。

#### 异常流程

##### SC-08 定时测试运行中指定领取暂缓并写明编号

- 对应规格：SPEC-06。
- 前置：A、B 已上报；定时测试账本有一条运行中的运行。
- 输入：`atb test next <B> --by qa-1 --json`。
- 预期：退出码非 0；提示含「定时测试运行中」与 B 的编号；无 B 认领锁、无运行记录、B 状态不变。
- 独立观测：退出码与输出文本 + 锁文件 + 运行账本 + 条目状态文件。
- 现状（红灯点）：现有 cron 暂缓提示不含条目编号（编号断言红灯；其余断言现状已满足）。

```code-ref-js
{"path":"scripts/tests/bin/test/test-next-specified-req-20261204-004.test.mjs","method":"test_spec06_sc08_定时测试运行中指定领取暂缓并写明编号"}
```
