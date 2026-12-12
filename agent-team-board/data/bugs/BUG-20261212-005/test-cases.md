# 测试用例 — BUG-20261212-005 定时发布错过触发点的留痕原因写准

> TDD 流程：分析阶段登记的红灯用例（功能未实现时断言失败），开发实现后跑绿。全部用真实页面 / 公开接口驱动生产逻辑，只控制环境边界（时钟、内存卷），不做源码字符串检查、不用占位断言。

## 用例统计

- **总数**：SC-01 共 1 条，为分析登记红灯用例（run-20261212-110457-c745 登记并在条目工作区真实执行：退出码 1、1 条失败，失败于预期 2 的目标断言）；豁免专用用例 1 项（EXPECT-02 为护栏行为，豁免理由见该节）。
- **预期行为覆盖**：EXPECT-01（SC-01）；EXPECT-02（豁免——护栏，由既有 REQ-20261210-013 用例回归守护）。
- **涉及文件**：`scripts/tests/ui/build/scheduled-release-skip-reason-bug-20261212-005.test.mjs`（ui 分区，1 法）。
- **入口与装配**：ui 用例经 lite 链装配（`atb serve` 启动、浏览器导航业务首页 `/`），经公开接口 `GET /api/build/state` 触发到期检查（tick 挂在该请求上、先于路由同步执行）并读取版本清单；环境边界用 litenvi-node——lite-timer 虚拟时钟经 node:module register hook 遮蔽注入 `scripts/lib/scheduled-release.mjs`（与 scheduled-release-skip-req-20261210-013 用例同型装配；模块随服务启动加载，加载时刻=虚拟纪元），lite-fs 内存卷承载设置分区 `runtime/tasks/settings.json` 与触发留痕 `runtime/scheduled-release/state.json`。helper 链：`i_openBoard` → `i_boardData` / `i_item`（条目播种）→ `environment.http.request`（公开接口）→ `environment.fs` / lite-fs（设置与留痕文件读写）。
- **用例影响（本轮首次分析新建，run-20261212-110457-c745）**：本单无既有条目用例，SC-01 为新增红灯用例。场景口径说明：能稳定做出「服务在运行但触发分钟内没检查到」的受控形态是「服务自模块加载（触发点之前）起持续运行 + 触发分钟内无任何看板请求 + 分钟后经接口发起检查」——定时发布模块无自排定时器、tick 只挂请求，虚拟时钟一步推进即可保证分钟内无检查，无需文件边界注入（与 BUG-20261211-005 的 cron 用例不同，后者需借配置不可读横跨触发分钟）；README 复现步骤覆盖的「重启后补判」形态现行文案碰巧与事实相符，做不出红灯，不作为红灯场景。既有用例无修改、无删减：REQ-20261210-013 的 SC-SR-06/07 断言的「无候选条目」「已有未发布的定时发布计划」两条跳过原因是如实陈述、不在本单修改范围；SC-SR-08（错过场景）只断言 reason 含「错过」，修复后「服务启动前已错过，跳过不补跑」仍满足，无需修订。
- **当前红绿**：SC-01 登记时真实执行失败于目标断言（预期 2，`ERR_ASSERTION`：实际原因为「错过触发点（2026-12-12T01:00:00.000Z），服务未运行期间错过，跳过不补跑」，与服务全程运行相悖；预期 1 的不变行为断言全部通过）；实现修复后预期转绿。
- **执行命令**：`node --test scripts/tests/ui/build/scheduled-release-skip-reason-bug-20261212-005.test.mjs`（登记时 1 失败于预期 2——红灯）；lint：`npx eslint scripts/tests/ui/build/scheduled-release-skip-reason-bug-20261212-005.test.mjs`（0 错 0 警）。
- **关联既有回归（EXPECT-02 护栏，不登记）**：`node --test scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs`、`node --test scripts/tests/ui/build/scheduled-release-auto-create-req-20261210-013.test.mjs`、`node --test scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs`；开发实现后照常通过并跑 `npm run lint`。

## 具体用例

### EXPECT-01 错过跳过留痕的原因按实际情形写准

完整规格：正常流程：触发分钟过后才检查到时，留痕原因如实区分情形，文案口径与 BUG-20261211-005 EXPECT-01 修复后一致——进程（模块）加载时刻晚于触发分钟结束（重启后补判），写「服务启动前已错过，跳过不补跑」；进程加载时刻不晚于触发分钟结束（服务从加载起持续存活，本次检查就是它发出的），写「服务运行中未在触发分钟内检查到，跳过不补跑」；加载时刻取不到（防御分支，正常不会发生），写中性表述「超过触发分钟才检查到，跳过不补跑」。任何形态都不写「服务未运行」这种未经验证的断言。异常与边界：跳过不补跑的行为本身不变；`lastSkip.at`、`lastHandledMinute` 推进等其余字段形态不变；既有另外两条跳过原因与成功创建路径不变；旧留痕不改写。可观察判定：`agent-team-board/runtime/scheduled-release/state.json` 的 `lastSkip.reason` 字段与实际情形一致（页面与 `/api/scheduled-release/state` 均不下发该字段，不涉及界面与 i18n）。

验证路径：真实看板服务 + 公开接口触发到期检查 + lite-timer 虚拟时钟（纪元早于触发点=模块加载早于触发分钟、服务全程运行），从 `runtime/scheduled-release/state.json` 的 `lastSkip.reason` 独立读取留痕事实。本单背景现象（服务在运行、留痕却写「服务未运行」）的可执行形态即本用例场景；README 复现步骤的「重启后再请求」形态现行文案碰巧为真，不作为红灯场景（见用例统计「用例影响」）。

现状红灯形态：现行实现对一切「触发分钟已过才检查到」的情形固定写「服务未运行期间错过，跳过不补跑」（`scripts/lib/scheduled-release.mjs` 的 `i_scheduledReleaseTick` 错过分支），与「服务在运行、触发分钟内没有请求」的实际情形相悖，预期 2 断言失败。

##### SC-01 服务运行中错过定时发布触发点时留痕原因不断言服务未运行

- 前置：lite 世界一条已提交条目（不构成候选，避开创建分支干扰）；虚拟时钟固定纪元 2026-12-11（周五）08:00 本地时间——`scheduled-release.mjs` 随服务启动加载，加载时刻=纪元，早于触发分钟结束；设置每 1 周，留痕基线 `lastHandledMinute` 已处理到 12-05 09:00。
- 操作：虚拟时钟一步推进到周六 09:05（跨过触发分钟，模块无自排定时器、分钟内无任何请求与检查）→ 经 `GET /api/build/state` 发起检查（tick 先于路由同步执行并留痕）。
- 预期 1（行为不变）：不创建任何 by=scheduled-release 计划（错过不补跑）；`lastSkip` 留痕落盘，`lastHandledMinute` 推进到错过的触发点 12-12 09:00。
- 预期 2（本单新行为，登记时红灯）：留痕原因保留错过语义且不得包含「服务未运行」——服务自触发点前持续运行（纪元早于触发分钟、接口应答 200），应写明实际情形（服务运行中未在触发分钟内检查到）或用中性表述。
- 现状：预期 2 失败，实际原因为「错过触发点（2026-12-12T01:00:00.000Z），服务未运行期间错过，跳过不补跑」（红灯；预期 1 全部通过）。

```code-ref-js
{"path":"scripts/tests/ui/build/scheduled-release-skip-reason-bug-20261212-005.test.mjs","method":"testScheduledReleaseSkipReasonReflectsRunningService"}
```

### EXPECT-02 触发与留痕行为不变

完整规格：正常流程：触发分钟内检查到，照常装配候选并创建计划或按既有口径留痕跳过；错过照常跳过不补跑，并把错过的触发点标记已处理（`lastHandledMinute`）。异常与边界：文案调整不得改变 `lastHandledMinute` 语义、不新增留痕文件、不引入页面展示变化，也不得让到期检查变慢。可观察判定：既有 REQ-20261210-013 用例（含错过场景 SC-SR-08「错过触发点不补跑」）照常通过。

豁免专用用例：护栏行为——「触发分钟内检查到照常创建 / 按既有口径留痕跳过」「错过跳过不补跑并把触发点标记已处理」由既有 REQ-20261210-013 用例回归守护（护栏用例不登记），关联回归命令见「用例统计」；SC-01 的预期 1 同时守护「错过留痕照常落盘、lastHandledMinute 推进、不补建计划」的不变行为。文案调整不新增文件、不改检查频次，无需专用用例。
