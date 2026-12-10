# 测试用例 — BUG-20261202-030

## 用例统计

新增 2 项，全部为有效断言红灯（功能未实现即红），集中在同一黑盒文件、经定时任务真实入口驱动变异阶段（与同系列 011/015 各自独立建档，场景互不重叠）：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| EXPECT-01 混合文件只核验断言变更用例，存量用例不得记为跑绿证据 | scripts/tests/ui/tasks/cron-mutation-mixed-file-bug-20261202-030.test.mjs · `testMixedFileFlagsOnlyChangedCase` | EXPECT-01 | 输入为「基线两条用例的文件 + 窗口内只改写其中一条」的内存 Git 仓库与三次绿色复验应答；预期判绿记录只含改写用例、不含未改动的存量用例，实际两条都被打包判绿（`includes(SC-KEEP…)` 期望 false 实际 true） | 新增：当前实现按文件级候选整文件判 `stable-green` 并把全部用例名记入 cases，红灯即本单误报机理（存量用例被打包成跑绿证据）的可执行复现 | `node --test scripts/tests/ui/tasks/cron-mutation-mixed-file-bug-20261202-030.test.mjs` |
| EXPECT-02 跑绿提单用例名与引入来源写核验对象，不取首条存量用例顶替 | scripts/tests/ui/tasks/cron-mutation-mixed-file-bug-20261202-030.test.mjs · `testBugNamesAndSourceFollowChangedCase` | EXPECT-02 | 输入同上，另在条目 test-cases.md 以 code-ref-js 登记改写用例方法名；预期提单「用例名」写改写用例、引入来源写 `REQ-20261124-004` 且不出现「未定位」，实际用例名被首条存量用例顶替、引入来源写「未定位」 | 新增：当前提单取 `cases[0]` 命名并归因，红灯即本单标题张冠李戴与「未定位」登记缺陷的可执行复现 | 同上（同文件同批执行） |

- 既有用例影响核查：REQ-20261127-001 的 SC-MUT-01～SC-MUT-06（scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs）不受本单预期影响——它们的核验对象都是真新增用例文件，修复后「真新增且基线跑绿仍提单、三次复验、复用 Bug、未核验口径」行为不变，本轮不修改、不登记；开发修复后应全量复核这 6 例。本单被点名的 SC-DISPATCH-16 本体（scripts/tests/ui/tasks/dispatch-running.test.mjs）逐字不动，继续守护停止取消与开关持久化行为。
- EXPECT-03（结果呈现按核验对象口径）由 EXPECT-01/EXPECT-02 的账本断言间接覆盖——界面跑绿明细与复制输出取数即账本 cases 口径，卡片布局与控件沿用 REQ-20261127-001 既有界面设计，不单独设可执行用例；界面演示见条目 ui-demo.html。
- 环境边界与入口：浏览器黑盒（lite 链）——经 `POST /api/cron-tasks` 建定时任务、lite-timer 虚拟时钟推进触发运行、内存 Git 装配基线与窗口提交（`i_seedGitRepository`/`i_gitFace`）、`npm` 与 `node --test` 命令在命令边界应答 TAP；独立观测内存卷 `runtime/cron/runs.json` 的变异账本与 `data/bugs` 目录（不读被测实现内部状态、不 Mock 自研业务函数；cron-tasks.mjs 的候选检出、TAP 解析、判绿、提单逻辑全部走生产代码，仅注入虚拟时钟遮蔽）。
- 本轮实际执行：`node --test scripts/tests/ui/tasks/cron-mutation-mixed-file-bug-20261202-030.test.mjs`，2 例均红且复跑稳定（EXPECT-01 红：判绿记录含存量用例名 SC-KEEP；EXPECT-02 红：提单用例名 SC-KEEP 顶替且引入来源「未定位」，错误信息附完整提单原文可诊断）；`npx eslint scripts/tests/ui/tasks/cron-mutation-mixed-file-bug-20261202-030.test.mjs` 0 错误 0 警告。
- 依赖与装配：复用项目已有 litenvi-node，无新增依赖，不创建 licenses.md。入口分区 ui：经看板 HTTP 接口 `POST /api/cron-tasks` 创建定时任务（首跳页面为看板页定时任务面板，接口 /api/cron-tasks）；夹具条目 REQ-20261124-004 沿用本单真实来源单号（真实存在，状态 done）。

## 具体用例

### EXPECT-01 同文件混有存量与改写用例时，只核验窗口内断言有变更的用例

#### 正常流程（修复后的预期）

##### SC-030-01 改写用例进核验判绿，存量用例不进跑绿记录

- 对应预期行为：EXPECT-01（BUG-20261202-030）；规格依据 REQ-20261127-001「不只看新增的用例，断言有变更的用例也要跑；断言成功（跑绿）的用例认为有问题，记录下来（所属条目、测试文件、用例名）」。
- 前置数据：内存 Git 仓库——基线提交含 scripts/tests/ui/tasks/mixed-dispatch-running.test.mjs（SC-KEEP 存量用例 + SC-CHANGED 待改写用例）；窗口内提交只改写 SC-CHANGED（改名+删一条断言，方法名不变），SC-KEEP 逐字不变（同 dispatch-running.test.mjs 实况：0eed69b3 只改 SC-DISPATCH-19）；时区 Asia/Shanghai，触发时刻取次日，使改写提交落在「昨日」窗口。
- 真实入口操作：`POST /api/cron-tasks` 建任务后由定时调度真实触发运行；`node --test` 对该文件三轮应答绿色 TAP（两条用例在基线上都通过——存量用例本就绿、改写用例余留断言验证旧行为）；`npm` 全量应答通过 2。
- 明确预期：改写用例作为核验对象被判定且基线跑绿（变异记录含改写用例新名）；未改动的存量用例不得出现在任何跑绿记录里；运行因真核验对象跑绿判 `failed`。
- 独立观测：直接读内存卷 `runtime/cron/runs.json` 的 `mutation.results` 各条 `cases`（不经被测实现返回值自证）。
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-mixed-file-bug-20261202-030.test.mjs · `testMixedFileFlagsOnlyChangedCase`。
- 当前结果：红灯（`stable-green` 条目 cases 同时含 SC-KEEP 与 SC-CHANGED，存量用例被整文件打包记为跑绿证据）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-mixed-file-bug-20261202-030.test.mjs","method":"testMixedFileFlagsOnlyChangedCase"}
```

### EXPECT-02 稳定跑绿提单的用例名与引入来源按核验对象记录

#### 正常流程（修复后的预期）

##### SC-030-02 提单写改写用例名并归到其登记条目，不写「未定位」

- 对应预期行为：EXPECT-02（BUG-20261202-030）；规格依据 REQ-20261127-001「以用例所属条目为来源登记 Bug」「引入来源写带来这条用例或这次断言变更的条目」。
- 前置数据：同 SC-030-01 的仓库与命令应答；另在夹具条目 REQ-20261124-004（本单真实来源单号）的 test-cases.md 用 code-ref-js 引用块登记改写用例的回调方法名 `testChangedCaseWaitingText`；测试文件名不含任何条目编号（同实况）。
- 真实入口操作：同 SC-030-01，经定时任务真实触发全量与变异，稳定跑绿自动提单。
- 明确预期：恰好提 1 条 Bug；Bug 文档「用例名」证据写改写用例新名（SC-CHANGED 空队列等待真实文案），标题与证据全文不出现存量用例名（SC-KEEP）；引入来源写 `REQ-20261124-004`，全文不出现「未定位」。
- 独立观测：读内存卷 `data/bugs/<编号>/README.md` 原文核对标题、用例名与归因行；提单数以 `data/bugs` 目录清点为准。
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-mixed-file-bug-20261202-030.test.mjs · `testBugNamesAndSourceFollowChangedCase`。
- 当前结果：红灯（提单标题与用例名均写首条存量用例 SC-KEEP——`cases[0]` 顶替；归因两路落空写「未定位」，即本单登记原文）。

```code-ref-js
{"path":"scripts/tests/ui/tasks/cron-mutation-mixed-file-bug-20261202-030.test.mjs","method":"testBugNamesAndSourceFollowChangedCase"}
```
