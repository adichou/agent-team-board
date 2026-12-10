# BUG-20261202-011 用例文档

## 用例统计

- **总用例数：2**（均为本轮新增的 Blackbox 红灯用例，当前实现下断言失败=红灯，作为开发输入；修复后应转绿）。
- 按预期行为分组：
  - EXPECT-01 核验对象按用例级圈定：1 例（SC-01，testDeletionOnlyNoStableGreen）。
  - EXPECT-02 提单按用例级记录：1 例（SC-02，testBugNamesVerifiedCase）。
  - EXPECT-03 结果呈现按核验对象计数：由 SC-01、SC-02 的账本断言间接覆盖（摘要不出现误报跑绿、提单用例名正确），不单独设例；界面明细展示属 REQ-20261127-001 已有界面口径，不在本单重复圈范围。
- 测试文件与方法：
  - scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs · `testDeletionOnlyNoStableGreen`（SC-01）
  - scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs · `testBugNamesVerifiedCase`（SC-02）
- 执行命令（限定范围，在工作区根目录）：
  `node --test scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs`
- 本轮执行结果：2 例均红灯（有效断言失败，非加载/装配问题）——
  - SC-01 红灯断言：「无新增或断言变更用例的文件不得记为稳定跑绿」，实际 `stable-green=true`；
  - SC-02 红灯断言：「Bug 用例名应记录核验出跑绿的昨日新增用例」，实际提单写「- 用例名：SC-ORDER-OLD 排序遵循更新时间」（文件内排第一的存量用例，即 `cases[0]` 顶替）。
- lint：`npx eslint scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs` 通过（0 错误 0 警告）。
- 依赖与装配：复用项目已有 litenvi-node（lite-timer 虚拟时钟、lite-cmd-mgr 命令打桩、lite-cmd-git 内存 Git），无新增依赖，不创建 licenses.md。入口分区 ui：经看板 HTTP 接口 `POST /api/cron-tasks` 创建定时任务触发完整 cron 链路（首跳页面为看板页 `/?project=<root>` 的定时任务面板，接口为 /api/cron-tasks）；helper 链：`i_openBoard`（scripts/tests/lib/lite-board.mjs）→ `i_seedGitRepository`/`i_gitFace`（scripts/tests/lib/atb-git-proxy.mjs，内存 Git 经 litenvi 命令管理器执行，reflog 时刻随 lite-timer 虚拟时钟）→ `mgr.t_defineUserCommand('npm')` 打桩全量阶段 → `node.t_onRun` 打桩变异阶段 `node --test` TAP 回包 → 观测 runtime/cron/runs.json 账本与 data/bugs 目录。控制的环境边界仅为 npm/node 命令与虚拟时钟；变异阶段的候选检出、TAP 解析、判绿、提单逻辑全部走 cron-tasks.mjs 生产代码。
- 用例影响：本轮**新增 2 例**，不修改、不删除既有用例。核查范围与理由：REQ-20261127-001 既有 6 例（scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs，SC-MUT-01~06）覆盖文件级主路径（基线选取、无合入跳过、三次绿提单与复用、工作区失败未核验、红绿混合不稳定、加载失败未核验）；本单预期行为（用例级圈定核验对象、提单用例名）是对「稳定跑绿」判定的细化，不改变上述既有场景的输入与预期（昨日新增用例所在文件在修复后仍是核验对象，SC-MUT-03/05 语义兼容），故不动既有用例；开发修复后应全量复核这 6 例。
- 护栏说明：窗口内新增用例在基线上断言失败应判「没问题」、三轮复跑与同用例复用 Bug 等行为由既有 SC-MUT-03/05 覆盖，属护栏验证，不在本单重复登记。

## 具体用例

### EXPECT-01 核验对象按用例级圈定：无新增或断言变更用例时不判跑绿

#### 正常流程（回归误报场景）

##### SC-01 只删存量用例的文件不得判稳定跑绿提单

- 对应预期行为：EXPECT-01（兼看 EXPECT-03 摘要口径）。
- 前置数据（内存 Git 仓库，虚拟时钟 2026-11-24T15:59Z 起步，窗口为上海时区昨日）：基线提交 `scripts/tests/sort-req-20261101-003.test.mjs` 含两条存量用例文本（SC-ORDER-OLD、SC-ORDER-KEEP）；advance 2 分钟进入昨日窗口后提交该文件**只删 SC-ORDER-KEEP 一行**的版本（窗口内唯一测试变更，等价实况中 2b524e25 只删 SC-11 + ad53f724 只改模板行的「无核验对象」情形）；再 advance 24 小时到次日零点后触发任务。
- 真实入口操作：`POST /api/cron-tasks` 创建任务（Asia/Shanghai）→ cron 轮询触发完整运行链路 → 全量 `npm test` 打桩通过 → 变异阶段对检出基线的该文件跑 `node --test` 三轮（打桩回 TAP：1 条 SC-ORDER-OLD 通过）。
- 明确预期：该文件不得记为 `stable-green`；不得自动创建 Bug 目录（data/bugs 下无新增 BUG-）；运行结果中不出现把该文件计入「断言成功（有问题）」的记录。
- 独立观测：读 runtime/cron/runs.json 账本中本运行 `mutation.results`（独立于提单动作），再列 data/bugs 目录核对无新增 Bug。
- 不应发生的变化：把「窗口内只删用例/只改模板」当成「文件内全部用例稳定跑绿」并把存量用例记为跑绿证据。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs","method":"testDeletionOnlyNoStableGreen"}
```

- 当前结果：**红灯**（当前实现 stable-green=true，误报复现）。

### EXPECT-02 提单按用例级记录：用例名是核验出跑绿的用例，来源是带来它的条目

#### 正常流程

##### SC-02 稳定跑绿提单用例名应为核验出跑绿的用例

- 对应预期行为：EXPECT-02（兼看 EXPECT-03 明细口径）。
- 前置数据（同上装配）：基线提交含一条存量用例（SC-ORDER-OLD，另有 SC-ORDER-KEEP）；窗口内提交**新增** SC-ORDER-NEW 用例行（等价「昨日新增用例」）；再 advance 24 小时触发。
- 真实入口操作：同 SC-01 的完整 cron 链路；变异阶段 `node --test` 打桩回 TAP：`ok 1 - SC-ORDER-OLD 排序遵循更新时间`、`ok 2 - SC-ORDER-NEW 新增排序行为按更新时间排序`（存量用例名在前，构造 `cases[0]` 顶替的条件）。
- 明确预期：该文件进入变异核验（`mutation.results` 含该文件）；核验对象（昨日新增用例）三轮全绿构成稳定跑绿，自动提**一个** Bug；Bug README 的「用例名」行记录 `SC-ORDER-NEW 新增排序行为按更新时间排序`，不得用文件内排第一的存量用例 SC-ORDER-OLD 顶替；归因仍按文件名单号落到对应条目（既有归因路不受影响）。
- 独立观测：列 data/bugs 目录核对提单数量，读新建 Bug README 原文核对「- 用例名：」行；账本 `mutation.results[].cases` 佐证跑绿用例集合。
- 不应发生的变化：提单用例名写 `cases[0]`（SC-ORDER-OLD）——当前实现的实际行为。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-case-level-bug-20261202-011.test.mjs","method":"testBugNamesVerifiedCase"}
```

- 当前结果：**红灯**（当前实现提单写「- 用例名：SC-ORDER-OLD 排序遵循更新时间」，`cases[0]` 顶替复现）。
