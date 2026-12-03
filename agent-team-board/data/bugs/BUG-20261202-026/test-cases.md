# 测试用例 — BUG-20261202-026

## 用例统计

共 2 条，均为真实行为用例（无占位、无未覆盖的异常分支需要补造），按预期行为分组：EXPECT-01（无用例辅助模块不判稳定跑绿不提单）1 条，EXPECT-02（不影响运行成败与后续调度）1 条（关联 EXPECT-01）。两条用例都在同一场景驱动完整定时任务运行：内存 Git 里昨日窗口合入一个不含任何 `test()` 注册的共享辅助模块（与被点名的 `scripts/tests/lib/publish-remote.mjs` 同形态、同路径），全量阶段 `npm test` 打桩回通过，复验阶段的 `node --test` 按真实行为（Node v22.12.0 实测：零用例文件回文件级 `ok 1 - <文件路径>`）回包，从 HTTP 接口创建定时任务并等真实 cron 循环落账。

- 测试文件：`scripts/tests/ui/tasks/cron-mutation-helper-file-bug-20261202-026.test.mjs`，回调 `testHelperFileNotGreen`、`testHelperRunStillOk`。
- **2026-12-03 实测结果：2 例全绿（`# pass 2`），lint 0 错误 0 警告。** 全绿的原因是本单缺陷已在 dev 上由同源单 BUG-20261201-020（提交 2d0c4886）修复，本单两条用例现在是回归守护，不是待实现的红灯。
- 执行命令（在条目工作区根目录）：`node --test scripts/tests/ui/tasks/cron-mutation-helper-file-bug-20261202-026.test.mjs`；lint：`npx eslint scripts/tests/ui/tasks/cron-mutation-helper-file-bug-20261202-026.test.mjs --max-warnings 0`。

用例影响（2026-12-03 开发交回分析后的修订）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-MUTH-01 无用例辅助模块不判稳定跑绿不提单 | scripts/tests/ui/tasks/cron-mutation-helper-file-bug-20261202-026.test.mjs · testHelperFileNotGreen | EXPECT-01 | 行为预期不变：无 stable-green、不提 Bug；补一条可观察事实——该文件记 `non-case`（现行 dev 的如实留痕形态） | 修改：公共等待 `f_run` 改为等终态；补 non-case 断言（加强，不删弱） | node --test scripts/tests/ui/tasks/cron-mutation-helper-file-bug-20261202-026.test.mjs |
| SC-MUTH-02 辅助模块合入不影响运行成败与后续调度 | scripts/tests/ui/tasks/cron-mutation-helper-file-bug-20261202-026.test.mjs · testHelperRunStillOk | EXPECT-02（关联 EXPECT-01） | 行为预期不变：两轮均 ok、stable-green 计数 0、无 Bug。原用例的等待装配有缺陷：只轮询账本条数，读到 `running` 中间态就断言状态 | 修改：等待条件改为「条数够且没有 running 记录」，断言未改 | 同上 |

开发交回原因核实：属实。修订前实测 SC-MUTH-01 通过、SC-MUTH-02 失败于 `'running' !== 'ok'`；变异阶段在终态落账时才写入 `mutation` 与最终 `status`，只等条数会抢在落账前读数。修订写法与同目录 `cron-mutation-req-20261127-001.test.mjs` 的 `f_run` 一致。

既有用例核查：本单不改变任何行为规格（现行实现已满足预期），同入口的 `cron-mutation-req-20261127-001.test.mjs`（SC-MUT-01~06、SC-FP-01/02、SC-TP-01、SC-SH-01）与 `cron-mutation-bug-20261201-020.test.mjs`（SC-MUT-B01/B02）均不受影响，保留原样。护栏与夹具（含 `scripts/tests/lib/publish-remote.mjs` 本身）按规范不登记用例。

Node 测试入口归类：ui 入口，经 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）拉起内存看板与 cron 循环；helper 链 `i_openBoard → i_boardData / i_item`；用例不首跳页面，经 HTTP 接口 `/api/cron-tasks` 创建任务后由 cron 触发。

## 具体用例

### EXPECT-01 无用例的辅助模块不得判稳定跑绿、不得自动提单

复验对象是用例；`scripts/tests/` 下不含任何用例注册的文件不是核验对象，`node --test` 的文件级 ok 行不算「用例断言成功」，文件路径不得冒充用例名提单。

#### 正常流程

##### SC-MUTH-01 昨日合入无用例辅助模块后，变异无跑绿记录也无新 Bug

操作前基线：data/bugs/ 无 BUG- 目录。真实入口：HTTP 建定时任务 → cron 到期触发完整运行（全量打桩通过 → 变异阶段检出该文件复验）→ 等账本里没有 running 记录再读。应有结果与独立观测（readTextFile 读 runs.json、listDir 读 data/bugs/）：变异结果里该文件无 `stable-green` 记录，状态为 `non-case`；data/bugs/ 目录仍为空。2026-12-03 实测：通过（现行 dev 已由 BUG-20261201-020 实现）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-helper-file-bug-20261202-026.test.mjs","method":"testHelperFileNotGreen"}
```

### EXPECT-02 无用例辅助模块的合入不得把定时运行判为失败、不影响后续调度

辅助模块合入是正常开发行为；无可核验用例时变异阶段按跳过或空结果如实记录，运行通过，下一调度周期照常。

#### 正常流程

##### SC-MUTH-02 仅合入无用例辅助模块时两轮运行均为通过

操作前基线：同 SC-MUTH-01。真实入口：同一任务连续两个调度周期各触发一轮，每轮都等账本里没有 running 记录。应有结果与独立观测（runs.json 独立读取）：两轮 run.status 均为 `ok`，变异结果中无任何 `stable-green` 记录，data/bugs/ 始终为空。2026-12-03 实测：通过。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-helper-file-bug-20261202-026.test.mjs","method":"testHelperRunStillOk"}
```
