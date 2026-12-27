# 设计 — BUG-20261227-005 serve 类测试夹具以仓库根常量拼接 node_modules 链接进假世界，条目工作区内运行时悬空致 serve 用例环境性失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

写法起源：**BUG-20261127-001**（核验存在，状态 done）。2026-11-27 提交 b884e74c6 新建 `scripts/tests/lib/source-fixture.mjs`，首次出现「由测试文件位置向上数四级取仓库根常量，再拼接 node_modules 软链进假世界」的夹具写法（当时该写法完全正确：主仓布局仓库根自有 node_modules，且尚未有条目独立工作区布局）。

复制路径（五个 serve 测试文件各自在自己单的开发轮引入，git log -S 与提交日期核实）：

| 测试文件 | 引入单（核验存在） | 引入提交 | 日期 |
| --- | --- | --- | --- |
| serve-beta-mode-req-20261206-002.test.mjs | REQ-20261206-002 | 7725b3c43 | 2026-12-07 |
| serve-command-module-mode-bug-20261209-003.test.mjs | BUG-20261209-003 | 1c9dc7fae | 2026-12-10 |
| serve-beta-title-req-20261210-007.test.mjs | REQ-20261210-007 | 6dd18f596 | 2026-12-11 |
| serve-project-scope-bug-20261211-002.test.mjs | BUG-20261211-002 | cef040164 | 2026-12-12 |
| serve-project-scope-bug-20261212-004.test.mjs | BUG-20261212-004 | ee88776da | 2026-12-13 |

缺陷显形的布局前提：**BUG-20261212-011**（核验存在，状态 done；提交 685611f06 等，2026-12-13 首次落盘、2026-12-15 重做合回）把条目工作区的依赖软链移到工作区存放根，工作区内不再有 node_modules。前四个文件的引入都早于该布局变更（当时链的是真实存在的仓库根 node_modules）；第五个（BUG-20261212-004，2026-12-13 21:21）晚于布局变更首次落盘、早于其重做合回，行文照抄既有 serve 文件，未按新布局审视。

同根因的既往修复（均未覆盖本单 5 个文件）：BUG-20261222-007（bin/agent 分区 8 个文件改经 `i_dependencyRoot()` 并建立该共享 helper）、BUG-20261222-019（source-fixture.mjs 本体改布局感知：逐级向上找 node_modules、仓库根仅兜底）、BUG-20261227-004（34 个「相对向上数级数直接取 node_modules」文件统一改经 `i_dependencyRoot()`，其结构守护模式清单是已确认变体的封闭集合，不含本单「仓库根常量 + path.join 拼接」拼写，故漏网）。

## 根因分析

serve 类夹具要在内存假世界里复现 npm 全局安装产物的启动环境（真实临时目录按 npm 产物布局摆出 `atb-cmdstart-*/node_modules/agent-team-board/`）：bin/atb 与 scripts 入口从仓库拷贝、scripts/lib 与 scripts/web 软链回仓库、node_modules 也软链回「仓库根的那份」——依赖位置由仓库根常量 `f_REPO`（`new URL('../../../../', import.meta.url)`）拼接。调用链：`f_defaultServe`（npm install -g 安装形态源码根 → 运行 atb serve）→ 假世界内真实执行 `atb.mjs` → ESM 解析 `litenvi-node`（package.json dependencies 声明的运行时依赖）→ 沿安装产物父目录找 node_modules → 命中的是悬空链接 → `ERR_MODULE_NOT_FOUND`。源码启动一侧（`f_betaServe` 直接 `node <仓库>/scripts/atb.mjs serve`）不经过安装产物，不受影响。

四道固定检查的步骤四（调用链复核）结论：`f_REPO` 在这 5 个文件里的其余用途（copyFileSync bin/atb、scripts/atb.mjs、scripts/server.mjs，symlink scripts/lib、scripts/web，源码启动 bash 路径）都指向工作区内真实存在的路径，不受布局变更影响——本单只需修 node_modules 一处链接目标，不扩大改动面。同能力其他使用点（约 46 个测试文件、mock-agent 钩子夹具、source-fixture.mjs）已走共享口径，见 README「影响范围」。

## 方案

与 BUG-20261227-004 同一口径：5 个 serve 文件的夹具行把链接目标从「仓库根常量拼接的 node_modules」换成共享 helper **`i_dependencyRoot()`**（scripts/tests/lib/installed-atb.mjs），并把它加进既有的 `installed-atb.mjs` 导入（这 5 个文件已导入 `i_sourceExcludeRoots`，是同文件内的一行导入扩充 + 一行夹具替换，共 10 行改动）。

`i_dependencyRoot()` 能直接覆盖 serve 类文件的目录层级，无需扩展：它自源码根（scripts/tests 的上三级）沿父目录逐级向上找装有本仓声明依赖（node_modules/litenvi-node 存在）的那份 node_modules——主仓布局命中仓库根内那份；条目工作区布局命中存放根链接那份。004 的守护用例已在 `scripts/tests/bin/tasks` 同级深度（即 serve 文件所在深度）验证过两种布局的命中，本单 SC-02 再以 serve 夹具的安装产物链路形态复验一次。

用例侧约定：本单守护文件 `scripts/tests/config/atb-refine-ext-bug-20261227-005.test.mjs` 的 `f_legacyServeFixtureLink()` 在登记时内联复刻夹具现行写法（红灯）；开发修复时把该函数体同步换成 `return i_dependencyRoot();`（方法名、调用形态、断言语义不变，修订依据见 test-cases.md「既有用例影响与修订留档」），不改则该用例保持红灯。约定文档 test-writing.md 无需改动：BUG-20261227-004 已成文「不得先算出仓库根常量再拼接 node_modules 的同义变体」（本单 SC-01 / SC-02 对该约定有守护断言）。

**开源选型（REQ-20260909-015）**：不引入新依赖——复用本仓既有共享 helper 与 litenvi-node 既有能力，无库引入、无 vendor，不创建 licenses.md。

**分析轮的临时绕过（不是修复，留痕防误读）**：为在条目工作区内取得 5 个 serve 文件的「补链转绿」对照证据，分析轮曾在工作区根临时建过指向主仓 node_modules 的软链，实测后**已拆除**（工作区根现无 node_modules，恢复缺陷原生形态）。这只是复现对照手段；真正的修复是改夹具定位，不得以在工作区根建链代替——那会复现 BUG-20261212-011 的「链接被收进分支、卡住合回」问题。

## 风险与边界

- **行为面不变**：夹具换链接目标后，两种布局下解析结果都与原意图（仓库依赖实际所在那份）一致，5 个文件的既有用例断言一字不动；主仓 dev 检出下红绿不变（修复前主仓全绿，见 README 问题现象）。
- **不触碰的边界**：不改业务源码（scripts/lib、scripts/atb.mjs、server）；不改 litenvi-node、eslint 插件与 lint 规则/配置/忽略项；不删改已确认用例；不在工作区根建 node_modules 链接作为「修复」。
- **结构守护的防误报**：SC-01 扫描模式只收「symlinkSync 源为仓库根常量与 node_modules 拼接」形态（path.join 已确认变体 + 模板串预防变体），与 004 的封闭清单不重叠；内存卷假项目布局、临时目录 demo 包、安装产物目标位（`symlinkSync(i_dependencyRoot(), …)` 与 symlink 第二参数）等合法写法均不命中——登记时实测全仓仅 5 个 serve 文件命中。未来出现经共享 helper 的合法新形态被误报时，扩清单、不放宽断言（沿用 004 纪律）。
- **验证范围（v2 分态）**：本单开发只跑 `npm run lint` 与本单关联用例（守护文件 2 例）；5 个 serve 文件自身在修复后应于干净工作区复跑核验 11 例环境性失败清零（EXPECT-01 验收），主仓复跑核验红绿不变（EXPECT-02 验收）。
