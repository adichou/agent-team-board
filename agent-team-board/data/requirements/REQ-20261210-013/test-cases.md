# 测试用例 — REQ-20261210-013 提供定时发布的功能

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。

## 用例统计

本条目登记 **11 例新行为红灯用例**（分析阶段、实现前有效断言红灯，非占位断言），分布在 4 个新测试文件；另建 1 个可交互界面演示 `ui-demo.html`。全部用例均为真实行为用例——经浏览器页面或公开接口驱动完整生产前后端断言目标行为，无 `assert.ok(false)` 占位、无源码字符串检查、无业务函数替身。

| 规格维度 | 用例 | 文件与方法 |
| --- | --- | --- |
| SC-1 设置入口与默认配置 | 1 例 | `scripts/tests/ui/setting/scheduled-release-req-20261210-013.test.mjs` 的 `testScheduledReleasePanelDefaults` |
| SC-2 保存配置并持久化 | 1 例 | 同文件 `testScheduledReleaseSavePersists` |
| SC-3 到点自动创建发布计划 | 1 例 | `scripts/tests/ui/build/scheduled-release-auto-create-req-20261210-013.test.mjs` 的 `testScheduledReleaseAutoCreatesVersionAtTrigger` |
| SC-4 周期节奏 | 1 例 | 同文件 `testScheduledReleaseBiweeklyCadence` |
| SC-5 启动时弹出提醒 | 1 例 | `scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs` 的 `testScheduledReleaseReminderOnLaunch` |
| SC-6 在途运行检测提醒 | 1 例 | 同文件 `testScheduledReleaseReminderOnInflightRun` |
| SC-7 提醒状态查询 | 1 例 | 同文件 `testScheduledReleaseReminderStateQuery` |
| SC-8 无候选条目不创建 | 1 例 | `scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs` 的 `testScheduledReleaseNoCandidatesSkips` |
| SC-9 已有未发布定时计划不重复创建 | 1 例 | 同文件 `testScheduledReleaseDedupUnreleasedPlan` |
| SC-10 错过触发点不补跑 | 1 例 | 同文件 `testScheduledReleaseMissedTriggerNotCaughtUp` |
| SC-11 非法配置整体拒绝 | 1 例 | `scripts/tests/ui/setting/scheduled-release-req-20261210-013.test.mjs` 的 `testScheduledReleaseInvalidWeeksRejected` |

分区与入口：四个文件均为 `ui/` 分区——经 `i_openBoard`（helper 链：`scripts/tests/lib/lite-board.mjs` → spawn `atb serve`（bin 声明入口）+ 共享浏览器导航 `http://127.0.0.1:{port}/?project=…`）满足 ui 入口，业务断言在各用例体内。服务端定时触发的时钟边界经 `node:module register` 钩子向 `scripts/lib/scheduled-release.mjs`（本单规格承诺的新模块路径）注入 lite-timer 遮蔽绑定（同 `cron-tick-idle-req-20261208-006` 装配；实现前模块不存在、钩子不命中，红灯照常成立）。服务契约类断言（SC-11 非法配置、SC-7 状态接口）经 `fixture.environment.http.request` 直调生产服务端面。页面轮询推进用 lite-board 统一入口 `i_runPollCycle`（pageClock 预装口径）。

本轮执行命令（红灯验证，2026-12-11 实测 11/11 红、退出码 1、失败类型均为 `ERR_ASSERTION` 断言红灯）：

```
cd <工作区> && node --test scripts/tests/ui/setting/scheduled-release-req-20261210-013.test.mjs
cd <工作区> && node --test scripts/tests/ui/build/scheduled-release-auto-create-req-20261210-013.test.mjs
cd <工作区> && node --test scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs
cd <工作区> && node --test scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs
cd <工作区> && npx eslint <四个测试文件> --max-warnings 0   # 实测 0 错误 0 警告
```

红灯现状（2026-12-11 实测）：SC-1/SC-2 设置左栏无「定时发布」按钮（count 0≠1）；SC-11 非法周期返回 200（服务端忽略未知分区）非 400；SC-3 版本清单无 scheduled-release 计划（`[]`）；SC-4 留痕停在基线不随双周触发点更新；SC-8/SC-9/SC-10 留痕无跳过原因记录；SC-5/SC-6 「定时发布提醒」对话框不存在（0≠1）；SC-7 `GET /api/scheduled-release/state` 404。

复核记录（2026-12-11 晚，run-20261211-202216-f712，条目重置后重分析）：四个测试文件全量复跑，现状 **10 绿 1 红**——SC-1～SC-5、SC-7～SC-11 对应 10 例随已停放的开发现场（工作区提交 36d62a7f）转绿；SC-6（SC-SR-10）仍为有效断言红灯（`ERR_ASSERTION`，对话框数 0≠1），红因与下方修订依据第二层一致（生产实现缺口：board.mjs 轮询经工厂对象取 scheduledRelease 恒 undefined，pollReminder 不生效），断言未改、修订依据保留。同轮复核 README 规格清单（SC-1～SC-11）、test-cases.md 分组与 `##### SC-数字` 块、11 个引用块的文件/方法落点及 ui-demo.html 链接，全部齐全可解析，无文档失真。

### 用例影响与既有用例核查

本单为纯新增能力（新设置分区 + 新触发逻辑 + 新提醒路径），不改任何既有行为；按 litenvi 策略只登记本单新行为红灯用例、不运行全量。受影响面核查如下：

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| （无既有用例受影响——核查说明见下） | — | 新增 SC-1～SC-11 | 新分区 / 新接口 / 新弹窗均为纯新增；`POST /api/tasks/settings` 增加的 scheduledRelease 分区为可选透传，省略该键时既有行为逐字不变 | 不修改既有用例；新增 4 文件 11 例 | 见上方红灯验证命令 |
| SC-6-01 在途运行检测提醒且不重复弹（测试名 SC-SR-10） | `scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs` 的 `testScheduledReleaseReminderOnInflightRun` | 规格 SC-6 / SC-7 行为不变：在途运行以带运行编号的运行账本记录为准（activeRun 载荷契约要 runId），提醒判定与弹出去重逻辑不动 | 原装配以 `POST /api/refine/create` 直启并视作「等价看板外登记运行」，但 loop 模型下 create 只开分析面板、不落运行账（运行记录在 `atb refine next` 认领时才以 reserved 相位落账）——create 后 activeRun 为 null，按规格本不应弹提醒，「应弹提醒」断言前提不成立；装配修订后用例仍红，红因转为生产实现缺口（见下方修订依据第二层） | 修改（开发 run-20261211-935 交回分析，分析核实后定稿）：播种前提改为直接预留（reserved）一条在途 AI 分析运行记录（同 refine-panel 既有用例的生产账本形态），等价看板外认领后的在途运行；只改前提装配，断言业务行为（轮询弹出 + 同（计划, 运行）不重复弹）保持不变 | `node --test scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs`（装配修订后实测 2 绿 1 红——SC-SR-10 红为实现缺口，交开发修复） |

**SC-6-01 修订依据（开发交回分析续处理，2026-12-11 核实）**：开发实现 run-20261211-935 实测 11 例中 10 绿、唯一失败 SC-SR-10 初判属用例装配前提缺陷。分析核实分两层：

第一层（装配，已修订）：生产代码事实（工作区核实）——`POST /api/refine/create`（scripts/server.mjs）只做候选检查并重置终止标记即返回，不创建任何运行记录；带运行编号的运行记录只在认领（`atb refine next` → refine-store 的 `i_nextRefineItemLoop`）时以 `reserved` 相位落账到 `runtime/refine/runs/<runId>/run.json`。故 create 后 `GET /api/scheduled-release/state` 的 activeRun 为 null——按已确认规格 SC-6 / SC-7（提醒判定以在途运行为准、activeRun 需携带 runId）本就不应弹提醒。修订采既有同域先例：`scripts/tests/ui/tasks/refine-panel.test.mjs` SC-TASK-REFINE-01 注释「运行态由运行账本推导」，在面板操作后直接播种 `runtime/refine/runs/<runId>/run.json`（phase 'reserved'、非终态、无批次编号）呈现「在途」。SC-6-01 的播种改为同款预留运行记录，轮询弹出与不重复弹断言逐字保留。

第二层（实现缺口，交开发修复，分析不改业务源码）：装配修订后用 `node --test` 复测 SC-SR-10 仍红（弹提醒断言 count 0≠1）。用例内探针实测（临时用例，跑后已删）：服务端 `GET /api/scheduled-release/state` 返回正确（`pending: true`、`activeRun: { kind: 'refine', runId: 'run-…' }`），但页面轮询从未发出该请求。根因（代码核实）：轮询提醒唯一调用点 `scripts/web/actions/board.mjs:373` 写作 `window.ATBActions.application?.scheduledRelease?.pollReminder?.()`，而 bridge.mjs 挂载的 `window.ATBActions.application` 是工厂对象 `{ createApplicationActions, createTestingDomain }`，`scheduledRelease` getter 挂在 `createApplicationActions(ports)` 返回的实例上（scripts/web/actions/application.mjs 的 scheduledReleaseInteractionActions，经 app.js 的 `f_applicationActions()` 惰性创建且从不回写工厂对象）——工厂对象上访问 `.scheduledRelease` 恒为 undefined，optional chaining 静默跳过，SC-6 轮询提醒路径在生产代码中不生效（SC-5 启动按钮路径走实例 getter 故正常）。开发修复方向：board.mjs:373 改经实例通道取定时发布域 action（与 SC-5 调用方同源），修复后 SC-SR-10 预期红转绿，断言无需再改。

## 具体用例

### SC-1 设置入口与默认配置

设置入口与默认配置：设置页左栏新增「定时发布」分区，点按切入单屏面板（沿用 REQ-20261031-001 既有面板机制）。面板展示三项：启用开关（默认开启）、发布周期（每 1 / 2 / 3 / 4 周，默认每 1 周）、触发时刻说明「每周六 09:00（看板所在机器当地时间）自动创建发布计划」（固定文案，不可编辑）。新增文案在 scripts/web/i18n.js 同步中英两语言。设置分区缺省（存量用户从未保存过本分区）按 enabled: true、intervalWeeks: 1 处理。

#### 正常流程

##### SC-1-01 设置页定时发布分区与默认配置

场景：从真实页面进入设置页，验证左栏入口、面板切入与默认配置回显（实现前红灯：左栏无该按钮）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/scheduled-release-req-20261210-013.test.mjs",
  "method": "testScheduledReleasePanelDefaults"
}
```

### SC-2 保存配置并持久化

保存配置并持久化：点「保存」后配置落盘到 <板根>/runtime/tasks/settings.json 的 scheduledRelease 分区（{ enabled, intervalWeeks }，与既有分区同口径局部合并保存），保存按钮就近反馈「已保存」；重新进入面板回显已保存值。周期超出 1～4 或非整数等非法值由服务端整体拒绝（见 SC-11），前端周期控件只提供 1～4 周（下拉/单选），开关只提供开 / 关。

#### 正常流程

##### SC-2-01 保存周期并持久化回显

场景：面板内改周期为每 4 周并保存，验证就近反馈、settings.json 落盘与重开面板回显（实现前红灯：面板不存在无法操作）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/scheduled-release-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseSavePersists"
}
```

### SC-3 到点自动创建发布计划

到点自动创建发布计划：功能启用时，触发点到点（检查落在触发分钟内）自动创建一个发布计划：纳入当时全部候选条目（含自动关联提交，创建走与「新建版本」相同的数据层与校验），版本号自动分配（既有 f_nextVersionNumber 口径），名称「定时发布 YYYY-MM-DD」（触发点当天日期），记录 by: 'scheduled-release'；创建结果留痕到 <板根>/runtime/scheduled-release/state.json（lastTriggerAt、lastCreatedBld）。同一时刻只创建一个；创建后用户按既有发布流程走「合并入 main → 发布」完成发布，本功能不代替任何人工发布动作。

#### 正常流程

##### SC-3-01 到点自动创建发布计划

场景：虚拟时钟推进到触发分钟（周六 09:00 当地时间）后经版本清单接口触发检查，验证自动创建的计划内容（候选条目 + 自动关联提交 + 名称 / 版本号 / by 标识）与留痕落盘（实现前红灯：无任何创建）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/scheduled-release-auto-create-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseAutoCreatesVersionAtTrigger"
}
```

### SC-4 周期节奏

周期节奏：周期 N 只改变触发稀疏度——自锚点起每 N 周的周六 09:00 各一个触发点（N=1 每周，N=4 每四周）；修改周期（或开关开→关→开）不重置节奏，下一个触发点仍按锚点与周期推算。

#### 正常流程

##### SC-4-01 双周节奏只在偶数周触发

场景：周期=每 2 周，依次推进到双周触发周六、奇数周周六、再一个双周触发周六，验证触发点只落在偶数周且各有留痕、奇数周完全不动（实现前红灯：留痕不更新）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/scheduled-release-auto-create-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseBiweeklyCadence"
}
```

### SC-5 启动 AI 分析 / AI 开发时弹出提醒

启动 AI 分析 / AI 开发时弹出提醒：存在未发布的定时发布计划时，用户在任务模块点击「AI 分析」或「AI 开发」任一面板的启动按钮（启动区「开始」，运行面板「启动新一轮」）→ 看板弹出「定时发布提醒」提示框：标题「定时发布提醒」，正文含计划编号与名称、建议文案「检测到定时发布计划尚未发布，建议先完成发布再继续」，按钮「去发布」（跳转发布模块版本计划）与「知道了」（仅关闭提示框）。提示框不改变启动结果：无论是否点击，任务照常创建与执行；提示框可随时关闭，不阻塞看板其他操作。

#### 正常流程

##### SC-5-01 启动 AI 分析前弹提醒且不阻塞

场景：种子未发布定时发布计划后从页面点击 AI 分析「开始」，验证提醒弹出（含计划编号与名称）、启动请求不被阻塞与「知道了」关闭（实现前红灯：对话框不存在）。AI 开发路径（「启动新一轮」）与本案同一判定与弹窗组件，未单独设例（见统计「未覆盖范围」）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseReminderOnLaunch"
}
```

### SC-6 在途运行检测提醒

在途运行检测提醒：看板外（Agent 会话直接认领等）启动的 AI 分析 / AI 开发运行开始后，看板轮询检测到在途运行且存在未发布的定时发布计划 → 同样弹出「定时发布提醒」。同一（计划, 运行）组合只弹一次（弹出记录按 计划编号:运行编号 持久在 localStorage），轮询多次、页面刷新都不重复弹；换一个运行（下一次执行）会再弹——频繁提示促使用户尽早发布。

#### 正常流程

##### SC-6-01 在途运行检测提醒且不重复弹

场景：播种一条预留（reserved）在途 AI 分析运行记录（等价看板外认领后的运行账本在账；修订依据见统计部分影响表——create 不落运行账，不能作为「在途」装配前提），推进页面轮询验证提醒弹出，再推进一轮验证同一（计划, 运行）不重复弹（实现前红灯：对话框不存在）。

修订后实测（2026-12-11，装配修订生效、断言未动）：SC-SR-10 仍红——轮询未发提醒状态请求，根因为生产实现缺口（board.mjs 轮询在工厂对象上取 scheduledRelease 得 undefined，见统计部分修订依据第二层），待开发修复后红转绿。2026-12-11 晚复核重跑仍红，红因不变（见统计部分复核记录）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseReminderOnInflightRun"
}
```

### SC-7 提醒状态查询

提醒状态查询：看板提供 GET /api/scheduled-release/state，返回 { pending, plan, activeRun }——存在未发布的定时发布计划时 pending: true 且 plan 携带 { id, name, createdAt }（取创建最新的一个）；同时返回当前在途的 AI 分析 / AI 开发运行 activeRun: { kind, runId }（kind 为 'refine' 或 'develop'，无在途运行为 null）。不存在未发布定时发布计划（无定时发布计划、计划已发布、计划已被删除）时 pending: false、plan: null。看板提醒判定（SC-5 / SC-6）以该接口为准，已发布 / 已删除的定时发布计划不再提醒。

#### 正常流程

##### SC-7-01 提醒状态查询与发布后消失

场景：分别种子未发布与已发布（带 release.confirmedAt）的定时发布计划，直调状态接口验证 pending / plan 载荷（实现前红灯：接口 404）。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseReminderStateQuery"
}
```

### SC-8 无候选条目不创建

无候选条目不创建：触发点到点但当时没有候选条目（没有待测试中已合入条目，或候选全部被其他版本占用）→ 不创建空计划（版本计划数据层本就要求至少一个条目），state.json 留痕跳过原因「无候选条目」，等下一个触发点。

#### 异常流程

##### SC-8-01 无候选条目不创建

场景：唯一条目为待接受（不在候选口径）时推进到触发点触发检查，验证不创建空计划且留痕「无候选条目」与已处理分钟（实现前红灯：留痕不更新）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseNoCandidatesSkips"
}
```

### SC-9 已有未发布定时发布计划不重复创建

已有未发布定时发布计划不重复创建：触发点到点但已存在未发布的定时发布计划 → 不再新建（避免计划与条目占用越积越多），state.json 留痕跳过原因并注明既有计划编号。

#### 异常流程

##### SC-9-01 已有未发布定时计划不重复创建

场景：种子一条未发布定时发布计划后推进到触发点触发检查，验证不新建、既有计划保持、留痕注明既有编号（实现前红灯：留痕不更新）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseDedupUnreleasedPlan"
}
```

### SC-10 错过触发点不补跑

错过触发点不补跑：触发分钟内看板服务未运行（或未轮询到该分钟），之后恢复时发现错过 → 不补建计划，state.json 留痕「错过跳过」，等下一个触发点（对齐定时测试任务「错过不补跑」既有口径；不补跑避免服务长时间停机后一次性补出大量计划）。

#### 异常流程

##### SC-10-01 错过触发点不补跑

场景：虚拟时钟停在触发点之后的周一（基线停在上一触发点），恢复后的检查应留痕错过并把错过分钟标记已处理，下一个触发点照常创建（实现前红灯：留痕不更新）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseMissedTriggerNotCaughtUp"
}
```

### SC-11 非法配置整体拒绝

非法配置整体拒绝：POST /api/tasks/settings 携带 scheduledRelease.intervalWeeks 不在 1～4（如 0、5、2.5、非数字）或 enabled 非布尔 → 返回 400 与可读错误说明，整个 scheduledRelease 分区不落盘（不产生半截配置），既有分区（refine / testing 等）不受影响；设置面板保存失败时就近展示失败原因，可修正后重试。

#### 异常流程

##### SC-11-01 非法周期整体拒绝

场景：页面控件无法表达非法输入，按服务契约经公开接口直发 intervalWeeks=5，验证 400 与可读错误、不落盘、既有分区不受影响（实现前红灯：服务端忽略未知分区返回 200）。

```code-ref-js
{
  "path": "scripts/tests/ui/setting/scheduled-release-req-20261210-013.test.mjs",
  "method": "testScheduledReleaseInvalidWeeksRejected"
}
```

## 未覆盖范围（如实说明）

- **AI 开发启动路径（「启动新一轮」#batchNext）的弹提醒**：与 AI 分析共用同一判定与弹窗组件（SC-5 规格同一项），本红灯套件只实测 AI 分析路径；开发实现后建议补 AI 开发路径的手动或后续用例验证。
- **页面刷新后不重复弹（SC-6 的 localStorage 持久化）**：本轮只验证同一页面会话内的不重复弹；跨刷新持久化待开发实现后补验。
- **提醒框「去发布」的跳转目标**：用例只断言按钮在位；跳转发布模块的导航为既有 setView 机制复用，未单独断言。
- **i18n 英文词条**：新增文案中英同步由既有 i18n 守护用例（scripts/tests/ui/i18n/）覆盖，本单不重复登记。
- **触发点的时区边界（跨时区迁移机器、夏令时）**：按错过 / 到点口径自然处理（SC-10），未造跨时区用例（本机当地时间口径下无稳定可复现的红灯场景）。
