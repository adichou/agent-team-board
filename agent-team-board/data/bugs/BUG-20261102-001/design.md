# 设计 — BUG-20261102-001 切项目后需求档位跨项目串档并写入新项目快照

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261007-001（编号经 `atb list` 核验存在）
- 归因依据（git 历史核验）：
  - `state.reqFilter`（五档筛选，源自 BUG-20260907-016）为跨项目共享的单例浏览态，
    `switchProject` 的按项目隔离重置清单自始未包含它（app.js 原实现与 d4bcbf9 迁入
    scripts/web/actions/project.mjs 后均如此）。
  - 5aba7d2（REQ-20261007-001）在切换收口新增 `saveViewSnapshot(components)`——
    以「重置后的默认态覆盖新项目快照」。reqFilter 未随隔离重置，收口保存把携带的旧项目
    档位写进**新项目**的浏览快照键（`atb.viewstate:<新项目根>`），刷新后
    `applyViewSnapshot` 恢复被污染档位——缺陷由该收口写入机制显性化并固化为快照串档。

## 根因分析

- `switchProject`（scripts/web/actions/project.mjs）切换项目时重置了勾选桶 / 任务面板 /
  搜索结果 / 基线等，但遗漏 `state.reqFilter`：旧项目档位原样带入新项目内存态。
- 切换收口 `saveViewSnapshot(components)` 无条件把当前（被污染的）`reqFilter` 写入新项目
  快照键：项目 A 切「已接受」→ 切到 B 点「已完成」→ 切回 A 时收口把 B 的「已完成」写进
  A 的快照 → 刷新后 A 显示「已完成」active（应回 A 自己的档位/默认档）。
- 旁证：contract-project-manage.mjs 的切换隔离用例（REQ-20261007-001）预置脏值清单里没有
  reqFilter，隔离缺口未被既有用例拦下；REQ-20261031-004 页面迁移 SC-PROJECT-14 复跑暴露。

## 方案

- `scripts/web/actions/board.mjs`：在 `REQ_FILTERS` 旁导出 `REQ_FILTER_DEFAULT = LANES[0]`
  （默认档单一真源，与五档定义同源；'submitted'／「待接受」）。
- `scripts/web/actions/project.mjs` `switchProject` 隔离重置块新增
  `state.reqFilter = REQ_FILTER_DEFAULT;`——旧项目档位不带入新项目内存态，切换收口快照
  随写默认档，A/B 快照互不串扰（对齐收口「重置后的默认态覆盖新项目快照」的既有设计，不为
  档位单开「按新项目快照恢复」通道）。
- 测试：新增 `scripts/tests/bug-20261102-001.test.mjs`——vm 片段装载**真实**
  `switchProject`（插桩）驱动切换/串档链路/早退/裸组件矩阵；EV 组对变更函数做套件内自证
  （分支覆盖 100% + HEAD 基线比对 + 源码 SHA-256 一致性，口径 REQ-20261021-011）。
- **开源选型（REQ-20260909-015）**：未引入开源库——修复为一行常量重置，无合适库且引入
  成本高于自研；不新增依赖，不创建 licenses.md。

## 风险与边界

- 切换后新项目首屏落默认档「待接受」而非该项目上次浏览档：与切换收口「重置后的默认态
  覆盖新项目快照」的既有语义一致（view / 搜索词 / 抽屉均按默认覆盖），不改变该契约。
- 存量污染快照（此前切换串档写入的旧值）：该项目下次切换收口即被默认态覆盖自愈；boot
  刷新仍按当前项目键恢复（键内值即该项目浏览态，键级隔离语义不变）。
- `resetToNoProject`（移出全部项目）不写快照（`buildViewSnapshot` 对无项目返回 null），
  无需重置档位；后续任何 `switchProject` 落位均会重置。
- 同名 / 空目标早退发生在重置之前，早退路径不触碰任何状态（既有行为，用例钉住）。
