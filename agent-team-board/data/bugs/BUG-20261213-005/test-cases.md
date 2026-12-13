# 用例 — BUG-20261213-005 浏览器资源回归用例读取已退役的时钟模块，导致全量测试中断该文件

## 用例统计

- 总用例数：3，全部承载在本单修订的既有守护文件 `scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs`，不新增测试文件。
- 用例与预期行为对应：
  - EXPECT-01（文件恢复可加载执行）：SC-01；
  - EXPECT-02（已退役地址按表外路径 404）：SC-02；
  - EXPECT-03（故障注入不再依赖已退役模块）：SC-03。
- 执行命令（本仓库 litenvi-node v2 口径，只跑静态检查与本单关联用例）：
  - 静态检查：`npm run lint`
  - 关联用例：`node --test scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs`
- 本单不登记 code-ref-js 引用块（分析回执按「无红灯用例」声明交人工核对），用例位置以文件与方法名给出；方法名保持与 REQ-20261208-005 用例文档既有登记一致，不破坏那边的引用解析。

### 用例影响（修订说明）

REQ-20261208-006 退役 lite-browser-timer 时删除了依赖包内模块文件，未同步修订本文件对它的顶层读取；本单修订测试装配使文件恢复可加载，不改任何生产代码与断言口径。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-RES-01 页面按包名加载剪贴板与事件观察门面且资源原样回源 | `scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs` 的 `test_SC_RES_01_页面按包名加载剪贴板与事件观察门面且资源原样回源` | 无行为变化，断言口径不变 | 无断言变化；文件从「加载即崩溃」恢复为可执行 | 保留断言，间接修复（删除连带的顶层 timer 读取，EXPECT-01） | `node --test scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs` |
| SC-RES-02 资源白名单不暴露表外依赖且模块地址不接受写请求 | 同文件 `test_SC_RES_02_资源白名单不暴露表外依赖且模块地址不接受写请求` | EXPECT-02：已退役地址并入表外路径检查（404） | 非白名单路径清单新增 `/vendor/litenvi-node/lite-browser-timer.mjs`（当前实现已 404，属守护强化而非新行为） | 修改：清单加一项；其余断言不变 | 同上 |
| SC-RES-03 模块缺失返回可诊断服务错误且恢复后原样回源 | 同文件 `test_SC_RES_03_模块缺失返回可诊断服务错误且恢复后原样回源` | EXPECT-03：故障注入装配不再依赖已退役模块 | 删除「把定时器模块源码写回卷内」装配（周期 gate 清理配对已随 REQ-20261208-006 退役）；打开看板改经 pageClock 统一入口冻结原生 setInterval 轮询，换卷窗口不再有页面轮询读写 | 修改：装配去 timer 化 + pageClock；500/恢复断言不变 | 同上 |

### 本单为什么没有红灯用例

- 被修复的对象是测试文件自身的装配失效（加载期 ENOENT，整文件崩溃），生产实现（`scripts/lib/browser-timer-resource.mjs`、import map、页面代码）在 REQ-20261208-006 已正确迁移，无行为变更需要红灯驱动。
- EXPECT-02 的 404 行为已有 REQ-20261208-006 的退役守护用例（`scripts/tests/ui/tasks/browser-timer-retire-req-20261208-006.test.mjs` 的 `testBrowserTimerResourceRetired`）在守护；本文件把它并入白名单检查属护栏强化，按「护栏用例不登记」口径不重复登记。
- 修复后的核验 = 文件可加载、三条既有守护断言在锁定依赖版本（litenvi-node 1.2.0）下真实执行且通过、`npm run lint` 0 错 0 警——属「确无红灯用例」情形，随回执带 `--no-red-tests` 声明交人工核对。

## 具体用例

### EXPECT-01 用例文件在锁定依赖版本下正常加载并执行，现行资源守护断言保留

#### 正常流程

##### SC-01 三个守护用例恢复真实执行且全部通过

- 对应预期行为：EXPECT-01。
- 前置数据：空看板（夹具默认内存卷）；依赖锁定 litenvi-node 1.2.0（不含 lite-browser-timer.mjs）。
- 真实入口操作：`node --test scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs`。
- 明确预期：文件级结果 `ok`，SC-RES-01 / SC-RES-02 / SC-RES-03 三条用例全部执行且通过；修复前该文件加载即 ENOENT（exitCode 7，零用例执行）。
- 独立观测：node:test 的 TAP 文件级 `ok` 与通过计数、进程退出码 0。
- 实际文件/方法：同上表三条具名用例。

### EXPECT-02 已退役的 lite-browser-timer 资源地址按表外路径 404

#### 正常流程

##### SC-02 白名单检查覆盖已退役地址

- 对应预期行为：EXPECT-02。
- 前置数据：空看板，看板首页已打开（import map 仅映射剪贴板与事件观察两模块）。
- 真实入口操作：经页面同源请求通道 GET `/vendor/litenvi-node/lite-browser-timer.mjs`。
- 明确预期：404，不回源任何依赖内容；与目录穿越、`package.json`、`lite-fs.mjs` 等表外路径同一断言组。
- 独立观测：响应状态码断言（页内 fetch）。
- 实际文件/方法：`test_SC_RES_02_资源白名单不暴露表外依赖且模块地址不接受写请求`。
- 备注：该行为同时由 REQ-20261208-006 退役守护用例覆盖，本处为白名单视角的护栏强化。

### EXPECT-03 依赖故障场景不再依赖已退役模块，缺失可诊断且恢复后回源

#### 正常流程

##### SC-03 换卷构造依赖缺失：缺失 500 可诊断、恢复后 200 回源完整

- 对应预期行为：EXPECT-03。
- 前置数据：空看板，经 pageClock 统一入口打开（页面时钟预装并暂停，原生 setInterval 轮询被冻结）；lite-fs 卷替换为不含依赖模块的内存卷（仓库根下除 node_modules 外留真实盘），本例结束卸载。
- 真实入口操作：经页面同源请求通道 GET 两个模块地址（缺失态）；把剪贴板模块源码写回卷内后再 GET（恢复态）。
- 明确预期：缺失态两地址分别 500，文案 `browser clipboard unavailable` / `browser events unavailable`（按模块可定位、不泄露磁盘路径）；恢复态 200 且内容与依赖包内文件逐字节一致。
- 独立观测：响应状态码、响应体文本、与模块顶层从真实盘读取的源码对照。
- 实际文件/方法：`test_SC_RES_03_模块缺失返回可诊断服务错误且恢复后原样回源`。
