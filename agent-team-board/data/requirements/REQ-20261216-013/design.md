# 设计 — REQ-20261216-013 支持强制删除有条目工作区的条目

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

REQ-20261126-005 之后，删除待接受条目会先核对关联工作区再清理，四类拦截（未提交改动 / 未合入独有提交 / 目录无效 / Git 失败）只能人工手工清场后重试。本单给前三类「内容级」拦截加显式强制放行：人工声明放弃工作区内容后一次删净；拦截防误删的本意与默认路径保持不变。

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：本单为既有删除流程的行为扩展，全部在仓库现有代码与依赖上实现，未引入新开源库（无合适库可直接复用「带工作区条目的删除守卫」这类与本项目数据形态强耦合的能力，引入成本高于自研），不创建 licenses.md。

**实现要点（按数据流）**：

- **核对（`scripts/lib/worktree.mjs` 的 `i_checkWorktreeForDelete`）**：新增 `force` 参数。force 为真时读完工作区记录后直接返回清理计划 `{ rec, dirExists, valid }`，跳过三类内容级核对（目录无效 / 未提交改动 / 未合入独有提交）；`valid` 用既有 `f_isValidWorktreeDir`（纯文件系统判断）算出，供清理阶段区分走 Git 通道还是直接删目录。默认路径（不带 force）一行未改，四种拦截原样。
- **清理（同文件 `i_cleanupWorktreeForDelete`）**：新增 `force` 参数。目录有效时照旧走 `git worktree remove`，force 下追加 `--force` 旗标（Git 语义：跳过脏工作区拒绝——未提交改动与独有提交由此放行，Git 命令失败仍照旧抛 `git-failed` 拦截，现场保留）；目录无效时 Git 会拒绝 remove（not a working tree），force 改为直接删目录并清走同名的登记元数据（`<项目根>/.git/worktrees/<目录名>`，与 Git 自己 remove 工作区时清理登记的范围一致），再照旧删两条分支、删工作区记录。
- **删除入口（`scripts/lib/core.mjs` 的 `i_deleteItem`）**：新增 `force` 选项透传给核对与清理。状态守卫（仅待接受可删）、下属 Bug 守卫、测试文件未提交预检、删除留痕提交全部在 force 之下照旧——强制只豁免工作区内容级核对。
- **终端（`scripts/atb.mjs` delete 命令）**：解析布尔旗标 `--force`，用法提示补 `[--force]`；强制成功第一行输出「已强制删除 …」，其余输出（工作区路径、测试文件清单、留痕提交）与普通删除一致。
- **看板接口（`scripts/server.mjs` DELETE `/api/item/<编号>`）**：读 JSON 请求体，`body.force === true` 时以同一实现带 force 执行；响应数据结构与今天一致（removed / manual / worktree / gitCommit），不新增字段。无请求体的既有请求按 `{}` 解析，行为不变。
- **网页端（`scripts/web/app.js` / `scripts/web/actions/items.mjs` / `application.mjs`）**：「无法删除」对话框（`data-delete-blocked`）在「复制工作区路径」与「关闭」之间新增危险按钮「强制删除」（`data-delete-force`，红色系 `btn danger`），点击后对话框以 `'force'` 关闭；删除流程改为循环——被拦时弹该对话框，选择强制再弹危险二次确认框（新函数 `f_uiDeleteForceConfirm`，标记 `data-delete-force-confirm`：标题「强制删除 <编号>？」，正文完整列出丢弃内容并以「不可恢复」收尾，取消在左、危险确认在右），确认后带 `force:true` 重发删除请求并沿用既有忙态与成功反馈；取消不发任何请求、现场原样。强制后再被拦（仅 Git 硬故障一种可能）回到同一「无法删除」对话框（原因更新为 Git 错误），仍走同一条确认通道。
- **双语文案（`scripts/web/i18n.js`，BUG-20260912-001）**：静态 EN 新增「强制删除 / Force delete」按钮与二次确认正文整句（EN 含 `discards all uncommitted changes` 与 `cannot be undone`）；动态 EN 新增标题插值「强制删除 ◇？/ Force delete $1?」；取消按钮、成功提示沿用既有词条。

## 风险与边界

- **默认路径零改动**：不带 `--force` / `force:true` 时，核对、清理、输出、接口行为与现状完全一致；REQ-20261126-005 与 BUG-20261124-002 的全部既有用例（bin + ui 两族）未修改，实施后与本单用例并行复核通过（bin 28/28、ui 17/17）。
- **Git 硬故障不绕过**：强制只跳过内容级核对；Git 清理命令失败时照旧 `git-failed` 阻止并保留现场（护栏用例看护）。目录无效分支的直接删目录发生在 Git 命令之外（Git 对无效目录本就无法 remove），属既有「无效目录只能整删」口径的自动化。
- **人工确认门槛在网页端而非 CLI**：网页端强制删除经危险二次确认；终端 `--force` 本身即显式声明（与 `atb status --force` 等既有 CLI 口径一致），不再追加交互确认。

## 实施记录（开发阶段补充，2026-12-16）

- 按上节方案实现，未新增用例：分析阶段登记的 7 个红灯用例（SC-01～SC-07）与 4 条护栏全部按已确认口径跑绿，test-cases.md 无需改动。
- 验证记录：`npm run lint` 0 错误 0 警告；`node --test scripts/tests/bin/agent/delete-force-req-20261216-013.test.mjs` 8/8（4 登记 + 4 护栏）；`node --test scripts/tests/ui/requirements/delete-force-req-20261216-013.test.mjs` 3/3，单跑循环 5 轮全部通过；与相邻同族并行（delete-worktree-req-20261126-005、item-delete-tests-bug-20261124-002）bin 28/28、ui 17/17。
