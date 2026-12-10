# 测试用例 — BUG-20261202-014

## 用例统计

新增 2 条，全部为红灯用例（登记时当前实现存在缺陷，断言按修复后的预期行为编写，红灯是缺陷的有效证据；修复后两条都应转绿）。无既有用例需要修订：已核对 REQ-20261127-001 的 SC-MUT-01–06（窗口选择、无合入跳过、稳定跑绿复用、工作区失败、红绿混合、加载失败），它们与「纯搬迁不入候选」「提单归属」两组预期行为不重叠，本轮不修改。

| 编号 | 名称 | 对应预期行为 | 实际文件/方法 | 输入与操作 | 预期（修复后） | 当前结果 |
| --- | --- | --- | --- | --- | --- | --- |
| SC-MUT-R1 | 纯搬迁的存量用例不判稳定跑绿也不提单 | EXPECT-01 | scripts/tests/ui/tasks/cron-mutation-relocation-bug-20261202-014.test.mjs · test_relocated_unchanged_case_not_flagged | 昨日 0 点前提交原位置用例，窗口内纯搬迁（用例名与断言不变）到 config/ 子目录，全量与基线复验 TAP 全绿，次日触发定时任务 | 搬迁后文件无 stable-green 条目、无自动 Bug、本轮状态 ok、基线为昨日 0 点前含原位置用例的提交 | 红灯：搬迁后文件被判 stable-green（当前实现按文件路径选候选） |
| SC-MUT-R2 | 稳定跑绿提单归属到带来用例的条目 | EXPECT-02 | scripts/tests/ui/tasks/cron-mutation-relocation-bug-20261202-014.test.mjs · test_stable_green_bug_attributed_to_source_item | 窗口内 ff 合入「test: 守卫入口配置断言 REQ-20261101-003」（文件名与方法名不含编号），全量通过、复验三轮全绿 | 提一条 Bug，README 含「引入来源：REQ-20261101-003」且不含「未定位」 | 红灯：README 引入来源为「未定位」（当前实现只用文件名编号与方法名索引归属） |

**用例影响与修订依据**：本条为变异测试误报 Bug，预期行为描述的是变异阶段应有的候选与归属口径（见 README EXPECT-01/EXPECT-02），两条用例均为本单新行为登记，不修改任何既有用例、不放宽断言。

**装配说明**：用例经看板页面创建定时任务并等待运行落账，Git 用 litenvi-node 内存仓库装配昨日基线与窗口合入，`npm`/`node` 命令打桩回放 TAP（不 Mock 任何自研业务函数；cron-tasks.mjs 全逻辑真实执行）。内存 reflog 对同一 mocked 秒的条目按「最新在前」稳定排序，升序排序后基线会错位，因此装配里各提交时刻严格错开（先推进 1 秒再提交基线用例，再推进 90 秒进窗口提交）。

**执行命令**：`node --test scripts/tests/ui/tasks/cron-mutation-relocation-bug-20261202-014.test.mjs`（登记时 2 条均 ERR_ASSERTION 红灯）；lint：`npx eslint scripts/tests/ui/tasks/cron-mutation-relocation-bug-20261202-014.test.mjs`（0 错误 0 警告）。

## 具体用例

### EXPECT-01 纯搬迁的存量用例不属于变异候选，不产生跑绿误报

#### 正常流程

##### SC-MUT-R1 纯搬迁的存量用例不判稳定跑绿也不提单

- **前置数据**：基线（昨日 0 点前）已提交原位置存量用例 `scripts/tests/hooks-guard-legacy.test.mjs`；昨日窗口内一次提交把它搬到 `scripts/tests/config/hooks-guard-legacy.test.mjs`，用例名与断言不变（复刻被点名用例从 bin/agent/ 搬到 config/ 的真实情形）；`hooks/hooks.json` 类核验对象在窗口内无变更。
- **真实入口操作**：看板页面创建定时任务（时区 Asia/Shanghai）触发一次运行：全量 TAP 全绿 → 变异阶段读 dev 引用历史取基线 → 检出窗口变更 → 在基线工作区复验（`node --test` 桩回放全绿 TAP）。
- **预期**：变异基线等于昨日 0 点前包含原位置用例的提交；搬迁后的文件没有 stable-green 核验条目；不自动创建 Bug；本轮运行状态为 ok（仅有存量搬迁时变异阶段无可核验用例，按跳过处理且不判失败）。
- **独立观测**：运行账本 runs.json 的 `mutation.baseline`、`mutation.results[].status`、`status` 字段与 data/bugs 目录清单交叉核对；不依赖命令桩的返回值自证。
- **不应发生的变化**：不得因搬迁用例产生任何 BUG- 目录；不得把本轮标为 failed。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-relocation-bug-20261202-014.test.mjs","method":"test_relocated_unchanged_case_not_flagged"}
```

#### 异常流程

覆盖说明：搬迁路径不存在写入、并发或网络分支；「候选为空时跳过并如实记录原因」由 REQ-20261127-001 既有 SC-MUT-02（无合入只跳过变异）与既有跳过原因记录承接，本条不重复登记。搬迁时断言有修改的用例仍属候选，由 EXPECT-02 的新增用例场景代表「确属候选」一侧。

### EXPECT-02 稳定跑绿提单的引入来源按用例归属，可定位时不写「未定位」

#### 正常流程

##### SC-MUT-R2 稳定跑绿提单归属到带来用例的条目

- **前置数据**：看板存在条目 REQ-20261101-003（done）；昨日窗口内 ff 合入提交 `test: 守卫入口配置断言 REQ-20261101-003`，带来新增用例文件 `scripts/tests/guard-entry-config.test.mjs`——文件名与方法名都不含任何条目编号，来源信息只在窗口提交信息里。
- **真实入口操作**：同一入口触发定时任务运行，全量通过，变异阶段对新增文件在基线上复验三轮全绿。
- **预期**：本轮按规格记 failed 并提一条 Bug；Bug README 的引入来源行写 `引入来源：REQ-20261101-003`（带来这条用例的条目），整份 README 不出现「未定位」。
- **独立观测**：读取 data/bugs/<BUG-ID>/README.md 原文断言引入来源行；先断言 Bug 恰好一条再核对内容。
- **不应发生的变化**：归属可定位时不得写「未定位」；不得少提或多提 Bug。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-relocation-bug-20261202-014.test.mjs","method":"test_stable_green_bug_attributed_to_source_item"}
```

#### 异常流程

覆盖说明：「确实无法定位时才写未定位并附排查过程」沿用 REQ-20261127-001 既有口径与既有未核验/提单链路承接；本条异常分支（提交信息与登记索引都定位不到）与正常分支共用同一提单代码路径，红灯用例不重复登记，避免以输入组合凑数。
