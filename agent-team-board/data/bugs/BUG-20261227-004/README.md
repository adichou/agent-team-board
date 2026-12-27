# BUG-20261227-004 测试夹具按「相对测试文件向上数四级」定位仓库 node_modules，在条目独立工作区内运行时链到不存在的路径，致 ESLint 无法启动、用例批量误报失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-27T02:45:22.453Z
- 引入来源：BUG-20261212-011（把条目工作区的 node_modules 软链移到工作区存放根、工作区内不再出现该路径，但没有同步更新依赖「软链在仓库根」这一布局假设的测试夹具；夹具写法本身最早由 REQ-20261124-002 引入，详见 design.md）

## 问题现象

在条目独立工作区（<仓库名>-worktrees/<条目编号>/）里运行部分测试文件时，用例以「无法核验：ESLint 无法启动：Cannot find module 'eslint/package.json'」失败；同一文件在主仓 dev 检出下全部正常。

实测一例：scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs 在 BUG-20261227-002 的条目工作区内运行，5 个「分析回执世界」用例因此失败；在主仓运行同一文件 24 例只有 1 例失败（那 1 例是 BUG-20261227-003 的红灯，与本单无关）。

这不是个别文件的问题：全仓 scripts/tests/ 下共 34 个测试文件使用同一类「从测试文件位置相对向上定位仓库 node_modules」的夹具写法（登记时按精确写法统计为 31 个；分析阶段复核为 34 个——BUG-20261227-003 的用例于登记后合入，另有 2 个文件用同义的变体写法，见「影响范围」）。这些文件恰好集中在 bin/tasks、bin/loop、bin/commands 分区——正是 v2 模式分析与开发的主要工作场景（在条目工作区内跑本单关联用例），受影响的是 refine done / report 的核验流程与日常测试。

## 复现步骤

1. 准备环境：任选一条已接受/已计划的条目，经 `atb refine next` 或 `atb claim` 让系统检出条目工作区；确认工作区根目录下没有 node_modules——这是设计状态（BUG-20261212-011 起依赖软链建在工作区存放根 agent-team-board-worktrees/，供所有工作区共享）。
2. 从真实入口执行操作：在该工作区根执行 `node --test scripts/tests/bin/tasks/spec-mapping-no-dedicated-case-req-20260916-008.test.mjs`（或任一受影响文件）。
3. 记录出现问题的位置及结果：「分析回执世界」等用例失败，失败原因含「无法核验：ESLint 无法启动：Cannot find module 'eslint/package.json'」。
4. 对照：在工作区根手工补一个指向主仓 node_modules 的软链后重跑，这些用例转为通过（本轮两个分析子代理均以此取得干净结果），证明失败原因是依赖解析悬空而非用例本身。

## 预期行为

- **EXPECT-01 条目工作区内运行受影响测试，依赖解析命中、不再出现「ESLint 无法启动」**：修复后在新建的条目工作区内（工作区根没有 node_modules、依赖软链在工作区存放根）直接运行受影响测试文件，夹具定位仓库依赖的结果命中依赖实际所在的那份 node_modules（可解析到 eslint），用例不再因「ESLint 无法启动」误报失败。验收：在新建条目工作区内逐个运行受影响文件，无「ESLint 无法启动」类环境性失败；工作区内不得为了修复而在工作区根新增 node_modules 链接（那会复现 BUG-20261212-011 的合回卡住问题）。
- **EXPECT-02 主仓 dev 检出下受影响测试结果不变**：主仓布局（node_modules 就在仓库根）下受影响测试的行为与修复前一致——夹具依赖定位继续命中仓库根内那份 node_modules，既有用例红绿结果不变。验收：在主仓 dev 检出运行受影响文件，结果与修复前一致。
- **EXPECT-03 夹具定位依赖不再依赖「测试文件位于仓库根下固定深度」的假设，约定成文**：夹具定位仓库依赖的方式改为与运行布局无关的解析（兼容「仓库根下运行」与「条目工作区内运行」两种布局），34 个受影响文件不再保留「从测试文件位置相对向上数级数」的写法；该约定同步写进交付给 Agent 的测试约定文档 skills/atb-refine-ext/test-writing.md，避免后续新用例再把同一写法带回来。验收：结构扫描 scripts/tests/ 下测试文件无该类写法残留；test-writing.md 写明统一做法（经共享 helper `i_dependencyRoot()`）、禁止事项与原因（工作区布局的依赖链接在工作区存放根）。

## 根因（已核实）

测试文件顶部用 `new URL('../../../../node_modules', import.meta.url)` 从测试文件位置向上数四级找仓库根的 node_modules，再 `symlinkSync` 进临时假世界。该写法假设测试文件永远在仓库根下四级深处、仓库根自己就有 node_modules。而 atb 自 BUG-20261212-011 起故意把 node_modules 软链建在工作区存放根（agent-team-board-worktrees/node_modules，供所有工作区共享），不建在工作区内（原因见 scripts/lib/worktree.mjs 的注释：建在工作区内的链接会被「上报前保存现场」收进分支、卡住合回）。于是测试在工作区内运行时，四级向上落在工作区根、该处没有 node_modules，链进假世界的是悬空链接，假世界内的 `f_lint`（scripts/lib/refine-verification.mjs）用 createRequire 解析 eslint 失败，报「ESLint 无法启动」。

时间线（git log -S 核实）：夹具写法最早出现在 2026-11-24 的 REQ-20261124-002（用例 refine-verification-req-20261124-002.test.mjs，当时主仓布局下写法完全正确）；2026-12-13 的 BUG-20261212-011（提交 685611f06）改变工作区布局后夹具未同步。同根因已于 2026-12-23 在 BUG-20261222-007 修过一批（bin/agent 分区 8 个文件，并建了共享 helper `i_dependencyRoot()`，见 scripts/tests/lib/installed-atb.mjs），但当时未覆盖 bin/tasks、bin/loop、bin/commands 与 ui 分区的其余文件——本单是残留部分的收口。

## 影响范围

grep 与变体复核后共 **34 个测试文件**受影响（均为同一性质：从测试文件位置相对向上定位仓库 node_modules 再链进假世界）：

- 32 个文件含精确写法 `new URL('../../../../node_modules', import.meta.url)`（合计 34 处，其中 spec-mapping-badref-message-bug-20261227-003 与 spec-mapping-no-dedicated-case-req-20260916-008 各有 2 个假世界各链一次）——分布在 scripts/tests/bin/tasks/（27 个）、scripts/tests/bin/loop/（4 个）、scripts/tests/bin/commands/（1 个）。
- 2 个变体写法文件：scripts/tests/ui/requirements/analysis-test-result-req-20261124-007.test.mjs（`new URL('node_modules', f_REPO)`，f_REPO 为四级向上的仓库根）；scripts/tests/ui/requirements/req-detail-testcase.test.mjs（`f_REPOSITORY_ROOT` 逐包软链镜像，工作区布局下读取直接抛错、模块加载失败）。

完整清单与逐文件证据见 test-cases.md「既有用例影响与修订留档」。登记时统计的 31 个为精确写法口径且当时 BUG-20261227-003 的用例尚未合入。

## 引入来源

BUG-20261212-011（工作区布局变更后夹具未同步；写法最早由 REQ-20261124-002 引入，两者均经 `atb show` 核验真实存在）。排查过程与时间线证据见 design.md「引入来源（源单）」。

## 界面展示

不涉及界面改动：本单只改测试夹具的依赖定位方式与技能文档约定，Status Board 页面无任何变化。
