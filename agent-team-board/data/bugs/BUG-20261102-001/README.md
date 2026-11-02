# BUG-20261102-001 切项目后需求档位跨项目串档并写入新项目快照

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-11-01T23:09:39.294Z

## 现象

switchProject（scripts/web/actions/project.mjs）将 state.project 指向新项目后重置了选择桶/任务面板/搜索结果等，但未重置 state.reqFilter；切换收口 saveViewSnapshot 把携带的旧项目档位写进新项目浏览快照。复现：项目A切「已接受」档→切到项目B点「已完成」档→切回A→刷新：A 显示「已完成」active（应回A自己的档位/默认档）。影响：浏览快照按项目隔离的语义被破坏（A 键被 B 的档位污染）。期望：切项目时 reqFilter 随隔离重置（或收口保存前归一为默认/新项目快照值），A/B 快照互不串扰。发现于 REQ-20261031-004 页面迁移 SC-PROJECT-14 复跑。

## 复现步骤

1. 页面操作链路（REQ-20261031-004 SC-PROJECT-14 原形态）：项目 A 切「已接受」档 → 切到项目 B
   点「已完成」档 → 切回 A → 刷新：A 的筛选条「已完成」active（应回 A 自己的档位/默认档）。
   根因在切换链路：`switchProject` 不重置 `state.reqFilter`，切换收口 `saveViewSnapshot`
   把携带的旧档位写进新项目浏览快照键（`atb.viewstate:<新项目根>`）。
2. 单测口径：`node scripts/tests/bug-20261102-001.test.mjs`（修复前 V0/V1/V3/V4 红——切换后
   `state.reqFilter` 保持旧值、收口快照携带旧档位）。

## 期望行为

切项目时需求档位随隔离重置（回默认档「待接受」），切换收口快照写默认档：A/B 浏览快照
互不串扰；同名/空目标早退不触碰档位与快照。

## 修复记录（2026-11-02，run-20261102-477）

- 根因与方案见 design.md（归因 REQ-20261007-001）：board.mjs 导出 `REQ_FILTER_DEFAULT`
  （= LANES[0]，默认档单一真源），`switchProject` 隔离重置块新增
  `state.reqFilter = REQ_FILTER_DEFAULT`——旧档位不带入新项目内存态，收口快照随写默认档。
- 新增 `scripts/tests/bug-20261102-001.test.mjs`：vm 片段装载真实 `switchProject`（插桩）
  驱动脏档位切换 / README 复现链路 / 早退 / 裸组件 / 全回调矩阵；EV 组套件内自证变更函数
  分支覆盖 100%（8/8）+ HEAD 基线比对 + 源码 SHA-256 一致性。先红（V0/V1/V3/V4）后绿（7/7）。
