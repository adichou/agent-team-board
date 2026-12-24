# 设计 — BUG-20261224-005 dev 全量测试红灯从 2 例涨到 75 例：守卫与钩子拦截类用例大面积失败

> 由 Agent 在分析轮（run-20261224-142845-8cbd）补全根因与方案；人可随时批注。开发实施按本设计执行。

## 引入来源（源单）

两族失败来源不同（编号均经 `atb list` / 插件仓 git 历史核验真实存在）：

- **A 族（守卫钩子拦截 61 例）**：引入来源 BUG-20261221-012——它的修复提交 6ac916c12（12-22）给 `scripts/tests/lib/installed-atb.mjs` 加了 `i_dependencyRoot()`：用 `import.meta.resolve('litenvi-node/lite-fs.mjs')` 的解析结果向上推两级拿「依赖实际所在的那份 node_modules」。npm 安装布局下该解析落在仓内 node_modules，推导正确；当 litenvi-node 以符号链接（官方登记的本地链接工作流）安装时，Node 默认对解析结果取真实路径，推导落到依赖包检出目录的上级（不是任何 node_modules）。该缺陷自 12-22 起潜伏，12-23 11:33 之后主仓做了本地链接才显性化——12-24 05:05 全量起 A 族 61 例整体失真。
- **B 族（refine 回执核验 13 例）**：引入来源 REQ-20261215-005——它给 atb-eslint-plugin 的 `no-missing-test-comment` 规则升级为四要素逐项检查（插件仓提交 ba2aae1，12-21；npm 发布版 1.3.0，本仓 package.json 声明 1.3.0，当前经本地链接用插件 dev 版同规则）。REQ-20261215-007 的存量整改按该规则改写了仓库自有 200 个测试文件，但 refine 回执核验测试**内嵌的样例用例夹具**（临时条目里登记的 sample 用例）不在整改范围，样例注释仍只有「场景：」，被新规则报错，期望「回执照常通过」的用例随之失败。

排查过程（为什么排除登记时的两个怀疑对象）：fd4989b88（BUG-20261222-014）只改 `scripts/atb.mjs` 与 `scripts/lib/worktree.mjs`；REQ-20261215-007 只改测试文件注释与具名回调。两者都不触碰守卫导入闭包（state-guard → commit-store/task-settings/core-base/js·swift lintest-info/package-info/code-scan，9 个文件逐个核对导入无新增）、hooks/hooks.json（窗口内零改动）与 refine 样例模板；同一批提交在 npm 依赖布局下全量是绿的（12-23 11:33 实证 2 例失败）。真正的分界是 node_modules 的本地链接状态，不是 dev 提交内容。

## 根因分析

### A 族：守卫副本在夹具世界里解析不到 espree，守卫启动即失败，宿主按放行处理

失败链条五步，每步都有实证：

1. **布局**：`node_modules/litenvi-node`、`node_modules/atb-eslint-plugin` 是指向同级开发检出的符号链接（package.json「//」登记的官方工作流；12-23 11:33 后建立，主仓与存放根 `agent-team-board-worktrees/node_modules` 两处都在）。
2. **推导**：Node ESM 对 `import.meta.resolve` 结果默认取真实路径（已用 `node -e` 实证：默认解析到 `/Users/adichou/Documents/src/litenvi-node/scripts/lite-fs.mjs`，加 `--preserve-symlinks` 才落在仓内 node_modules）。`i_dependencyRoot()`（installed-atb.mjs 15-17 行）据此得到 `/Users/adichou/Documents/src`——一个不含任何 node_modules 的目录；npm 布局下同一段代码得到 `<仓>/node_modules`（正确）。
3. **装配**：mock-agent 钩子夹具（`f_ensureHookFixture`）和自装配的守卫夹具（worktree-main-guard-readonly 等）把 `i_dependencyRoot()` 符号链接为夹具世界的 node_modules；fs mock 的排除清单也按这套推导。夹具根在仓外临时目录，守卫副本的裸导入只能经这条符号链解析。
4. **炸点**：守卫副本 `scripts/lib/stack-support/js/lintest-info.mjs` 有裸导入 `espree`（BUG-20261217-019 起）。经错误符号链解析 → `ERR_MODULE_NOT_FOUND: Cannot find package 'espree'`（用仓外探针脚本复现夹具装配并直调守卫副本，stderr 原文捕获）。守卫子进程启动即退，模块加载层面就死，跟守卫判定逻辑无关。
5. **失真**：宿主把「钩子运行失败」按放行处理（litenvi-node 既有语义）→ 应被拦截的 Write/Edit/apply_patch 直达工具层（报「File has not been read yet」）或真实落盘，Bash 提交真实执行 → 61 例拦截断言整体失真。A 族在临时 worktree 里「二分不可靠」的原因同源：工作区布局的依赖在存放根链接里，同样的推导错误让任何 worktree 检出自带这批失败。

这个调用链上的其他使用点（步骤四检查）：`i_dependencyRoot()` 的消费方共 10+ 个测试文件（mock-agent、worktree-guard、worktree-main-guard、readonly、board-cred-doc-guard、root-doc-guard、commit-guard-hint、closeout-guard-packagejson 两份、protected-paths-closeout），全部经同一符号链接装配，修一处推导全部受益；`i_dependencyExcludeRoots()` / `i_sourceExcludeRoots()` 建立在同一推导上，随修复自动回到正确根，不需要逐文件改排除清单。

### B 族：内嵌样例夹具比现行注释规则少两个要素

refine 回执核验会对条目登记的用例跑真实 ESLint（这是 BUG-20261212-009 等单确立的核验行为，本身工作正常——失败诊断里能看到完整的规则报错）。5 个测试文件各自有一个 `f_sampleCase` 生成器，注释模板只含「场景：」（4 个文件形如 `` return `/** 场景：${scene} …` ``，case-registration 形如 `` /** 场景：${f_ID} ${scene} */ ``），生成的样例被 `atb/no-missing-test-comment` 报「缺少：「输入：」、「预期：」」，凡是期望「回执照常通过」的用例（13 例）就断言失败。每个文件恰好一个这样的模板（逐文件 grep 确认唯一），修法点集中。

### 为什么归为两族而不是三个

登记时列的「清单登记」11 例（C 族）已由 BUG-20261224-002 修绿，本单不再处理；refine 用例（B 族）与守卫夹具（A 族）虽然都被「本地链接」这个环境状态触发，但一个修依赖根推导（夹具装配缺陷），一个补样例注释（夹具内容过期），修法互不依赖、可分别验证，design 里分列。两族都在本单标题「全量红灯恢复」范围内，不拆单；如人工希望 B 族（或 A 族）单独走，可从本单拆出，规格已按族独立编号（EXPECT-01/02 属 A，EXPECT-03 属 B）。

## 方案

修复分两组，互不依赖；开发阶段按 TDD 先让本单登记的红灯用例转绿。

**A 组（EXPECT-01/02）：修 `scripts/tests/lib/installed-atb.mjs` 的依赖根推导，不改产品代码。**

- `i_dependencyRoot()` 改为「从源码根逐级向上找装有本仓声明依赖的那份 node_modules」：从模块自身位置（或 `f_ROOT`）向上逐级检查 `<dir>/node_modules/litenvi-node` 存在（`fs.existsSync` 跟随符号链接），命中即返回该 node_modules。主仓布局命中仓内 node_modules，条目工作区布局命中存放根链接那份（保持 BUG-20261221-012 / BUG-20261222-007 的既有约定），本地链接布局下命中的目录里 espree 等声明依赖齐全——三种布局都不再逃逸到仓外。
- 同步更新 `i_dependencyExcludeRoots()` / `i_sourceExcludeRoots()` 的注释与行为核验：排除的根随新推导走，保持「依赖所在的 node_modules 子树读真实盘」的既有隔离口径，不放宽内存隔离边界。
- mock-agent 的 `MODULE_COPIES` 注释与夹具装配逻辑不必改清单本身（闭包 9 文件已闭合），但依赖符号链注释要与新推导口径一致；guard-fixture-closure 两份防线用例保持原断言不放宽。
- 验证口径：`npm install` 恢复 npm 依赖跑一次 A 族相关文件全绿；重新执行本地链接命令再跑一次仍全绿（本单红灯用例即按链接布局写成红灯）。node_modules 与锁文件的切换严格按 package.json「//」登记步骤，不提交本地链接状态。

**B 组（EXPECT-03）：补全 5 个文件的样例注释模板。**

- 5 个文件（case-registration-req-20261125-004、spec-mapping-no-dedicated-case-req-20260916-008、refine-existing-refs-bug-20261128-008、refine-spec-baseline-req-20261201-001、refine-done-reject-no-item-ids-bug-20261212-009，均在 `scripts/tests/bin/tasks/`）的 `f_sampleCase` 注释模板补「输入：」「预期：」两行，文案与样例行为一致（输入 = 经宿主终端执行的帮助命令；预期 = 退出码等于用例期望）；「场景：」「单号：」保持原样。
- 不改 `f_runnerOutput`、回执核验与退回逻辑，不放宽 `no-missing-test-comment` 规则；除这 5 处模板外不动其他内容。
- 修法属「让既有过期用例恢复」：与 13 例既有失败用例的对应关系在 test-cases.md 用例统计里逐文件列明。

**公共接口（arch/stack-public-api.json）**：本单不新增、不修改、不删除任何技术栈目录契约方法或 `lang-router.mjs` 门面导出；改动面在 `scripts/tests/lib/`（测试装配）与测试文件内嵌样例，不在公共接口清单范围内。

**开源选型（REQ-20260909-015）**：本单为测试夹具与样例修复，不引入任何新依赖，不涉及开源库选型，不创建 licenses.md。

## 风险与边界

- **依赖根推导是共享装配**：改动影响全部守卫夹具与 fs mock 排除清单。边界：只在「推导结果必须是含声明依赖的 node_modules」这一契约内改，不改 mock-agent 的拷贝清单、不改守卫语义、不改 litenvi-node 的宿主「钩子失败按放行」语义（那是宿主既有设计，A 族红灯用例复绿即证明守卫可加载，放行语义另属依赖仓范围）。
- **环境状态不进仓库**：本地链接是 node_modules 本地状态，修复不提交任何链接痕迹；验收要在两种布局下各验一轮，避免「只在链接布局绿、npm 布局红」的反向回归。
- **B 族只动样例注释**：样例是回执核验的输入数据，补齐后核验行为不变；若实跑发现核验对四要素有额外形态要求（如断言码提取），按实跑结果微调样例断言文案，不改核验逻辑。
- **登记时的两个怀疑对象**已排除（见引入来源排查过程），不需要回退任何 dev 提交。
- **全量基线**：修复后 `npm test` 在 dev 应 0 失败；如合回时其他单新引入失败，按归属另开条目，不在本单扩大范围。

## 实施记录（开发轮，owner zcode-dev-red-restore）

按设计实施，改动共 7 个文件（`git diff --stat` 为准），公共接口零变更：

**A 组（EXPECT-01/02）**
- `scripts/tests/lib/installed-atb.mjs`：`i_dependencyRoot()` 弃用「import.meta.resolve 解析结果向上推两级」，改为自源码根（f_ROOT）沿父目录逐级向上找装有本仓声明依赖的那份 node_modules（检查 `<目录>/node_modules/litenvi-node` 存在，existsSync 跟随符号链接；未命中兜底返回源码根内那份）。推导经 lite-fs 门面读真实盘——首个候选就在源码根内，任何测试世界的排除清单都含源码根，首步即得真实答案，与文件卷 mock 状态无关。不引入 `node:fs`（仓库黑名单规则 `atb/no-blacklist-module-imports` 禁止直接加载，首版已按规则改回 lite 门面）。同步更新 `i_dependencyExcludeRoots()` 注释（与推导同一逐级向上口径）。
- `scripts/tests/lib/mock-agent.mjs`：仅按设计要求对齐依赖符号链注释（MODULE_COPIES 清单与装配逻辑零改动）。

**B 组（EXPECT-03）**
- 5 个 refine 核验测试文件的 `f_sampleCase` 注释模板各补「输入：」「预期：」两行（输入 = 经宿主终端执行 atb 帮助命令；预期 = 帮助命令的退出码等于用例期望），「场景：」「单号：」原文保持；case-registration 的单行模板展开为多行块注释。核验逻辑、运行器替身与规则断言零改动。

**验证（npm 布局与本地链接布局各一轮）**
- 布局准备：工作区原本无自己的 node_modules（依赖在存放根共享链接里）；先 `npm install` 装 npm 版依赖（148 包，锁文件随后还原——dev 锁文件里 cron-parser 镜像字段 `^5.10.6` 与 package.json 精确声明不一致属既有状态，npm 顺手改写了镜像，本单不携带）；再 `atb deps sync BUG-20261224-005` 把调试中的 litenvi-node / atb-eslint-plugin 本地链接对齐进工作区（本地链接布局）。
- 红转绿证据：本单新增用例 SC-01 登记时红（`actual: 'src'`），修复后在两种布局均绿；A 族 16 个文件 86 例、B 族 5 个文件 47 例在两种布局各自全绿（含登记的 62 例既有失败与 UC-01 的 12 例工具层形态失败）。
- 全量：`npm test`（pretest lint + node --test）在工作区两种布局各跑一次，结果与残余失败说明见 test-report.md。
