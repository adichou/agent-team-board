# BUG-20261102-001 切项目后需求档位跨项目串档并写入新项目快照

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-01T23:09:39.294Z

## 现象

switchProject（scripts/web/actions/project.mjs）将 state.project 指向新项目后重置了选择桶/任务面板/搜索结果等，但未重置 state.reqFilter；切换收口 saveViewSnapshot 把携带的旧项目档位写进新项目浏览快照。复现：项目A切「已接受」档→切到项目B点「已完成」档→切回A→刷新：A 显示「已完成」active（应回A自己的档位/默认档）。影响：浏览快照按项目隔离的语义被破坏（A 键被 B 的档位污染）。期望：切项目时 reqFilter 随隔离重置（或收口保存前归一为默认/新项目快照值），A/B 快照互不串扰。发现于 REQ-20261031-004 页面迁移 SC-PROJECT-14 复跑。

## 复现步骤

1.

## 期望行为
