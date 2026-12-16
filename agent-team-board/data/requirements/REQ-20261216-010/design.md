# 设计 — REQ-20261216-010 浏览器标签栏标题去掉智能体团队看板，改为显示项目名

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

Status Board 网页的浏览器标签页标题此前固定为「智能体团队看板」（英文界面经翻译层显示「Agent Team Board」），多项目同开时分不清标签页。本单把标题改为「ATB · 项目名」（beta 模式末尾附加「 beta」），无选中项目时只有「ATB」。规格与用例见 [README.md](./README.md) 与 [test-cases.md](./test-cases.md)。

## 方案

**开源选型（REQ-20260909-015）**：本单为前端标题文案与绘制链路的既有实现内改动，无新引入第三方库，不创建 licenses.md。

### 标题绘制链（唯一路径不变，均在既有文件内）

标题仍由 `scripts/web/i18n.js` 的 `f_paintTitle` 唯一绘制，组成三段：

1. **品牌短名**：固定「ATB」（不再按语言取词——SPEC-03 语言无关，原 `baseTitle` 捕获与 `f_t(baseTitle)` 翻译形态取消）。
2. **项目名段**：新增模块态 `titleProject`，非空时拼「 · 」（间隔号前后各一个半角空格）；null 时无该段、无悬挂分隔（SPEC-04）。新增 `f_applyTitleProject(project)`：空值归一为 null、同值幂等不重绘。
3. **beta 字样**：沿用 REQ-20261210-007 的 `titleBetaActive` / `f_applyTitleBeta` 口径（健康结论驱动、失败回退、恢复还原）。

### 同步通道（一个事件、两种载荷）

`scripts/web/app.js` 的 `f_renderBetaTitle(health)` 仍是注册表重拉回调点的唯一派发函数，`atb:beta-mode` 事件的 detail 扩展为 `{ beta, project }`：project 由 `f_shortProject(state.project)` 取路径末段（与顶栏切换器同源，README 交接锚点），未选中项目为 null；`health=null`（读取失败）时 beta=false、项目段保留当前项目（SPEC-05）。i18n.js 的事件监听里先后应用 beta 与项目段——两段各自幂等，任一变化都会触发重绘且不洗掉另一段。

对「无注册表重拉随行的项目变化」新增 `f_renderProjectTitle()`：只派发 `{ project }`（不含 beta），翻译层不动 beta 字样开关——beta 结论仍以最近一次健康回包为准。接入点两条：

- **boot 项目落定**（`scripts/web/actions/app.mjs`）：`refreshHealth()` 的注册表重拉早于 `resolveInitialProject` 落 `state.project`，项目落定后按同一健康载荷补一次 `renderBetaTitle(h)`（与既有 `renderFeedbackEntry(h)` 同位同型），标题收敛「ATB · 项目名」。
- **移出最后一项进无项目空态**（`scripts/web/actions/project.mjs` `f_resetToNoProject`）：components 契约新增可选 `renderProjectTitle()`，当前项目清空后标题项目名段同步收敛（beta 字样不动）。

`application.mjs` 的 ports 解构与 `projectComponents()` 契约各补一行透传；`project.mjs` 的 `f_refreshProjectRegistry` / `f_resetToNoProject` 契约注释同步更新。

### 静态标题

`scripts/web/index.html` 的 `<title>` 改为「ATB」（启动首帧形态，SPEC-04）。

### 项目变化路径覆盖核对

boot 落定、面板切换 / 顶栏切换器（先改 state.project 再注册表重拉，绘制时已就绪）、初始化 / 导入落位（经 switchProject → 注册表重拉）、错误占位重试（refreshHealth）都经上述两条链收敛；移出当前项目自动切剩余首项经 switchProject 同链路。

## 风险与边界

- 页内顶栏品牌 h1「智能体团队看板」、beta 徽标、CLI 用法文案不在本单范围，一律未动；i18n 词典「智能体团队看板」条目保留（品牌区翻译仍需要）。
- 标题不再进入翻译层取词，语言切换仅重绘不变形（SPEC-03）；「ATB」与项目名中英文同形。
- 项目名超长由浏览器自行截断，前端不做省略（SPEC-01 约定）。

## 实施记录（dev-11，2026-12-16）

- 改动文件：`scripts/web/i18n.js`（标题三段绘制 + f_applyTitleProject + 事件 detail.project 消费）、`scripts/web/app.js`（f_renderBetaTitle 携带项目段 + 新增 f_renderProjectTitle + ports 接线）、`scripts/web/actions/application.mjs`（ports 解构与 projectComponents 透传）、`scripts/web/actions/app.mjs`（boot 项目落定补绘）、`scripts/web/actions/project.mjs`（f_resetToNoProject 补绘 + 契约注释）、`scripts/web/index.html`（静态 title「ATB」）。
- 验证：`npm run lint` 通过（0 错误 0 警告）；`node --test scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs` 7 例中 6 例通过（SC-01 / SC-02 / SC-03 本单专属 + REQ-20261210-007 修订后的 3 例回归）。
- **SC-04 未过，交回分析（非实现缺口）**：该例以「空项目注册表」为环境前提，但 beta serve 下服务端对空注册表有既有「空表播种」行为（`scripts/server.mjs` `f_defaultProjectRoot`，330-340 行）：把 serve 启动目录（内存卷 /mock）登记为默认项目并随 /api/health 返回，注册表随之非空，选择器落「mock」而非「暂无项目」，当前项目永不为空，标题按规格带项目名段。按既有口径，无项目空态只有启动目录在注册表 removed 清单时才保持（server.mjs 336 行「启动目录已被用户移出：保持空态，不回播」）。该例的静态 `<title>`「ATB」半程已通过；建议分析修订环境输入（如注册表 `removed` 含 serve 启动目录 /mock）后重新登记红灯并派发。按「不得删改已确认用例换取通过」未动用例文件。

## 分析修订记录（refine-27，2026-12-16，run-20261216-200157）

- **SC-04 前提已修订（规格不改，只改用例）**：交回说明建议的「removed 含启动目录」注册表虽能让服务端保持空态，但该启动形态下启动横幅无兜底——`scripts/server.mjs` `f_onListening`（4284-4285 行）对 null 默认项目直接 `i_dataDirFrom` 抛 TypeError，serve 起不来（dev 既有问题：本分支 `server.mjs` / `core-base.mjs` 相对 dev 零改动，git diff 核实；默认模式启动目录是 agent-team-board 本体时同样崩溃）。故 SC-04 改为运行期到达空态：注册表唯一项目即 serve 启动目录 /mock，经「管理项目」面板「移出」落入空态（removed 保持、不回播），这也是用户真实操作路径。
- **修订后 SC-04 实测红灯，缺口在本单实现自身**：空态标题为「ATB」、beta 字样丢失，违反 SPEC-04「beta 模式为『ATB beta』」。根因：`scripts/web/i18n.js` 的 `atb:beta-mode` 监听（约 3793-3795 行）对任何载荷都执行 `f_applyTitleBeta(!!(e.detail && e.detail.beta))`，而移出唯一项目走的补绘链 `f_renderProjectTitle`（app.js）按本设计只带 project 不带 beta——缺键被当成 beta=false，与本文件「同步通道」节「翻译层不动 beta 字样开关」及 SPEC-05「beta 只随健康结论开合」相悖。**修复口径（交开发，一行）**：监听里仅当载荷含 beta 键（`'beta' in e.detail`）时才应用 `f_applyTitleBeta`。复测命令：`node --test scripts/tests/bin/tasks/serve-project-title-req-20261216-010.test.mjs`。
- **复测结论**：修订后单跑 3 次 + 与 serve-beta-title-req-20261210-007 并行 1 次，SC-01～03、007 回归 3 例全绿，SC-04 稳定复现同一断言失败（标题「ATB」）；`npm run lint` 通过（0 错误 0 警告）。启动横幅 null 兜底为遗留问题，交人工决定是否另行登记。
