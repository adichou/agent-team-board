# 设计 — BUG-20261204-010 设置页上架目标分区读取与保存全部不可用（release 域被删后残留调用）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261201-005（提交 3d417870「删除已隐藏的讨论（含条目讨论纪要）、文件、营销、发布、增长数据各模块的代码、文档和测试用例」）。
- 归因依据（git 记录核实）：该提交删除了 `scripts/web/actions/release.mjs`（连同其中的 `f_fetchPublishConfig` / `f_savePublishConfig` 两个薄壳），并把 `scripts/web/actions/bridge.mjs` 的挂载对象从 `window.ATBActions` 中摘除 `release` 域；同提交修改了 `settings.mjs` 但未处理其中对 `window.ATBActions.release.*` 的两处残留调用。设置页「官网配置」分区同轮已改为直接调用通道（`homepageRepo.mjs` 内 `i_fetchApi('/api/build-publish/config')`），「上架目标」分区漏改。

## 根因分析

`scripts/web/actions/settings.mjs` 两处残留调用（当前工作区行号）：

1. `loadReleaseTargetSettings`（第 142 行）：`const r = await window.ATBActions.release.fetchPublishConfig({ state });`
2. `saveReleaseTargetSettings`（第 281 行）：`const r = await window.ATBActions.release.savePublishConfig({ state: { project } }, { releaseTarget: rt.value });`

`bridge.mjs` 现挂载域为 `{ application, app, project, board, items, holds, tasks, confirms, settings, git, dispatch, build, commands }`，无 `release`。因此 `window.ATBActions.release` 为 `undefined`：

- 读取：属性访问 `undefined.fetchPublishConfig` 抛 TypeError，被本地 try/catch 捕获后写入 `rt.error`（用户看到脚本错误文案）；`rt.loaded` 永不置真 → `releaseTargetPresentation().disabled` 恒真 → 单选与保存按钮恒禁用。请求根本发不出去。
- 保存：入口按钮恒禁用，保存逻辑不可达；即使触达也会抛同类 TypeError。
- 服务端无恙：`/api/build-publish/config` GET/POST 合同完好（`scripts/lib/build-publish-api.mjs`），官网配置分区同接口读写正常，证明缺陷纯在前端通道。

## 方案

**开源选型（REQ-20260909-015）**：本单是把两处调用接回既有通道的修复，不引入任何新依赖，无需 licenses.md；无合适/必要引入开源库（修复对象是本项目自有前端 action 通道）。

**推荐方案：改走 settings.mjs 既有直接调用通道（不恢复 release 域）**

把两处 `window.ATBActions.release.*` 调用改为模块内直接 `i_fetchApi('/api/build-publish/config', …)`（该文件已 `import { i_fetchApi } from './http.mjs'`，同文件的覆盖率/开发测试规范读取就是这一口径；官网配置控制器 `homepageRepo.mjs` 对同一接口也是直接调用）：

- 读取：`i_fetchApi('/api/build-publish/config', {}, state.project)`——与被删薄壳 `f_fetchPublishConfig(components)` 行为逐字等价（薄壳内部就是这个调用，`components.state.project` 同源）。
- 保存：`i_fetchApi('/api/build-publish/config', { method: 'POST', body: { releaseTarget: rt.value } }, project)`——与被删薄壳 `f_savePublishConfig({ state: { project } }, { releaseTarget: rt.value })` 等价。
- 收敛逻辑（seq 换代、忙态归属、错误文案前缀「上架目标读取失败：」/「保存失败：」、回显 `projectReleaseTarget` / `ascConfigured`）全部保持不变——本单只换通道，不改任何状态机行为。

选择理由：REQ-20261201-005 已整体退役发布域，恢复 `release.mjs`（497 行文件仅为两个薄壳复活）或重新挂载 `release` 域都会让已删除的域半复活，与「删除已隐藏模块」的源单意图冲突；直接调用与同页官网配置分区口径一致，改动面最小（仅 settings.mjs 两行调用）。

**备选方案（不推荐，仅供对照）**：恢复 `release.mjs` 中两个薄壳并在 bridge.mjs 重新挂载 `release: { fetchPublishConfig, savePublishConfig }`。可行但违背源单删除意图，且留下一个只有两个方法的域对象，后续维护者难以判断该域的完整边界。

## 风险与边界

- **行为合同不变**：GET/POST 端点、载荷、project 查询参数、响应收敛字段（`projectReleaseTarget` / `ascConfigured`）均与修复前一致；6 个既有失败用例（SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02）修复后应整体转绿，作为回归保护。
- **不触碰**：服务端接口、bridge.mjs 其他域、面板视图与状态机（`app.js` 的 `f_releaseTargetSettingsHtml` / `f_bindReleaseTargetSettings` 不动）。
- **验证口径**：test-cases.md 的 SC-RT-01 / SC-RT-02 为本单红灯用例（当前红灯，修复后转绿）；既有 6 例保留原预期不改断言。
