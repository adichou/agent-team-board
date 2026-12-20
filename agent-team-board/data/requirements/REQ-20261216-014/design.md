# 设计 — REQ-20261216-014 发布版本中的变更记录要支持 markdown 渲染

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

发布模块版本计划「基本信息」页签的变更记录引用块（REQ-20261215-004 引入）把 CHANGELOG 段落当纯文本放进 `<pre class="bld-changelog-quote">` 转义展示，`##`、`**` 等源码记号原样显示。本仓库 CHANGELOG 用 markdown 书写，用户希望看发布版本时看到排版后的内容。服务端 `GET /api/build/changelog` 已返回该版本段 markdown 原文，契约不变，本单只改页面展示层。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

### 实施记录（dev-15）

- **复用既有 markdown 管线，不引入新依赖**：解析沿用页面已静态引入的 marked v12.0.2（`scripts/web/marked.min.js`，MIT，已随 BUG-20260923-002 登记许可信息），本单只调用、不新增库，故不另建 licenses.md。
- **scripts/web/build.js**：
  - 新增模块内 `f_sanitizeHtml` / `f_renderMd` 局部函数，净化与回退口径逐字同 `app.js` 既有实现（剥 `<script>` 元素与 `on*` 事件属性；`marked.parse` 抛异常时回退 `<pre>` 转义纯文本，不白屏）——沿 md-rich.js 注明先例「renderMd / sanitizeHtml 各宿主逐字同口径实现保持零改动」。
  - `renderInfoPane` 正常态从 `<pre class="bld-changelog-quote">转义文本</pre>` 改为 `<div class="bld-changelog-quote md">渲染后 HTML</div>`：容器沿用 `bld-changelog-quote` 类名标识，加挂既有 `.md` 样式取得与条目文档一致的 markdown 展示风格；加载中 / 读取失败 / 未生成三个既有状态分支不动。
- **scripts/web/style.css**：`.bld-changelog-quote.md` 区块上边距 8px；引用块属引用上下文，h1/h2/h3/h4 字号在 `.md` 基础上再收一档（15/14/13/13px），只改字号不改语义层级；颜色全部走主题变量，深浅色随看板主题。
- **不做**（与分析结论一致）：不接 md-rich 富媒体增强（图片 / mermaid，README 待确认扩展项）；不加「渲染 / 源码」切换（未与用户确认的建议项）；不新增 i18n 词条（全部沿用既有文案）。

## 风险与边界

- 只改基本信息页签展示层：清单对比差异文本、分支浏览提交记录等其他纯文本展示不受影响；服务端契约不变。
- 净化沿用既有 `f_sanitizeHtml` 口径，不放宽、不加规则；CHANGELOG.md 文件本身只读引用，不被修改。
- 解析异常回退分支无法用真实输入稳定触发（marked.parse 对字符串不抛错），按要求实现（catch → 转义纯文本）并交评审核对，不设专门用例（见 test-cases.md 未覆盖范围）。
