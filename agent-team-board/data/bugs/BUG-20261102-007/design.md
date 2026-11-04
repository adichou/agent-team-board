# 设计 — BUG-20261102-007 旧测试页签快照恢复后无选中页签

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261007-001（编号经 `atb list` 核验真实存在；提交 fd86c4f 引入 items.mjs
  `LEGACY_TAB_ALIASES` 纯归一映射与 drawerTabValid 校验，提交 df891bd 引入 app.mjs 状态侧
  同名 `normalizeDrawerTab` 校验器——校验通过却返回旧页签名原值，归一映射未接入状态与渲染链）

## 根因分析

页签归一存在两个同名不同义的 `normalizeDrawerTab`：

- `scripts/web/actions/items.mjs`：纯映射 `LEGACY_TAB_ALIASES[tab] || tab`（旧值 `test-cases.md` → `cases`），
  仅在 `drawerTabValid` 内部用于「校验时归一」，映射结果不外传；
- `scripts/web/actions/app.mjs`（状态侧）：`drawerTabValid(tab, it)` 校验旧值为有效后**原样返回旧值**
  并写入 `state.drawer.tab`。

快照恢复链路（board.mjs `applyViewSnapshot` → openDrawer → `activateDrawerTab('test-cases.md')`）
与抽屉渲染（app.js renderDrawer 读取 `state.drawer.tab`）都经 app.mjs 校验器：`test-cases.md` 被判
有效但保留旧值，与当前页签序列（`cases`）比较恒不匹配——所有页签 `active` 缺失、`aria-selected`
均为 `false`，内容区也按旧名找不到文档。

## 方案

**开源选型（REQ-20260909-015）**：本修复为既有前端页签归一逻辑的单点缺陷修正，无引入开源库必要
（无合适库：问题绑定本仓库页签状态协议）。

修复：app.mjs `normalizeDrawerTab` 在 `drawerTabValid` 校验通过后，再经
`window.ATBActions.items.normalizeDrawerTab` 纯映射归一为当前页签名再写状态并返回（无效值仍回落
`info`，非别名有效值映射后原样）。该函数是 renderDrawer 与 activateDrawerTab 的唯一页签归一入口，
单点修复同时覆盖快照恢复、页签切换与后续重渲染；快照随后按归一值落盘（浏览态，不写条目数据）。
`to-do/contract-mixed-hidden-testing-domain-bug-20261102-007.mjs` 与迁移台账
（blackbox-migration-ledger.json）按其文件头「bug 修复后回收或退役」另行处理——该文件受迁移守卫
SHA-256 指纹锁定，本轮不动，避免迁移账本手术混入本 Bug。

## 风险与边界

- 影响面收敛在 app.mjs `normalizeDrawerTab` 一个函数；`drawerTabValid` 校验语义不变，无效值回落
  「基本信息」、有效文档页签与非别名值行为不变（SC-REQ-TAB-01 同文件回归断言）。
- 归一后的 `cases` 为固定结构化页签，恢复后展示层按既有 cases 页签行为呈现（无证据时为对应空态），
  不涉及结构化证据读取改造（属 REQ-20261007-001 后续阶段）。
- 快照恢复不创建或修改条目文档、状态与测试证据（SC-REQ-TAB-01 内 `f.requests` 断言拦截）。
