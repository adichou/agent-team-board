# 测试用例 — BUG-20261202-015

## 用例统计

新增 2 项，全部为有效断言红灯（功能未实现即红），集中在同一黑盒文件经定时任务真实入口驱动变异阶段：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| EXPECT-01 断言原样搬移的存量用例不提跑绿 Bug | scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs · `testMovedVerbatimCaseIsNotFlagged` | EXPECT-01 | 输入为「基线已有守护用例 + 窗口内原样搬移到新文件」的内存 Git 仓库与三次绿色复验应答；预期从不提单、无稳定跑绿记录、运行判通过改为核对现状 | 新增：当前实现按文件级候选把搬移用例判 `stable-green` 并自动提 Bug（1 ≠ 0），红灯即本单误报机理的可执行复现 | `node --test scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs` |
| EXPECT-02 跑绿提单的引入来源应归到条目编号 | scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs · `testGreenBugRecordsSourceItem` | EXPECT-02 | 输入为「文件名不含条目编号、用例已按方法登记、真新增且基线跑绿」的仓库；预期提单引入来源写 `REQ-20261101-003` 且不出现「未定位」 | 新增：当前归因第二路按用例名查方法名索引永不命中，提单写「未定位」，红灯即本单登记缺陷的可执行复现 | 同上（同文件同批执行） |

- 既有用例影响核查：REQ-20261127-001 的 SC-MUT-01～SC-MUT-06（scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs）不受本单预期影响——它们的候选都是真新增用例文件，修复后「真新增且基线跑绿仍提单、复用 Bug、未核验口径」行为不变，本轮不修改、不登记；SC-11 用例本体（scripts/tests/config/litenvi-dev.test.mjs）三条断言保持不变、继续守护技能文字，不因本单修改。
- 环境边界与入口：浏览器黑盒（lite 链）——经 `POST /api/cron-tasks` 建定时任务、虚拟时钟推进触发运行、内存 Git 装配基线与窗口提交、`node --test` 与 `npm` 命令在命令边界应答 TAP；独立观测 runs.json 的变异账本与 data/bugs 目录（不读被测实现内部状态、不 Mock 业务函数）。
- 本轮实际执行：`node --test scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs`，2 例均红（EXPECT-01 报「1 ≠ 0：搬移用例被判跑绿提单」；EXPECT-02 报提单引入来源为「未定位」），复跑稳定；`npx eslint scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs` 0 错误 0 警告。

## 具体用例

### EXPECT-01 断言原样搬移的存量用例不得判稳定跑绿、不得自动提 Bug

#### 正常流程（修复后的预期）

##### SC-015-01 搬移用例不进核验、不提单、运行通过

- 对应预期行为：EXPECT-01（BUG-20261202-015）；规格依据 REQ-20261127-001「不只看新增的用例，断言有变更的用例也要跑」。
- 前置数据：内存 Git 仓库——基线提交含 scripts/tests/bin/tasks/guard-origin.test.mjs（守护用例 SC-GUARD，基线上即绿）；窗口内提交把该用例名与断言原样搬到新建 scripts/tests/config/guard-moved.test.mjs 并删除旧文件；时区 Asia/Shanghai，触发时刻取次日，使搬移提交落在「昨日」窗口。
- 真实入口操作：`POST /api/cron-tasks` 建任务后由定时调度真实触发运行；`node --test` 对搬移文件三轮应答绿色 TAP（守护内容基线已存在，跑绿必然）；`npm` 全量应答通过。
- 明确预期：运行记录 `test.pass = 1`；`data/bugs` 不新增任何 BUG 目录；变异 results 中无 `stable-green` 条目；运行终态为 `ok`。
- 独立观测：直接读内存卷 `runtime/cron/runs.json` 的变异账本与 `data/bugs` 目录清单，不经被测实现的返回值自证。
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs · `testMovedVerbatimCaseIsNotFlagged`。
- 当前结果：红灯（实现按文件核验，搬移用例被判 `stable-green` 并自动提 1 条 Bug）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs","method":"testMovedVerbatimCaseIsNotFlagged"}
```

### EXPECT-02 变异跑绿提单的引入来源应落到条目编号，可归因时不得写「未定位」

#### 正常流程（修复后的预期）

##### SC-015-02 真跑绿提单引入来源写用例登记所属条目

- 对应预期行为：EXPECT-02（BUG-20261202-015）；规格依据 REQ-20261127-001 口径「引入来源写带来这条用例或这次断言变更的条目」。
- 前置数据：条目 REQ-20261101-003（done）的 test-cases.md 以 code-ref-js 登记 scripts/tests/config/plain-guard.test.mjs 的 `testPlainGuardCase`；该文件为窗口内真新增（基线无对应实现），文件名不含任何条目编号；`node --test` 三轮应答绿色 TAP。
- 真实入口操作：同 SC-015-01，经定时任务真实触发全量与变异。
- 明确预期：真新增且基线跑绿仍应提单（运行终态 `failed`、恰好 1 条 Bug）；Bug README 的引入来源行匹配 `引入来源：REQ-20261101-003`，且全文不出现「未定位」。
- 独立观测：读内存卷 `data/bugs/<编号>/README.md` 原文核对归因行；提单数以目录清点为准。
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs · `testGreenBugRecordsSourceItem`。
- 当前结果：红灯（提单成立但引入来源写「未定位」，归因第二路用用例名查方法名索引永不命中）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-move-bug-20261202-015.test.mjs","method":"testGreenBugRecordsSourceItem"}
```
