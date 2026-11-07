# 设计 — REQ-20261107-003 条目详情按需显示 ui-demo 界面演示页签

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

条目目录可含约定演示文件 `ui-demo.html`（REQ-20260908-021 引入）。现状：演示只能经说明文档里的
相对链接（`./ui-demo.html`）新标签打开（`/api/item/:id/demo/:name`，BUG-20260908-021），阅读说明与
查看演示要在页面间来回切换；没有演示文件的条目也无需占位页签。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：自研。理由：本需求是既有演示端点（server.mjs 内联实现）的自然
延伸——服务端仅增加一个同口径守卫的内嵌变体端点，前端复用既有页签机制并补一个 `iframe` 沙箱容器；
社区无解决「本地看板单文件演示内嵌」的现成库（iframe-resizer 等只解决尺寸自适应小问题），引入库
成本高于自研。未引入任何开源库，不创建 licenses.md。

### 后端

1. `scripts/lib/core.mjs`：`getItemDetail` 载荷新增 `uiDemo` 标记（`hasItemUiDemo(dir)` 只读判定条目
   目录是否存在 `ui-demo.html` 普通文件）。详情每次打开 / 刷新都重新取载荷 → 天然满足「重新判断
   文件存在性」。不动 `orderedDocs`（ui-demo.html 不是 .md 文档，不入 docs / 全局搜索）。
2. `scripts/lib/demo-embed-routes.mjs`（新模块，server.mjs 在 handleCaseApiRoutes 之后一行分派，
   未匹配返回 false 放行——对齐 REQ-20261107-001 case-routes 模式，便于套件内 istanbul 自证）：
   `GET /api/item/:id/demo-embed/:name`。守卫与既有 `/demo/` 端点完全同口径：文件名白名单
   （无斜杠、无前导点、html/htm 后缀）、realpath 必须落在条目目录内、2MB 上限、nosniff、no-store、
   同款沙箱 CSP；唯一差异 `frame-ancestors 'none'` → `'self'`——允许看板详情页以 iframe 内嵌。
   错误响应双形态（对齐 BUG-20260909-005 契约）：浏览器直接导航（iframe 二次加载，Accept 含
   text/html）给人读 HTML 错误页；fetch 预检形态给 JSON `{error}` 作为前端失败态与重试数据源。

### 前端

1. `scripts/web/actions/items.mjs`：`DOC_LABEL['ui-demo'] = '界面演示'`；`drawerDocTabs` 在
   `it.uiDemo` 时把 `ui-demo` 插到「说明」（README.md）之后；新增 `uiDemoEmbedUrl` /
   `probeUiDemoEmbed`（预检原始响应）与 `loadUiDemoFrame`（seq + tab 复核隔离迟到回调）。
2. `scripts/web/actions/app.mjs`：`drawerDocument` 对 `ui-demo` 页签恒返回 loading（不走文档缓存，
   每次激活重新预检，避免残留旧画面）；`normalizeDrawerTab` 演示页签失效（文件被删除后刷新详情）
   回落「说明」（README.md），其余失效页签维持「基本信息」回落。
3. `scripts/web/app.js`：`activateDrawerTab` 增加 `ui-demo` 分支（激活时清 `drawer.doc` 并装载演示
   三态视图）；新增 `showUiDemoLoading` / `showUiDemoFrame` / `showUiDemoFailed` 三个 View 回调，
   经 application.mjs 转发注入 `createItemInteractionActions`；`refreshDrawer` 补两分支——详情刷新
   后仍在演示页签则重建内嵌框架（重新预检），演示页签因文件删除回落说明则补载说明内容。
4. 隔离边界：iframe 带 `sandbox="allow-scripts allow-forms allow-modals"`（无 allow-same-origin →
   演示脚本运行在不透明源，拿不到看板页引用与跨框 DOM；无 allow-top-navigation → 无法导航看板
   页面；服务端 CSP frame-ancestors 'self' 双保险）。演示文件仍是单文件约定（内联 CSS/JS + data:
   资源），与既有沙箱 CSP 兼容。
5. `scripts/web/style.css`：演示区随详情内容区伸缩（`#docView` flex 位填充），演示内容超出时 iframe
   内部滚动，宽窄屏均可用。
6. `scripts/web/i18n.js`：新增词条「界面演示 / 正在加载界面演示 / 界面演示加载失败」静态 EN；
   「重试」已有。页面文案经既有 MutationObserver 动态翻译，app.js 零 i18n 引用（W1c 契约不破）。

### 状态与数据

- 页签仅改查看方式：不写任何条目状态 / 文档；`sandbox` 无 allow-same-origin，演示内 localStorage
  亦不可用（不透明源），不会误写看板存储。
- 快照记忆 `ui-demo` 页签名；恢复时经 `drawerTabValid`（按当前条目 uiDemo）校验，失效回落说明。

## 风险与边界

- 既有 `/demo/` 端点与新标签打开行为零改动（不触碰其代码，SHA 自证口径不受影响）。
- 演示文件在预检通过后、iframe 二次加载前被删除的竞态：iframe 内呈现服务端人读错误页（非空白），
  页签保留可重试。
- precheck 成功后浏览器对 iframe src 二次下载（≤2MB 本地文件），成本可忽略。

## 实施记录（TDD 收口）

按上述方案落地，与设计的差异与要点：

1. **模块职责**：`scripts/lib/item-ui-demo.mjs` 导出 `hasItemUiDemo(dir)`（含约定文件名常量
   `ITEM_UI_DEMO_NAME`），仅被 core.mjs 消费；demo-embed 路由按自身守卫链逐请求文件判定，不复用
   该固定名单判定（其服务任意白名单演示名），故不导入 item-ui-demo。
2. **路由形态**：`handleDemoEmbedApiRoutes` 为同步函数返回布尔（守卫链与 ≤2MB 文件读取全为只读
   同步 fs），server.mjs 在 handleCaseApiRoutes 之后一行同步分派；成功回包整读文件后 `res.end`
   （上限 2MB 已守卫），错误统一走双形态 `f_respondError`。
3. **refreshDrawer 位置**：经 R8 迁移（REQ-20261031-001）refreshDrawer 位于 items.mjs 的
   `createItemInteractionActions` 内（design 前文写 app.js 为迁移前口径）；两分支按现位补在
   items.mjs，`wasDemoTab` 以进入刷新时的页签为回落判定基准。
4. **页签装载流**：activateDrawerTab 对 `ui-demo` 先清 `drawer.doc`，随后 drawerDocument 恒返回
   loading，走通用 loading 尾后按页签分派 `loadUiDemoFrame` / `loadDoc`——不新增旁路返回。
5. **normalizeDrawerTab 回落**：先经 items 纯映射取 canonical（BUG-20261102-007 口径不破），
   失效且 canonical 为 `ui-demo` 回落 `README.md`，其余回落 `info`。
6. **失败原因口径**：`loadUiDemoFrame` 预检原始响应（fetchApiResponse），`typeof res.body.error
   === 'string'` 取服务端文案，否则 `状态码 状态文本`；网络异常（fetch 拒绝）给固定文案
   「网络异常或看板服务不可用」。
7. **i18n**：新增静态词条「界面演示 / 正在加载界面演示… / 界面演示加载失败 / 网络异常或看板服务
   不可用」（「重试」已有）；app.js 零 i18n 引用（W1c），动态渲染由 MutationObserver 接住。
8. **测试**：Node 侧 `scripts/tests/requirements/req-ui-demo-embed-routes.test.mjs`（istanbul 插桩
   两份新生产源码，分支 100% + SHA 自证；eslint contract 角色登记对齐 case-source 先例）；浏览器侧
   `scripts/tests/requirements/req-ui-demo-embed-tab.test.mjs`（SC-DEMO-TAB-01…08 功能用例 +
   COV-DEMO-TAB-01 套件内自证：app.js/app.mjs/items.mjs 本次新增及修改函数分支 100% + SHA 一致）。
9. **lint 配置**：eslint.config.mjs contract 角色文件清单追加本单 Node 侧测试路径（仅追加，不改
   既有条目）。
