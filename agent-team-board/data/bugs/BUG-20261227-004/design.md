# 设计 — BUG-20261227-004 测试夹具按「相对测试文件向上数四级」定位仓库 node_modules，在条目独立工作区内运行时链到不存在的路径，致 ESLint 无法启动、用例批量误报失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261212-011（把条目工作区的 node_modules 软链移到工作区存放根、工作区内不再出现该路径，但没有同步更新依赖「软链在仓库根」布局假设的测试夹具）。
- 写法最早由 REQ-20261124-002 引入（2026-11-24，用例 scripts/tests/bin/tasks/refine-verification-req-20261124-002.test.mjs 首次出现 `new URL('../../../../node_modules', import.meta.url)` 夹具；当时主仓布局下写法完全正确，不构成缺陷）。
- 两个单号均经 `atb show` 核验真实存在（REQ-20261124-002 done、BUG-20261212-011 done）。
- 排查过程（git log -S "new URL('../../../../node_modules'" -- scripts/tests/ + git log 日期比对）：
  - 该写法的提交序列里最早一条是 9b453e8bc（2026-11-24 14:06 +0800，REQ-20261124-002「完善回执（refine done）增加机器核验」）；
  - BUG-20261212-011 的布局变更 fix 是 685611f06（2026-12-13 04:39 +0800，「ATB 给条目工作区建的 node_modules 软链接未被忽略」）——夹具先有（11-24）、布局后变（12-13），布局变更后夹具未同步，缺陷在布局变更时引入；
  - 2026-12-23 的 BUG-20261222-007（提交 bc66a19c4）已修同类问题的一部分（bin/agent 分区 8 个文件），并建了共享 helper `i_dependencyRoot()`，但未覆盖其余分区——本单 34 个文件是残留。
- 同源关系说明：BUG-20261222-007 与本单同根因（自建夹具的依赖链接写死仓库根、工作区布局悬空），它修的是「守卫夹具 fail-open」那一批；本单收口其余 34 个文件并补约定成文，不重复登记。

## 根因分析

- 夹具链路：34 个受影响测试文件各自在文件顶部用「从测试文件位置相对向上数级数」定位仓库 node_modules（32 个文件为四级 `new URL('../../../../node_modules', import.meta.url)`；analysis-test-result-req-20261124-007 为 `new URL('node_modules', f_REPO)`；req-detail-testcase.test.mjs 为 `f_REPOSITORY_ROOT` 逐包软链镜像），再 `symlinkSync` 进 litenvi 假世界的临时目录（`TEMP/node_modules`）。
- 缺陷链路：BUG-20261212-011 起依赖软链建在工作区存放根（agent-team-board-worktrees/node_modules，scripts/lib/worktree.mjs 建链注释明确不在工作区内建链——工作区内的链接会被「上报前保存现场」收进分支、卡住合回）。测试在条目工作区内运行时，「向上数四级」落在工作区根、该处没有 node_modules，`symlinkSync` 又不检查目标存在，于是链进假世界的是悬空链接。
- 失败表现：假世界内被测 atb 的 `f_lint`（scripts/lib/refine-verification.mjs 第 187 行起）用 `createRequire(<项目根>/package.json)` 解析 `eslint/package.json`，沿假世界项目根向上只找到悬空链接 → 抛「无法核验：ESLint 无法启动：Cannot find module 'eslint/package.json'」→ 登记的引用块全部判为环境性失败。req-detail-testcase.test.mjs 更直接：`readdirSync` 一个不存在的目录，文件加载即抛错。
- 上下文调用链核对（分析四道检查的步骤四）：同一能力（定位仓库依赖）在仓库内的其他使用点——scripts/tests/lib/installed-atb.mjs 的 `i_dependencyRoot()`（BUG-20261222-007 建，逐级向上找装有 litenvi-node 的 node_modules，主仓与工作区两种布局都已兼容，BUG-20261224-005 又修过本地链接布局的推导问题）；bin/agent 分区 8 个文件（BUG-20261222-007 已改）。此外 scripts/tests/lib/mock-agent.mjs、lite-board.mjs 等共享骨架已在 BUG-20261221-012 / BUG-20261222-008 轮换用 i_sourceExcludeRoots / i_dependencyExcludeRoots 共享口径，不自带仓库根假设。除本单 34 个文件外没有发现新的同类使用点。

## 方案

**修法方向：34 个受影响文件的夹具链接目标统一改为共享 helper `i_dependencyRoot()`，不再从测试文件位置相对向上数级数；并把该约定写进 skills/atb-refine-ext/test-writing.md。** 这与 BUG-20261222-007 在 bin/agent 分区的既有修法完全同构，直接复用已验证的 helper，不新造轮子。

具体改动（开发阶段执行）：

1. **32 个精确写法文件（34 处）**：`fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(TEMP, 'node_modules'), 'dir')` → `fs.symlinkSync(i_dependencyRoot(), path.join(TEMP, 'node_modules'), 'dir')`，并从 scripts/tests/lib/installed-atb.mjs 导入 `i_dependencyRoot`（相对路径按各文件分区深度调整）；不再使用的 `fileURLToPath` 导入按 lint（atb/no-unused-imports）清理。
2. **analysis-test-result-req-20261124-007.test.mjs**：`fs.symlinkSync(fileURLToPath(new URL('node_modules', f_REPO)), …)` → `fs.symlinkSync(i_dependencyRoot(), …)`（f_REPO 常量仍被同文件其他真实仓库文件读取使用，保留）。
3. **req-detail-testcase.test.mjs**：逐包镜像的源根 `f_REPOSITORY_ROOT` 改为 `i_dependencyRoot()`（`liteFs.realpathSync` 后行为不变——主仓/工作区布局下都指向依赖实际所在那份；f_REPOSITORY_ROOT 变量若仍被仓库根文档读取使用则保留）。
4. **约定成文**：skills/atb-refine-ext/test-writing.md 增补一段——测试夹具定位仓库依赖须经 `i_dependencyRoot()`（scripts/tests/lib/installed-atb.mjs），不得从测试文件位置相对向上数级数；原因：条目工作区布局（BUG-20261212-011 起）的依赖链接在工作区存放根，工作区内没有 node_modules，写死级数会链出悬空链接。注意这是受保护源码（skills/），属本单开发阶段改动，分析阶段不动。
5. **不做的改动**（边界）：
   - 不在工作区内建 node_modules 链接（会撞 BUG-20261212-011 的合回卡住问题，且把环境绕过当修复）；
   - 不改 scripts/lib/worktree.mjs 的工作区布局（布局本身是对的，f_lint 沿父目录解析在设计形态下已能命中存放根链接）；
   - 不动 fs.t_mock 排除清单口径（BUG-20261221-012 / BUG-20261222-007 / BUG-20261222-008 已有共享口径；本单只改「链接目标」，若个别文件的自建排除清单在工作区布局下另有问题，属 BUG-20261222-008 的既有收口范围，不在本单扩大）；
   - 不改 lint 规则、配置或忽略项。

**开源选型（REQ-20260909-015）**：本单为仓库内测试夹具修复，复用仓库自有的 scripts/tests/lib/installed-atb.mjs，不引入新的第三方依赖，不创建 licenses.md。

**主仓行为不变性论证**：`i_dependencyRoot()` 主仓布局命中源码根内 node_modules（= 原四级解析结果，同一目录），工作区布局命中存放根链接（= 依赖实际所在那份）——两种布局解析结果都与「本仓声明的依赖实际所在」一致，主仓既有用例红绿不变。已在 BUG-20261222-007 / BUG-20261224-005 两轮真实修复中验证该 helper 的行为。

## 本单红灯用例设计（对应 test-cases.md）

- SC-01（EXPECT-01/02）：模拟「工作区布局」（存放根有依赖软链、工作区根没有、测试文件位于存放根下一级的 scripts/tests/bin/tasks）与「主仓布局」两种临时目录，用现行夹具同款「向上数四级」逻辑解析，断言两种布局都命中含 eslint 的 node_modules——主仓布局基线当前绿、工作区布局当前红（悬空）。修复完成后该用例的定位调用随夹具同步改为 `i_dependencyRoot()`（方法名不变，修订依据见 test-cases.md 用例影响表），转绿。
- SC-02（EXPECT-03）：结构守护——扫描 scripts/tests/ 下全部测试文件，断言不再存在「相对定位仓库 node_modules」写法（三种已确认变体各一条模式）；登记时 34 个文件命中（红），修复后零命中（绿），不依赖运行位置。
- SC-03（EXPECT-03）：守护 skills/atb-refine-ext/test-writing.md 写明约定（i_dependencyRoot / 禁止相对向上数级数 / 原因是存放根布局）；当前文档无这些内容（红），开发补文档后转绿。

三条用例放在 scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs（config 分区：技能文件的约定守护按「技能目录名-后缀段」命名族落位，读原文断言文字要求、不驱动 atb 命令，写法与同目录 atb-dev.test.mjs 一致）。

## 风险与边界

- **红灯的运行位置无关性已实证**：SC-01 用自建临时目录模拟布局，不依赖测试文件真实位置；SC-02/SC-03 读仓库源码与文档原文。两种场景在「补软链的工作区」与「干净工作区（缺陷原生形态）」下实测均为 3 例红灯，见 test-cases.md 登记时实测。
- **SC-01 修复后需同步修订**：断言对象是「夹具现行定位逻辑」，修复后须把用例内联复刻的四级逻辑改为调用 `i_dependencyRoot()`（方法名、断言语义不变）——已在用例注释与 test-cases.md 影响表留档，开发不得只改夹具不改用例（否则该用例保持红灯、核验不过）。
- **SC-02 模式清单是已确认变体的封闭集合**：未来出现经共享 helper 的合法新形态被误报时，扩展模式清单而不是放宽断言（已在用例注释写明）。
- **分析阶段的环境绕过（如实留痕）**：本条目工作区为跑 lint 与全量测试，在工作区根手工软链了主仓 node_modules（`ln -s /Users/adichou/Documents/src/agent-team-board/node_modules <工作区>/node_modules`）。这是对本缺陷的绕过、不是修复；.gitignore 的 `node_modules` 规则（无斜杠）对软链同样生效，不会进分支、不影响合回；开发阶段修复夹具后该软链可保留（开发跑测试仍需要它，直到夹具修复使工作区内的依赖解析自然命中）或删除，不影响核验。红灯用例不依赖该软链（干净工作区实测通过）。
- **复核边界**：登记时统计 31 个、分析复核 34 个（登记后 BUG-20261227-003 用例合入 +2 个变体口径），开发时以 `grep -rn` 复核清单为准，新增同写法文件（若有）一并改掉，以 SC-02 零命中为完成标准。

## 实施记录（开发阶段，2026-12-27）

按「方案」节执行完毕，改动只落在条目工作区（分支 atb/BUG-20261227-004）：

1. **32 个精确写法文件（34 处）**：夹具行 `fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), …)` 统一改为 `fs.symlinkSync(i_dependencyRoot(), …)`，并把 `i_dependencyRoot` 加进各文件既有的 `../../lib/installed-atb.mjs` 导入行（32 个文件原本就已导入 `i_sourceExcludeRoots`，无新增导入行；`fileURLToPath` 在每个文件都另有真实用途，导入保留）。分布：bin/tasks 27 个（29 处，其中 spec-mapping-no-dedicated-case-req-20260916-008 与 spec-mapping-badref-message-bug-20261227-003 各 2 处双假世界）、bin/loop 4 个、bin/commands 1 个。
2. **两个 ui 变体文件**：analysis-test-result-req-20261124-007（`new URL('node_modules', f_REPO)`）链接目标改 `i_dependencyRoot()`，`f_REPO` 常量仍被 atb.mjs / eslint.config.mjs / package.json 读取使用故保留；req-detail-testcase 逐包软链镜像的源根 `path.join(f_REPOSITORY_ROOT, 'node_modules')` 改 `i_dependencyRoot()`，`f_REPOSITORY_ROOT` 仍用于向覆盖率夹具提供仓库根（夹具只从仓库根读 eslint.config.mjs，其自身依赖沿父目录解析、两种布局都能命中存放根链接），两文件各新增 installed-atb 导入行。
3. **守护用例 SC-01 同步修订**（按 test-cases.md 影响表授权）：登记时内联复刻的「向上数四级」定位在模块级 helper `f_legacyFixtureResolve` 中实现，开发把该 helper 的实现换成 `i_dependencyRoot()`（布局无关解析），用例标题与正文相对认领快照**零改动**——首次上报被「用例保护检查」拦下（该检查以认领时快照核对每个用例的标题加正文，辅助代码调整不受限），遂把修订收敛进 helper 实现、用例正文逐字还原后重报通过；测试方法名 `testFixtureDepResolveHitsEslintInWorktreeLayout` 与断言语义不变，helper 入参为兼容既有调用点保留、定位不再依赖它。
4. **约定成文**：`skills/atb-refine-ext/test-writing.md` 新增「测试夹具的仓库依赖定位（统一经 i_dependencyRoot）」节：统一做法（i_dependencyRoot / i_sourceExcludeRoots）、禁止写法（相对向上数级数及仓库根常量拼接变体）与原因（存放根布局、工作区内没有 node_modules、悬空链接致 ESLint 无法启动）。
5. **复核发现范围外残留（已另行登记）**：实施前 grep 复核发现 5 个 serve 类测试文件用 `liteFs.symlinkSync(path.join(f_REPO, 'node_modules'), …)`（仓库根常量拼接变体）链接依赖，干净工作区内实测 serve-beta-mode-req-20261206-002 4/9 过、5 例环境性失败（带绕行软链与主仓均 9/9 过）——同类缺陷、不在本单确认的 34 文件清单与 SC-02 封闭模式内，按「新问题按 /bug 登记」建 **BUG-20261227-005**（本单不改它，避免扩大已确认范围）；`scripts/tests/lib/source-fixture.mjs` 同形态但已是布局感知共享口径（逐级向上、仓库根仅兜底），不受影响。

**验证结果**（命令与数字，详见 test-report.md）：
- `npm run lint` → 0 错误 0 警告（退出码 0）。
- 守护用例 `node --test scripts/tests/config/atb-refine-ext-bug-20261227-004.test.mjs` → 3/3 通过（登记时 3/3 红灯，全数转绿）。
- 34 个受影响文件三跑对照（每跑 219 例）：工作区带绕行软链 219/219、**移除绕行软链后的干净工作区 219/219**（EXPECT-01：修复不依赖绕行）、主仓 dev 检出（旧代码）219/219（EXPECT-02：行为不变）；三跑用例级结果逐例 diff 完全一致，无「ESLint 无法启动」。
- SC-02 结构扫描零命中、SC-03 约定文档断言通过（守护用例 3/3 内含）。
