# 设计 — BUG-20261222-007 自建守卫夹具的 node_modules 链接指向仓库根：条目工作区布局下悬空，守卫拦截类用例 fail-open

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261125-005 + BUG-20261212-011（经 `atb list` 核验真实存在）
  - 前提被改变：REQ-20261125-005 引入条目独立工作区后，「仓库根＝依赖根」不再恒成立——工作区根没有 node_modules，依赖改由存放根（`<仓库名>-worktrees/`）上的链接提供；BUG-20261212-011 把链接落点定在存放根。
  - 受影响写法：上述 8 个自建守卫夹具文件在装配世界时写死 `symlinkSync(<仓库根>/node_modules, <世界根>/node_modules)`（含 `new URL('../../../../node_modules', import.meta.url)` 的同义形态），该写法在主仓布局（早期守卫用例 REQ-20261129-003 / REQ-20261125-005 时期）一直成立，工作区布局引入后未同步。
  - 暴露时机：BUG-20261221-012 开发期在条目工作区跑守卫类用例发现；该单当时只修了共享 mock-agent 夹具（`i_dependencyRoot()` / `i_dependencyExcludeRoots()` 即该单引入），自建夹具文件未同步，遗留为本单。

## 根因分析

自建守卫夹具的装配把两个「依赖在哪里」的事实写死在了主仓布局上，工作区布局下两处都失真：

**失败链 A（守卫副本裸 specifier 解析失败 → fail-open）**。夹具把 `scripts/state-guard.mjs` 及其相对导入闭包复制进真盘临时世界（守卫副本必须落真实磁盘才能被原生模块加载器加载），再用 `child.spawn('node', <世界里的守卫副本>)` 按宿主钩子的声明形态驱动完整判定。守卫副本 `import fs from 'litenvi-node/lite-fs.mjs'` 等裸 specifier 由 Node 沿副本位置逐级向上找 node_modules 解析：`<世界>/board/scripts/ → <世界>/board/ → <世界>/node_modules`。夹具在世界根建的链接指向**仓库根**的 node_modules——主仓布局下这份存在，链接有效；条目工作区布局下仓库根没有 node_modules，链接悬空，解析抛 `ERR_MODULE_NOT_FOUND`，守卫子进程以退出码 1 结束。守卫协议里退出码 2 才是拦截，其他退出码按放行处理（fail-open），于是拦截类用例断言「退出码 2」失败、放行前置基线断言也失败。直接暴露的是 worktree-main-guard-readonly（9 例）与 commit-guard-hint（1 例），共 10 例。

**失败链 B（文件模拟排除清单缺存放根依赖链接 → 已装依赖被误判缺失）**。其余 6 个文件经共享模拟 Agent 的 CLI 边界启动 ATB，启动前先经 `i_installedAtbEnv` 做模拟安装；lite-cmd-node 的依赖检查用文件门面沿源码根逐级向上核对 `node_modules/<依赖>/package.json`，检查路径为 `<工作区根>/node_modules`（不存在）→ `<存放根>/node_modules`（链接，真实存在）。但夹具自建世界的 `fs.t_mock({ exclude: [...] })` 只排除了真实仓库根、litenvi 库目录与临时世界，没排除存放根链接——内存卷把它遮住，检查读不到已装的 cron-parser，报「依赖未准备」退出。这与 BUG-20261221-012 修共享夹具前是同一个缺口：共享夹具当时补了 `i_dependencyExcludeRoots()`，自建世界文件没跟上。该层报错先于守卫加载出现，掩蔽了链 A；经修复实验证实（见方案节），只修链 B 后这 6 个文件会立刻暴露链 A，所以两处必须一起修。

**为什么「复现 10 例」与实测 41 例不一致**：登记时只点名了链 A 直接暴露的 2 个文件（10 例）；本轮按调用链把同目录同装配形态的自建守卫夹具全部实测，确认另外 6 个文件（31 例）红在同一前提失真上，修复动作完全一致，一并纳入（调用链分析的三选一取「本单修」——同族同因同修法，拆单反而留下继续红的守卫测试）。

## 方案

修复只动 8 个测试文件的夹具装配，不动业务源码、不动用例断言，复用 BUG-20261221-012 已引入的公开 helper（`scripts/tests/lib/installed-atb.mjs`），不新增任何依赖：

1. **链接目标**：8 个文件的世界根 node_modules 链接目标统一改为 `i_dependencyRoot()`（依赖实际所在的那份 node_modules；从 `../../lib/installed-atb.mjs` 导入）：
   - `scripts/tests/bin/agent/worktree-main-guard-readonly-bug-20261207-002.test.mjs`（现 L80）
   - `scripts/tests/bin/agent/commit-guard-hint-no-item-ids-bug-20261212-009.test.mjs`（现 L69）
   - `scripts/tests/bin/agent/worktree-guard-req-20261125-005.test.mjs`（现 L91）
   - `scripts/tests/bin/agent/worktree-main-guard-req-20261129-003.test.mjs`（现 L85）
   - `scripts/tests/bin/agent/worktree-guard-cd-relative-bug-20261126-006.test.mjs`（现 L93）
   - `scripts/tests/bin/agent/root-doc-guard-req-20261216-001.test.mjs`（现 L97）
   - `scripts/tests/bin/agent/board-cred-doc-guard-bug-20261217-023.test.mjs`（现 L109）
   - `scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs`（现 L44，形态为 `new URL('../../../../node_modules', import.meta.url)`，语义相同）
2. **排除清单**：除前 2 个文件外（不经模拟安装，已实测无需排除项），其余 6 个文件的 `fs.t_mock({ exclude: [...] })` 追加 `...i_dependencyExcludeRoots()`，把工作区存放根依赖链接排除在内存卷外。
3. **执行命令**：条目工作区内 `node --test scripts/tests/bin/agent/<文件名>` 逐个验证转绿；主仓布局复跑同 8 个文件确认不回归；`npx eslint <8 个文件>` 0 错 0 警。
4. **分析期用例修订（已完成）**：worktree-guard SC-25、worktree-main-guard-req-20261129-003 SC-01、worktree-guard-cd-relative SC-01、protected-paths-closeout SC-01 四例既有用例，把经模拟 Agent 的首个交互包进 `assert.doesNotReject`（BUG-20261221-012 新用例同款手法）——依赖解析失效时用例红在「装配有效性」断言（`ERR_ASSERTION`）而非静默抛 `ERR_TEST_FAILURE` 装配错误，成功路径与业务断言不变。其余 37 例断言与输入一律不动。

修复方案已用最小实验验证（分析期临时改动后还原，未留在工作区）：链 A 代表文件只改链接目标后 9 例全绿；链 B 代表文件两处同改后 5 例全绿；protected-paths-closeout 同改后 7 例全绿。

**开源选型（REQ-20260909-015）**：本单不引入新的开源库——修复复用项目已声明的 litenvi-node 依赖与项目自有 helper（installed-atb.mjs），无 vendor、无新增第三方依赖，故不创建 licenses.md。自研理由：改动为既有测试装配的两行参数修正，无合适开源库可言。

## 风险与边界

- **fail-open 语义不在本单改动范围**：守卫「加载失败按放行」是钩子协议的既有降级策略，本单只消除夹具装配层的加载失败，不评价也不修改该策略本身。
- **范围外遗留与边界**：tasks/ui 目录约 70 个测试文件的 exclude 缺口已在 BUG-20261222-008（accepted）登记承接，非守卫夹具，不并入本单；本单与其按「上表 8 个守卫夹具文件」的文件清单划分边界，8 个文件的 exclude 与链接目标都在本单一次修好，避免 008 修完 exclude 后这 6 个文件再暴露链 A 的断档。
- **主仓布局回归风险低**：`i_dependencyRoot()` 在主仓布局解析结果就是仓库根的 node_modules，`i_dependencyExcludeRoots()` 在主仓布局返回空数组，均与现状等价；修复后仍需在主仓复跑 8 个文件确认。
- **依赖 helper 的上游稳定性**：`i_dependencyRoot()` / `i_dependencyExcludeRoots()` 是项目内 scripts/tests/lib 的公开测试 helper（非 litenvi 上游接口），随本仓源码演进，无跨仓耦合。

## 开发实施记录（2026-12-22）

按方案节逐条落地，只动 8 个测试文件的夹具装配，未改守卫源码、未改任何用例的业务输入与断言、未新增用例（test-cases.md 无需更新）：

1. **链接目标**：8 个文件的世界根 node_modules 链接统一改为 `i_dependencyRoot()`（从 `../../lib/installed-atb.mjs` 导入），并紧邻行补一句注释说明写死仓库根为何在工作区布局悬空；protected-paths-closeout 的 `new URL('../../../../node_modules', import.meta.url)` 同义形态一并替换。
2. **排除清单**：后 6 个文件（worktree-guard、worktree-main-guard-req、worktree-guard-cd-relative、root-doc-guard、board-cred-doc-guard、protected-paths-closeout）的 `fs.t_mock({ exclude: [...] })` 追加 `...i_dependencyExcludeRoots()` 并注明用途；前 2 个文件（readonly、commit-guard-hint）不经模拟安装，按方案不补。

验证（命令、范围、退出码均如实记录）：

- **工作区布局（本单主验证）**：`node --test scripts/tests/bin/agent/<文件>` 逐个跑 8 个文件，41 例全部 pass、0 fail（9+1+6+4+4+5+5+7）；两处旧报错（`Cannot find package 'litenvi-node'`、「依赖未准备：cron-parser」）不再出现。
- **主仓布局不回归（EXPECT-04）**：主仓 dev 内容只读导出到临时目录（`git archive dev`）、软链主仓 node_modules 复现「仓库根带依赖」布局，放入修复后 8 个文件复跑，41 例全部 pass——不写入主仓源码，等价于合回后在主仓复跑；且 `i_dependencyRoot()` 主仓布局解析即仓库根 node_modules、`i_dependencyExcludeRoots()` 返回空数组，与旧装配语义一致。
- **静态检查**：`npx eslint <8 个修订文件>`（项目 eslint.config.mjs）退出码 0，0 错 0 警；未改任何 lint 规则或忽略项。
- 分析期最小实验（readonly 9 例、root-doc-guard 5 例、protected-paths-closeout 7 例临时改动全绿后还原）与本次正式修改结果一致，修法得到开发期全量复核。
