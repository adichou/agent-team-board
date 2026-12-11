# 设计 — REQ-20261210-013 提供定时发布的功能

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

发布计划目前只能人工在发布页签「新建版本」创建；用户希望按周期（默认每周六 09:00 当地时间，最长 4 周一次）自动创建发布计划，并在下一次 AI 分析 / AI 开发执行前用看板提示框反复提醒先发布，形成短步快跑的节奏。规格见条目 README（SC-1～SC-11）。

## 方案

### 模块与接线

- **新建 `scripts/lib/scheduled-release.mjs`**：定时发布的服务端事实源，职责三块——
  1. 触发计算：纯函数，按固定锚点 2026-01-03 09:00（周六）与周期 N 推算「最近一个触发分钟」与「下一个触发分钟」（本地时区，Date 运算即可，不需要 cron 表达式——每 N 周的周六不在 cron-parser 表达能力内，也无需为此引入新库）。
  2. 到期检查 `i_scheduledReleaseTick({ projectRoot, dataDir })`：读设置分区 → 未启用直接返回；计算最近触发分钟，与 `state.json` 的 `lastTriggerAt` 比对判「到点 / 错过 / 已处理」；到点则装配候选（复用 `/api/build/candidates` 同口径：`i_itemMergedIntoDev` + `i_occupiedItemMap` + 自动关联提交，提交为空的候选按 SC-8 视为无候选）→ `i_createVersion`（`by: 'scheduled-release'`、名称「定时发布 YYYY-MM-DD」、版本号自动分配）→ 写 `state.json` 留痕；无候选 / 已有未发布定时发布计划 / 错过三种跳过各留痕。判定与留痕同一次同步完成（与 `i_triggerCronRun` 同风格）。
  3. 提醒状态 `i_scheduledReleaseState(dataDir)`：扫描 `i_listVersions` 中 `by === 'scheduled-release'` 且 `i_isReleased(v, dataDir) === false` 的计划，取创建最新一个返回 `{ pending, plan }`。
- **服务端接线（`scripts/server.mjs`）**：到期检查挂在看板请求上——每个请求（含轮询 GET）在路由处理前先跑一次 `i_scheduledReleaseTick`（tick 幂等且轻量：读两份小文件 + 日期运算，同一触发分钟已处理即直接返回），不需要独立常驻定时器；「到点 / 错过」按检查时刻落点判定（与 cron 任务同口径）。新增路由 `GET /api/scheduled-release/state`（只读，返回 `{ pending, plan, activeRun }`——`activeRun` 为当前在途的 AI 分析 / AI 开发运行 `{ kind: 'refine'|'develop', runId }`，供轮询侧提醒判定）。`POST /api/tasks/settings` 增加 `scheduledRelease` 分区透传（保存层整体校验拒绝非法值，`task-settings.mjs` 加分区与归一读，缺省 `enabled: true` / `intervalWeeks: 1`）。
- **环境门面约定（供 AI 测试控制时钟）**：本模块文件头声明与 `cron-tasks.mjs` 同款约定——定时器与时钟一律使用裸 `setTimeout` / `Date` 标识，模块加载零副作用；UI 测试经 `node:module register` 钩子向本模块源码头部注入 lite-timer 遮蔽绑定（未注入时与原生行为一致）。测试红灯用例已按该约定装配（见 test-cases.md）。
- **存储**：
  - 设置：`<板根>/runtime/tasks/settings.json` 增加分区 `scheduledRelease: { enabled: boolean, intervalWeeks: 1|2|3|4 }`（既有分区局部合并口径，未知形态回默认）。
  - 触发留痕：`<板根>/runtime/scheduled-release/state.json`，`{ version: 1, lastTriggerAt, lastHandledMinute, lastCreatedBld, lastSkip: { at, reason } }`（缺失 / 损坏按空态处理，不覆盖既有文件；原子写同 cron 账本）。
- **前端**：
  - 设置面板：`app.js` 设置左栏加「定时发布」按钮 + `settings-schedule` 面板（开关 / 周期下拉 / 说明 / 保存），读写走既有 `/api/tasks/settings` 通道（`settings.mjs` action 加分区收敛）；文案入 `i18n.js` 中英词典。
  - 提醒：`GET /api/scheduled-release/state` 随主轮询拉取（签名剪枝，无 pending 不渲染）；「启动新一轮」点击（`#refineNext` / `#batchNext`）时先查状态，`pending` 即弹 `role="dialog"` 提示框；轮询侧检测到新的在途 refine / dispatch 运行（运行账本视图已有在途信息）且 pending 且该 `计划:运行` 未在 localStorage `atb.scheduledRelease.reminded` 记录 → 弹同款提示框并记录。「去发布」复用既有跳发布模块导航。

### 断言可观察面（黑盒口径）

- 创建结果经 `GET /api/build/state`（versions 数组带 `by`）与 `state.json` 独立观测；提醒经页面 dialog 与 `GET /api/scheduled-release/state` 观测；配置经 `settings.json` 文件与面板回显观测。

## 风险与边界

- **到点判定的时区语义**：触发时刻是「看板服务所在机器的当地时间周六 09:00」，跨时区迁移机器可能跳过或提前触发；按错过 / 到点口径自然处理，不做补偿（SC-10 不补跑）。
- **候选装配的提交关联**：自动创建必须复用候选接口的自动关联口径；无关联提交的待测试条目不入候选（同 SC-8 口径），不伪造空提交。
- **提醒不阻塞**：提示框全部交互路径（去发布 / 知道了 / 遮罩 / Esc）都不得阻断「启动新一轮」的创建请求与后续轮询；启动请求失败时提示框已弹出属预期（提醒在前，错误反馈照常展示）。
- **与占用语义的交互**：定时计划创建后即占用其条目；人工随后想把这些条目放进其他版本会被拒（既有占用口径）。SC-9 的「已有未发布定时计划不重复创建」正是为了避免堆积；用户想重排时删除定时计划即可释放占用（既有删除流程）。
- **开源选型（REQ-20260909-015）**：不新增开源库——触发计算用标准 Date 运算（每 N 周周六不在 cron 表达式能力内，cron-parser 已有依赖也帮不上），创建复用既有 `build-store`，无复制源码、无新依赖，故不建 licenses.md。

## 测试边界（分析轮已登记的红灯用例）

见 test-cases.md：设置面板（UI）、到点创建与三种跳过（lite-timer 虚拟时钟 + 遮蔽注入）、提醒两触发路径与状态查询（页面 + 公开接口）。实现接线须满足上述模块路径与门面约定，测试才能从红转绿；模块路径 `scripts/lib/scheduled-release.mjs`、接口 `GET /api/scheduled-release/state`、存储键均为规格承诺，改名须同步修订用例。

## 实施记录

### 第一轮（run-20261211-935）：定时发布全链路在位

按方案落地 `scripts/lib/scheduled-release.mjs`（触发计算 / 到期检查 / 提醒状态）、`task-settings.mjs` 的 `scheduledRelease` 分区、`server.mjs` 的每请求 tick + `GET /api/scheduled-release/state` + 设置分区透传、设置页 `settings-schedule` 面板、「定时发布提醒」弹窗两条触发路径与 i18n 中英文案。11 例登记用例 10 绿 1 红（SC-6 轮询提醒 SC-SR-10 仍红），本轮复工续修。

### 复工轮（run-20261211-938）：修轮询提醒通道 + 既有回归阻塞说明

**修复内容（SC-6 轮询提醒死代码）**：SC-SR-10 唯一红灯的根因是前端调用通道缺陷，不是服务端——服务端 `GET /api/scheduled-release/state` 正确返回 `activeRun`，但页面轮询从不发这个请求：`scripts/web/actions/board.mjs` 的轮询提醒调用点原来写作 `window.ATBActions.application?.scheduledRelease?.pollReminder?.()`，而 `window.ATBActions.application` 挂的是工厂对象（只有 `createApplicationActions` / `createTestingDomain`），`scheduledRelease` getter 挂在工厂返回的实例上，工厂对象上取该属性恒为 undefined，被 optional chaining 静默跳过，轮询提醒在生产代码中从不生效（SC-5 启动按钮路径走 `app.js` 的实例 `f_applicationActions().scheduledRelease`，所以正常）。修法（test-cases.md 修订依据第二层给定的方向）：轮询侧改走同一实例通道——`application.mjs` 在装配 board 交互 action 的 components 里新增 `pollScheduledReleaseReminder` 回调，转发到实例作用域的 `scheduledReleaseInteractionActions().pollReminder`（与 SC-5 同源）；`board.mjs` 轮询调用点改为经该回调调用。断言未改，SC-SR-10 红转绿。

**验证结果（如实）**：`npm run lint` 通过（0 错误 0 警告）。11 例中 6 例实测绿——设置 3 例（SC-1/SC-2/SC-11）与提醒 3 例（SC-5/SC-6/SC-7，含本轮修复的 SC-SR-10）。其余 5 例（SC-3/SC-4/SC-8/SC-9/SC-10，两个 build 文件）**未能执行**：这批用例的装配是「lite-timer 注入 + t_mock 冻结虚拟时钟 + i_openBoard（spawn `atb serve`）」，而 REQ-20261211-001（「serve 等待看板启动改走 lite-timer」）合入 dev 并经合并进入本单工作区后，serve 启动探活的等待定时器挂在被冻结的虚拟时钟上永不触发，页面打不开、用例超时。归因证据：与本单无关的既有用例 `cron-run-trigger-req-20261030-001`（同型装配，cron 域）在当前工作区同样 45 秒超时卡死；阶段隔离实验（纯装配无 t_mock 可开、加 t_mock 即卡）确认与定时发布业务代码无关。上一轮复核（合并 dev 之前）这 5 例是绿的，代码未再改动。

**待人工决策**：该装配与 serve 虚拟时钟等待的互斥属测试共享基建的方案取舍（由 REQ-20261211-001 侧给 i_openBoard 探活接虚拟时钟驱动，或另行调整），不在本单范围内自行修改共享装配或他人条目的基建；已按流程声明 hold 交人工，决策后本单补跑这 5 例收口。SC-6 的「同一（计划, 运行）只弹一次」在同一页面会话内已由 SC-SR-10 实测；跨页面刷新的 localStorage 持久化与 5 例一起待复跑窗口补验。

### 复工补跑轮（zcode-dev-schedrel-resume，2026-12-12）：5 例全绿，收口

按人工 q2 决策复工（决策留痕 runtime/holds/decisions/REQ-20261210-013.md）：认领复用停放工作区（HEAD c43e928c，已合并 dev 带入 BUG-20261211-008 对 lite-board.mjs 的修复——f_waitForServeClose 冻结探测 + i_driveServeTicks 并行驱动）。

**5 例补跑（人工铁律：不过不收口、不改不跳）**：两个 build 文件逐例实测全绿——SC-SR-04 到点自动创建（663ms）、SC-SR-05 双周节奏（123ms）、SC-SR-06 无候选不创建（362ms）、SC-SR-07 已有未发布定时计划不重复创建（106ms）、SC-SR-08 错过触发点不补跑（112ms），全部 `ok`、零失败零取消；断言与装配自停放以来未动。另两个文件（设置 SC-SR-01/02/03、提醒 SC-SR-09/10/11）复跑同样全绿——本单 11/11 全绿，SC-SR-10 含本轮修复的轮询提醒通道回归确认；npm run lint 0 错误 0 警告。跨页面刷新的 localStorage 持久化仍属 test-cases.md「未覆盖范围」登记的建议补验项，本轮未新增用例。

**全量回归（`node --test --test-timeout=60000 "scripts/tests/**/*.test.mjs"`，2049 例：2039 过 / 8 失败 / 2 取消，385 秒）**：2049 = BUG-20261211-008 台账的 2038 + 本单新增 11 例，数量吻合。与该台账逐项对照：

- 台账内 6 项全部按预期复现——①cron-shutdown-paths（bin）仍为唯一挂死点，被文件级超时取消（台账同口径）；②cron-tasks-result SC-01（AI 测试页签既有失败）；③⑤⑥⑦四例 cron 时间戳精确断言失败（cron-run-now SC-MR-01、cron-stage-marker SC-08、cron-stage-run SC-01、cron-two-step-order SC-2S-01，008 修复固有外溢，待人工修订口径）；npm-otp SC-8-01 本轮未复现（台账已定性并行负载偶发，单独复跑全过）。另有 build-beta-boundary（整文件）与 SC-REQ-BATCH-09 两例负载偶发失败，单文件复跑分别 25/25、10/10 全绿，不属回归。
- **台账外新增确定性失败 2 例，归因本单（如实交人工决策）**：REQ-20261210-006 的 HP-OFFLINE-01（设置页四类分区且无官网入口）与 REQ-20261031-001 的 SC-SETTINGS-LAYOUT-01（面板切换保留未保存输入），断言「设置分区应恰好保留四个分类入口」5 !== 4——本单按规格在设置左栏新增「定时发布」第五分区所致；同一两文件在 dev 主仓（无本单改动）实测全绿（3/3、4/4），工作区必现。恢复绿色须把该两例的分区数断言由 4 修订为 5（属他人条目已确认用例，本单不代改，交人工决策；分析轮影响表「纯新增、既有行为逐字不变」对设置分区数量维度漏判，在此补记）。

**运维发现（解释全量挂死与超时口径）**：`npm test -- --test-timeout=60000` 的转发形态（超时参数排在 glob 之后）不能约束 cron-shutdown-paths 挂死——该形态下 node:test 派生的子进程命令行不带 `--test-timeout`，文件级超时不生效（实测两次：子进程存活远超 60 秒）；而 `node --test --test-timeout=60000 "scripts/tests/**/*.test.mjs"`（参数在 glob 前）子进程命令行带该参数，挂死文件恰在 60 秒被文件级超时取消（与 BUG-20261211-008 台账口径一致）。全量验证须用后者；根治仍待 BUG-20261211-009 修复该文件自带装配。
