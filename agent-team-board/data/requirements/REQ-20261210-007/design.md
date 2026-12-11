# 设计 — REQ-20261210-007 beta 模式的网页标题要加上beta 字样

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 实施记录（2026-12-11，dev-loop）

**实现方式**：标题 beta 字样与健康徽标共用同一健康结论、同一回调点（`scripts/web/actions/project.mjs`
`f_refreshProjectRegistry` 的注册表重拉回调，boot 首屏与项目切换都经此通道），共改四个文件、无新增依赖：

1. `scripts/web/app.js`：新增 View 回调 `f_renderBetaTitle(health)`——`health.mode=beta` 时派发
   `atb:beta-mode` 事件（`detail.beta` 布尔），default / 读取失败（health=null）派发 false 回退。
   **不引用翻译机制**（既有用例 W1c「app.js 不引用 i18n 机制」是已确认解耦契约，`/ATBI18N/i`
   与 `/i18n/i` 都不得出现在 app.js），事件名沿 `atb:overlay-open` 先例与消费方解耦。
2. `scripts/web/actions/application.mjs`：`renderBetaTitle` 经 ports 透传进 `projectComponents()`
   （与 `renderBetaBadge` / `renderFeedbackEntry` 同一装配链）。
3. `scripts/web/actions/project.mjs`：`f_refreshProjectRegistry` 在 `renderBetaBadge` 同一回调点增调
   `components.renderBetaTitle?.(health)`（读取失败传 null，与徽标移除同口径）。
4. `scripts/web/i18n.js`：标题绘制收敛为唯一路径 `f_paintTitle()`——基础标题按语言取词（zh 还原
   初值 / en 查词典「智能体团队看板 → Agent Team Board」），再按 `titleBetaActive` 开关追加
   「 beta」；语言切换 `f_paintLang` 与 beta 开关 `f_applyTitleBeta` 都经它绘制，任一侧覆写不洗掉
   另一侧（SC-03 的关键）。`f_init` 监听 `atb:beta-mode` 驱动开关（与 `atb:overlay-open` 监听并列）。
   标题绘制只在浏览器路径（Node 导入跳过），不写存储。

**为什么不从 action 层直接写标题 / 不在 loading 即回退**：action 层浏览器副作用须经回调（架构口径）；
健康重拉 loading 期间标题若先行回退，会与仍在显示的徽标错位，违反 README「同一结论、同一回调点
同步，不错位」的规格，故回退只随失败结论发生。

**验证结果**（工作区执行）：

- `npm run lint`：0 错误 0 警告（退出码 0）。
- 本单用例 `node --test scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs`：
  SC-01/SC-02 对照方法与 SC-03 **绿**（2/3 通过）；SC-04 **红**——经临时诊断副本（已删）实测定位
  为用例流程与已合入 UI 行为冲突，非实现缺陷：
  1. 预期 4 在 lite-server 账本记录 500 后立即读标题，客户端失败处理实测约 29ms 后才落地
     （`waitForFunction` 实测 29ms 后标题回退成功），立即读仍读到「…beta」，属用例读取竞态；
  2. 「重开面板」的 `#btnProjManage` 点击：项目切换在已合入行为中**不关闭管理面板**（面板只在
     初始化/导入成功或显式关闭时收起），点击被打开的 `#projModalWrap` 拦截直至 30s 超时。
  两处均属已确认用例自身问题，按「不自行改用例」交回分析。
- 关联既有用例 `scripts/tests/ui/i18n/i18n-wiring.test.mjs` + `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`：
  12/12 全绿（含 W1c 解耦契约）。

**遗留**：SC-04 待分析修订用例等待方式与面板步骤后随下轮实施验证（回退/还原逻辑已实现，
还原路径与 SC-01 的设置路径同一回调点对称）。

**交回修订核销（2026-12-11，refine 第 2 轮）**：SC-04 两处用例缺陷已由分析修订——标题回退/还原
断言改用 `expect.poll` 轮询等待目标标题（落账与标题绘制间约 29ms 异步间隙）、「重开面板」步骤改
为在保持打开的面板内直接二次切换（切换不收起面板，`#btnProjManage` 会被 `#projModalWrap` 拦截）。
断言值与规格文字不变；修订后本文件上方验证命令实测 3/3 全绿、lint 0/0，实现无需再动。

## 风险与边界
