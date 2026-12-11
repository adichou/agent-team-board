# 设计 — REQ-20261211-003 两条等待页面定时器的用例改用页面假时钟，不再真实等待

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

两条界面用例用断言轮询等页面定时器（右上角提示自动隐藏、看板 2 秒轮询），等的是真实时间，单独运行约 4.3 秒与 3.0 秒，其中约 3.9 秒与 2.9 秒在等待。仓库已有页面假时钟统一入口（REQ-20261208-006，lite-board 的 `pageClock` 选项）未被它们使用。

## 方案

（技术选型、接口设计、影响面）

**改造口径（两条目标用例）**：打开看板 / 发布页时传 `pageClock: true`，原来靠真实时间等到的两个时刻改为显式推进——

- `testReviewFailureReasonStaysBesideButtonAndRetry`（scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs）：注入失败并点击后，先断言基线（失败提示仍在显示），再 `page.clock.runFor` 推进超过提示显示时长，断言 toast 隐藏、按钮旁失败说明仍在；其余断言逐字保留。发布页经 `i_openDocuments`（scripts/tests/lib/lite-build-util.mjs）打开，它把其余选项透传给 `i_openBoard`，`pageClock` 按现状透传链路即可到位（`...rest` 展开透传，开发时跑一次确认）。
- `SC-BATCH-COMMIT-03 已完成条目未提交徽标`（scripts/tests/ui/batch/batch-commit-retire.test.mjs）：打开看板切已完成档、断言徽标后，先记 `/api/commit/item-status` 请求计数基线，再 `page.clock.runFor(2000)` 推进一个轮询周期（推进后请求落账晚于 runFor 返回，沿 lite-board `i_advancePollUntil` 的「推进到观察到为止」口径等待），断言请求已发出；其余断言逐字保留。

**验收门禁（本单分析阶段已登记的红灯）**：新文件 `scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 在世界内经虚拟 `node --test` 整文件运行两个目标文件，断言整体通过且目标用例 TAP duration_ms 低于 1500 毫秒（45 秒看门狗），口径对齐既有耗时门禁 SC-BUILD-DOC-PROMPT-11；开发改造完成后门禁转绿即验收。阈值 1500 毫秒来自条目验收标准（1.5 秒以内）；其余用例不受影响的守护即门禁的整文件退出码断言。

**开源选型（REQ-20260909-015）**：不引入任何新开源库——页面假时钟用既有依赖 `@playwright/test` 的 `page.clock`，世界装配与虚拟子进程用既有依赖 `litenvi-node`，均为项目已登记依赖，无需新建 licenses.md；无自研新模块，仅修改既有测试文件与新增一个门禁测试文件。

## 风险与边界

- **暂停时钟下的装配点击**：发布页打开要点击两次按钮（选版本、进「文档」步骤）。lite-board 统一入口在装钟后已代推一轮 2000 毫秒保证首屏轮询语义不变；若开发实测发现后续点击仍依赖页面定时器，先推进时钟再点击（README「实施时需要先确认的两点」），不改页面生产代码。
- **推进后请求不落账的假红灯**：`runFor` 只拨时刻、不等异步回调，推进一拍可能被轮询在途保护跳过（BUG-20261210-003）；统一用「推进到观察到为止」的 `i_advancePollUntil` 口径，不用固定睡眠。
- **门禁自身的运行成本**：绿态下门禁两条各多跑一次目标文件（约 3 秒内/条），换来的是两条慢用例从约 8 秒真实等待降到 3 秒以内，且耗时回退会被门禁拦下。
- **边界（不在本单范围）**：SC-BUILD-DOC-PROMPT-11 本身是耗时门禁（慢是用途）不改；其余 47 条 2–5 秒用例的点击次数与负载放大问题另行立项。

## 实施记录（2026-12-11 开发轮）

改动只有两个目标测试文件，页面生产代码与 lite 统一入口一行未动，已确认用例的断言逐字保留：

- **SC-1（build-review-approve-busy-bug-20261207-008.test.mjs 的 testReviewFailureReasonStaysBesideButtonAndRetry）**：`i_openDocuments(t)` 改传 `{ pageClock: true }`。README 里要确认的两点都落实了——① 透传链路（i_openDocuments → i_openBuild → i_openBoard 的 rest 展开）核对代码即可确认 `pageClock` 原样到位，实测也无问题；② 暂停时钟下发布页的两次点击（选版本、进文档步）与弹窗点击均不依赖页面定时器（渲染由点击与请求回包驱动），无需先推进时钟。原来等真实时间的 `expect.poll`（8 秒超时等 toast 类名含 hidden）改为三步：先断言基线（toast 类名不含 hidden，失败提示仍在显示）→ `page.clock.runFor(4000)` 一次推进超过提示停留时长（生产代码 f_toast 默认停留 3200 毫秒）→ 断言 toast 类名含 hidden、按钮旁失败说明（data-review-error）仍在（这条挂点断言逐字保留）。
- **SC-2（batch-commit-retire.test.mjs 的 SC-BATCH-COMMIT-03）**：`i_boardData({ items: [a] })` 加 `pageClock: true`（i_boardData 把额外键透传给 i_openBoard）。原来等真实 2 秒轮询的 `expect.poll … > 0` 改为：先记 `/api/commit/item-status` 请求计数基线（打开看板的统一入口已代推首拍并清账，推进前计数不新增），再按 `i_advancePollUntil`「推进到观察到为止」口径推进（BUG-20261210-003：只推进一拍可能被轮询在途保护跳过且不补发），最后保留原 `expect.poll` 断言形态、阈值改为相对基线（> base）。消息「应经 item-status 取提交状态」与预期 3（不请求已回退端点）逐字保留。
- **实测结果**：审核失败提示用例 4340ms → 466ms，未提交徽标用例 3012ms → 232ms（均为目标文件单独运行 TAP 逐用例 duration_ms，远低于 1500ms 阈值）；两个目标文件整文件运行全绿（3 + 4 条，其余未接假时钟的用例不受影响）；门禁 `scripts/tests/ui/board/timer-real-wait-gate-req-20261211-003.test.mjs` 两条转绿；`npm run lint` 通过。未新增用例、未改用例文档登记、未动 lint 配置。

## 复工收口记录（2026-12-12，zcode-dev-pageclock-close）

复工认领并同步 dev（含 BUG-20261211-008 的 lite-board 修复与 REQ-20261210-013 合入，无冲突）后复验全绿：build 文件 3 例通过（目标用例 486.9ms）、batch 文件 4 例通过（目标用例 251.9ms）、门禁文件 2 例通过；`npm run lint` 0 错 0 警；全量对照（2051 例）失败与取消全部命中既有台账（cron-shutdown-paths 超时取消 BUG-20261211-009、4 例 cron 时间戳外溢 BUG-20261211-010、2 例设置分区计数 BUG-20261212-002、cron-tasks-result SC-01 既有失败），SC-REQ-BATCH-09 为负载偶发（单文件复跑 10/10 全绿），无台账外新失败。

`report` 仍被已确认用例保护拦截，根因是**基线未按修订版重存**：2026-12-11 14:30 第二次 refine done 后，16:04 人工「移出计划」把条目完善状态重置为 `unrefined`（16:17 人工「置为已计划」不恢复该状态），本轮认领时「期间有新一轮分析完成」判定不成立，用例保护基线沿用了 dev 旧版两条用例（已核验基线对象哈希与 dev 内容一致），与工作区修订版逐字对照即拦。实现与用例登记本身无问题，恢复用例旧版不可行（改造即 SC-1/SC-2 交付物），按拦截提示第 2 条路径交回分析：重走一轮 refine done 使完善状态为 refined 后，下次认领会按修订版重存基线，届时 report 可直接通过。本轮同时把工作区三份条目文档（README/design/test-cases）同步回看板条目目录，保证分析轮读到完整修订登记。
