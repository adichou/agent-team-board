# 设计 — REQ-20261126-005 删除条目时没有同步删除对应的 worktree 目录

> 由 Agent 在 /dev 开发前补充，人可随时批注。分析阶段（run-20261127-193855-099c）只写文档、界面演示和测试，不实现业务。规格以同目录 README 为准，这里讲「准备怎么改、为什么这样改、会影响谁」。

## 背景

REQ-20261125-005 让每张在途条目在自己的 git worktree（工作区）里开发：目录在 `<看板目录名>-worktrees/<条目编号>/`，工作分支 `atb/<条目编号>`，停放时书签分支 `atb/parked/<条目编号>`，登记记录 `agent-team-board/runtime/workspaces/<条目编号>.json`。但删除待接受条目的流程（`scripts/lib/core.mjs` 的 `i_deleteItem`，2026-11-26 当前实现）只移除条目目录和状态文件，不读工作区记录、不清目录、不删分支。批量完善后的条目被人工驳回回待接受再删除时，这四样东西就永远留在磁盘和仓库里了。

## 方案

### 收口点：i_deleteItem 一个函数，两条入口共用

终端 `atb delete`（`scripts/atb.mjs`）和网页端 `DELETE /api/item/<编号>`（`scripts/server.mjs`）都走 `i_deleteItem`。把工作区清理做进这个函数，两条入口自动同口径——这正是 SC-01～SC-07（CLI 黑盒）与 SC-10～SC-11（页面）用同一套期望断言的基础。

### 全有或全无：能失败的 Git 操作先做，落盘操作最后做

README 的异常流程要求四种阻止原因下「条目、状态、工作区、记录、分支、目标分支全部原样」。`i_deleteItem` 现在的顺序是守卫 → 删目录 → 留痕提交。若在工作区清理排在删目录之后，Git 中途拒绝（BLOCK-GIT）时条目已经被删掉一半，违反验收条件。所以清理动作重排为：

1. **既有守卫不动**：仅待接受、下属 Bug 守卫、完善中限制照旧先执行，被拒时不碰工作区（护栏用例看护）。
2. **工作区核对与清理（新，建议作为 `worktree.mjs` 的独立函数，例如 `i_cleanupWorktreeForDelete({ dataDir, projectRoot, itemId })`）**：
   - 读工作区记录（`i_readWorktree`），没有记录直接返回「无工作区」；
   - 目录有效性核对（`.git` 指针文件，复用 `i_worktreeView().valid` 口径）→ 无效则 BLOCK-INVALID；
   - `git status --porcelain -uall` 有输出 → BLOCK-DIRTY（原因代码 `uncommitted-changes`）；
   - 对工作分支、书签分支逐条 `git merge-base --is-ancestor <分支> refs/heads/<targetBranch>`（记录缺 `targetBranch` 按 dev，即 `LEGACY_TARGET` 口径），不是祖先 → BLOCK-UNIQUE，反馈带上分支名；
   - 核对全过后执行真正的 Git 清理：目录在时 `git worktree remove`（干净时可不带 `--force`，命令形态与 `i_retryWorktreeCleanup` 一致），再删工作分支与书签分支引用；Git 命令失败 → BLOCK-GIT，带回 stderr 原文；
   - 以上任何一步失败都**不返回成功**，此时还没有动条目目录，现场自然完整。
3. **落盘**：Git 清理成功后才删条目目录、状态文件（原有逻辑）和工作区记录（`f_deleteWorktreeRecord` 已有，幂等）。此时剩余操作只有本地文件删除，不再有可失败的外部依赖。
4. **留痕提交**：沿用现有 `i_commitItemDeletion`，仍是恰好一条 `doc: 删除待接受条目 <编号>`；工作区清理只删目录和引用，不产生新提交。

「清理待处理」遗留（SC-06）自然落进这套顺序：记录还在、目录已不在 → 有效性核对跳过目录删除，只删残留引用和记录。引用本来就不存在时按「已干净」跳过，保证可重入。

### 阻止信息的传递：结构化原因，CLI 和 HTTP 各自呈现

`i_deleteItem` 现在用抛 `i_AtbError` 表达守卫拒绝。工作区阻止需要带**原因代码 + 路径**两个结构化字段，建议新增一个轻量的阻止错误类型（或在 `i_AtbError` 上挂 `blocked` 属性），两个入口各自取用：

- **CLI（atb.mjs）**：捕获后按现有非零退出口径输出——原因说明（未提交改动 / 独有提交 + 分支名 / Git 错误原文 / 目录无效）、工作区路径、「条目与工作区已保留，处理后可重试」指引。
- **HTTP（server.mjs）**：回应 409，JSON 形如 `{ ok: false, blocked: { reason: 'uncommitted-changes', path: '<工作区路径>' } }`（SC-11 断言的契约）。成功路径维持 200 + `gitCommit` 反馈不变。

### 界面：确认多一行、阻止有对话框、进行中防手抖

前端改动集中在 `scripts/web/app.js` 的删除编排与卡片渲染，文案进 `scripts/web/i18n.js` 中英同步：

- **确认框**：条目数据已带 `worktree`（`i_getItemDetail` 挂 `i_worktreeView`，列表项也有 `path/valid`，无需新增服务端字段）。有记录时加 `data-confirm-worktree` 行，说明 + 路径。
- **删除中**：编排层加 busy 标记，卡片渲染 `data-delete-busy="<编号>"` 标注并禁用两个删除入口（卡片垃圾桶、详情 `data-delete-id` 按钮）；请求返回（无论成败）即解除。重复点击直接忽略，不发第二次请求。
- **被阻止对话框**：409 且带 `blocked` 时渲染 `data-delete-blocked` 对话框：标题「无法删除 <编号>」、`data-block-reason`（按 `blocked.reason` 映射四种说明文案）、`data-block-path`（完整路径）、`data-delete-copy-path` 按钮（复用现有剪贴板工具，复制 `blocked.path`）、指引与「关闭」。关闭后原入口可用，可重试。
- **成功提示**：200 时 toast 含「已删除 <编号>」；`worktree` 存在时追加「已清理关联工作区」（SC-10 / SC-12 断言的中英文案）。

界面布局、四种状态与「修改前 / 修改后」对照见条目 `ui-demo.html`（README「界面展示」已链接）。

### 涉及模块

| 模块 | 要改什么 |
| --- | --- |
| `scripts/lib/worktree.mjs` | 新增删除前的核对与清理函数（有效性 / 脏检查 / 独有提交 / worktree remove / 删引用），供 `i_deleteItem` 调用 |
| `scripts/lib/core.mjs` | `i_deleteItem` 接入清理顺序，抛带结构化 `blocked` 的阻止错误 |
| `scripts/atb.mjs` | `delete` 命令输出：成功提「已清理工作区 + 路径」；被阻止时输出原因、路径与重试指引（帮助文案顺带补一句「含关联工作区一并清理」） |
| `scripts/server.mjs` | `DELETE /api/item/<编号>` 被阻止时回应 409 + `blocked`；成功反馈不变 |
| `scripts/web/app.js` | 确认框工作区行、删除中标注与禁用、被阻止对话框（含复制路径）、成功提示文案 |
| `scripts/web/i18n.js` | 上述新增文案的中英对照（中文原文为键） |

**开源选型（REQ-20260909-015）**：本单全部用 Node 内置 `node:test`、项目内 litenvi-node 依赖（`file:../litenvi-node`，0.1.0）与既有 Git 门面，不引入新开源库，无需 licenses.md。

## 风险与边界

- **全有或全无是硬约束**：任何阻止路径下不得留下「条目删了、工作区还在」或反向的半成品状态。实现时若调整内部步骤顺序，必须保持可观察行为不变（红灯用例已把四类阻止现场逐一钉住）。
- **记录是唯一事实来源**：没有工作区记录就不碰任何分支（防止误删同名历史分支）；记录指向的引用可能已被人工删过，按「已干净」跳过，不报错。
- **只动本条目名下**：清理范围限定为记录里的路径、`atb/<编号>`、`atb/parked/<编号>` 与该条记录；目标分支只读核对（merge-base），绝不移动或改写。
- **非 git 项目与旧数据**：非 git 项目没有工作区记录，行为与现状完全一致（SPEC-02）；旧记录缺 `targetBranch` 按 dev，与 `i_worktreeView` 现行口径一致。
- **测试环境的 Git 形态**：内存 Git（litenvi-node 0.1.0）已支持本单用到的命令形态——`worktree` 子命令、`merge-base --is-ancestor`、`update-ref -d`、`rev-parse --verify --quiet`——红灯用例已在真实入口跑通过装配，开发无需再扩库能力。
- **文案与 i18n**：新增界面文案必须中英同步并跑 i18n 相关测试（BUG-20260912-001）；CLI 文案只中文，无 i18n 负担。
- **帮助与文档**：`atb help`、`scripts/lib/cli-registry.mjs` 里 delete 的描述可顺带更新；属可测行为的技能 / commands 文档若有涉及删除口径的句子，随实现一并核对。
