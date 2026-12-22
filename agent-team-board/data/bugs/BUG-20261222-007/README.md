# BUG-20261222-007 自建守卫夹具的 node_modules 链接指向仓库根：条目工作区布局下悬空，守卫拦截类用例 fail-open

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-21T18:31:07.843Z

## 问题现象

在条目独立工作区（REQ-20261125-005 的 `<仓库名>-worktrees/<单号>/` 布局）里跑守卫类测试时，`scripts/tests/bin/agent/` 下 8 个「自建守卫夹具」测试文件（自己复制守卫副本、搭临时世界，不经过共享 mock-agent 夹具）的 41 个用例全部失败；同样命令在主仓布局下全部通过。共享 mock-agent 夹具的同类问题已随 BUG-20261221-012 修复，本单是自建夹具的残余。

后果有两层：

1. **测试失真**：守卫副本加载失败时守卫进程直接退出（退出码 1），「应被拦截」的用例拿不到拦截结果而失败，「应放行」的前置基线也一起失败——这些单子当初登记的拦截语义在工作区布局下完全无法验证。
2. **开发受阻**：在这些条目的工作区里做 AI 开发时，本单关联用例跑不到绿，也无法用它们确认守卫行为没被改坏。

失败集中在两个自建守卫夹具文件（共 10 例，登记现象即来自它们）：

- `scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs`（9 例：SC-01~SC-06 登记 + 3 护栏）
- `scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs`（1 例：SC-01）

本轮分析按调用链排查（步骤四）把同形态的自建守卫夹具全部核实了一遍，工作区布局下红的不止上面 2 个文件，而是同目录同装配形态的全部 8 个文件（41 例全红）；其中 6 个文件的报错先落在另一条失败链上（见「复现步骤」第 4 步与 design.md 根因分析），修好表层报错后同样会暴露悬空链接问题，因此一并纳入本单修复范围：

| 文件 | 用例数 | 工作区布局实测 | 失败报错 |
| --- | --- | --- | --- |
| worktree-main-guard-readonly-bug-20261207-002 | 9 | 全红 | 守卫副本 `Cannot find package 'litenvi-node'` |
| commit-guard-hint-no-item-ids-bug-20261212-009 | 1 | 全红 | 同上 |
| worktree-guard-req-20261125-005 | 6 | 全红 | `依赖未准备：cron-parser`（掩蔽层） |
| worktree-main-guard-req-20261129-003 | 4 | 全红 | 同上（掩蔽层） |
| worktree-guard-cd-relative-bug-20261126-006 | 4 | 全红 | 同上（掩蔽层） |
| root-doc-guard-req-20261216-001 | 5 | 全红 | 同上（掩蔽层） |
| board-cred-doc-guard-bug-20261217-023 | 5 | 全红 | 同上（掩蔽层） |
| protected-paths-closeout-req-20261220-004 | 7 | 全红 | 同上（掩蔽层） |

范围外发现（本单不修）：`scripts/tests/bin/tasks/`、`scripts/tests/bin/ui/` 下另有约 70 个测试文件在工作区布局红，报错同为「依赖未准备：cron-parser」——它们红在「文件模拟排除清单缺存放根依赖链接」这一缺口上，不涉及守卫副本，也不是守卫夹具。该缺口已登记 BUG-20261222-008（accepted，约 45 文件 146 例口径）承接；本单只收守卫夹具家族（上表 8 个文件），与其边界按文件清单划分，互不重叠。另有 1 个特殊形态（serve-project-scope-bug-20261212-004，安装形态世界的链接悬空）不属守卫夹具，随 BUG-20261222-008 一并排查归类。

## 复现步骤

1. 准备环境与数据：在主仓认领任一条目，得到条目独立工作区（`<仓库上级目录>/<仓库名>-worktrees/<单号>/`）。该布局下工作区根**没有** node_modules，依赖由存放根（`<仓库名>-worktrees/`）上的 node_modules 链接提供（REQ-20261125-005 SPEC-01、BUG-20261212-011）。
2. 从真实入口执行操作：进入条目工作区，运行点名文件：
   `node --test scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs`
3. 记录出现问题的位置及结果：9 个用例全部 fail。失败栈首层是 `ERR_MODULE_NOT_FOUND: Cannot find package 'litenvi-node' imported from …/atb-guard-readonly-*/board/scripts/state-guard.mjs`——测试把守卫副本复制进临时世界并在子进程加载，副本的裸 specifier 沿「世界根 → node_modules 链接」解析，而该链接指向**仓库根**的 node_modules（`f_REPOSITORY/node_modules`），工作区布局下仓库根没有这份依赖，链接悬空。守卫加载失败即放行，拦截类断言失败。另一文件 commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs 同理（1 例红）。
4. 观察掩蔽层（其余 6 个文件）：在同一工作区运行 `node --test scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs` 等 6 个文件，报错是 `lite-cmd-node：依赖未准备：cron-parser`——这批文件经共享模拟 Agent 的 CLI 边界启动 ATB，模拟安装的依赖检查沿源码根逐级向上找 node_modules，而它们自建世界的文件模拟排除清单没把工作区存放根依赖链接排除在外，链接被内存文件卷遮住，已装依赖被误判缺失（与 BUG-20261221-012 修共享夹具前同款）。该层报错先于守卫加载出现；对照修复实验（design.md 方案节）证实这 6 个文件把掩蔽层修掉后，同样会暴露第 3 步的悬空链接问题，所以两处装配都要修。
5. 对照组：在主仓布局（仓库根就是 dev 工作目录、仓库根存在 node_modules）运行同 8 个文件，41 例全部 pass——问题只在条目工作区布局出现。

## 期望行为

### EXPECT-01 世界根依赖链接指向依赖实际所在的那份 node_modules

8 个自建守卫夹具文件给临时世界建的 node_modules 链接，目标从「仓库根的 node_modules」改为依赖实际所在的那份（复用 `scripts/tests/lib/installed-atb.mjs` 的 `i_dependencyRoot()`，即 BUG-20261221-012 为共享夹具引入的同一入口）。验收判定：条目工作区布局下运行点名 2 个文件（worktree-main-guard-readonly、commit-guard-hint），用例不再报 `Cannot find package 'litenvi-node'`，恢复按守卫真实判定出拦截/放行结果。

### EXPECT-02 文件模拟排除清单包含工作区存放根依赖链接

6 个经模拟 Agent CLI 边界启动 ATB 的夹具文件（worktree-guard、worktree-main-guard-req-20261129-003、worktree-guard-cd-relative、root-doc-guard、board-cred-doc-guard、protected-paths-closeout），自建世界的 `fs.t_mock` 排除清单补上 `i_dependencyExcludeRoots()`（BUG-20261221-012 同款），让模拟安装的依赖检查能沿真实盘读到存放根链接里的已装依赖。验收判定：这 6 个文件的报错不再是「依赖未准备：cron-parser」，且结合 EXPECT-01 修复后整体转绿。

### EXPECT-03 守卫拦截判定按各单原语义恢复

装配修好后，41 个用例（37 登记 + 4 护栏）的断言按各单当初登记的语义在工作区布局通过：拦截类用例拿到退出码 2 与预期提示，放行类用例拿到退出码 0；fail-open（守卫加载失败当放行）不再发生在夹具装配层。本单不改任何用例的业务输入与断言，也不改守卫源码。验收判定：8 个文件全部用例在工作区布局转绿，断言失败数为 0。

### EXPECT-04 主仓布局行为不回归

修复只改夹具装配（链接目标与排除清单），主仓布局下这些文件的红绿现状必须保持（当前 41 例全绿）。验收判定：修复后在主仓布局重跑同 8 个文件，仍全部通过。

### 界面设计

#### 界面展示

不涉及界面改动：本单修复对象是测试夹具装配（node_modules 链接目标与文件模拟排除清单），不触及任何看板界面、文案或交互。

### 验收说明

- 条目工作区布局：`node --test` 逐个运行上表 8 个文件，41 例全部 pass；`scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs` 与 `commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs` 的失败栈里不再出现 `Cannot find package 'litenvi-node'`，其余 6 个文件不再出现「依赖未准备：cron-parser」。
- 主仓布局：同 8 个文件重跑仍全部 pass（EXPECT-04）。
- 静态检查：按项目 eslint.config.mjs 对 8 个修订文件跑 lint，0 错误 0 警告；不通过放宽规则或新增忽略换通过。
- 修复方式核对：只改 8 个测试文件的夹具装配行（链接目标换 `i_dependencyRoot()`、排除清单补 `i_dependencyExcludeRoots()`），不改守卫源码（scripts/state-guard.mjs）、不改用例的业务断言、不改 litenvi-node 及其他项目。
- 范围外遗留如实记录：tasks/ui 下约 70 个文件的「依赖未准备」红已在 BUG-20261222-008（accepted）登记承接，不在本单验收口径内；本单与其按上表 8 文件边界划分，不重复修订。
