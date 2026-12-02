# 用例 — BUG-20261202-025 定时任务变异测试跑绿：SC-01 无引用块拒绝并给写法示例

## 用例统计

- **总数**：本轮新登记 1 条红灯用例（SC-MB-01，当前真实断言红灯），覆盖 EXPECT-01 与 EXPECT-02；EXPECT-03 由既有回归用例保障，不另登记引用。
- **各预期行为分布**：EXPECT-01 → SC-MB-01（1 条）；EXPECT-02 → SC-MB-01 的反向断言（同一场景计一次）；EXPECT-03 → 既有用例回归（无新登记）。
- **文件与方法**：scripts/tests/ui/tasks/cron-mutation-case-bug-20261202-025.test.mjs · testMutationBugNamesChangedCase（新增文件，经真实看板服务 + 内存 Git + npm/node 命令替身驱动完整生产链路，含全量、变异复跑、自动提单）。
- **本轮执行命令**：`node --test scripts/tests/ui/tasks/cron-mutation-case-bug-20261202-025.test.mjs`（实测：1 fail，断言 `提单用例名应是窗口内新增断言的用例` 失败，ERR_ASSERTION——当前实现提单写的是文件首例 SC-A-01、来源「未定位」）；lint：`npx eslint scripts/tests/ui/tasks/cron-mutation-case-bug-20261202-025.test.mjs`（实测 0 错误 0 警告）。
- **用例影响**：全部为新增，无修改、无删除。本单不改动任何既有行为规格（三轮复跑、复用追加、未核验不提单、全量阶段文件名归属均维持原口径），故不修订既有用例。
- **既有回归覆盖（不登记引用）**：EXPECT-03 的既有口径由 scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs（SC-MUT-01 窗口归属、SC-MUT-03 三轮与复用、SC-MUT-04 工作区失败未核验、SC-MUT-05 红绿混合、SC-MUT-06 加载失败）回归保障；本单红灯用例的前置事实断言（稳定跑绿提一条 Bug、本轮 failed）也顺带守了「跑绿仍使运行失败」这一口径。
- **未覆盖范围**：`mutation.results` 明细的字段形状（如 cases 列表是否只留窗口内用例）留作开发实现自由度，未强断言；「断言有变更」的用例识别精度（注释级改动是否算变更）由开发按 diff 方案实现后在开发轮自证，分析阶段不设阈值。

## 具体用例

### EXPECT-01 提单用例名与引入来源按用例级如实记录

#### 正常流程

##### SC-MB-01 跑绿提单点名窗口内变更用例，而非文件首个用例

- **对应预期行为**：EXPECT-01（主）；关联 EXPECT-02（反向断言并入本例）。
- **前置数据**：内存 Git 仓库 dev 分支——基线提交只含旧用例 `SC-A-01 既有用例基线回归通过`（方法 testOldCaseKept，归属条目 REQ-20261001-003，其 test-cases.md 已登记 code-ref-js）；昨日窗口内快进合入一个只追加新用例 `SC-B-01 窗口内新增断言用例`（方法 testAddedCaseB，归属条目 REQ-20261001-004）的提交，旧用例逐字未变；夹具文件名不含单号（避免命中文件名单号的既有捷径）。
- **真实入口操作**：真实 CLI/页面创建定时任务（时区 Asia/Shanghai）→ 时钟推进触发运行 → 全量 npm test 通过（替身）→ 变异阶段在基线 worktree 对该文件复验，node --test 替身返回含两条用例的三轮全绿 TAP。
- **明确预期**：运行按既有口径记 failed 并自动登记一条 Bug；该 Bug 的 README 证据中「用例名」是窗口内新增断言的用例 SC-B-01，「引入来源」是带来它的条目 REQ-20261001-004。
- **独立观测**：直接读取 `runtime/cron/runs.json` 的运行终态与 mutation.results，以及 `data/bugs/<ID>/README.md` 原文（不读实现源码、不用返回值互证）。
- **不应发生的变化**：「用例名」行不得出现未变更的旧用例 SC-A-01（EXPECT-02）。
- **实际文件/方法**：scripts/tests/ui/tasks/cron-mutation-case-bug-20261202-025.test.mjs · testMutationBugNamesChangedCase
- **当前结果**：红灯（实现取 cases[0] 冒名、来源写「未定位」，两条正向断言失败）——即修复输入。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-case-bug-20261202-025.test.mjs","method":"testMutationBugNamesChangedCase"}
```

#### 异常流程

未在本单新增异常流程用例：跑绿判定的异常分支（红绿混合、加载失败、工作区失败、超时）属 REQ-20261127-001 已确认口径且已有 SC-MUT-04/05/06 等既有用例覆盖（见统计节，不登记引用）；本单的新行为集中在提单证据的用例级归因，由 SC-MB-01 一例覆盖正常与反向两面。

### EXPECT-02 窗口内未变更的既有用例不得记为跑绿问题

由 SC-MB-01 的反向断言承载（同一场景、独立断言：`assert.doesNotMatch(readme, /用例名：[^\n]*SC-A-01/)`），计数归 EXPECT-01 组，不重复编号。事实依据：SC-01 的变异对照实验（见 README 复现步骤第 5 步）证明既有用例本身有效，基线通过属预期回归。

### EXPECT-03 既有判定与提单口径不回归

无新登记用例。验证方式：开发修复后运行既有回归文件 `node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`（SC-MUT-01 ~ SC-MUT-06）与 `npm test` 全量，须全部保持通过；本单未改动这些规格，故不修改、不登记这些既有用例。
