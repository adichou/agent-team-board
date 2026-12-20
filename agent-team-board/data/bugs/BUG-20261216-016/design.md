# 设计 — BUG-20261216-016 新建版本功能不可用

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-004（发布模块整体流程优化：版本计划按版本号组织，稳定性驱动发布检查，清单对比后一键发布）

REQ-20261215-004 经 `atb list` 核验真实存在（合并提交 b1336ad30，2026-12-16 合入 dev）。该单重做发布模块时重写了已发布只读锁的受控清单 `VERSION_WRITE_CONTROLS`（scripts/web/build.js）：把全局新建通道的 `#bldNewBtn`、`#bldCreateBtn`、`#bldNewVersion` 与查看类的 `[data-diff-file]`、`[data-diff-retry]`、`[data-goto-item]` 一并列入。旧清单（BUG-20260929-001 引入该锁时）只含版本内编辑 / 合并 / 发布类控件，没有这批全局与查看控件，旧版无此问题。

## 相关单据

- BUG-20261216-020：同一根因的完整受控清单梳理与人工确认口径（「查看类控件一并解锁」，人工于 2026-12-16 确认），修复已在开发中。时间线：本单（016）08:22 先以概括标题登记，020 09:37 由人工深入定位后以精确标题登记；两单按各自流程推进。020 的修复（收窄受控清单）合入 dev 后，本单三条创建路径用例应随之转绿；若人工决定两单合并处理，以 020 的修复为准，本单用例保留为「新建版本全局通道」的回归覆盖。

## 根因分析

调用链（从用户点击到功能被锁死）：

1. 用户点「＋ 新建版本」→ click 事件先被视图级捕获监听 `stopPublishedEvent`（scripts/web/build.js，`lockPublishedControls` 末尾以 `addEventListener(type, stopPublishedEvent, true)` 挂到 click / keydown / change / input 四类事件）拦下：`e.target.closest(VERSION_WRITE_CONTROLS)` 命中 `#bldNewBtn`。
2. `controlVersion(i_el)` 判定这次点击属于哪个版本：`#bldNewBtn` 不在任何 `[data-ver-id]` 卡片内（它在页签行的工具区 `bld-tabs-tools`），也不在删除确认弹层里，于是回落 `selVersion()`——当前选中的版本。
3. 选中版本已发布（服务端 /api/build/state 按 `release.confirmedAt` 推导 `release.published`，前端 `publishedOf` 读取）且不属于 npm 续跑豁免（`npmResumeControl`）→ `preventDefault()` + `stopImmediatePropagation()`：点击根本到不了 `openCreatePanel`。
4. 锁的另一半 `lockPublishedControls` 在每次渲染后把同一清单里的控件直接 `disabled` 并挂只读 title——按钮呈灰色，连点击机会都没有。
5. 面板内两条路径同样被锁：`#bldNewVersion` 的 input 事件（草稿更新 `updateCreateDraft`）与 keydown Enter（`submitCreate`）、`#bldCreateBtn` 的 click（`submitCreate`）都在受控清单里，走同一拦截逻辑——即使面板能打开，创建也发不出请求。

为什么默认就坏：`refresh()` 的选中回落逻辑是「无选中或选中已失效 → 取列表最新」；看板只有已发布的 2.0.1 时默认选中它，锁立即生效。用户不需要做任何「选错版本」的操作，功能呈现为整条不可用。

服务端链路核对（不受影响的通道）：POST /api/build/version → `i_createVersion`（scripts/lib/build-store.mjs）本身正常，既有契约用例 release-plan-create-req-20261215-004.test.mjs 全绿；定时发布等服务端创建路径不经该前端锁，不受影响。缺陷仅在前端视图锁层。

同一能力其他使用点核对（步骤四：不只看出问题的那一处）：`stopPublishedEvent` 与 `lockPublishedControls` 是这份清单仅有的两个使用点，吃同一份 `VERSION_WRITE_CONTROLS`。逐项核对清单：`[data-rel-start]`（发布）、`[data-ver-delete]`（删除入口）、`#bldDeleteGo`（删除确认）、`#bldEditInfo`（编辑基本信息）是已发布版本内的写操作，锁定属预期，保持不动；误锁的是全局新建三控件（本单修复对象）与查看类三控件（BUG-20261216-020 的修复对象）。

## 方案（修复方向，供开发执行）

收窄已发布只读锁的受控清单 `VERSION_WRITE_CONTROLS`：只保留版本内写操作控件（`#bldEditInfo`、`[data-ver-delete]`、`#bldDeleteGo`、`[data-rel-start]`），移出全局新建三控件（`#bldNewBtn`、`#bldCreateBtn`、`#bldNewVersion`）与查看类三控件（`[data-diff-file]`、`[data-diff-retry]`、`[data-goto-item]`）。与 BUG-20261216-020 已人工确认的口径一致（「只保留对写操作的锁定」）。若 020 的修复先合入 dev，本单开发只需跑本单三条用例核对转绿，不必重复改码；若本单先开发，只改本单范围内的三个全局控件亦可，但需与 020 的修复合并核对避免冲突。

**开源选型（REQ-20260909-015）**：本单是对既有前端控件清单的收窄调整，无新增依赖、无自研新库需求，不创建 licenses.md。

## 风险与边界

- 锁收窄后勿反向放宽：删除、发起发布、编辑基本信息在已发布版本下必须保持禁用（020 用例与本单 README 边界均有约定）。
- npm 续跑豁免（`npmResumeControl`）只匹配发布页签内控件，随清单收窄自然收窄，无需改动。
- 空注册表（无任何版本）不受影响：`selVersion()` 为 null 时锁不生效，新建入口本来就可用。
- 界面无布局改动，仅控件可用性变化；i18n 无新文案（只读提示文案保留给版本内写控件）。

## 实施记录（开发轮，2026-12-17，dev-g）

- 改动点（仅 scripts/web/build.js 一处）：`VERSION_WRITE_CONTROLS` 收窄，移出全局新建三控件 `#bldNewBtn` / `#bldCreateBtn` / `#bldNewVersion`，并在清单上方补注释说明「全局新建通道不列入锁清单」，防止后续回归时被重新加回。清单保留版本内写控件（`#bldEditInfo` / `[data-ver-delete]` / `#bldDeleteGo` / `[data-rel-start]`）与查看类三控件——查看类属 BUG-20261216-020 范围（该单仍在开发中），本单不动，避免两单改动冲突。
- 与 020 合并核对：020 的修复（继续收窄查看类控件）与本单改动作用于同一清单的不同条目，互不重叠，先后合入均可干净合并；本单开发时 020 尚未合入 dev，故按设计预案「本单先开发」路径执行。
- 验证（v2 口径：lint + 本单关联用例）：
  - 修复前红灯复现：`node --test scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs` → 3/3 红，均红在 `#bldNewBtn` 禁用断言，与分析轮记录一致。
  - 修复后：同命令 → 3/3 通过；单跑循环 3 次全部通过（界面用例稳定性复核，无 only/skip/todo 遗留）；与相邻同族用例 `release-plan-create-req-20261215-004.test.mjs` 并行跑一次 → 5/5 通过（含该基线 2 例，确认服务端创建通道不受影响）。
  - 静态检查：`npm run lint` → 0 错误 0 警告（结果见 test-report.md）。
- 开发阶段未新增用例，test-cases.md 不需改（三条用例均为分析轮已登记用例）。
