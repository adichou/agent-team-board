# 设计 — REQ-20261211-009 看板列表数据分层加载：列表只取卡片字段，离开需求模块停止轮询

> 实施记录由 AI 开发在 /dev 阶段补写；人可随时批注。

## 背景

看板页面每 2 秒主刷新拉两份数据（`/api/board` 列表 + `/api/commit/item-status` 提交状态），且不分模块、不分档位。795 条目实测：列表载荷约 1.26MB 中 80% 是页面不读的 `history` / `lastReport`；停在非需求模块时请求照常，持续占用网络与单进程服务端。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为既有看板前后端的行为调整，未引入任何新依赖，未使用开源库，故不创建 licenses.md。

全部改动在既有实现内完成，按规格落点：

- **SPEC-01（服务端载荷瘦身）** `scripts/server.mjs` `/api/board` 处理：排序前对每个条目 `delete it.history; delete it.lastReport`。其余字段原样保留；空载荷（未初始化 / 无登记项目）`items` 为空数组天然不受影响；排序只依赖时间与单号字段，结果不变。完整历史与最近报告仍走既有详情接口 `/api/item/<单号>`（该通道未改动）。
- **SPEC-02（提交状态按档位拉取）** `scripts/web/actions/board.mjs` 新增 `COMMIT_LANES = ['done','confirming']`（随 `i_boardActions` 导出供跨模块判断）；主轮询 `poll()` 里提交状态请求改为仅在当前档位属于两档时发起；`scripts/web/actions/app.mjs` `changeRequirementFilter` 切到两档时立即 `refreshCommitStatus()`（不等节拍）。离开两档不清空 `state.commitStatus` 已有数据，切回经立即拉取更新。失败表现沿用既有保留上次数据 + 错误条 + 重试入口。
- **SPEC-03（离开需求模块停拍、切回立即拉取）** `scripts/web/actions/board.mjs` `tickPoll` 开头按 `state.view !== 'status'` 短路——切走后主刷新链（列表、待人工确认、提交状态、全局任务、定时任务、发布提醒）不再产生任何请求；切走瞬间在途的一轮由 `polling` 闸门照常落地，下一拍因短路不再续轮。`scripts/web/actions/app.mjs` 视图切换处（`setView`）检测 `status` ←→ 其他模块的切换，切回时调用新增的 `refreshBoardOnStatusEnter()` 立即拉一次列表（复用 `fetchBoard`：签名比对、渲染、离线降级、项目切换防串均沿用既有口径；返回前列表显示离开前的数据）。boot 落位（初值即 status）不触发，首轮数据由 boot 的 poll 承接；刷新后直接落在非需求模块时 `tickPoll` 短路即不启动主刷新。
- **SPEC-03a（徽标独立节拍）** `scripts/web/actions/board.mjs` 把原 poll 链尾的待处理记录请求拆成独立通道：`startPolling` 同时起两条 2 秒定时器（主刷新链 + `tickPendingBadge`），`stopPolling` 同时停（离开页面）；`pollPendingBadge` 自带在途保护，任何模块都不停，非需求模块时驱动顶栏圆点在线/离线标记（需求模块仍由主刷新链驱动，不抢口径）；徽标呈现逻辑（出现/清隐/数字）不动。
- **SPEC-03b（补做定时器）** `scripts/lib/cron-tasks.mjs` 新增 `i_ensureIdleCatchUpLoop`：已初始化项目常驻一个按兜底节奏（`ATB_CRON_TICK_MS`，默认 30 秒，与到期循环同源；lite-timer 遮蔽注入、测试可控）自排的服务端定时器，到点执行既有 `i_cronIdleCatchUp`（判定条件与执行内容不变：定时测试运行中让路），keep-first 幂等。触发点三处：服务启动对注册表各项目（`f_onListening`）、项目登记（`f_registerProject`）、`/api/board` 首次请求（深链登记兜底）。页面请求到来的顺带补做保留。
- **界面（圆点悬停提示）** `scripts/web/app.js` `f_markConnection` 按当前模块如实提示：需求模块「实时连接：每 2 秒自动刷新」，其他模块「需求列表刷新已暂停，回到需求模块后恢复」，离线提示不变；新词条在 `scripts/web/i18n.js` 同步英文（中文原文为键，BUG-20260912-001 口径），i18n 接线测试守护。

## 风险与边界

- 详情通道、空载荷、排序结果、两档节拍与失败表现均为既有行为，未改动（既有用例回归覆盖）。
- 主刷新链停拍不影响「待人工确认」在需求模块的刷新；徽标拆分后其在途保护独立，不再被挂起的列表请求串行阻塞（SC-14 覆盖）。
- 服务端补做定时器仅新增触发点，不改 `i_cronIdleCatchUp` 判定；无定时任务的项目到期循环不拉起的问题由此兜底（SC-16 覆盖）。
- `f_registerProject` 与 `f_onListening` 里的 ensure 失败只留一行警告，不阻断登记/启动流程（atb/no-silent-catch 口径：警告即处理）。
