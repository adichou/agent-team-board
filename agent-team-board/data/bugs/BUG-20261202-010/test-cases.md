# 测试用例 — BUG-20261202-010 定时任务变异测试跑绿：SC-BATCH-47 终止后补交 reported 回执（变异框架误报）

## 用例统计

- 总用例数：3，全部在 scripts/tests/ui/tasks/cron-migration-bug-20261202-010.test.mjs。经内存看板夹具（i_openBoard：内存卷 + 虚拟时钟 + 内存 Git + 虚拟 npm/node TAP 命令）从「HTTP 创建定时任务 → cron 触发 → 全量 npm → 变异阶段 → 运行账本（runtime/cron/runs.json）与 data/bugs 目录」全程黑盒驱动，不经进程内调用生产内部接口。
- 按预期行为分组：
  - EXPECT-01 装配迁移（用例集不变）跑绿不判问题：SC-B47-01（红灯，登记）。
  - EXPECT-02 新增用例跑绿仍按问题处理：护栏 1 例（当前实现即满足，护栏不登记引用、不要求红灯；防止修正把「新增用例跑绿」也放过）。
  - EXPECT-03 引入来源按合入提交主题定位：SC-B47-02（红灯，登记；同时锁定 EXPECT-02 的「新文件跑绿仍提单」口径）。
  - EXPECT-04 为甄别结论与边界声明，不单设用例（由 SC-B47-01/02 与护栏共同覆盖其可执行部分；存量误报 Bug 人工甄别为人工动作，不可自动化）。
- 当前红绿结果（2026-12-02，工作区 atb/BUG-20261202-010）：
  - `node --test scripts/tests/ui/tasks/cron-migration-bug-20261202-010.test.mjs`：SC-B47-01、SC-B47-02 真实断言红灯（现实现分别判 stable-green、itemId=null），护栏通过；连跑 3 轮结果稳定。
  - lint：`npx eslint scripts/tests/ui/tasks/cron-migration-bug-20261202-010.test.mjs` 0 错误 0 警告。
- 用例影响：见下节「用例影响（既有用例核查）」——无修改、无删除。
- 未覆盖范围：EXPECT-01 的「看板界面区分迁移跑绿与稳定跑绿」展示细节（随开发实现后人工/后续核验）；「迁移改写同时改弱断言但标题不变」按迁移契约不设防（见 design.md 风险与边界）。

## 用例影响（既有用例核查）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-MUT-03 稳定跑绿需要三次并复用 Bug | scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs · testStableGreen | 对应 EXPECT-02：其夹具文件是窗口内新文件，不在 EXPECT-01 豁免范围，口径不变 | 输入与预期均不变 | 保留：修正后应继续通过，是「修正不得放过真问题」的既有约束 | `node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` |
| SC-BATCH-47~51（被误判的回归用例本身） | scripts/tests/bin/batch/batch-receipt.test.mjs · test_SC_BATCH_47… 等具名回调 | 行为不变：用例有效（见 README 问题现象核实结论 3），本单禁止修改 | 无变化 | 保留：用例不是缺陷，改它属掩盖信号 | `node --test scripts/tests/bin/batch/batch-receipt.test.mjs` |

核查方式说明：逐条读了 SC-MUT-01~06 的夹具（窗口合入均为新文件或含新用例场景）与 batch-receipt.test.mjs 全部用例断言，确认没有用例以「迁移跑绿应提 Bug」为预期——修正不与任何既有断言冲突。

## 具体用例

### EXPECT-01 装配迁移（用例集不变）跑绿不判问题、不提单、不拖垮运行

#### 正常流程（复验跑绿的分类判定）

##### SC-B47-01 装配迁移三轮跑绿：不提 Bug、运行不判失败

- 对应预期行为：EXPECT-01。
- 前置数据：内存 Git 仓库基线提交已含 scripts/tests/sort-display.test.mjs（用例「SC-ORDER 排序遵循更新时间」）；窗口内快进合入纯装配改写（用例标题集合不变，仅注释变化，提交主题带 REQ-20261101-003）。
- 真实入口操作：HTTP 创建定时任务（Asia/Shanghai，每分钟）→ 虚拟时钟推进触发运行 → 全量 npm（虚拟，绿）→ 变异阶段对检出文件跑虚拟 node --test 三轮全绿 → 读 runtime/cron/runs.json 与 data/bugs 目录核对终态。
- 明确预期：该文件核验记录存在且至少实际复验一次；结果状态不是 stable-green；不新建任何 BUG 目录；本轮最终 status='ok'。
- 独立观测：运行账本 JSON 直读 + Bug 目录清单，不依赖返回值自证。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-migration-bug-20261202-010.test.mjs","method":"testMigratedRegressionGreenNotFlagged"}
```

- 当前红灯原因：现实现把该场景判 stable-green（f_mutationOk 判不通过 → 运行 failed 并自动提 Bug）；预期（不得 stable-green / 运行 ok / 无 Bug）断言失败。修复实现后转绿。

### EXPECT-02 新增用例跑绿仍按问题处理

#### 正常流程（护栏，不登记红灯）

##### 护栏 窗口内为既有文件新增用例跑绿仍判稳定跑绿提单

- 对应预期行为：EXPECT-02。
- 前置数据：基线含用例 A 的文件；窗口内为同一文件新增用例 B（提交主题带单号）；复验 TAP 两用例全绿。
- 真实入口操作：同 SC-B47-01 的定时任务链路。
- 明确预期：本轮 failed；该文件结果 status='stable-green'；恰新建 1 个 Bug 目录。
- 实际文件/方法：scripts/tests/ui/tasks/cron-migration-bug-20261202-010.test.mjs · testNewCaseInExistingFileStillFlagged（护栏用例不登记 code-ref-js 引用、不要求红灯，当前实现即通过；修复后必须保持通过）。

### EXPECT-03 稳定跑绿提单的引入来源按合入提交主题定位

#### 正常流程（提单归属）

##### SC-B47-02 提单引入来源写合入提交主题里的条目编号

- 对应预期行为：EXPECT-03（同时锁定 EXPECT-02：窗口新增整个文件跑绿仍提单、运行失败）。
- 前置数据：基线不含该文件；窗口内快进新增 scripts/tests/sort-display.test.mjs（文件名刻意不含单号），合入提交主题「test: 排序行为 REQ-20261101-003」；条目 REQ-20261101-003（done）已播种。
- 真实入口操作：同 SC-B47-01 的定时任务链路；随后读 mutation.results 与新建 Bug 的 README.md。
- 明确预期：results[].status='stable-green' 且本轮 failed；results[].itemId='REQ-20261101-003'；恰新建 1 个 Bug；其 README 含「引入来源：REQ-20261101-003」且不含「未定位」。
- 独立观测：Bug README 文件内容直读（用户可见事实）与账本 itemId 交叉核对，不用同一字段自证。
- 实际文件/方法：

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-migration-bug-20261202-010.test.mjs","method":"testMutationBugSourceFromCommitSubject"}
```

- 当前红灯原因：现实现 itemId=null（文件名无单号、TAP 用例标题与方法名索引键永不相等），README 写「引入来源：未定位（变异测试发现，排查过程见当次运行记录）」。修复实现后转绿。
