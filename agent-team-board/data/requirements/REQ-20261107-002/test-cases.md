# 测试用例 — REQ-20261107-002 需求模块的条目详情页面的各个页签移动到标题上方

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。
> 用例文件：scripts/tests/requirements/drawer-tabs-row.test.mjs（浏览器功能用例，lite 链）。

| # | 用例 | 优先级 | 结果 |
| -- | ---- | ------ | ---- |
| 1 | SC-REQ-TABSROW-01 页签行收进单号行——`<nav class="tabs drawer-tabs">` 位于 `.card-top` 内、紧随条目编号右方（编号 x < 首个页签 x < 末个页签 x < 关闭按钮 x，同一行 y 对齐），标题 h2 仍在单号行之下，头部与内容区之间分隔线保留，`#drawer` 下不再有独立页签行兄弟节点 | P0 | |
| 2 | SC-REQ-TABSROW-02 页签集合与顺序不变——含 licenses.md / test-report.md 时序列为 info → README.md → design.md → licenses.md → cases → coverage → test-report.md；缺失时条件页签不出现，固定页签不减少 | P0 | |
| 3 | SC-REQ-TABSROW-03 页签交互不回归——新位置点击页签切换面板、`aria-selected` 同步、文档缺失空态「尚未创建，开发阶段补充。」与测试用例正文渲染保持 | P0 | |
| 4 | SC-REQ-TABSROW-04 窄屏覆盖层（760px）——页签过多在单号行内换行、页签行与抽屉均无横向滚动，关闭按钮保持右上可达可点（点击关闭生效） | P0 | |
| 5 | SC-REQ-TABSROW-05 作用域隔离——`#drawer` 内页签行按新样式渲染（padding 0、无自带底边线、可伸展换行），任务面板头部（`.batch-drawer .drawer-head`，同样使用 `.drawer-head` 通用样式）内边距与一级页签结构不变 | P1 | |
| 6 | SC-REQ-TABSROW-06 可达性——nav 仍为 `role=tablist`、页签 `role=tab` + `aria-selected`；焦点顺序单号行内编号（复制按钮）→ 页签；`focus-visible` 焦点环样式保留 | P1 | |
| 7 | SC-REQ-TABSROW-07 套件内自证——istanbul 插桩 scripts/web/app.js 于真实页面执行 renderDrawer，断言该函数（含嵌套回调）分支覆盖 100%，且执行前后源码 SHA-256 一致 | P0 | |
