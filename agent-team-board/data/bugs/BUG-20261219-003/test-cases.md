# 测试用例 — BUG-20261219-003 发布按钮点击后，界面没有自动刷新，需要手动刷新才能看到发布进度

> 分析阶段（v2，已引入 litenvi）登记的本单新行为红灯用例：真实页面黑盒，从发布页签点「发布」或「从失败步骤重试」按钮驱动生产前后端，用 npm test 命令闸门模拟全量测试的真实耗时，让「执行中」窗口稳定可观察。每例登记 code-ref-js 引用（path + method，测试回调具名）。实现前三例均为红灯（断言超时 / 断言不满足失败，非环境错误），修复后应转绿；护栏用例不登记、不写进本文档。

## 场景登记

- SCEN-01 点发布启动通道：发布页签点「发布」→ 运行创建并启动 → 页面不点刷新、不重载，自动出现进行中的运行（清单、进行中步骤、「发布中…」按钮、「取消发布」入口）（对应：EXPECT-01 SC-01）。
- SCEN-02 执行进度通道：运行执行期间步骤状态变化（dev 全量测试完成、main 全量测试开始）与终态（成功）自动上屏，全程无手动刷新（对应：EXPECT-02 SC-02）。
- SCEN-03 启动失败通道：创建 / 启动接口报错时页面显示失败原因、按钮恢复可点——既有行为，本单不变更（处置：UC-01）。
- SCEN-04 重试入口通道：「从失败步骤重试」走同一执行边界（服务端执行完才返回、前端等返回后才刷新），现象与主通道相同；人工已确认本单修（2026-12-19 答复三选一选「本单修」），修复后行为与「发布」一致（对应：EXPECT-04 SC-03）。
- SCEN-05 服务端自主启动通道（定时发布）：页面打开发布页签时一次性拉到运行中的运行，轮询条件成立、能自动刷新，现状不受本 Bug 影响（处置：UC-02）。
- SCEN-06 手动刷新与重载通道：「刷新」按钮、页面重载保留现状可用，不属本单新行为，不登记用例（处置：UC-03）。

## 用例统计

- **总数：3 例**（均为分析阶段登记的红灯用例，其中 SC-01 / SC-02 为第 1 轮登记、SC-03 为第 2 轮按人工答复「重试入口本单修」新增；护栏用例不登记）。
- 按预期行为：
  - EXPECT-01 点「发布」后进行中的运行自动出现：SC-01，1 例。
  - EXPECT-02 执行期间步骤进度自动更新直至终态：SC-02，1 例。
  - EXPECT-03 启动失败显示失败原因并恢复按钮：豁免专用用例——既有行为保留（本单不变更），且已有在册用例覆盖：`scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs` 的 `testPublishStartBusyGuard`（SC-06 断言 from-build 放行 500 后错误条展示失败原因、按钮恢复「发布」可点），不新增护栏用例。
  - EXPECT-04 从失败步骤重试后执行进度自动更新直至终态：SC-03，1 例。
- 涉及测试文件与方法：
  - `scripts/tests/ui/build/release-auto-refresh-bug-20261219-003.test.mjs`：`testReleaseProgressAppearsAutomatically`（SC-01）、`testReleaseProgressUpdatesAutomatically`（SC-02）、`testRetryProgressUpdatesAutomatically`（SC-03）。夹具沿用 REQ-20261215-004 成功路径装配（发布文档、版本计划 2.0.2、已合入条目、npm / git 命令边界打桩、测试远端），npm test 两次调用各由一个 Promise 闸门扣住，模拟 dev / main 全量测试耗时；SC-03 另用 `failFirstTest` 变体——首轮 dev 全量测试立即回失败 TAP（带真实 npm 运行头噪声、失败用例可被解析）、失败用例重跑仍失败，运行以失败收尾后再点重试，重试的两次全量测试由闸门扣住。
- **用例影响**（本单为分析阶段，未改任何生产代码；修复将触及 `scripts/web/actions/build.mjs` 的 `doPublishStart` 与 `doPublishRetry`，按两个被改入口反查全部调用它们的既有测试文件）：

| 测试文件 | 用例 | 是否受影响 | 核查依据 |
| --- | --- | --- | --- |
| release-info-tabs-req-20261215-004.test.mjs | testPublishStartBusyGuard（SC-06） | 不受影响，需复跑确认 | 页面级点击 `[data-rel-start]`，断言 busyStart 在途防重复与 from-build 500 后的错误恢复；修复只改 from-build 成功路径的数据刷新时机，500 路径与防重复逻辑不动 |
| release-run-steps-req-20261215-004.test.mjs | 全部用例 | 不受影响 | 接口直驱 from-build + start，断言运行记录契约（十三步顺序、终态），不经页面，与前端刷新时序无关 |
| release-publish-auth-req-20261215-004.test.mjs | testPublishAuthClassified、testWebAuthScriptStartupFailure | 不受影响 | 同上，接口直驱，断言 npm 凭证失效定性与网页验证分流 |
| release-remote-links-req-20261214-013.test.mjs | 相关用例 | 不受影响 | 接口直驱，断言运行记录里的远端链接落盘 |
| release-stack-support-req-20261218-007.test.mjs | 相关用例 | 不受影响 | 接口直驱，断言开始前拦阻（未配置发布 / 目标不支持） |
| swift-release-maintest-req-20261216-012.test.mjs | 相关用例 | 不受影响 | 接口直驱，断言 Swift 项目 main 全量测试中断恢复 |
| build-published-lock-bug-20261216-020.test.mjs | testWriteControlsStayLocked（SC-02） | 不受影响 | 只读已发布版本下发布按钮的禁用形态，不点击、不触达刷新时序 |
| （重试入口 `[data-rel-retry]` / `doPublishRetry` / `POST …/retry`） | 无既有页面级用例 | 无受影响用例 | 反查 `scripts/tests/` 全量：仅命中调度器 retry-item（`tasks/subagent-prompt-no-item-ids-bug-20261212-009.test.mjs`、`tasks/tasks.test.mjs`）与工作区重试等无关同名能力；发布重试入口此前没有用例从页面驱动，故新增 SC-03 而无既有用例需修订 |

- **当前红绿结果**（2026-12-19 分析轮第 2 轮，实跑记录）：
  - `node --test scripts/tests/ui/build/release-auto-refresh-bug-20261219-003.test.mjs`：3 例全部红灯，均为真实断言失败（`ERR_ASSERTION`，非环境错误），全文件约 33 秒——SC-01 在「动作清单应自动出现」断言处失败（10 秒观察窗口内 `.rel-steps` 仍不可见）；SC-02 在「dev 全量测试步应自动显示进行中」断言处失败（等待窗口内元素不存在）；SC-03 的启动、失败收尾、重试按钮出现等服务端与页面基线均通过，红灯点在「重试后 dev 全量测试步应自动从『失败』变『进行中』」断言处——诊断带实得值 `'失败' !== '进行中'`，正是「重试执行期间界面不自动刷新」的现象本身。自动刷新主断言的观察窗口为 10 秒（修复后进度走 3 秒轮询，约 2-3 个周期内应上屏，窗口宽裕）；观察 helper 只负责等待与取样，断言本体是用例内的 node:assert，红灯以真实断言失败落诊断。
  - `npm run lint`：0 错误 0 警告。
- **开发轮实跑记录**（2026-12-19，修复实现后）：`node --test scripts/tests/ui/build/release-auto-refresh-bug-20261219-003.test.mjs` 3 例全部绿灯（SC-01 / SC-02 / SC-03 均以真实断言通过收尾）；`npm run lint` 0 错误 0 警告。界面用例稳定性复核（litenvi v2 口径）：本文件单跑循环 3 轮均 3/3 通过；与相邻同族文件（release-info-tabs-req-20261215-004、build-published-lock-bug-20261216-020）并行跑一次 13/13 通过。分析确认需复跑的既有用例实跑结果：release-info-tabs-req-20261215-004.test.mjs 6/6（含 SC-06 发布启动在途防重复）、build-published-lock-bug-20261216-020.test.mjs 4/4。

## 未覆盖范围

- **UC-01（SCEN-03）**：启动失败提示为既有行为，已在册用例覆盖（见统计节 EXPECT-03 豁免说明），本轮不复写（结论：不处理——本单不变更该既有行为，`testPublishStartBusyGuard` 已覆盖，不重复登记）。
- **UC-02（SCEN-05）**：定时发布等服务端自主启动的运行，页面侧数据装载后轮询自愈现状正常（`ensureReleaseData` 拉到 running 运行后 `ensureReleasePoll` 条件成立），不在本单断言（结论：不处理——该通道不受本 Bug 影响，无本单新行为可测）。
- **UC-03（SCEN-06）**：手动「刷新」按钮与页面重载保留现状，不属本单新行为（结论：不处理——现状能力保留即可，本单不新增断言）。
- （原第 1 轮 UC-02「重试入口是否随本单修复待人工确认」已随人工答复「本单修」收进覆盖范围，转为 EXPECT-04 / SC-03，不再列未覆盖。）

## 具体用例

### EXPECT-01 点「发布」后进行中的运行自动出现

对应 README 预期行为清单 EXPECT-01：点发布后无需手动刷新或重载，发布页签自动出现该版本的发布运行——十三步清单渲染、当前执行步骤可辨识、按钮变「发布中…」禁用、「取消发布」入口可见可点。

#### 正常流程

##### SC-01 点发布后进行中的运行自动出现

场景：可发布版本计划（2.0.2，dev / main 已提交发布文档与版本文件）被选中，发布页签首次数据装载完成（基线：按钮「发布」可点、清单区「还没有发布记录」）；npm test 闸门扣住 dev 全量测试，运行稳定停在执行中。
输入：点「发布」按钮；之后只等页面自动更新，不点「刷新」、不重载页面。
预期 1：动作清单自动出现，dev 全量测试步显示「进行中」。预期 2：按钮自动变「发布中…」禁用，「取消发布」入口自动出现。预期 3：页面未重载（点击前后 `performance.timeOrigin` 一致）。实现前红灯：界面停在「启动中…」，预期 1 断言超时失败。

```code-ref-js
{"path":"scripts/tests/ui/build/release-auto-refresh-bug-20261219-003.test.mjs","method":"testReleaseProgressAppearsAutomatically"}
```

### EXPECT-02 执行期间步骤进度自动更新直至终态

对应 README 预期行为清单 EXPECT-02：执行期间步骤状态变化自动上屏，运行结束后自动显示终态，全程无需手动刷新。

#### 正常流程

##### SC-02 执行期间步骤进度自动更新直至终态

场景：同 SC-01 夹具；npm test 第 1、2 次调用分别被闸门 1、2 扣住。点发布后运行先停在 dev 全量测试（其执行位置已自动可见——EXPECT-01 前置基线）。
输入：放行闸门 1，运行推进到 main 全量测试（闸门 2 扣住）；再放行闸门 2，运行执行到成功收尾。全程不点「刷新」、不重载页面。
预期 1：执行位置变化自动上屏——dev 全量测试步自动变「已完成」，main 全量测试步自动显示「进行中」，页面未重载。预期 2：放行闸门 2 后页面自动显示「发布成功」终态，按钮恢复「发布」可点。实现前红灯：执行期间界面无任何进度显示，预期 1 断言超时失败。

```code-ref-js
{"path":"scripts/tests/ui/build/release-auto-refresh-bug-20261219-003.test.mjs","method":"testReleaseProgressUpdatesAutomatically"}
```

### EXPECT-04 从失败步骤重试后执行进度自动更新直至终态

对应 README 预期行为清单 EXPECT-04：「从失败步骤重试」与「发布」走同一启动边界，修复后行为一致——失败收尾后点重试，无需手动刷新或重载页面：重试执行期间页面自动从旧的失败态切换为进行中的运行，进度自动更新直至重试终态。

#### 正常流程

##### SC-03 从失败步骤重试后执行进度自动更新直至终态

场景：`failFirstTest` 夹具——首轮发布在 dev 全量测试失败（失败 TAP 即回，失败用例重跑仍失败），运行以失败收尾且失败态自动可见（基线：重试按钮出现、失败原因条显示、dev 全量测试步「失败」）；点重试后重试的 dev 全量测试被闸门 1 扣住、main 全量测试被闸门 2 扣住，执行中窗口稳定。
输入：点「从失败步骤重试」；放行闸门 1，运行推进到 main 全量测试；再放行闸门 2，运行收尾成功。全程不点「刷新」、不重载页面。
预期 1：重试执行中自动上屏——dev 全量测试步自动从「失败」变「进行中」，按钮自动变「发布中…」禁用，「取消发布」入口自动出现，旧失败原因条自动消失。预期 2：执行位置变化自动上屏（dev 步「已完成」、main 步「进行中」），收尾后页面自动显示「发布成功」终态、按钮恢复可点。预期 3：页面未重载（点击前后 `performance.timeOrigin` 一致）。实现前红灯：重试执行期间界面停在旧的失败态，预期 1 断言失败（元素解析为「失败」）。

```code-ref-js
{"path":"scripts/tests/ui/build/release-auto-refresh-bug-20261219-003.test.mjs","method":"testRetryProgressUpdatesAutomatically"}
```
