# 设计 — BUG-20261222-008 自建 fs mock 排除清单的测试文件在条目工作区布局仍误报依赖缺失（约 45 文件 146 例）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261125-005（条目独立工作区，`atb list` 核验真实存在。工作区布局下测试依赖由存放根 `node_modules` 链接提供；BUG-20261212-011 把依赖链接从工作区内移到存放根，使链接路径落到 fs mock 排除清单之外，本缺陷在该布局下暴露；BUG-20261221-012 修复共享装配（mock-agent `i_resetHookWorld`、lite-board `f_excludeRoots`）与分析点名的合回回归文件，并把其余自建排除清单文件留作残余（收口时点估计约 45 文件 146 例），本单即该残余的承接单）

## 根因分析

litenvi-node 的 `lite-fs.t_mock({ exclude })` 按「路径前缀」决定真实盘透传与内存卷归属，不做符号链接解析。npm 依赖检查（lite-cmd-node 内置 npm 的 `npm install -g <源码目录>` 依赖准备检查，`f_npmCheckPrepared`）沿源码根逐级向上找 `node_modules/<包名>/package.json`：

- 主仓布局：源码根自身有 `node_modules`，且源码根在排除清单内（各测试世界都排除源码根），检查经真实盘透传读到依赖，通过。
- 工作区布局：源码根（工作区）没有自己的 `node_modules`，依赖在上层存放根的链接里。该链接路径不在自建排除清单内，`statSync` 落进内存卷，已装的 cron-parser 等依赖被误判缺失，检查在业务断言之前抛「npm 依赖未准备」，用例整体失败。

BUG-20261221-012 已修复前两类装配面（两个共享装配 + 点名回归文件），并留下共享推导助手 `i_dependencyExcludeRoots()`（scripts/tests/lib/installed-atb.mjs：主仓布局返回空数组，工作区布局返回存放根链接路径）。本单缺陷是第三类装配面：其余测试文件用文件内常量自建 exclude 清单（写法分布：源码根常量 `f_REPOSITORY` / `f_REPO` / `f_REPO_ROOT` + litenvi 根常量的组合，个别再叠加自建世界路径），均不含存放根链接路径。

**上下文调用链核查**（四道检查步骤四）：依赖检查的调用方是 lite-cmd-node 内置 npm 的 `f_npmCheckPrepared`（本地目录全局安装的依赖准备检查）；项目内触发入口统一是测试夹具 installed-atb.mjs 的 `i_installedAtbEnv`（`npm install -g <源码根>`），由 mock-agent 命令边界（`f_installedPath`）与直接调用 `i_installedAtbEnv` 的用例共同使用，没有绕开该检查的其他使用点。lite-board 世界（`f_excludeRoots`）与钩子夹具依赖符号链（`i_dependencyRoot`）已在 BUG-20261221-012 修复，不在本单范围。

**实测范围**（2026-12-22，条目工作区 BUG-20261222-008，工作分支同步 dev 后逐文件运行）：

- 自建排除清单且经 mock-agent 命令边界、未接 `i_dependencyExcludeRoots` 的候选文件 112 个；
- 其中 101 个文件共 496 例失败带同一「依赖未准备」签名（94 个文件全部用例失败，7 个文件部分用例失败，失败原因均同——如 cli-bin SC-CLIBIN-05 的失败即其前置安装步骤中招）；
- 候选里另有 2 个文件的失败与依赖检查无关，不在本单范围：serve-project-scope-bug-20261212-004 的 3 例（自建守卫夹具把 node_modules 链接建在自己的临时板上、指向仓库根，工作区布局悬空——已另行登记 BUG-20261222-007）、skills-runtime-prompts-req-20261215-008 的 1 例（用例按 `<源码根>/node_modules/atb-eslint-plugin/...` 相对路径直读插件规则文件，工作区布局下该路径不存在；主仓布局通过。机制与本单不同、未查到已登记单号，建议人工评估是否另行登记）；
- 主仓布局对照：抽样受影响文件全部通过（build-consistency 8/8、ts-closeout 1/1、skills-runtime-prompts 7/7，2026-12-22 实测）。

登记时估计（约 45 文件 146 例）与实测（101 文件 496 例）的差距来自 BUG-20261221-012 收口后 dev 又合入的自建清单测试文件，非口径变化。

## 方案

**开源选型（REQ-20260909-015）**：本单修复既有测试夹具装配，无新增外部依赖，不涉及开源库引入。

两条承接路线（择一或组合，方向延续 BUG-20261221-012 的规格约束「调用方无需逐个测试文件添加该路径」），由人工在看板安排：

1. **项目侧共享装配统一接线**（立即可做）：把「源码根 + litenvi 根（+ 各世界自有路径）」的标准排除清单收口成共享装配助手（如 installed-atb.mjs 或新共享夹具提供 `i_mockSourceWorld(t, { extra })`，内部展开 `i_dependencyExcludeRoots()`），受影响测试文件的 `fs.t_mock` 调用统一换用——路径知识集中一处，调用方不再各自维护存放根常量（存量 `f_STORAGE_NODE_MODULES` 手写形态一并收敛）。
2. **litenvi 上游能力**（一劳永逸、依赖上游排期）：lite-fs 的作用域判定识别符号链接（真实盘符号链接指向的子树自动透传），或提供装配期追加排除的入口。项目侧一次接线后受影响文件零改动。走此路线须先在 litenvi-node 项目登记需求，等可用依赖版本并复验最小场景后回来重新 refine 本单（atb-refine v2 的 GAP 流程）。

**红灯样本**：scripts/tests/bin/agent/mock-agent-plain-exclude-bug-20261222-008.test.mjs（SC-01 命令边界、SC-02 依赖可见边界，登记于 test-cases.md）。分析期已验证红灯→绿灯形态：给该文件世界排除清单临时追加存放根链接路径后 2/2 转绿（验证后已还原红灯版本），确认红灯成因唯一、两例对两条承接路线都能转绿——路线 1 改世界装配、路线 2 改 lite-fs 作用域判定，均不影响用例断言内容。

## 风险与边界

- **内存隔离不放宽**：透传范围只有依赖检查实际遍历的那份 `node_modules` 子树；看板数据与依赖之外的真实盘内容仍留内存卷（EXPECT-02 / SC-02 断言）。
- **「实际缺依赖仍报缺失」保持**：透传只是让检查看到真实依赖；依赖真缺时向上逐级仍找不到，照旧报「依赖未准备」（litenvi 既有契约，本单不改其行为）。
- **主仓布局零回归**：主仓布局依赖本就在被排除的源码根内，两条红灯样本在主仓布局当前即绿，修复后保持绿。
- **与其他工作区布局缺陷的边界**：自建守卫夹具链接悬空（BUG-20261222-007）与 mock-agent 钩子副本缺 code-scan.mjs（BUG-20261222-006）已在 BUG-20261221-012 开发期另行登记；skills-runtime-prompts 的插件规则路径直读失败（见根因分析）未查到已登记单号，均不在本单修。
- **受影响面会漂移**：实测数字是时点快照；新合入的自建清单测试文件会继续加入受影响集合。修复按装配形态（自建清单统一接线）承接，不按文件清单硬编码，天然覆盖后续新增文件。

## 实施记录（开发阶段，2026-12-22）

按承接路线 1（项目侧共享装配统一接线）实施：

1. **共享装配助手**：installed-atb.mjs 新增 `i_sourceExcludeRoots(extra = [], source = f_ROOT)`，返回「源码根 + litenvi 根 + i_dependencyExcludeRoots() 展开（+ 调用方自有路径 extra）」的标准排除清单。依赖所在的 node_modules（工作区布局为存放根链接）由助手内部推导，调用方不再各自维护存放根路径常量；主仓布局展开结果与既有「源码根 + litenvi 根」清单等价，透传只多出依赖检查实际遍历的那份 node_modules 子树。
2. **批量接线**：124 个测试文件的 139 处 `fs.t_mock` 自建清单调用点统一换用助手（形态覆盖：内联 URL 推导与常量命名的源码根 / litenvi 根组合、世界自有路径以 extra 保留、存量 `f_STORAGE_NODE_MODULES` 手写依赖形态与 swift-manifest 的按布局分支清单 `f_EXCLUDES` 一并收敛——后者原把整个存放根目录透传，超出依赖子树，换用助手后透传收窄到依赖链接一份）。生成文件内容的模板字符串清单（5 处，refine 系列生成样本仅供真实 ESLint 检查、不真实执行）不属装配面，不改。
3. **接线范围**：经 mock-agent 命令边界或直调 `i_installedAtbEnv` 的全部自建清单测试文件；不经依赖检查入口的自建清单文件（config 分区 `[REAL_ROOT]`、ui 分区、2 个直拉 CLI 的 agent 文件、coverage fixture、source-fixture——其世界自建 node_modules 链接且目标在本就排除的仓库根内，检查经链接目标透传通过）不在缺陷面，不改。
4. **死代码收敛**：接线后不再使用的源码根 / litenvi 根常量、依赖路径常量与相应 import 按 ESLint `atb/no-unused-file-private-codes` / `atb/no-unused-imports` 诊断迭代清理（三轮归零，含级联暴露），专属注释随行清理；不改任何 lint 规则与配置。
5. **验证**：见 test-report.md（红灯样本 SC-01/SC-02 转绿、lint 0 错误 0 警告、受影响文件逐文件实测「依赖未准备」签名归零、主仓布局对照）。

实施中另行登记的残余：`scripts/tests/lib/source-fixture.mjs` 装配的临时源码根在条目工作区布局报 `ERR_MODULE_NOT_FOUND`（litenvi-node）——其 `<tmp>/node_modules` 链接写在内存卷、真实 node 子进程按真实盘解析悬空，失败签名与本单「依赖未准备」不同、排除清单接线救不了它（登记 BUG-20261222-019，不在本单修）。

## 实施记录（dev 再同步收尾，2026-12-23）

认领时工作区处于一次未完成的 dev 合并（前任停放现场，有 MERGE_HEAD 与 11 个未解决冲突），确认无进程占用后中止合并、由认领流程重新同步 dev；合并冲突按语义解决，随后补齐 dev 新增文件的接线：

1. **冲突解决（11 个文件）**：这些文件 dev 侧带 BUG-20261222-007（手工排除清单补 `i_dependencyExcludeRoots` + 世界 `node_modules` 链接改指 `i_dependencyRoot`）与 BUG-20261222-017（清单补存放根依赖链接）的改动，与本单统一助手改动落在同一行。解决口径：排除清单一律取本单助手写法（`i_sourceExcludeRoots(...)`，内部已展开依赖链接，语义等价、调用方更简）；dev 侧 6 个 agent 文件的 `i_dependencyRoot` 符号链接装配在冲突块外、是现实使用，保留并与其共用导入。
2. **dev 新增文件补接线（8 个）**：dev 自上轮同步后又合入 8 个经依赖检查入口（mock-agent 命令边界或直调 `i_installedAtbEnv`）的自建清单测试文件，按本单「按装配形态承接」口径一并换用助手：mergeback-rerun-failed-014、swift-display-name-file-012、swift-parameterized-output-013、worktree-depdebug-align-016、root-docs-hold-removal-015（存量 `f_STORAGE_NODE_MODULES` 手写形态一并收敛）、serve-single-instance-006、lintest-range-003、xcodeproj-litenvi-010；接线后不再使用的 `f_LITENVI_ROOT` / `f_STORAGE_NODE_MODULES` / `f_LIB` 常量随行清理。
3. **维持既有豁免口径不变**：`self-exclude-worktree-017` 是 BUG-20261222-017 的已登记用例、文件内自建清单是其场景本体，不接线；2 个直拉 CLI 的 agent 文件与 config / ui 分区、`[REAL_ROOT]` 形态照旧不在缺陷面，不改。

## 实施记录（2026-12-23，dev 再同步的冲突解决）

合回时系统把 dev 合并进工作分支，在 5 个测试文件上与刚合回的 BUG-20261222-018 撞了同一行，合并停在半途，条目进入「待人工确认提交」。处理经过：

1. **冲突形态**：本单一侧写 `fs.t_mock({ exclude: i_sourceExcludeRoots() })`，dev 一侧（BUG-20261222-018）写手工展开的 `[f_REPOSITORY, <litenvi 根>, ...i_dependencyExcludeRoots()]`。涉及 dep-debug-batch-apply-022、dep-debug-cli-004、dep-debug-disk-truth-027、dep-debug-off-link-020、mergeback-depdebug-restore-005 五个文件。
2. **解决口径**：两边展开结果逐项等价（源码根、litenvi 根、依赖根三样相同），本单助手内部已经包含 018 要加的依赖根，所以统一保留本单助手，018 的修复意图经助手保留。只取本单一侧，dev 一侧手工展开的两行注释随行去掉。
3. **落定**：合并由系统在 `run autocommit` 重试时落成提交 `58859bfe4`（Agent 手工提交被守卫按规则拦截，未绕过）。
4. **验证**（合并后，条目工作区）：5 个文件 lint 0 错误 0 警告；5 个冲突文件加两单样本共 7 个文件 21/21 通过；上次报告列的 19 个改动文件逐个单跑，14 个通过 62 例。
5. **未合回的原因变了**：冲突已不再是障碍，合回前验证这次卡在 `npm run lint` 的 22 个错误上——与本单的排除清单修复无关，是 dev 当前的既有状态，处理方案见下一节。

遗留观察（未查清，不在本单处理）：19 个改动文件里有 5 个守卫类测试文件（board-cred-doc-guard、root-doc-guard、worktree-guard、worktree-guard-cd-relative、worktree-main-guard）单跑时共 23 例失败，在 dev 主仓单跑结果逐个相同；而 2026-12-23 的 dev 全量测试里它们是通过的。失败与排除清单无关。

## 补充方案（2026-12-24 扩充）：让 lint 恢复为 0

> **2026-12-24 重析修订**：本节第 1、2 点（config 分区改名、测试脚本补双 glob）已随原 EXPECT-03/EXPECT-04 作废而撤销——atb-eslint-plugin 的 BUG-20261224-002 把命名约定翻转为「只要求以 `.test.mjs` 点分结尾」，dev 文件本就合规，下表改名对照与双 glob 方案不再执行，相关改动已全部回退（见文末「重析收窄与回退记录」）。第 4 点中与命名相关的错误也不再出现；其余各点仍成立。

**为什么并进本单**：合回前验证要求 lint 为 0，lint 不恢复本单就合不回；而 lint 的 22 个错误都在 dev 上已存在，本单工作区与 dev 主仓结果相同。经人工决定在本单内一并修正。以下清单是 2026-12-23 在工作区（已合并 dev）的 `npm run lint` 实测结果，实施时以实际 lint 输出为准。

### 1. config 分区测试文件改名（对应 EXPECT-03，消除 11 个错误）

规则来源是 atb-eslint-plugin 的 REQ-20261214-003（已合入）：config 分区的测试文件要命名为「配置名去掉扩展名-非空后缀-test.mjs」，前缀对应已登记的配置名（根 `package.json`、根 `eslint.config.mjs`、`hooks/` 下的 JSON、`skills/` 下启用了 `skillsDir` 的技能目录）。对照表：

| 现文件名（scripts/tests/config/） | 新文件名 | 对应的配置 |
| --- | --- | --- |
| `package.test.mjs` | `package-fields-test.mjs` | `package.json` |
| `eslint.config.test.mjs` | `eslint.config-core-test.mjs` | `eslint.config.mjs` |
| `hooks.test.mjs` | `hooks-core-test.mjs` | `hooks/hooks.json` |
| `codex.test.mjs` | `codex-core-test.mjs` | `hooks/codex.json` |
| `atb-req.test.mjs` | `atb-req-skill-test.mjs` | `skills/atb-req/SKILL.md` |
| `atb-refine.test.mjs` | `atb-refine-skill-test.mjs` | `skills/atb-refine/SKILL.md` |
| `atb-dev.test.mjs` | `atb-dev-skill-test.mjs` | `skills/atb-dev/SKILL.md` |

后缀可任取，上表按内容含义取名；改名只动文件名，文件内容不因改名调整。用 `git mv` 改名以保留历史。

### 2. 让全量测试仍能发现改名后的文件（对应 EXPECT-04）

新文件名以 `-test.mjs` 结尾，而 `package.json` 的 `test` 与 `test:coverage` 两个脚本目前只匹配 `scripts/tests/**/*.test.mjs`，改名后这 7 个文件会从全量测试里消失。两个脚本都要补上 `scripts/tests/**/*-test.mjs`。两种形态要同时保留——仓库里其余测试仍是旧命名。

### 3. 同步引用旧文件名的位置

- **源码里的实际引用（1 处）**：改名后的 `eslint.config-core-test.mjs` 中有一个清单数组列着 `'scripts/tests/config/package.test.mjs'`，要改成新文件名。
- **源码里的注释提及（4 处，不改不影响运行，一并订正）**：`atb-refine-skill-test.mjs` 文件头两处提到 `atb-dev.test.mjs`；`refine-scenario-gate-bug-20261215-002.test.mjs` 文件头提到 `atb-refine.test.mjs`；`stack-support-doc-packaging-bug-20261217-006.test.mjs` 注释提到 `package.test.mjs`。
- **技能文档（2 份）**：`skills/atb-refine-ext/test-writing.md` 与 `skills/references/test-entry.md` 举例时写了 `hooks.test.mjs`、`codex.test.mjs`，按新命名订正。
- **根文档说明**：`AGENTS.md` 与 `AGENTS_en.md` 里「全量测试」一行写的是 `npm test`（= `node --test scripts/tests/**/*.test.mjs`），脚本变更后同步。
- **不改的范围**：`agent-team-board/data/` 下其他条目的历史文档里大量提到旧文件名，那是各条目当时的登记留痕，不改。

### 4. dev 上另外 11 个既有 lint 错误（对应 EXPECT-05）

| 位置 | 规则 | 处理方式 |
| --- | --- | --- |
| `scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs` 第 75、91 行 | `atb/no-unasserted-page-click-in-test` | 点击后补结果断言 |
| `scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs` 第 148 行 | 同上 | 关闭弹层后补断言（如弹层消失） |
| `scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs` 第 65、173 行 | 同上 | 导航与刷新点击后补断言 |
| `scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs` 第 175、176 行 | 同上 | 两次切换分区后补断言 |
| `scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs` 第 115 行 | `atb/no-missing-test-comment` | 用例紧邻注释补「预期：」 |
| `scripts/tests/bin/tasks/dep-debug-world-worktree-bug-20261222-018.test.mjs` 第 89 行 | 同上 | 同上 |
| `scripts/server.mjs` 第 4641 行 | `atb/no-unregistered-eslint-disable` | 改正写法（2026-12-24 合回前修复轮定案，见文末实施记录）：静默 catch 改为有真实处理并删除行内禁用注释，不再需要任何登记豁免——第三轮「登记进 `eslintDisableEntries`」的方式在合回前验证的 dev 版配置下不成立（登记只存在于本单工作区配置），已随注释一并撤销 |
| `package.json` 第 85 行 `cron-parser` | `package-json/restrict-dependency-ranges` | 由 `^5.10.6` 改为精确版本 `5.10.6`（主仓当前已安装的版本，与同文件其余依赖的锁定写法一致；不升级依赖） |

处理时的硬约束：不得删改既有用例的断言意图；不得修改、关闭 lint 规则或添加忽略项来换取通过；补的断言要核对点击或操作真实带来的结果，不写恒真断言。

### 5. 验证与上报

1. 工作区 `npm run lint` 退出码 0。
2. 改名后的 config 测试逐个能执行；本单原有样本 `mock-agent-plain-exclude-bug-20261222-008.test.mjs` 与 5 个冲突文件保持通过。
3. 被补断言、补注释的 6 个测试文件各自单跑通过；界面用例按收尾规则做单跑循环与相邻同族并行各一次。
4. 上报后由系统在 dev 上重跑 lint 与全量测试。dev 全量当前已知有 2 例与改名无关的失败（REQ-20261215-007 的 SC-01/SC-02，已登记 BUG-20261223-004 承接），遇到时按既有失败归属说明，不在本单修。

### 风险与边界

- **改名会让旧登记的用例路径失效**：其他已合入条目在 test-cases.md 里按旧路径登记的 code-ref 从此解析不到。已合入条目不再需要系统复验，影响仅限历史文档的引用；本仓已接受、已计划两列当前没有其他条目，没有在途单受影响。
- **下一位实施者的登记责任**：本节新增的 SC-03、SC-04 用例（见 test-cases.md）尚未写成可执行代码，由实施者在开发阶段编写并登记 code-ref-js 引用块；上报时系统会提示「中途退回后重认领，请人工核对新用例登记」，属预期现象。

### 与其他条目的修改顺序（2026-12-24 约定）

相关的是三条单：本单（BUG-20261222-008）、BUG-20261223-004（REQ-20261215-007 两个用例在 dev 失败的修复单）、REQ-20261215-007（已合入，合回后复验未过、清理停在半途）。顺序固定为三步，不并行：

1. **第一步：本单先做、先合回。** 内容是上面的补充方案：config 分区测试文件改名、测试脚本补匹配、其余 11 个 lint 错误清零。合回后 dev 的 `npm run lint` 恢复为 0，这是后两步的前提——dev 的 lint 是红的时，别的条目既过不了分析阶段的 lint 核验，也过不了合回前验证。
2. **第二步：本单合回后，人工接受 BUG-20261223-004 并移入计划，由 Agent 分析和修复。** 原因有两个：
   - 004 要改的测试文件正是本单改名的那个（`eslint.config.test.mjs` → `eslint.config-core-test.mjs`）。本单没合回就动它，两单会撞车；本单合回后，004 直接在改名后的文件上改。
   - 007 的两个用例失败，其输入样例的路径被入口规则判为旧命名。本单改的是真实测试文件的名字，不会让那条诊断消失（样例路径是写死的另一个名字），所以 004 仍需单独修，本单不代修。
3. **第三步：004 合回后，处理 REQ-20261215-007 的挂起。** 在任务页「待人工确认」对 REQ-20261215-007 点「重新核验」，通过后点「确认并继续」，它停在半途的工作区清理才会完成。这一步是人工操作，Agent 不代点。

对实施者的要求：做本单时不要顺手改 REQ-20261215-007 的 SC-01、SC-02 两个用例，也不要改 `f_lintFourElementFixture` 里样例的写死路径——那两处留给 BUG-20261223-004。本单的验证以 `npm run lint` 退出码 0 和本单用例通过为准；全量测试里 REQ-20261215-007 的 2 例失败属于既有失败，按归属说明即可（见上文「验证与上报」第 4 点）。

## 实施记录（2026-12-24，第三轮：补充方案实施与阻塞发现）

补充方案第 1～4 点全部落地，第 5 点验证发现改名对照表对 3 个技能守护文件不成立（插件侧缺口，需人工决策），本单按 hold 流程停在这里等待决策；已完成的改动全部保留在工作区。

### 已完成

1. **config 分区改名（7 个，git mv 保留历史）**：按对照表执行——package-fields-test.mjs、eslint.config-core-test.mjs、hooks-core-test.mjs、codex-core-test.mjs、atb-req-skill-test.mjs、atb-refine-skill-test.mjs、atb-dev-skill-test.mjs。改名只动文件名；内容按「同步引用」一节订正（见下）。
2. **测试脚本补匹配**：package.json 的 `test` 与 `test:coverage` 都同时带 `scripts/tests/**/*.test.mjs` 与 `scripts/tests/**/*-test.mjs` 两种引号形态。
3. **同步引用旧文件名**（实际清点比方案多几处，均为同性质的引用订正）：
   - 方案点名的 1 处数组 + 4 处注释 + 2 份技能文档 + AGENTS.md / AGENTS_en.md 全部改毕（test-writing.md 的 `npm test` 脚本描述一并按新脚本同步）。
   - 方案漏记、实施中补齐的同性质位置：`f_AFFECTED_FILES` 清单里除 `package.test.mjs` 外还有本文件自己的旧路径一行（同数组一并改成新名，不改则 SC-03 的 readFileSync 找不到文件、改名文件无法执行）；`eslint.config-core-test.mjs` 里 3 处把本文件旧路径当作 lintText / calculateConfigForFile 的路径实参（一并改新名，语义不变）；`atb-dev-skill-test.mjs` 头注释、`bin/agent/codex.test.mjs` 两处头注释提到 config 分区旧文件名（一并订正）。`bin/agent/hooks.test.mjs` 是 bin 分区文件、不在改名范围，未动。
4. **11 个既有 lint 错误逐条消除**：4 个界面测试补 7 条点击后结果断言（实读视图文本 / 输入框值 / 开关勾选态 / 弹层遮罩移除，不写恒真断言，不删改既有断言）；2 个用例注释各补一行「预期：」总述（原「预期 1/2/3」分项保留）；`scripts/server.mjs` 的行内禁用按原注释用途登记进 `eslint.config.mjs` 新增的 `eslintDisableEntries`（工厂选项，`f_FACTORY_OPTIONS` 镜像同步——否则工厂等价比较用例会因选项不一致变红）；package.json 的 cron-parser 由 `^5.10.6` 改精确 `5.10.6`（不升级）。
5. **SC-03、SC-04 已写成可执行代码并登记**（见 test-cases.md）：SC-04 绿灯；SC-03 断言 2 绿、断言 1 红灯，剩余 3 条诊断全部是技能守护文件的命名前缀诊断（见下）。
6. **验证结果（2026-12-24，条目工作区）**：改名后的 7 个 config 文件逐个单跑——hooks 1/1、codex 1/1、atb-req 1/1、atb-refine 14/14、atb-dev 3/3、eslint.config-core 41/41、package-fields 12/13（唯一失败是「清单登记与真实依赖字段保持一致」，dev 主仓同测同败，见「实施中发现的 dev 既有失败」）；本单样本 1/1；5 个冲突文件（dep-debug-batch-apply 2/2、dep-debug-cli 3/3、dep-debug-disk-truth 4/4、dep-debug-off-link 1/1、mergeback-depdebug-restore 3/3）全过；被补断言、补注释的 6 个文件各自单跑全过；4 个界面文件各单跑循环 3 次全过（并行复核见 test-report）。

### 阻塞：3 个技能守护文件改名后仍被判错名（插件侧缺口，待人工决策）

按对照表把 7 个文件全部改名后，`npm run lint` 余 3 条 `atb/no-missing-config-tests` 错误，全部点名 atb-req / atb-refine / atb-dev 三个技能守护文件：「前缀须对应已登记的配置名」。查证结论（读插件源码 + 实测）：

1. 该规则的命名扫描用 `i_configEntries` 取「已登记配置名」，但工厂传给它的选项只有 testDir / packageJsonPath / hooksDir——规则选项 schema 不含 skillsDir（additionalProperties: false），技能目录进不了它的登记集合；插件条目 REQ-20261214-003 有专门用例固化「no-missing-config-tests 不收到技能目录（不强制每个技能都有守护测试）」。
2. 命名扫描对 config 分区内一切测试文件形态（.test. / -tests. / -test.）逐个校验前缀。技能前缀不在集合里，意味着这三个文件**无论旧名（.test.mjs）还是新名（-skill-test.mjs）都判错名**——两种形态都实测复现。config 分区里不存在能让它们合规的名字（除非冒用其他配置前缀，那是假守护，不做）。
3. 本仓约束不许改插件、不许改规则、不许加忽略；EXCEPT-05 要求 lint 退出码 0。二者在「插件不动」的前提下不可同时成立——这是分析写对照表时没实测到的缺口，需要人工决策：**建议路径是在 atb-eslint-plugin 仓库登记需求，让 `atb/no-missing-config-tests` 的命名扫描登记技能前缀（把 skillsDir 传进命名校验的登记集合，守护存在性要求保持只对非技能配置）**，合入本仓链接的插件 dev 源码后本单复工：3 个文件已是目标命名，lint 即归零、SC-03 转绿，随后走 report 收口。替代路径（如把 3 个文件挪出 config 分区）会破坏分区纪律，不建议。

按流程本应 `hold declare` 附本问题再交 blocked 回执，但实施完成核对时（2026-12-24 00:40，条目刚被人工在看板「退回已计划，撤单重排」，条目回到 planned、无认领者）hold 的 in-progress 前提不再成立，故决策问题登记于此：**建议人工在 atb-eslint-plugin 仓库登记「no-missing-config-tests 命名扫描登记技能前缀」的修复单**（守护存在性要求保持只对非技能配置），合入本仓链接的插件 dev 源码后重新取单复工——届时 3 个文件已是目标命名，lint 即归零、SC-03 转绿，直接 report 收尾。替代路径（把 3 个文件挪出 config 分区、或冒用其他配置前缀）破坏分区纪律与守护语义，不建议。工作区已保留全部改动（含 3 个文件的改名、SC-03/SC-04 与全部 lint 修复），下一位实施者核对本节后可直接续做验证与收尾。

另：本轮实施中发现 dev 既有回归一处（清单登记键多写 node-diff3 一行），已登记 BUG-20261224-002（submitted，待人工接受），不在本单修。

## 实施记录（2026-12-24，第五轮：上游修复后的复工收尾）

第三轮的阻塞决策按建议路径落地：atb-eslint-plugin 仓库登记 BUG-20261224-001（no-missing-config-tests 的递归命名校验漏掉 skillsDir）并已实施合入插件 dev 源码（fix 提交 ba5c666：规则选项新增 skillsDir，命名扫描的已登记配置名集合计入技能目录名，技能条目不设守护存在性要求——与第三轮建议的路径一致）；本仓经本地依赖链接使用该 dev 源码，链接链（工作区 → 存放根 node_modules → 主仓 node_modules/atb-eslint-plugin → /Users/adichou/Documents/src/atb-eslint-plugin，dev 分支）实测解析到已修复源码。本仓工作区无需任何代码改动：3 个技能守护文件在第三轮已是目标命名，根配置 eslint.config.mjs 已传 `skillsDir: 'skills'`。

本轮复工所做的核对与验证：

1. **现场核对**：认领时系统把 dev 重新合并进工作分支（仅带入其他条目的文档改动，`scripts/` 无新文件，无新的自建排除清单测试文件需要接线）；工作区干净、无未完成合并现场，第三轮全部改动保留。
2. **lint**：定点 `npx eslint scripts/tests/ eslint.config.mjs` 0 问题；全量 `npm run lint` 复跑结果见 test-report.md（第三轮收尾时余 3 条技能守护命名诊断，本轮归零）。
3. **关联用例**：SC-01/SC-02 样本 1/1；SC-03 转绿 1/1（断言 1、断言 2 均通过）；SC-04 通过（所在文件 package-fields 12/13，唯一失败是 BUG-20261224-002 承接的 dev 既有回归，他人已在途修）；5 个冲突文件与 6 个补断言 / 补注释文件、7 个改名守护文件逐个单跑全绿——明细见 test-report.md。

边界：本单不代修 BUG-20261224-002（node-diff3 登记键）与 BUG-20261223-004（REQ-20261215-007 两用例），修改顺序约定见上文「与其他条目的修改顺序」。

**上报拦截与交回分析（2026-12-24，第五轮收尾）**：验证全绿后 `atb report` 被已确认用例保护检查拦下（完整输出见 runtime/dispatch/runs/run-20261224-1394/report-blocked-confirmed-cases.log）：本条目开发认领基线是 2026-12-23T23:19 分析轮（run-20261223-020215-1142）留存的，早于第三轮的改名与补断言——80 个已确认用例被按「修改 / 删除（含改名）」拦截（7 个改名守护文件的用例 + 4 个界面文件补了点击断言的 7 个用例）。这些改动全部是本单经人工决定的批准范围（上文「补充方案」，断言只增不改意图），但用例保护机制按基线逐用例对照、无法感知批准留痕；系统给出的两条路径里，「恢复认领时版本」会推翻 EXPECT-03/04 的修复本身（不可取），故按路径 2 交回 AI 分析：分析轮按现行工作区修订并完成 refined 后，重新置计划、重新认领即按修订后版本重留基线，届时上报不再被拦。工作区改动（改名、接线、lint 修复、SC-03/SC-04 与本轮文档）全部保留。

### 实施中发现的 dev 既有失败（不属本单，如实记录）

- `package-fields-test.mjs` 的「清单登记与真实依赖字段保持一致」单跑失败（期望登记表两行，实得三行——多出 `dependencies.node-diff3=4.0.0`）。dev 主仓同测同败；该行由提交 02f713d55（BUG-20261222-014 合回）写进 package.json 的「//」登记键，晚于 2026-12-23 的 dev 全量测试，属新引入的 dev 回归，建议另行登记修复。
- REQ-20261215-007 的 SC-01/SC-02（design 预期的 2 例失败）在两侧单跑均未复现：dev 主仓旧名文件与本工作区改名后文件都是 41/41 全绿。BUG-20261223-004 开工前请按当时现场重新核对失败是否仍在。
- 5 个守卫类测试文件单跑失败的现象维持原状（board-cred-doc-guard、root-doc-guard、worktree-guard、worktree-guard-cd-relative、worktree-main-guard），与改名无关，归 UC-05。

## 实施记录（2026-12-24，合回前修复：server.mjs 行内禁用改为改正写法）

run-20261224-1396 合回前验证按 SPEC-06 把工作区 eslint 配置暂换为 dev 版；第三轮登记进 `eslint.config.mjs` 的 `eslintDisableEntries` 只存在于本单工作区配置、dev 版配置没有该登记，于是 `scripts/server.mjs` 第 4641 行对 `atb/no-silent-catch` 的行内禁用被 `atb/no-unregistered-eslint-disable` 判为未登记（1 error），验证失败。本轮按 EXPECT-05 允许的「改正写法」消除：

1. **代码**：`scripts/server.mjs` 关停兜底强退路径的静默 catch（重试单独 kill 那层）改为有真实处理——重试 kill 仍失败时经 `console.error` 记录 stderr（含 pid 与错误信息，插值风格沿用同文件既有错误处理），不上抛（强退路径不因清理失败中断）；删除行内禁用注释。
2. **配置**：移除工作区 `eslint.config.mjs` 的 `eslintDisableEntries` 登记块及其注释（登记过期会被该规则按 staleEntry 报错，必须随注释一并撤销）；改后根配置与 dev 版配置 diff 为零，SPEC-06 的换配置验证不再产生任何分歧。
3. **验证（2026-12-24，条目工作区）**：全量 `npm run lint` 两轮均退出码 0（工作区配置一轮；临时换入 dev 版配置复跑一轮后还原，`--max-warnings 0` 口径）；关联用例 SC-01/SC-02 样本 1/1、SC-03 1/1、SC-04 通过（所在文件 package-fields 12/13，唯一失败仍是已记录的 node-diff3 登记键 dev 既有失败，归 BUG-20261224-002）；改名守护文件 `eslint.config-core-test.mjs`（含工厂镜像用例）41/41 全绿，确认配置回退不破坏已确认用例。改动保持未提交，收口提交由系统完成。

## 重析收窄与回退记录（2026-12-24，交回重析轮）

本单因已确认用例基线保护交回 AI 分析（上文第五轮记录）。重析核对事实后把规格收窄，并回退了作废部分的改动；本节记录决策依据与已执行动作，是现行工作区状态的权威口径。

### 决策依据（实测核对，2026-12-24）

1. **插件命名约定已翻转**：atb-eslint-plugin 的 BUG-20261224-002 已合回插件 dev 源码（本仓经本地依赖链接使用），`naming-conventions.mjs` 的统一命名改为「以 `.test.(mjs|ts|mts|cts)` 结尾、后缀段可省」（`<前缀>.test.mjs` 或 `<前缀>-<后缀段>.test.mjs`），`-test.` 连字符单数与 `-tests.` 复数成为判错旧形态（`i_isLegacyCoverTestName`），分区命名校验不再核前缀。dev 上 7 个 config 守护文件（`package.test.mjs` 等）全是点分形态，天然合规。
2. **dev 主仓 lint 实测 11 个错误**（`npm run lint`，2026-12-24）：4 个界面测试文件 7 条 `atb/no-unasserted-page-click-in-test`、2 个用例注释缺「预期：」、`scripts/server.mjs` 行内禁用未登记、`package.json` cron-parser 范围写法——即原「22 个错误」中非命名的那 11 个；命名类 11 条已随插件翻转消失。
3. **回退必要性**：上一轮改名后的 7 个文件（`*-test.mjs`）按新约定全部判错名，SC-03 承载文件 `eslint.config-naming-test.mjs` 同判；package.json 双 glob 与改名配套、改名回退后失去存在意义；合回前验证按 BUG-20261224-003 指出的机制把 package.json 暂换为「dev 版整体 + 工作区依赖段」，scripts 段恢复 dev 单 glob 后 SC-04 断言必败（test-report.md 合回前验证记录已实际出现该失败）。三条线索同证：改名与双 glob 部分必须撤销。

### 已执行回退（条目工作区，2026-12-24）

1. 7 个 config 守护文件 `git mv` 恢复 dev 原名，内容恢复为与 dev 逐字节一致（`git diff refs/remotes/principal-dev -- scripts/tests/config/` 为空），包括上一轮随改名订正的文件头注释、`f_AFFECTED_FILES` 数组、lintText 路径实参与本文件守护名注释。
2. 删除 SC-03 承载文件 `eslint.config-naming-test.mjs`；SC-04 方法从 package 守护文件移除（该文件随改名回退恢复 dev 原文）。
3. package.json 的 `test` 与 `test:coverage` 恢复 dev 单 glob 写法；保留 cron-parser 精确版本 `5.10.6`（EXPECT-05 的依赖写法修复，锁定文件本就锁 5.10.6，无锁差异）。
4. 引用订正回退：`bin/agent/codex.test.mjs` 两处头注释、`bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs` 一处注释、`bin/tasks/refine-scenario-gate-bug-20261215-002.test.mjs` 一处注释、`skills/atb-refine-ext/test-writing.md` 与 `skills/references/test-entry.md` 的命名示例、`AGENTS.md` / `AGENTS_en.md` 的全量测试说明——全部恢复 dev 原文（这些文件中属于本单排除清单接线的改动不在恢复范围，照旧保留）。
5. **保留不动**：排除清单共享装配接线（installed-atb.mjs 的 `i_sourceExcludeRoots` 与 143 个测试文件的装配换用）、SC-01/SC-02 样本、4 个界面文件补增的 7 条点击后结果断言、2 个用例注释补「预期：」、`scripts/server.mjs` 静默 catch 改写、cron-parser 精确版本——均属仍成立的规格（EXPECT-01/02/05 收窄后）。

### 回退后验证（2026-12-24，条目工作区）

- `npm run lint` 退出码 0（0 错误 0 警告）。
- SC-01/SC-02 样本 1/1 通过；恢复后的 7 个 config 守护文件逐个单跑全绿（package 11/1——唯一失败为 dev 主仓同测同败的 node-diff3 登记键既有回归，归 BUG-20261224-002，不属本单）；6 个 lint 修复涉及文件单跑全绿。
- 单一 `.test.mjs` 形态下既有 glob `scripts/tests/**/*.test.mjs` 匹配 538 个测试文件，与 `find` 计数一致，`scripts/tests` 下连字符命名 0 个——原 EXPECT-04 的顾虑（文件从全量测试消失）在新形态下不成立。
- 文档同步：README 收窄「规格收窄」节并删除 EXPECT-03/04、收窄 EXPECT-05；test-cases.md 删除 SC-03/SC-04 与其引用块、基线修订节撤销 73 例改名部分（只留 7 例补断言）、新增 UC-06（EXPECT-05 豁免口径）；本节为方案与回退留痕。

### 与其他条目的修改顺序（2026-12-24 重析修订）

原三步顺序约定中与本单改名耦合的表述随改名撤销失效：BUG-20261223-004 不再依赖「本单先改名合回」（`eslint.config.test.mjs` 保持原名），该单按其自身流程推进即可；本单合回后 dev 的 lint 归零仍是其他条目过分析期 lint 核验与合回前验证的前提，顺序上本单宜先行。REQ-20261215-007 的挂起处理（人工「重新核验 → 确认并继续」）不属本单，照旧由人工操作。

## 实施记录（2026-12-24，r4 复核轮：重新认领后的复核与验证）

规格收窄并回退后重新认领（run-20261224-1399）。本轮不改业务实现，只复核与验证：

1. **复核（对照 dev e14b6bc0 逐字节）**：作废部分确认回退干净——`scripts/tests/config/` 相对 dev 零差异、SC-03/SC-04 无残留、`package.json` 相对 dev 唯一差异是 cron-parser 精确版本（scripts 段与 dev 一致、lock 零差异）、引用订正的 7 个文件恢复 dev 原文。保留部分完整——`i_sourceExcludeRoots` 与 136 个测试文件接线、SC-01/SC-02 样本、7 条界面补断言、2 处「预期：」注释、server.mjs 改写逐项在位。
2. **验证**：`npm run lint` 退出码 0（--max-warnings 0 口径，0 错 0 警）；SC-01/SC-02 样本 1/1；config 守护 7 文件单跑除 package 11/12（唯一失败为 dev 同败的 BUG-20261224-002 既有回归）外全绿；lint 修复 6 文件与历史 5 冲突文件单跑全绿；bin 下 136 个接线文件全量单跑 705 例 624 绿，「依赖未准备」失败签名全量归零。81 例失败逐例归属：36 例 dev 主仓同测同败（UC-05 守卫类 23、spec-mapping 5、case-registration 2、refine 系 6），45 例为工作区布局临时夹具真实盘链接悬空的 ERR_MODULE_NOT_FOUND（dev 同测全过；同机制已登记 BUG-20261222-007 / BUG-20261222-019，余为同类新实例，建议人工评估另行登记，不属本单规格）。明细见 test-report.md「复核验证（r4）」节。
