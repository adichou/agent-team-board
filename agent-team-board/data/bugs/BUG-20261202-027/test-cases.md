# BUG-20261202-027 用例 — 无用例夹具文件不得被变异测试判稳定跑绿提单

## 用例统计

- **总数：2 条**，全部为本轮（run-20261202-204017-aee9）新登记的可执行黑盒用例；领取时条目无用例文档，无既有用例需修订。
- **当前结果：2/2 通过，无红灯**（2026-12-03 在条目停放工作区实跑）。原因不是用例被改弱，而是本单缺陷已由 dev 上合入的 BUG-20261201-020 修复覆盖：零真实用例文件在账本记 `non-case`、不判跑绿、不提 Bug、运行不因此失败。本单因此按「无红灯声明」收口，不自动转入计划，待人工核对。首轮分析时（2026-12-02，修复前）两例均在「夹具文件不得记 stable-green」断言处红灯，可作缺陷曾经存在的证据。
- **按预期行为分组**：EXPECT-01 → SC-FG-01（1 条）；EXPECT-02 → SC-FG-02（1 条）。每例只计一次，无跨组重复。
- **测试文件与入口分区**：`scripts/tests/ui/tasks/cron-mutation-fixture-bug-20261202-027.test.mjs`，分区 **ui**——经 helper `i_openBoard`（scripts/tests/lib/lite-board.mjs）执行 `uiTest.startup = 'atb serve'` 启动命令并导航业务首页 `/?project=/mock/project`；命令边界为 litenvi-node 虚拟 npm/node（lite-cmd-mgr），Git 为内存真实仓库（scripts/tests/lib/atb-git-proxy.mjs），定时器经 lite-timer 虚拟时钟。业务断言在各用例本体，helper 只做装配与读取。
- **执行命令**：`node --test scripts/tests/ui/tasks/cron-mutation-fixture-bug-20261202-027.test.mjs`
- **lint**：`npx eslint scripts/tests/ui/tasks/cron-mutation-fixture-bug-20261202-027.test.mjs` → 0 错误 0 警告（2026-12-02 实跑）。
- **用例影响说明（2026-12-03 复核修订）**：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-FG-01 无用例夹具文件不得判稳定跑绿提 Bug | cron-mutation-fixture-bug-20261202-027.test.mjs · testFixtureOnlyNoGreenBug | EXPECT-01 口径由「按跳过处理」明确为「实际复验后记 non-case 留痕」 | 输入增加一笔窗口内的本单号 feat 实现提交；预期增加「结果明细有且仅有该夹具一条 non-case、无 bugId」 | 修改。原夹具只有 test: 提交、无实现提交，与已人工确认并已实现的 SC-FP-01（无窗口实现不核验不提单）冲突；补实现提交后文件才走到实际复验一步，non-case 断言只增不减 | `node --test scripts/tests/ui/tasks/cron-mutation-fixture-bug-20261202-027.test.mjs` |
| SC-FG-02 夹具文件不影响同窗口真实用例核验 | 同文件 · testFixtureWithRealCase | EXPECT-02 同上 | 同上；修订前该例在本工作区红灯（真实用例文件名带本单号、窗口无实现提交，被「无实现提交」豁免跳过，未记 failed） | 修改，原因同上；新增 non-case 留痕与「真实用例不得被误判为 non-case」断言 | 同上 |

- **与 SC-FP-01 的关系（不构成真冲突）**：SC-FP-01（cron-mutation-req-20261127-001.test.mjs · testNoImplNoGreenBug，REQ-20261127-001）要求「窗口内只有测试变更、没有实现提交时不核验不提单」；本单要求「无用例文件不得被当成跑绿用例提单」。两边结论一致（都不提单），差别只在判定路径：本单夹具补上 BUG-20261201-011 要求的窗口实现提交后，不再走「无实现提交」豁免，而是真正走到复验，由零用例判别给出 non-case。SC-FP-01 未修改，仍按原口径验证。
- **未覆盖范围**：调度窗口、时区取日、重跑次数等属 REQ-20261127-001 既有用例覆盖范围，本单不重复；多用例文件的用例级判绿/提单粒度由同源各单（BUG-20261202-008~024）承接，本单不断言。

## 具体用例

### EXPECT-01 不含用例的文件不属于核验对象

#### 正常流程

##### SC-FG-01 仅夹具文件合入时不判跑绿、不提单、不判运行失败

- 对应预期：EXPECT-01。
- 前置数据：内存 Git 仓库 dev 分支；无用例夹具文件 `scripts/tests/lib/fixture-world-bug-20261202-027.mjs`（test: 提交）与一笔本单号的实现提交 `feat: 排序实现 BUG-20261202-027`（新增 scripts/lib/sort-impl-bug-20261202-027.mjs）昨日 0 点后先后快进合入 dev；npm 全量通过（虚拟命令返回 1 pass TAP）；node --test 对夹具返回与真实形态一致的「ok 1 - <文件路径>」。
- 入口与操作：经看板 HTTP 接口创建每日定时任务（时区 Asia/Shanghai），虚拟时钟推进 61 秒触发一次运行，轮询至终态。
- 预期（修复后）：运行账本 `mutation.results` 不含该夹具文件的 `stable-green` 条目；该夹具文件有一条 `status === 'non-case'`、`bugId === null` 的留痕，且 non-case 仅此一条；不自动新建任何 BUG- 目录；全量通过且无其他核验对象时 `run.status === 'ok'`。
- 修复前实际（2026-12-02 红灯）：夹具文件被记为 `stable-green`（actual=true），并自动提单、运行记失败。
- 当前实际（2026-12-03，dev 已含 BUG-20261201-020 修复）：通过。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-mutation-fixture-bug-20261202-027.test.mjs",
  "method": "testFixtureOnlyNoGreenBug"
}
```

### EXPECT-02 排除夹具不影响真实用例的核验

#### 边界与回归

##### SC-FG-02 同窗口夹具与真实用例并存时互不影响

- 对应预期：EXPECT-02。
- 前置数据：同窗口先后快进合入无用例夹具文件、真实测试文件 `scripts/tests/sort-bug-20261202-027.test.mjs`（同一笔 test: 提交）与一笔本单号的 feat 实现提交（同 SC-FG-01）；node --test 对真实文件返回断言失败 TAP（code: ERR_ASSERTION）、对夹具返回三轮绿；npm 全量通过。
- 入口与操作：同 SC-FG-01（HTTP 建任务 + 虚拟时钟触发）。
- 预期（修复后）：真实文件仍实际复验且记 `failed`（断言失败=没问题）；夹具文件有一条 `non-case`、`bugId === null` 的留痕且 non-case 仅此一条（真实用例不得被误判为 non-case）；夹具不记 `stable-green`；不自动新建 BUG- 目录；`run.status === 'ok'`。
- 修复前实际（2026-12-02 红灯）：夹具文件被记为 `stable-green`（actual=true）。
- 修订前实际（2026-12-03，未补实现提交时）：红灯——真实文件被「窗口无实现提交」豁免跳过，未记 `failed`。
- 当前实际（2026-12-03，补实现提交后）：通过。
- 实际文件/方法：

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/cron-mutation-fixture-bug-20261202-027.test.mjs",
  "method": "testFixtureWithRealCase"
}
```
