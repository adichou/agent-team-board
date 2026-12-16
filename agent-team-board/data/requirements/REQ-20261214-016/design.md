# 设计 — REQ-20261214-016 AI 分析和开发启动前先将条目文档提交到 dev

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

带独立工作区的条目（git 项目）启动 AI 分析或 AI 开发时，工作区以「认领来源分支（通常 dev）最新提交」为起点。人工移入计划（REQ-20261128-001）与分析领取（refine next，REQ-20261201-012）都已有「先落盘、再准备」闸，唯独开发认领（atb claim）没有：移入计划之后人工继续修订的条目文档不会入库，工作区从旧稿起步，改动以未提交形态滞留看板目录。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：纯行为改动，复用项目既有落盘通道，未引入任何开源库，不创建 licenses.md。

**落点**：`scripts/lib/core.mjs` 的 `i_claim` 两条认领路径（首认 accepted/planned → in-progress；续认 pending-alignment/in-progress 同 owner）。在每条路径的工作区装配调用 `i_ensureWorktreeForClaim` 之前，先调用既有落盘通道 `i_commitItemDocumentsForPlan`（`scripts/lib/git-flow.mjs`）——与人工移入计划闸、refine next 完全共用同一实现口径：pathspec 限定条目目录、主题「doc: 标题 单号」、无差异跳过（不产生空提交）、非 git 项目跳过、提交失败抛错。

新增私有封装 `f_commitItemDocsForClaim(dataDir, id, dir, title)`：包装失败提示为「`<ID>` 开发启动被阻止：条目文档未能入库（<Git 原因>）。请修正 Git 问题后重新认领；条目保持原状态，待提交文档改动原样保留」，原始 Git 错误细节随 message 带出。

**顺序保证（SPEC-01/02）**：落盘先于工作区装配——新建工作区时 `i_ensureWorktreeForClaim` 在装配时才读取目标分支头，起点即文档提交，工作区里读到的就是看板最新稿；已有工作区复用时沿用既有「合并来源分支」同步机制拿到最新文档，已有成果保留。

**失败路径（SPEC-03）**：落盘或装配抛错时沿用既有回滚——释放实施互斥与认领锁、整个认领失败（CLI 非零退出并显示原因）；状态写盘发生在装配之后，失败时条目保持已计划，文档现场原样，不产生工作区记录，修正 Git 问题后重新认领即可。

**影响面**：手工 `atb claim` 与批量调度认领（scheduler `f_claimForRun` 同样走 `i_claim`）口径一致；条目文档无差异时行为与现状完全相同（护栏用例守住不回归）。

## 风险与边界

- 提交范围由既有通道 pathspec 限定条目目录，条目目录外的无关改动与别的条目文档不会被卷入。
- 分析入口（refine next）既有「先落盘、再建工作区」行为不改动，由 BUG-20261129-004 既有用例守护。

## 实施记录（2026-12-15，dev-1）

- 改动文件：`scripts/lib/core.mjs`（`i_claim` 首认与续认路径各插入一次落盘调用 + 新增私有封装 `f_commitItemDocsForClaim`，约 30 行）。
- 验证命令与结果（工作区 `atb/REQ-20261214-016` 实跑）：
  - `npm run lint`：0 错误 0 警告，通过。
  - `node --test scripts/tests/bin/agent/claim-docs-commit-req-20261214-016.test.mjs`：SC-2、SC-3、SC-4 与护栏用例通过；SC-1 停在第 172 行断言「另一条目的未提交文档不得被卷入本单提交」（实际值为空串）。
- **SC-1 用例夹具缺陷（交回分析）**：`f_world` 在基线提交（`git add -A`，114～116 行）之前就写入另一条目 `notes.md`（103 行），该文件随基线入库——认领前并非未提交态；而断言 172 要求认领后它仍保持未提交，前置永不可满足，与实现无关（本单落盘提交范围断言 165～171 行已全部通过，恰好一份提交、只含本条目两份文档、无关改动未被卷入）。应把该文件的写入移到基线提交之后（draft 块内）。按「不自行改已确认用例」铁律交回分析修订夹具。
- 前置确认：实现前复跑登记红灯，SC-1～SC-4 全红（SC-1 红 in 165 行 docs.length、SC-3 红 in 226 行退出码、SC-4 红 in 265 行 docs.length），护栏绿，与 test-cases.md 记录一致。

## 夹具修订记录（2026-12-15，refine-24 交回重析）

- 按上述 SC-1 夹具缺陷结论完成修订：`scripts/tests/bin/agent/claim-docs-commit-req-20261214-016.test.mjs` 的夹具 `f_world` 中，另一条目 notes.md 的写入从基线提交之前移到 draft 块内（基线之后），恢复「认领前未提交」前置事实；实现代码（core.mjs i_claim 落盘通道）未动，规格与断言不变。
- 修订后复验（工作区 `atb/REQ-20261214-016` 实跑）：`node --test scripts/tests/bin/agent/claim-docs-commit-req-20261214-016.test.mjs` 5 例全绿（SC-1～SC-4 与护栏）；`npm run lint` 0 错误 0 警告。实现侧无需再改代码，续跑按绿灯验收即可。

## 复工复核记录（2026-12-16，复工轮）

- 本轮为人工退回已计划后的复工续验：上一轮实现（core.mjs `f_commitItemDocsForClaim` 落盘通道，停放提交已带）与夹具修订后的测试文件原样保留，未再改代码、未动用例断言与 lint 配置；认领复用原工作区并已合并 dev 同步（合并提交 23083797）。
- 核验 dev 现状：`f_commitItemDocsForClaim` 尚未合回 dev（上一轮未完成合回，本次上报后由系统收口提交补齐合回）。
- 复工实跑（工作区 `atb/REQ-20261214-016`）：`npm run lint` 通过（0 错误 0 警告，退出码 0）；`node --test scripts/tests/bin/agent/claim-docs-commit-req-20261214-016.test.mjs` 5 例全绿（SC-1～SC-4 与护栏，pass 5 / fail 0，退出码 0）。按绿灯验收上报。
- 登记补齐（复工轮）：撤单重排后登记检查失去开发基线，dry-run 把随首轮开发交付的护栏用例 `testClaimSkipsCommitWhenDocsClean` 列为待核对项；按 v2「开发新增的用例必须登记」的开发侧口径，在 test-cases.md 为它补登记 code-ref-js 引用块与 UC-01 用例说明（分析阶段「护栏不登记红灯」的结论不变，登记不改变用例断言与红灯口径）。

## 续跑验收记录（2026-12-15，dev-13）

- 本轮为交回重析后的开发续跑：实现（core.mjs `f_commitItemDocsForClaim` + 两条认领路径落盘调用，停放提交 afabb966 已带）与夹具修订（测试文件工作区未提交改动）均保持原样，未再改代码、未动用例断言与 lint 配置。
- 续跑实跑（工作区 `atb/REQ-20261214-016`）：`npm run lint` 通过（0 错误 0 警告，退出码 0）；`node --test scripts/tests/bin/agent/claim-docs-commit-req-20261214-016.test.mjs` 5 例全绿（SC-1～SC-4 与护栏，pass 5 / fail 0，退出码 0），与 refine-24 修订记录一致，按绿灯验收上报。
