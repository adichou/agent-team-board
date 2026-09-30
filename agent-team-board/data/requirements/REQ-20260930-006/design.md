# 设计 — REQ-20260930-006 新建条目界面要突出显示当前界面所在的项目，避免创错条目了。

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

看板支持多项目：顶栏 `#projectSel`（`state.project` / `state.projectsState`，BUG-20260921-011 四态渲染）决定看板与全部数据 API 的目标项目，「＋ 新建」写入的也是它。但新建侧拉面板（REQ-20260910-014 右侧贴边范式）自身不显示任何项目上下文，且无遮罩、面板开着仍可切顶栏项目——填写全程视线离开项目标识，易把条目创进错误项目。

## 方案

（技术选型、接口设计、影响面）

纯前端展示与提交守卫，零 API / 数据结构改动，四处落点：

1. **`scripts/web/index.html`**：`#modalWrap` 头部（`.side-panel-head`）与内容区（`.side-panel-body`）之间新增常驻容器 `<div id="newProjBanner" class="proj-banner" role="status">`；底栏 `#fSubmitNote` 常驻说明（位于取消按钮左侧）。
2. **`scripts/web/app.js`**：
   - `newProjTargetConfirmed()`：确认口径 = `state.projectsState === 'ok' && !!state.project`，与顶栏选择器同源。
   - `renderNewProjBanner({ flash })`：三态渲染——正常（短名 + 完整路径，title 悬浮可达）、加载中（灰底占位，不显示猜测性项目名）、无法确认（警示样式 + 重试指引）；未确认态禁用「创建 / 创建并接受」并切换底栏注文案；`flash` 触发高亮动画与「目标已切换（已填内容保留）」提示。面板关闭（`#modalWrap` hidden）时 no-op。
   - 接线：`openModal`（打开即渲染，置于按钮复位后）、`switchProject`（赋值后即时同步 + flash，已填内容保留）、`refreshHealth`（loading 与终态各一次）、`setProjectList`（注册表统一入口）、`submitNew`（防重复检查后、读表单前加守卫，未确认 toast 拒绝不发请求；finally 复位后按当前目标态重同步按钮）。
3. **`scripts/web/style.css`**：`.proj-banner` 强调色左条（4px）+ 浅底卡片常驻醒目；`.loading` / `.error` 变体、`proj-banner-flash` 高亮动画、短名 / 路径行 ellipsis（路径行 `direction: rtl` 截首保尾，末段项目名恒可见，对齐顶栏选择器口径）、`#fSubmitNote` 底栏注样式；深浅色走既有 CSS 变量。
4. **`scripts/web/i18n.js`**：新增 9 条静态 EN 词条（三态文案、切换提示、两条底栏注、拒绝 toast）；短名 / 路径为数据不译。

**既有交互零改动**：创建 API、条目数据结构、类型切换、截图上传 / 粘贴 / 预检、创建并接受、Esc 关闭、焦点管理、防重复提交口径均不变；`openModal` 的「请先初始化看板」守卫保留（无项目 / 未初始化面板不打开）。

**测试适配**（既有用例语义不变）：三个全源沙箱（create-accept-ui / item-shot-ui / discussion-shot）setup 补 `state.projectsState = 'ok'`（健康完成是打开面板的现实前置，对齐 board.initialized 守卫）；bug-20260921-011 的 `$` 由兜底单元素改为按 id 映射（面板关闭时目标条渲染 no-op，选择器断言原样）。

**开源选型（REQ-20260909-015）**：自研（无合适库的原因）——纯本项目 state / DOM 的轻量展示条，无第三方依赖；未引入开源库，不创建 licenses.md。

## 风险与边界

- 面板开着切项目后 `refreshHealth` 失败：目标条转警示态并禁用提交，不静默提交到过期项目值；重试入口即顶栏选择器（BUG-20260921-011 既有口径）。
- `submitNew` 在途期间目标被切换 / 失效：请求目标以提交时刻 `state.project` 为准（既有 `api()` 缺省口径），失败保留表单可重试；finally 重同步按钮为目标态。
- i18n：词条全部为静态精确匹配（文案各占独立文本节点，无拼接句），运行时 MutationObserver 可接住；EN 界面下面板三态文案完整双语。
