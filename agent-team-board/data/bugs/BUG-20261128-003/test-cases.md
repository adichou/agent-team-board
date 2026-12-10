# 测试用例 — BUG-20261128-003 新建条目不复用已有单号

本文件先给统计，再按「预期行为」分组列用例。用例都是黑盒：从命令行或看板页面走完整的生产逻辑，只在文件系统、子进程这些环境边界做控制。

## 用例统计

### 数量与分组

当前共 6 条可执行用例，全部是真实行为用例，没有占位用例。两处原先待确认的取舍（预放目录怎么处理、计数器文件损坏是否提示）已由人工在看板答复，对应用例已补齐。

2026-11-29 第二轮分析（开发交回）：6 条用例的编号、数量和分组不变，只修正了 3 条用例写错的断言，详见下方「用例影响」。

| 预期行为 | 用例 | 数量 | 测试文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 新条目不与已有条目同号，已有条目原样保留 | SC-01、SC-02、SC-03 | 3 | 见下表 |
| EXPECT-02 与下一号同名的目录已被预放时跳过它，预放内容原样保留 | SC-04、SC-05 | 2 | 见下表 |
| EXPECT-03 计数器文件内容损坏时按计数为 0 顺延，不额外提示 | SC-06 | 1 | 见下表 |

| 用例 | 分区 | 实际文件 | 方法 |
| --- | --- | --- | --- |
| SC-01 | bin | `scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs` | `testCounterResetSkipsExistingId` |
| SC-02 | bin | 同上 | `testReqCounterResetSkipsExistingId` |
| SC-04 | bin | 同上 | `testPreplacedDirectoryIsSkipped` |
| SC-06 | bin | 同上 | `testCorruptCounterStillSkipsExistingId` |
| SC-03 | ui | `scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs` | `testBoardNewSkipsExistingId` |
| SC-05 | ui | 同上 | `testBoardNewSkipsPreplacedDirectory` |

### 入口与环境装配

- `bin/` 分区：实际运行 `package.json` 的 `bin.atb`（`atb new … --dir <项目>`），经 `lite-child_process` 虚拟子进程执行真实 `scripts/atb.mjs`。helper 链：`i_createMockAgent`（`scripts/tests/lib/mock-agent.mjs`）→ `i_installedAtbEnv`（`installed-atb.mjs`）→ `i_gitFace`（`atb-git-proxy.mjs`）。环境门面：`lite-fs`（内存卷，exclude 仓库根与 litenvi 源码）、`lite-child_process`、`lite-cmd-git`（`t_install`）、`lite-cmd-os`；每例 `t.after` 清理。
- `ui/` 分区：启动命令 `atb serve`（`uiTest.startup`），lite-browser 导航到首页 `http://127.0.0.1:{port}/?project=<项目>`。helper 链：`i_openReqBoard` → `i_openBoard`（`lite-board.mjs`）；选择器来自 `req-selectors.mjs`。
- 单号日期段取当日本地日期，用例在测试侧独立推导，不导入生产内部函数。

### 用例影响（既有用例核查）

核查范围：`scripts/tests/` 下所有涉及条目创建与 `runtime/config.json` 计数器的文件（`ui/requirements/requirements-create.test.mjs`、`requirements-lifecycle.test.mjs`、`requirements-holds.test.mjs`、`ui/project/project.test.mjs`、`ui/commands/commands.test.mjs`、`ui/tasks/dispatch.test.mjs` 等）。

结论：**没有既有用例需要修改**。原因：

- 这些用例在播种计数器时，写入的计数值都不小于它们已播种的同类型条目数量（例如 `requirements-holds` 播了 1 条需求、计数器写 `requirement: 1`；`project.test.mjs` 播的是 20261008 等非当日日期，与当日条目不冲突），所以「跳过已存在目录」不会改变它们期望拿到的单号。
- `requirements-lifecycle` 的「删除后编号不回退」断言的是删除不回退计数器，与顺延规则一致。
- 既有用例没有断言「目录已存在时被覆盖」这种缺陷行为。

顺延规则只看「同号目录是否存在」；上面这些用例没有预放与下一号同名目录的场景，所以无论哪种入口都不受影响。本分析阶段未改动它们。

### 本单既有用例的修订（2026-11-29，开发交回后复核）

开发阶段实现修复后，SC-01、SC-04、SC-03 失败。复核结论：**三处都是用例断言写错，规格和预期行为没有问题**，按下面的说明修正；没有放宽任何验收要求，也没有改业务源码。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 问题 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 计数器重置后新建条目顺延单号且不覆盖已有条目 | `scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs` → `testCounterResetSkipsExistingId` | EXPECT-01 | `atb list --json` 返回的是 `{ count, items }` 对象，用例却对整个返回值直接 `.map`，还没比到标题就抛 `listed.map is not a function` | 改为读 `items` 再比标题集合，并补一条 `count === 3`；验证的仍是「列表里三条都在」 |
| SC-04 命令行新建时跳过预放的同号目录且预放内容不变 | 同上 → `testPreplacedDirectoryIsSkipped` | EXPECT-02 | 同上，对 `{ count, items }` 直接 `.map` | 改为读 `items` 并补 `count === 1`；验证的仍是「列表只有丁一条」 |
| SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖 | `scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs` → `testBoardNewSkipsExistingId` | EXPECT-01（页面入口） | 用例自己从页面主动点了两次「创建」（甲、乙），请求账本累计 2 次 `POST /api/new`，断言却写成 1 | 改为断言 2 次：两次主动新建各一次、刷新重读不额外发；SC-05 只主动新建一次，仍断言 1 次，未改 |

其余 3 条（SC-02、SC-05、SC-06）断言正确，未改动。

### 未覆盖范围

- **兜底拒绝（创建那一刻目录已存在则报错、不写入）**：人工确认「顺延优先」后，预放目录会先被顺延规则跳过，这条分支从命令行和页面都无法稳定触发（需要卡在「分配单号之后、写文件之前」的生产代码内部时序），不登记黑盒用例；由开发阶段保证检查位于 `config.lock` 保护范围内，并用代码评审核对。
- **竞态**（两个创建几乎同时发生）：同上，属于生产代码内部时序，黑盒入口无法稳定触发。
- 值班工单转条目、营销、定时任务三个自动创建入口：与命令行、页面共用 `i_createItem`，本单没有为它们单独写用例；若人工要求可补充。
- EXPECT-03 的页面入口：与命令行共用同一段创建逻辑，只登记了命令行用例 SC-06。

### 实际运行命令与结果

在分析工作区（`/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-003`）执行：

```bash
node --test scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs
node --test scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs
npx eslint scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs --max-warnings 0
```

第一轮（2026-11-28，修复前，预期红灯）：SC-01 至 SC-06 全部红灯，6 条都是断言失败（不是环境报错），失败原因一致：新条目拿到了 `-001` 而不是 `-002`；`tests 6 / pass 0 / fail 6`。

第二轮（2026-11-29，开发交回后，停放工作区里已有开发的修复实现）：

- 修正断言前：SC-01、SC-04 因 `listed.map is not a function` 失败，SC-03 因 POST 次数 1 ≠ 2 失败，其余 3 条通过。
- 修正断言后：**6 条全部通过**，`tests 6 / pass 6 / fail 0`。
- lint：0 错误 0 警告（`--max-warnings 0`）。

说明：绿灯来自停放工作区里开发已经写好的修复实现，不代表本单已验收；主工作区（dev）在合入修复前，这 6 条仍应红灯。

## 具体用例

### EXPECT-01 新条目不与已有条目同号，已有条目原样保留

#### 正常流程

##### SC-01 计数器重置后新建条目顺延单号且不覆盖已有条目

- 对应预期：EXPECT-01 验收 1（复现步骤重跑）、验收 2（计数器正常时第一条仍是 001）。
- 前置数据：空的已初始化看板，当日计数器为 0；内存 Git 仓库在 dev 上有一笔基线提交。
- 入口与操作：
  1. 基线：`atb new bug "甲：第一个条目"`，断言成功且单号为 `BUG-<今天>-001`；
  2. 在甲的 `design.md` 末尾追加保留标记，记下甲目录全部文件的快照；
  3. 删除 `runtime/config.json`（模拟计数器丢失）；
  4. `atb new bug "乙：第二个条目"`、`atb new bug "丙：第三个条目"`。
- 预期：
  - 乙、丙命令退出码 0；乙单号 `BUG-<今天>-002`，丙 `BUG-<今天>-003`；
  - 甲目录全部文件与快照逐字相同，甲的状态文件标题仍是「甲：第一个条目」；
  - 乙、丙各有独立的状态文件（标题正确）和 README；
  - `atb list --json` 返回 `{ count, items }`：`count` 为 3，`items` 的标题集合恰为甲、乙、丙三条。
- 独立观测：直接读取内存卷里 `data/bugs/<单号>/` 下的文件与 `runtime/status/<单号>.json`。
- 实际位置：`scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs` → `testCounterResetSkipsExistingId`

```code-ref-js
{"path":"scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs","method":"testCounterResetSkipsExistingId"}
```

##### SC-02 需求计数器重置后新建需求顺延单号

- 对应预期：EXPECT-01 验收 3（需求类型同样适用；两种类型计数互不影响）。
- 前置数据：空的已初始化看板，当日计数器 `{ requirement: 0, bug: 0 }`。
- 入口与操作：
  1. 基线：`atb new req "需求甲"`，记下其目录文件快照；
  2. 把 `runtime/config.json` 改写为 `{ requirement: 0, bug: 5 }`（需求计数落后，Bug 计数为 5）；
  3. `atb new req "需求乙"`。
- 预期：
  - 命令退出码 0，需求乙单号 `REQ-<今天>-002`；
  - 需求甲目录文件与快照逐字相同；
  - 计数器文件变为 `requirement: 2`、`bug: 5`（Bug 计数不被改动）。
- 实际位置：`scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs` → `testReqCounterResetSkipsExistingId`

```code-ref-js
{"path":"scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs","method":"testReqCounterResetSkipsExistingId"}
```

##### SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖

- 对应预期：EXPECT-01 验收 1 的页面入口版本（原验收标准第 4 条「命令行、看板新建表单两个入口都满足」）。
- 前置数据：`i_openReqBoard` 默认空看板（计数器日期为固定值 20261008，首次创建时按当天重置为 0）。
- 入口与操作：
  1. 页面点「新建」，类型选 Bug，标题「甲：第一个条目」，点「创建」；
  2. 基线：读状态确认甲是 `BUG-<今天>-001`；在甲的 `design.md` 末尾追加保留标记，记下两份文档与状态文件原文；
  3. 删除 `runtime/config.json`；刷新页面；
  4. 再次从页面新建 Bug「乙：第二个条目」。
- 预期：
  - 面板关闭；乙的状态文件标题为「乙：第二个条目」，单号 `BUG-<今天>-002`；列表显示该单号；
  - 甲的 `README.md`、`design.md` 与状态文件逐字不变；
  - 状态文件恰好两条；再次刷新后列表里甲、乙都在；
  - `POST /api/new` 恰好 2 次（甲、乙两次主动新建各一次；两次刷新重读都不额外发创建请求）。
- 独立观测：`lite-fs` 直接读取内存卷文件；`f.requests('POST', '/api/new')` 请求账本。
- 实际位置：`scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs` → `testBoardNewSkipsExistingId`

```code-ref-js
{"path":"scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs","method":"testBoardNewSkipsExistingId"}
```

#### 异常流程

「计数器文件丢失」已包含在 SC-01、SC-03（删除 `config.json` 后仍能顺延、不报错）；「计数器文件内容损坏」见 EXPECT-03 的 SC-06。

### EXPECT-02 与下一号同名的目录已被预放时跳过它，预放内容原样保留

#### 正常流程

##### SC-04 命令行新建时跳过预放的同号目录且预放内容不变

- 对应预期：EXPECT-02 验收 1。
- 前置数据：空的已初始化看板，当日计数器为 0；在 `data/bugs/BUG-<今天>-001/` 下预放一份「手工留下的文件.txt」（没有状态文件）。
- 入口与操作：`atb new bug "丁：跳过预放目录"`。
- 预期：
  - 退出码 0，stderr 没有「✗」；丁的单号是 `BUG-<今天>-002`；
  - 预放目录里仍然只有那一份手工文件（没有多出 README、design 等条目文档），文件内容逐字不变；
  - `runtime/status/` 下没有 `-001` 的状态文件（预放目录不被登记成条目），状态文件恰好只有丁一条，标题正确；
  - `atb list --json` 返回的 `count` 为 1、`items` 恰好只有丁一条（编号与标题）；
  - 计数器文件 `bug` 计数为 2。
- 独立观测：直接读取内存卷里的预放目录、`runtime/status/` 与 `runtime/config.json`。
- 实际位置：`scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs` → `testPreplacedDirectoryIsSkipped`

```code-ref-js
{"path":"scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs","method":"testPreplacedDirectoryIsSkipped"}
```

##### SC-05 看板新建时跳过预放的同号目录且预放内容不变

- 对应预期：EXPECT-02 验收 2。
- 前置数据：`i_openReqBoard` 默认空看板；在 `data/bugs/BUG-<今天>-001/` 下预放一份「手工留下的文件.txt」，基线断言状态文件为空。
- 入口与操作：页面点「新建」，类型选 Bug，标题「丁：跳过预放目录」，点「创建」；随后刷新页面。
- 预期：
  - 面板关闭；丁的状态文件标题正确，单号 `BUG-<今天>-002`；列表显示该单号；
  - 预放目录里仍然只有那一份手工文件，内容逐字不变；
  - 状态文件恰好一条（丁）；刷新后列表仍显示丁；
  - `POST /api/new` 恰好 1 次（刷新不重复创建）。
- 独立观测：`lite-fs` 直接读取内存卷文件；`f.requests('POST', '/api/new')` 请求账本。
- 实际位置：`scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs` → `testBoardNewSkipsPreplacedDirectory`

```code-ref-js
{"path":"scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs","method":"testBoardNewSkipsPreplacedDirectory"}
```

#### 异常流程

无：人工确认「顺延优先」后，预放目录场景一律是新建成功，没有需要单独验证的失败分支。兜底拒绝与竞态见统计部分的「未覆盖范围」。

### EXPECT-03 计数器文件内容损坏时按计数为 0 顺延，不额外提示

#### 正常流程

##### SC-06 计数器文件内容损坏时新建条目按计数为 0 顺延且不报错

- 对应预期：EXPECT-03。
- 前置数据：空的已初始化看板；已用命令建出「甲：第一个条目」（`-001`），并在甲的 `design.md` 末尾追加保留标记、记下目录快照。
- 入口与操作：
  1. 把 `runtime/config.json` 改写成 `{ 这不是合法的 JSON`；
  2. `atb new bug "戊：计数器损坏后的新条目"`。
- 预期：
  - 退出码 0，stderr 没有「✗」；戊的单号是 `BUG-<今天>-002`；
  - 甲目录全部文件与快照逐字相同；
  - `config.json` 被重写为合法 JSON，`bug` 计数为 2。
- 独立观测：直接读取内存卷里的条目目录与 `runtime/config.json`。
- 实际位置：`scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs` → `testCorruptCounterStillSkipsExistingId`

```code-ref-js
{"path":"scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs","method":"testCorruptCounterStillSkipsExistingId"}
```

#### 异常流程

无：人工确认损坏文件不需要额外提示，本项只有上面的正常流程。
