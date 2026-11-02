# REQ-20261102-002 发布模块分支界面 gitGraph 图形化重写：发布计划提交列表改分支泳道图

- 状态：submitted（待人工接受）
- 创建：2026-11-02T07:07:33.685Z

## 描述

现状：发布模块与分支/提交相关的界面是纯文本——运行详情「概览」页发布计划块（release.js renderOverview）与启动前「发布计划确认」弹层（renderPlanModal）都把 plan.commits（release-git.mjs 里 remoteOid..sourceOid 的待推送提交，git log --oneline 行）渲染为 <ul> 文本列表，分支信息只有一行「目标分支 · 标签 · atomic」文字。目标：两处替换为同一 gitGraph 分支图组件：目标分支泳道、远端头锚点、待推送提交（短 hash + 主题）、标签位置；深浅主题正确重画。待决策（完善阶段人工定夺）：渲染栈二选一——A. 复用构建模块 vendored @gitgraph/js 1.4.0 及其数据适配纯函数（工程推荐：同栈、主题联动与泳道排序现成、可支持点击交互）；B. Mermaid gitGraph（vendored mermaid.min.js 已在位）：DSL 文本生成，样式/主题联动控制弱、无点击交互，产品内将出现两套同类可视化渲染栈。范围外：不改发布执行链路（预检/推送/atomic 语义零改动），不动构建模块提交树（仅允许为复用做无损抽离）。

## 验收标准

- [ ] （待补充）
