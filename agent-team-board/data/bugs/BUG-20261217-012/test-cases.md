# BUG-20261217-012 测试用例

## 用例统计

本轮新登记三条红灯用例（SC-01 / SC-02 / SC-03），全部为可执行 Blackbox 用例，已登记 code-ref-js 引用，测试回调具名。三条用例在当前代码（修复未实施）下真实跑红：SC-01 / SC-02 红在「合回应使 dev 前进」断言（合回被假路径卡住，dev 无新提交、工作区未清理），SC-03 红在「回执自动收口应为 committed」断言（回执状态 failed，失败原因「合回失败：整理提交时 Git 写入失败」与事故同类）。修复后三条应全部转绿。

用例文件：`scripts/tests/bin/agent/mergeback-nonascii-pathspec-bug-20261217-012.test.mjs`（目录按项目既有布局：合回引擎用例在 `scripts/tests/bin/agent/`）。Git 走 litenvi-node 内存 Git；虚拟 Git 不模拟 quotepath，用例以 litenvi 公开的 `t_onRun` 读侧钩子把 `git status --porcelain` 与 `git diff --name-only` 的输出按真实 git 默认契约改写为「双引号 + 八进制转义」形态（带 `-c core.quotepath=false` 的调用直接放行——真实 git 该配置下输出原始路径；带 `-z` 的调用改为 NUL 结尾记录——真实 git 的 `-z` 口径）。因此目标仓库在用例里始终保持 `core.quotepath` 默认值形态，不修改任何 git 配置；`-c` 与 `-z` 两种修复形态都能让用例转绿，不锁死实现方案。

测试文件沿用项目既有 `.test.mjs` 扩展名：npm test 的发现规则与单用例运行器都以 `.mjs` 为口径，本项目未声明 tsx 或 TypeScript 测试命令（任务设置 `testing.tsTestCommand` 为空、清单无 tsx），`.test.ts` 在当前项目无法运行（按装配失败拒绝，不能冒充有效红灯）——TypeScript 生成约定在本单按「沿用 tech/node.md 既有口径」执行为 `.test.mjs`，已在 design.md 留档。

影响说明（规格对既有用例的影响反查）：本单为新行为（中文名路径的收口提交），不改任何既有用例覆盖的行为契约；改动接口为收口链路内部解析，反查全部调用 `git status --porcelain` / `git diff --name-only` 取路径的既有测试（mergeback-symlink、dev-loop、批量收口系列）均只用 ASCII 路径，不受本单修复影响，无需修订。

```sh
node --test scripts/tests/bin/agent/mergeback-nonascii-pathspec-bug-20261217-012.test.mjs
npm run lint
```

红灯基线（分析阶段实测）：三条关联用例整文件运行全部跑红（3 tests / 0 pass / 3 fail，失败均为断言失败，无加载错误）；单用例精确运行（--test-name-pattern）验证通过；对新增测试文件运行 ESLint 0 错误 0 警告。

开发阶段实际执行（修复实施后，2026-12-17）：按上面同一条命令复跑为 3 tests / 3 pass / 0 fail；连续单跑三轮全部通过；收口链路同族既有用例 15 个文件 49 例全部通过（dev-closeout、report-closeout、mergeback-symlink、autocommit-manual、root-doc-closeout ×2、merged-status-closeout、closeout-failure-reason、baseline ×4、receipt-dev-deleted-baseline、claim-docs-commit、case-baseline-attribution）；`npm run lint` 0 错误 0 警告。本单开发阶段未新增用例，用例登记维持分析阶段三条红灯用例不变。

## 具体用例

### EXPECT-01 条目改动含中文（或任何非 ASCII 字符）路径的文件时，收口提交成功：已提交草稿、上报时未提交现场、批量回执三条通道一致；dev 提交含原始路径与原文内容，合回成功后工作区照常清理。

```code-ref-js
{"path":"scripts/tests/bin/agent/mergeback-nonascii-pathspec-bug-20261217-012.test.mjs","method":"testCommittedNonAsciiDraftMergesBack"}
```

##### SC-01 已提交草稿的中文名路径收口提交成功

认领后在工作区写 `docs/UI预览与接入.md` 并提交为草稿（`git diff --name-only` 通道：真实 git 会对该路径输出「双引号 + 八进制转义」，当前解析连引号都不去——事故里假路径外层双引号的来源）。前置断言先核验 quotepath 模拟已把 porcelain 输出转写为转义形态。上报后断言 dev 前进、dev 树包含原始中文名路径、无 `\3` 开头的八进制转义残留路径、文件内容逐字一致、工作区记录删除。

```code-ref-js
{"path":"scripts/tests/bin/agent/mergeback-nonascii-pathspec-bug-20261217-012.test.mjs","method":"testUncommittedNonAsciiSceneMergesBack"}
```

##### SC-02 上报时未提交的中文名现场文件收口提交成功

认领后只写不提交 `docs/调试与协作指南.md`（事故原样：改动含中文名文档且未提交，经现场保存提交进入合回）。上报后断言与 SC-01 同口径：dev 前进、原始路径在 dev 树、无转义残留、内容一致、工作区清理。

```code-ref-js
{"path":"scripts/tests/bin/agent/mergeback-nonascii-pathspec-bug-20261217-012.test.mjs","method":"testBatchReceiptCommitsNonAsciiPath"}
```

##### SC-03 批量回执通道收口中文名路径提交成功

批量通道：`loop next` → `claim --run` → 工作区写未提交中文名文档 → `report --run` → `run receipt reported`。断言回执 `autoCommit.status` 为 `committed`（当前代码下为 `failed`，失败原因「整理提交时 Git 写入失败」与事故同类）、dev 前进且含原始路径、无转义残留、工作区清理。`loop mergeback` 与 `run autocommit` 重试与回执收口共用同一合回引擎（`i_mergeBack`），本用例覆盖该引擎后，两个重试入口不另行单测。

### EXPECT-02 目标仓库 core.quotepath 保持默认值（不设置）时同样成功；修复不得以「要求用户设置 core.quotepath false」为方案。

```code-ref-js
{"path":"scripts/tests/bin/agent/mergeback-nonascii-pathspec-bug-20261217-012.test.mjs","method":"testCommittedNonAsciiDraftMergesBack"}
```

##### SC-04 quotepath 默认值形态下收口（沿用 SC-01）

沿用 SC-01：钩子模拟的正是真实 git `core.quotepath` 默认值（未设置）的输出形态，用例全程不改目标仓库任何 git 配置；SC-01 转绿即证明默认配置下可收口。若实现改为 `-c core.quotepath=false` 或 `-z`，钩子对两种调用形态分别放行与转写，用例不锁死方案。

### EXPECT-03 收口全程不再出现由路径转义引起的「pathspec ... did not match」整理提交失败；一次收口完成全部改动分组，不留只提交一半且无指向原因的中间态。

```code-ref-js
{"path":"scripts/tests/bin/agent/mergeback-nonascii-pathspec-bug-20261217-012.test.mjs","method":"testBatchReceiptCommitsNonAsciiPath"}
```

##### SC-05 回执收口不再产生转义失败面（沿用 SC-03）

沿用 SC-03：当前代码下回执失败原因即为转义假路径引发的「整理提交时 Git 写入失败」（用例输出留有原文）；断言 `committed` 即断言该失败面不再出现，且 doc / 业务两组一次收口完成（dev 同时包含条目文档与中文名文件），无只提交一半的中间态。

## 场景登记

- SCEN-01：改动路径含中文名的文件以已提交草稿形态进入收口（diff --name-only 通道）。（对应：EXPECT-01 SC-01）
- SCEN-02：改动路径含中文名的文件以上报时未提交现场形态进入收口（status --porcelain + 现场保存通道）。（对应：EXPECT-01 SC-02）
- SCEN-03：批量回执通道收口含中文名路径的改动（loop next → claim → report --run → run receipt）。（对应：EXPECT-01 SC-03）
- SCEN-04：目标仓库 core.quotepath 为默认值（不设置、不修改任何配置）。（对应：EXPECT-02 SC-04）
- SCEN-05：收口不再出现转义假路径导致的整理提交失败，一次收口完成全部分组。（对应：EXPECT-03 SC-05）
- SCEN-06：中文名路径的改名行（`R  旧 -> 新`）经 porcelain 解析——虚拟 Git 不产出 R 行，伪造状态输出即脚本化命令结果（超出装配边界），且事故未涉及改名；改名新旧两侧转义与普通行同源，随主修复统一。（处置：UC-01）
- SCEN-07：无工作区运行的手动收口快照归因（`i_workingTreeSnapshot`）对中文名路径——本项目模式恒有工作区，无公开入口可在黑盒下驱动该模式；同缺陷已在 design.md 根因清单列为本单修，实现后走代码走查核对。（处置：UC-02）
- SCEN-08：`git log --name-only` 解析（保留优化判定）遇中文条目文档路径——解析退化只让「系统文档提交原样保留」优化降级为标准重提，收口结果仍正确、不丢内容；随主修复统一或按 design.md 留档不修。（处置：UC-03）

## 未覆盖范围

- UC-01（SCEN-06）改名行通道：虚拟 Git 不产出 R 状态行，用钩子伪造状态输出会把装配变成脚本化命令结果；改名转义与普通行同一解析来源，随主修复覆盖。若开发采用不经 porcelain 行解析的 `-z` 方案，本通道随之消解。（结论：不处理——事故未涉及改名、虚拟 Git 不产出 R 行无法黑盒覆盖；改名与普通行共用同一解析函数，本单主修复已统一覆盖该通道）
- UC-02（SCEN-07）无工作区快照归因引擎：无公开黑盒入口（项目模式恒有工作区）；缺陷与修复范围已列入 design.md 根因清单，以实现走查代替黑盒用例。（结论：已答复——i_workingTreeSnapshot 属同一收口能力缺陷，修复范围含本单；落实：开发按 design.md「本单修」范围一并修复，实现后以代码走查核对该入口口径一致）
- UC-03（SCEN-08）`git log --name-only` 保留优化：退化不改变收口结果；随主修复统一或留档不修。（结论：不处理——保留优化对中文路径降级为标准重提路径，收口结果仍正确、不丢内容，不构成独立缺陷）
- UC-04 真实 git 端到端对照：测试环境的 quotepath 行为由读侧钩子按真实 git 输出契约模拟（虚拟 Git 不模拟 quotepath）；模拟的转义规则（非 ASCII 按字节八进制、`"`→`\"`、`\`→`\\`、整体加引号）与 git 文档及事故原文一致，已在用例前置断言中锚定。真实 git 上的最终行为随本单实现后在真实项目复验（绕过办法中 `core.quotepath false` 的对照面）。（结论：不处理——事故项目已有「设置 quotepath=false 后重试成功」的真实对照证据（README 现象节），模拟契约经用例前置断言锚定；实现后在真实项目复验属开发上报环节的既有自测口径，不另立单）
