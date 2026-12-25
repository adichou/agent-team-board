# 设计 — REQ-20261219-004 增加发布模块的特性开关，标准模式默认为关，调试模式默认为开

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

看板顶栏「发布」模块面向「用 ATB 发布自己产品」的场景；看板有两种启动形态（`scripts/lib/launch-mode.mjs`，REQ-20261206-002）：标准模式（`default`，命令安装启动）与调试模式（`beta`，源码启动），结论已随 `/api/health` 的 `mode` 下发页面。本单为发布模块加一个特性开关：未显式选择时按形态给默认（标准关、调试开），用户可在设置页显式切换并持久保存。

## 方案

**结论：前端特性开关，显式选择优先，未显式选择按模式默认；开关是本机界面偏好，存浏览器 localStorage，不进看板数据、不新增服务端接口。**

1. **默认值来源（单一事实源）**：只按 `/api/health` 的 `mode` 计算默认（`default`→关、`beta`→开），前端不重复实现启动形态判定；服务端判定失败已按 `default` 兜底。
2. **存储契约**：`localStorage` 键 `atb.moduleFlags.build`，值 `'on'` / `'off'`；键不存在 = 跟随模式默认。选 localStorage 而非看板设置文件的理由：模块可见性是本机界面偏好（与语言、排序记忆同族），看板数据目录按项目隔离而模块导航是跨项目壳层，落盘会造成跨项目不一致。
3. **收口点（单一守卫）**：所有到达发布模块的通道（顶栏页签、`?view=build` 深链、搜索版本命中、定时发布提醒「去发布」）最终都汇入导航渲染与 `setView('build')` 两处：
   - 导航按开关状态决定是否渲染「发布」页签（DOM 不渲染，非隐藏占位）；
   - `setView` 对 `'build'` 加守卫：开关关闭时按未知模块同口径回落 `'status'`（沿用 `VIEWS` 白名单回落机制）。
   守卫只挡「进入视图」，不拦发布模块 API 与 CLI——避免误伤 atb 命令与既有自动化。
4. **设置页分区**：左栏新增「模块开关」分区（面板 id `settings-modules`），开关项「发布模块」（`[data-module-flag="build"]`），标注默认口径「标准模式默认关，调试模式默认开」；切换即时生效（写 localStorage + 重渲染导航 + 停在发布模块时回落需求模块），localStorage 写入失败开关回弹并提示，不假成功。
5. **开源选型**：本单为既有界面行为开关，无新增外部依赖，不涉及开源库引入（无合适库、引入成本高于自研开关判断本身）。

### 影响面

- `scripts/web/index.html`：静态「发布」按钮改为由应用按开关渲染。
- `scripts/web/app.js`：导航渲染按开关过滤；设置分区装配新增面板；i18n.js 中英词条同步。
- `scripts/web/actions/app.mjs`：`setView('build')` 守卫回落；开关切换动作。
- 测试装配：`scripts/tests/lib/lite-board.mjs` `i_openBoard` 新增 `storageSeed`（加载前注入 localStorage）与 `env` 透传（注入 `ATB_MODE`）；`scripts/tests/lib/lite-build-util.mjs` `i_openBuild` 缺省显式开启发布模块（全部发布模块 UI 用例单点修订）。
- 直接点「发布」页签 / 断言导航结构的 8 个既有用例逐个修订（清单见 test-cases.md 影响说明）。

## 风险与边界

- **不改变发布模块功能本身**：开关只控可见性，SPEC-06 明确开启时与现状一致；后端接口、CLI 命令不受守卫影响。
- **显式选择即最终口径**：调试模式用户显式关闭后保持关，不随每次启动回退到默认；如人工希望改为「每次启动按模式重置」，复核时指出，规格与用例随之修订。
- **待确认**：无（模式对应关系由 `launch-mode.mjs` 现有口径直接得出）。

## 交回修订（2026-12-19，开发侧第 1 次交回分析）

开发侧实测发现方案未动、用例装配与刷新预期两处写错，修订依据（细节与复核结果见 test-cases.md「交回修订记录」）：

1. **调试模式装配**：`env` 透传 `ATB_MODE=beta` 到不了 `/api/health`——serve 经安装包装器启动时包装器注入 `--via-wrapper`，模式判定口径②直接判 `default` 并覆写守护进程 env。装配改为：`env.ATB_MODE` 注入时 lite-board 按源码启动形态起 serve（serve 自行判得 beta），不经安装包装器；未注入时维持既有安装包装器形态。2026-12-24 再分析细化：直启目标不能落在共享装配函数里指向 `scripts/atb.mjs`——bin 分区既有用例经 `i_openBoard` / `i_ensureServer` 共享本装配，入口检查（`atb/no-undeclared-entry-in-test`）会对「不在 bin 声明块、也不在测试目录内」的驱动目标报错（实测 10 个 bin 用例文件 36 处）。改为经测试装配中继 `scripts/tests/lib/serve-source-relay.mjs`（位于 `scripts/tests/` 内，入口检查按测试装配目标放行）：中继在世界内转启真实 `scripts/atb.mjs serve`，stdout / stderr / 退出码原样中继，生产源码完整真实执行；细节与复核见 test-cases.md「再分析修订记录（2026-12-24）」。
2. **刷新预期**：SC-05 / SC-06 刷新后不等 `#reqView`——REQ-20260910-001 视图快照恢复（sessionStorage）会让刷新后停在刷新前的设置模块；改为等待 `#settingsView` 落位，断言仍覆盖「显式选择持久化并覆盖模式默认」的原规格目标。
