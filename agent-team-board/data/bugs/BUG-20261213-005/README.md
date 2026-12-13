# BUG-20261213-005 浏览器资源回归用例读取已退役的时钟模块，导致全量测试中断该文件

- 状态：submitted（待人工接受）
- 归属：独立 Bug
- 创建：2026-12-13T07:25:55.533Z
- 引入来源：REQ-20261208-006（界面测试的时钟统一到 page.clock、退役 lite-browser-timer；退役时未同步修订 REQ-20261208-005 浏览器资源用例对已退役模块文件的顶层读取）

## 问题现象

BUG-20261213-002 全量复测中，`scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs` 在加载阶段读取 `node_modules/litenvi-node/scripts/lite-browser-timer.mjs`，报 ENOENT，文件进程退出 7，文件内 3 条用例全部没有执行（证据：`runtime/dispatch/fulltest-2026-12-13T06-17-07-380Z.log` 第 5843 行起的加载错误与 `not ok 180 … exitCode: 7`）。本地单文件复跑 `node --test` 同样在加载期崩溃（已复现事实，与全量日志一致）。

这个文件是 REQ-20261208-005 留下的浏览器资源守护：剪贴板与事件观察门面的 import map 接线与原样回源、白名单不暴露表外依赖、依赖缺失按模块可诊断且恢复后回源完整。读取 lite-browser-timer 文件只是它当年故障注入装配的遗留依赖。REQ-20261208-006 已退役该资源（litenvi-node 1.2.0 已删除模块文件，import map 与服务端白名单同步移除），守护文件却因仍读取它而整体崩溃——`ui/tasks/browser-timer.test.mjs` 的迁移注释明确说「同源白名单与故障可诊断的通用约束由本文件继续守护」，即这些断言当前全部失效。后果：全量测试该文件中断（退出码 7 计入 BUG-20261213-002 的 22 项失败），且浏览器资源的安全与回源守护处于无人看守状态。

## 复现步骤

1. 准备环境与数据：agent-team-board 仓库（dev 或本条目工作区均可），依赖锁定 litenvi-node 1.2.0——`node_modules/litenvi-node/lite-browser-timer.mjs` 已不存在（`ls` 确认），无需任何业务数据。
2. 从真实入口执行操作：`node --test scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs`（全量 `npm test` 同样触发该文件）。
3. 记录出现问题的位置及结果：模块加载阶段（文件第 23 行 `readFileSync`）抛 `Error: ENOENT: no such file or directory, open '…/node_modules/litenvi-node/scripts/lite-browser-timer.mjs'`；文件级结果 `not ok … failureType: 'testCodeFailure'`、`exitCode: 7`，文件内 SC-RES-01/02/03 三条用例均未执行。

## 预期行为

### EXPECT-01 用例文件在锁定的依赖版本下正常加载并执行，现行资源守护断言保留

文件不再读取已退役的 lite-browser-timer 模块文件，加载阶段无 ENOENT；文件内三条既有守护用例（SC-RES-01 回源接线、SC-RES-02 白名单约束、SC-RES-03 故障可诊断恢复）全部真实执行且通过，断言口径不变——剪贴板与事件观察模块仍按 import map 映射、原样回源（内容逐字节一致、JS MIME、no-store）、表外路径 404、模块地址 POST 405、缺失 500 按模块给文案、恢复 200 内容完整。判定条件：`node --test scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs` 退出码 0、TAP 显示 3 条用例全部 `ok`。

### EXPECT-02 已退役的 lite-browser-timer 资源地址按表外路径 404

GET `/vendor/litenvi-node/lite-browser-timer.mjs` 返回 404，不回源任何依赖内容（REQ-20261208-006 SPEC-02 的退役口径）。该行为已有 REQ-20261208-006 的退役守护用例覆盖；本单把它并入本文件 SC-RES-02 的白名单表外路径检查，作为同一断言组的守护强化（当前实现已满足）。判定条件：页内直接 GET 该地址状态码 404，且退役守护用例与本文件白名单检查均通过。

### EXPECT-03 依赖故障注入装配不再依赖已退役模块

「依赖缺失」场景的构造不再读取/写回 lite-browser-timer 文件；换卷窗口经 pageClock 统一入口冻结页面轮询（轮询已改原生 setInterval，原生定时器不受 lite-fs 卷替换影响，冻结后窗口内不产生轮询读写）。判定条件：SC-RES-03 在锁定依赖版本下稳定执行，缺失态 500 文案与恢复态 200 回源断言全部通过，多次连跑结果一致。

### 界面展示

不涉及界面改动：本单修复的是测试文件自身的装配失效，看板页面的布局、控件、交互路径与状态反馈全部维持 REQ-20261208-006 完成后的现状，改的只是页面代码之外测试对时间的控制办法与资源守护用例的装配，因此不提供 ui-demo.html 演示。

### 验收说明

- 修复合回后：单文件测试退出码 0（EXPECT-01/03），`npm run lint` 0 错误 0 警告；两个退出码是本单的交付证据。
- 全量测试结果在 BUG-20261213-002 汇总，本单只保证该文件不再中断全量运行。
- 只改测试装配，不改任何生产代码与断言口径；已退役路由 404 同时保留 REQ-20261208-006 退役守护用例的双覆盖。
