# 设计 — REQ-20261216-015 版本计划中的需求和 bug 详情不可点击，是灰化的。

> 分析阶段（refine）核实的问题定位与实施建议；开发阶段可在此补充实施记录，人可随时批注。

## 背景

用户在版本计划「需求和 Bug」页签点条目「详情」无反应；已发布版本的「详情」按钮还被灰化。分析确认这是两个独立缺陷叠加，均不涉及后端数据问题。

## 方案

（技术选型、接口设计、影响面）

### 根因定位（2026-12-16 首轮实测；2026-12-17 对照 dev 现行 47c1a97bc 复核，行号以现行 dev 为参照）

1. **写锁清单误收「详情」按钮（已发布版本灰化不可点）**
   - `scripts/web/build.js` 约 1026–1029 行：`VERSION_WRITE_CONTROLS` 含 `'[data-goto-item]'`（在约 1028 行；REQ-20261215-004 重写锁清单时收进来，见该提交对 build.js 的 diff）。
   - `lockPublishedControls`（约 1047 行起）对已发布版本（`publishedOf(v)` = `release.published`）把这些控件全部 `disabled` + `aria-disabled` + 悬停说明改「已发布，版本计划仅可查看…」，并经 `stopPublishedEvent`（约 1040 行起）在捕获阶段拦截点击。查看详情是只读操作，应从该清单摘除。
2. **点击处理链路断裂（所有版本点了都没反应）**
   - `scripts/web/build.js` 约 1121–1123 行：`window.ATBActions?.application?.app?.openDrawer?.(...)`。
   - 但 `window.ATBActions.application` 是模块命名空间 `{ createApplicationActions, createTestingDomain }`（`scripts/web/actions/application.mjs` 的 `i_applicationActions` 导出），没有 `.app`；`window.ATBActions.app` 同样只是工厂集合（`scripts/web/actions/app.mjs` 的 `i_appActions`）。可选链取到 undefined 静默短路——不报错、无 toast、抽屉不开。2026-12-17 复核：`scripts/web/actions/` 自首轮基线以来零改动，该前提在 dev 现行成立。
   - 可用的既有通道：app.js 的顶层 `f_applicationActions()`（经典脚本顶层函数声明即全局，`window.f_applicationActions().app.openDrawer(id)` 是看板其他视图的统一写法，如 app.js 对 cron 结果区 / 概况横幅的绑定）。build.js 在 index.html 中先于 app.js 加载，但点击发生在运行期，届时该全局已存在。2026-12-17 复核：`f_applicationActions` 与其他视图的 `openDrawer` 写法在 dev 现行全部健在。

### 实施建议（供开发参考，实现方式由开发定）

- 从 `VERSION_WRITE_CONTROLS` 摘除 `'[data-goto-item]'`（一行删除）；注意「详情」恢复后 `renderItemsPane` 里的既有 `title="点开条目详情"` 悬停说明自动生效，无需新增文案，i18n 无新增词条（已核实 `'详情': 'Details'` 词条已存在）。
- 修点击链路，二选一（倾向前者）：
  1. build.js 点击处理改走 `window.f_applicationActions?.().app.openDrawer(id)`——与看板其他视图同源同行为，改动最小；
  2. 或由 app.js 在挂载 `window.pkg_ATBBuild` 时反向注入 `openDrawer` 能力（`pkg_ATBBuild.openDrawer = (id) => f_applicationActions().app.openDrawer(id)`），build.js 只消费注入的能力——耦合更显式，改动面稍大。
- 不改后端：`/api/build/state` 对已发布版本已正确返回固化 items.json 与 `release.published`，抽屉打开复用既有 `openDrawer → refreshDrawer` 通路（含条目缺失时的「找不到」toast）。

### 影响面（按通道反查）

- 受影响入口：仅发布模块「需求和 Bug」页签条目行「详情」按钮。看板其他 `[data-goto-item]` 绑定（cron 结果区、概况横幅、精修面板、批量横幅）走各自绑定，不经 build.js，不受影响。
- 同清单的 `data-diff-file`（清单对比行点开）在已发布版本同样被锁——同类查看入口，用户报告未提及，已登记 README「未覆盖范围 UC-01」待人工确认是否同修；`data-diff-retry`（差异重算）与发布启动、编辑、删除等属真写操作，保持锁定不动。
- 既有用例反查：`grep -rn "data-goto-item\|VERSION_WRITE_CONTROLS\|版本计划仅可查看" scripts/tests/` 无用例断言「详情在已发布版本被禁用」或经 build 视图点击详情——本单规格不影响任何既有用例断言；同族用例（release-info-tabs 等 6 例）与本单新用例并跑验证无串扰（分析轮已实测）。

**开源选型（REQ-20260909-015）**：本单为既有前端行为修复，不引入任何新依赖，不创建 licenses.md。（动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；License 只用白名单：MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense。自研理由：无合适库——这是本项目内部视图间动作通路的接线修复，非通用能力。）

## 二次分析（2026-12-17，交回分析后复核）

**退回原因**：上一轮开发（dev-18）已按本单方案完成实现并上报，收口同步 dev 时 `scripts/web/build.js` 一处冲突——dev 已合入 REQ-20261216-016（清单对比改为左文件列表、右差异详情布局）在本单改动的相邻区域新增了 `retryDiffFile` / `expandDiffSegment` 等绑定，人工退回已接受重新分析。工作区（分支 `atb/REQ-20261216-015`，停放提交 faf0e710e）原样保留了冲突现场。

**冲突面核实（只此一处）**：工作区内有冲突标记的文件仅 `scripts/web/build.js`（冲突区在「需求和 Bug」详情绑定附近，约 1117–1127 行）；本单测试文件、条目文档与 dev 已合入改动零冲突。首轮基线（1dc4bad63）之后 dev 的前端演进只有 app.js / i18n.js 各几行（REQ-20261216-009 的「测试运行器」TypeScript 命令字段），不触及抽屉、条目行、写锁与本单任何断言；`scripts/tests/lib`、`index.html`、`scripts/web/actions/` 零改动。

**冲突解决指引（供下一轮开发收口同步时使用）**：解 build.js 冲突两边都保留——

- 保留 dev 侧新增的三行清单对比绑定（`[data-diff-retry-file]` 点击 → `retryDiffFile()`、`[data-dv-unfold]` 循环 → `expandDiffSegment(...)`）；
- 保留本单侧的详情注释与修复后的点击处理（`window.f_applicationActions?.().app.openDrawer(编号)`，try/catch 不阻断）；去掉冲突标记行即可，其余区域（写锁清单已摘除 `data-goto-item`）在工作区里已是合并正确形态。

**复核结论**：两处根因在 dev 现行代码原样存在（见「根因定位」更新后的行号）、「找不到」提示源（`scripts/lib/core-base.mjs` 约 335 行）与按钮悬停标记（约 736 行）未变；上一轮实施内容（两处 build.js 修改）对 dev 现行仍然正确有效，无需返工——只需在收口同步时解决上述冲突。影响面复核（含 dev 新合入的 4 个发布模块用例文件）见 test-cases.md「用例统计」；3 个登记引用块与领取记录逐字一致，按核验合同不重复执行红灯，红灯证据沿用 2026-12-16 首轮实测；下一轮开发复测本单 3 例应全绿。

## 实施记录（开发阶段，2026-12-16，dev-18）

按分析建议的方案 1 实施，只改 `scripts/web/build.js` 两处，不动后端、不动用例与 lint 配置：

1. **从已发布写锁清单摘除「详情」按钮**：`VERSION_WRITE_CONTROLS` 删掉 `'[data-goto-item]'` 并留一行注释说明缘由。「详情」因此不再被 `lockPublishedControls` 禁用灰化、不再被 `stopPublishedEvent` 在捕获阶段拦点击；写锁悬停说明恢复为渲染时的既有 `title="点开条目详情"`（renderItemsPane 第 646 行，无需新增文案）。写操作控件（编辑 / 删除 / 新建 / 发布启动 / 清单对比差异重算等）仍留在清单里，禁用面不变。
2. **点击链路改走既有全局通路**：`[data-goto-item]` 的点击处理从 `window.ATBActions?.application?.app?.openDrawer?.(...)`（该命名空间只有工厂方法、无 `.app`，可选链静默短路）改为 `window.f_applicationActions?.().app.openDrawer(编号)`——与 app.js 里 cron 结果区 / 概况横幅等看板其他条目编号入口同一写法、同一 `openDrawer → refreshDrawer` 通路（条目缺失时既有「找不到」提示照常生效）。build.js 先于 app.js 加载没有影响：点击发生在运行期，届时 app.js 顶层全局函数已存在。

验证（工作区，Node 内置测试 + 项目 ESLint）：

- `npm run lint`：通过（0 错误 0 警告）。
- 本单用例 `node --test scripts/tests/ui/build/release-items-detail-req-20261216-015.test.mjs`：3/3 全绿（实现前 3 例全红）；单跑循环 3 次全部通过。
- 同族并跑（本单 + release-info-tabs + release-diff 三个文件一次执行）：11/11 全绿，无串扰；`release-info-tabs` 单独跑 6/6 全绿（发布只读锁既有护栏未回归）。
- 开发阶段没有新增用例（3 例均为分析轮登记的红灯用例），用例文档无需补登记。

## 风险与边界

- 摘除锁清单条目时勿整行误删相邻控件选择器；改后已发布版本的写操作禁用面必须保持不变（新用例 SC-02/SC-03 已把「详情可点」钉住，写锁回归由既有发布模块用例群覆盖）。
- `f_applicationActions()` 依赖 app.js 已完成顶层函数声明（经典脚本加载顺序已保证）；若开发选择注入方案（pkg_ATBBuild 通道），注意注入时点须早于用户可能点击的时刻（boot 完成前点击场景可忽略——控件在视图激活后才可见，而视图激活必经 app.js）。
- 本单不动 lint 规则与配置；新用例文件经真实 ESLint 检查 0 错误 0 警告（分析轮实测）。
