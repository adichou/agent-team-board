# REQ-20261219-003 看板前端页面脚本改为 ES 模块，去掉 ATBActions 等全局入口并理清依赖

- 状态：submitted（待人工接受）
- 创建：2026-12-19T02:43:14.490Z

## 描述

看板页面的普通脚本（app.js、commands.js、build.js、doc-view.js 等）改成 ES 模块，直接 import 动作层（scripts/web/actions/*.mjs），删除 actions/bridge.mjs 以及 window.ATBActions、pkg_ATBBuild、pkg_ATBCommands、ATBI18N、ATBMdRich、ATBCaseRef、ATBDiffView、boardPerf 等挂在 window 上的入口，页面脚本之间的依赖改为显式 import。

## 验收标准

- [ ] （待补充）
