# BUG-20261227-005 serve 类测试夹具以仓库根常量拼接 node_modules 链接进假世界，条目工作区内运行时悬空致 serve 用例环境性失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-27T05:32:44.846Z
- 引入来源：BUG-20261127-001（2026-11-27 在 scripts/tests/lib/source-fixture.mjs 首建「仓库根常量拼接 node_modules 再软链进假世界」的夹具写法；REQ-20261206-002 起 5 个 serve 测试文件在各自开发单中逐单复制该写法，详见 design.md「引入来源（源单）」）

## 问题现象

在条目独立工作区（agent-team-board-worktrees/<条目编号>/）里运行 serve 类测试文件时，凡走「命令形态 atb」（bin/atb 包装器 → npm 安装产物）启动看板的用例，以 `ERR_MODULE_NOT_FOUND: Cannot find package 'litenvi-node'` 环境性失败；同一批文件在主仓 dev 检出下全部正常。

这是 BUG-20261227-004 的同根因残留（第三批）：5 个 serve 类测试文件（scripts/tests/bin/tasks/ 下的 serve-beta-mode-req-20261206-002、serve-beta-title-req-20261210-007、serve-command-module-mode-bug-20261209-003、serve-project-scope-bug-20261211-002、serve-project-scope-bug-20261212-004）的夹具在文件顶部用 `liteFs.symlinkSync(path.join(f_REPO, 'node_modules'), 安装产物/node_modules)` 把仓库根 node_modules 链进模拟 npm 安装产物；其中 `f_REPO` 由 `new URL('../../../../', import.meta.url)` 取得（仓库根常量）。这种「仓库根常量 + 拼接」写法与 004 修掉的「相对测试文件向上数级数直接取 node_modules」不同形，004 的结构守护（scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs）的模式清单是已确认变体的封闭集合，不覆盖本单这种写法，故漏网。

本单分析轮在干净条目工作区（工作区根无 node_modules）逐文件实测（`node --test <文件>`，2026-12-27）：

| 测试文件 | 用例数 | 通过 | 环境性失败 |
| --- | --- | --- | --- |
| serve-beta-mode-req-20261206-002 | 9 | 4 | 5 |
| serve-beta-title-req-20261210-007 | 3 | 2 | 1 |
| serve-command-module-mode-bug-20261209-003 | 4 | 3 | 1 |
| serve-project-scope-bug-20261211-002 | 2 | 1 | 1 |
| serve-project-scope-bug-20261212-004 | 3 | 0 | 3 |
| 合计 | 21 | 10 | 11 |

失败用例全部是「命令形态 atb serve」一侧（源码启动一侧不受影响——它直接运行工作区内真实存在的 scripts/atb.mjs，不需要依赖链接）；BUG-20261227-004 实施轮对 serve-beta-mode 的实测（9 例 5 失败）与本轮一致。scripts/tests/lib/source-fixture.mjs 已是布局感知共享口径（逐级向上找 node_modules，仓库根仅兜底，BUG-20261222-019 修复），不在本单范围。

## 复现步骤

1. 准备环境：任选一条条目经 `atb refine next` 或 `atb claim` 让系统检出条目工作区；确认工作区根目录下没有 node_modules——这是设计状态（BUG-20261212-011 起依赖软链建在工作区存放根 agent-team-board-worktrees/，供所有工作区共享）。
2. 从真实入口执行操作：在该工作区根执行 `node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs`（或上表任一受影响文件）。
3. 记录出现问题的位置及结果：命令形态 serve 用例失败，失败断言携带的 stderr 为 `Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'litenvi-node' imported from /private/var/.../atb-cmdstart-*/node_modules/agent-team-board/scripts/atb.mjs`——安装形态源码根里的 node_modules 是悬空链接，`atb.mjs` 解析不到运行时依赖（litenvi-node 是 package.json dependencies 声明的运行时依赖）。
4. 对照：在工作区根手工补一个指向主仓 node_modules 的软链后重跑，环境性失败转绿（本单分析轮实测 serve-project-scope-bug-20261212-004 从 0/3 转 3/3；补链后已拆除，这只是复现对照的绕过手段、不是修复），证明失败原因是夹具依赖链接悬空而非用例断言本身。

## 预期行为

- **EXPECT-01 条目工作区内运行 serve 类测试，夹具依赖链接命中、环境性失败清零**：修复后在条目工作区内（工作区根没有 node_modules、依赖软链在工作区存放根）直接运行 5 个 serve 测试文件，夹具链进假世界安装产物的 node_modules 命中依赖实际所在的那份（可解析到 litenvi-node），不再出现 `ERR_MODULE_NOT_FOUND` 类环境性失败，用例回到各自应有红绿。验收：干净条目工作区内逐个运行 5 个文件，11 例环境性失败清零；且不得为了修复而在工作区根新增 node_modules 链接（那会复现 BUG-20261212-011 的合回卡住问题）。
- **EXPECT-02 主仓 dev 检出下 serve 类测试结果不变**：主仓布局（node_modules 就在仓库根）下 5 个文件的夹具行为与修复前一致——依赖定位继续命中仓库根内那份 node_modules，既有用例红绿结果不变。验收：在主仓 dev 检出运行 5 个文件，结果与修复前一致（修复前主仓全绿）。
- **EXPECT-03 夹具定位依赖不再依赖「仓库根自己就有 node_modules」的假设**：5 个 serve 文件的夹具链接目标改经共享 helper `i_dependencyRoot()`（scripts/tests/lib/installed-atb.mjs，与 BUG-20261227-004 修复后的全部夹具同一口径），scripts/tests/ 测试源码树不再保留「仓库根常量拼接 node_modules 软链进假世界」的写法。验收：结构扫描 scripts/tests/ 下测试文件，该形态零命中（登记时 5 个文件命中）；既有约定文档 skills/atb-refine-ext/test-writing.md 已写明该禁止（BUG-20261227-004 成文），本单不放宽、不需改文档。

## 根因（已核实）

serve 类夹具要在内存假世界里复现 npm 全局安装产物的启动环境：在真实临时目录按 npm 产物布局摆出 `atb-cmdstart-*/node_modules/agent-team-board/`，bin/atb、scripts 入口从真实仓库拷贝，scripts/lib、scripts/web 软链回真实仓库，node_modules 也软链回「仓库根的那份」——依赖的实际位置是从测试文件位置向上数四级取得的仓库根常量 `f_REPO` 拼出来的。该写法隐含「仓库根自己就有 node_modules」的假设。而 atb 自 BUG-20261212-011 起把条目工作区的依赖软链建在工作区存放根（agent-team-board-worktrees/node_modules，供所有工作区共享），工作区内没有 node_modules（原因见 scripts/lib/worktree.mjs 注释：建在工作区内的链接会被「上报前保存现场」收进分支、卡住合回）。于是夹具在工作区内运行时，`f_REPO/node_modules` 不存在，链进安装产物的是悬空链接，命令形态 atb 一启动解析 litenvi-node 即失败。

时间线（git log -S 与提交日期核实）：写法最早出现在 2026-11-27 的 BUG-20261127-001（提交 b884e74c6，scripts/tests/lib/source-fixture.mjs 首建）；REQ-20261206-002（2026-12-07，提交 7725b3c43）把它复制进 serve-beta-mode 测试，随后 BUG-20261209-003（2026-12-10）、REQ-20261210-007（2026-12-11）、BUG-20261211-002（2026-12-12）、BUG-20261212-004（2026-12-13）各自新建 serve 测试时照抄同一行文；2026-12-13/15 的 BUG-20261212-011（提交 685611f06 等）改变工作区布局后夹具未同步。同根因已修过两批：BUG-20261222-007（bin/agent 分区 8 个文件，建立共享 helper `i_dependencyRoot()`）、BUG-20261222-019（source-fixture.mjs 共享夹具改布局感知）与 BUG-20261227-004（34 个「相对向上数级数」文件统一改经 `i_dependencyRoot()`）——均未覆盖本单这 5 个文件，因为它们用的是另一种拼写形态。

## 影响范围

grep 与变体逐个核对后共 **5 个测试文件**受影响（均为同一性质：以仓库根常量拼接出 node_modules 再软链进假世界安装产物，行文完全一致）：

- scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs（第 56 行）
- scripts/tests/bin/tasks/serve-beta-title-req-20261210-007.test.mjs（第 57 行）
- scripts/tests/bin/tasks/serve-command-module-mode-bug-20261209-003.test.mjs（第 74 行）
- scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs（第 54 行）
- scripts/tests/bin/tasks/serve-project-scope-bug-20261212-004.test.mjs（第 53 行）

核对过、确认不在本单范围的同形态疑点：模板串拼接（`${…}/node_modules`）与字符串拼接变体——现存命中全部是内存卷内假项目布局或临时目录 demo 包（dep-debug / deps-consistency / mergeback-depdebug 系列），不是仓库依赖定位；`req-detail-testcase.test.mjs` 的 `f_REPOSITORY_ROOT` 只作消息数据传给 coverage 夹具，不链 node_modules；`serve-source-relay.mjs` 只用仓库根定位 scripts/atb.mjs 源码入口（工作区内真实存在）；`mock-agent.mjs` 钩子夹具与约 46 个既有测试文件已走 `i_dependencyRoot()` 共享口径（BUG-20261222-007 / BUG-20261227-004 修复）。

## 界面展示

不涉及界面改动：本单只改测试夹具的依赖定位方式，Status Board 页面无任何变化。
