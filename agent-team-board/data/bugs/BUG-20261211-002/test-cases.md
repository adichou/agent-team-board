# BUG-20261211-002 用例清单

> 本文记录本单的用例、对既有用例的影响与当前红绿结果。用例只验证「两种模式的看板项目列表范围、beta 对普通项目的可用性、空态引导、注册表不被改动、beta 徽标提示与反馈入口」，依据是真实看板页面与生产前后端（API 黑盒 + 浏览器黑盒驱动）。实现尚未开始——本轮登记的用例当前全部为预期红灯，红灯点是「模式列表未过滤、beta 拒绝普通项目、反馈入口在 beta 恒隐藏、徽标提示仍旧文案」这些待修复行为本身。
>
> **实现轮补充（2026-12-12，run-20261212-943）**：生产实现已完成（server.mjs 去掉 beta 拒绝分支并按模式过滤下发与默认项目解析；app.js 反馈入口去模式判断并补 boot 首帧显隐刷新；徽标提示中英文换新文案），除下述两例已确认用例与新行为的冲突外全部转绿：① 本单 SC-01 预期 3 断言「已初始化普通项目 POST /api/init 返回 200」，与生产「已初始化不覆盖」语义（`scripts/lib/core.mjs` `i_initData` 抛「已初始化」，前端引导改用导入；README EXPECT-02 要求与默认模式相同、默认模式同样拒绝）矛盾——用例前置播种了已初始化项目再调初始化，断言不可达；② REQ-20261126-002 SC-02 在默认模式经下拉框切到 ATB 项目，而 EXPECT-03 要求默认下发列表过滤 ATB 项目、下拉框不出现该选项，`selectOption` 超时——两例需分析修订，开发未改任何已确认用例。其余 26 例（本单 SC-02～SC-07、R-01、serve-beta-mode 全部 8 例、反馈渠道其余 11 例）全绿；`npm run lint` 0 错误 0 警告；i18n 接线与词典测试 10 例全绿。完整输出见 runtime/dispatch/runs/run-20261212-943/。
>
> **复工轮修订（2026-12-12，run-20261212-074149-8b35）**：上述两例红灯均属已确认用例与本单新行为的冲突（开发轮红灯证据见 run-20261212-943），本轮直接修订可执行用例，实现侧无返工：① 本单 SC-01 用例预期写错——原前置播种**已初始化**普通项目却断言 `POST /api/init` 返回 200，与生产「已初始化不覆盖」语义矛盾；修订为播种**未初始化**普通项目（仅根 package.json）验证初始化入口真实可用（200 并真实建数据），并补「重复初始化 400 且错误含『已初始化』、`runtime/config.json` 不被改写」防覆盖伴随断言（与默认模式同语义，业务语义未放宽）。② REQ-20261126-002 SC-02 跨条目验证路径过时——EXPECT-03 过滤后默认模式选择器已无 ATB 项目选项，原「切到 ATB 项目再切回」路径不可达；修订为默认模式仍可验证的基线（非 ATB 看板反馈入口可见 + 选择器含普通项目、不含 ATB 项目选项），SC-02 规格本身未被推翻，「ATB 自身看板隐藏入口、随切换显隐」改由本单 SC-07（beta 模式）覆盖。修订后全部关联用例实测绿（见文末「复工轮实测」）。
>
> **复工收口轮（2026-12-12，run-20261212-947）**：认领复工时完成与 dev 的来源分支同步（解 `server.mjs` 合并冲突，本单语义在 dev 的 lib 收敛后落位），并修复一处合并回归（注册表路径注入，依据见文末「复工收口轮实测」）；用例零改动，全部关联用例复跑绿。

## 用例统计

**登记用例 8 例（新增 7 例 + 修订 1 例），全部是真实行为用例（API / 页面黑盒），无占位用例。**分析轮登记时全部预期红灯（实现未开始）；开发轮实现后除 SC-01 与 REQ-20261126-002 SC-02 两例已确认用例冲突外全部转绿；复工轮修订该两例后本单关联用例与受影响跨条目用例全部实测绿（结果见文末「复工轮实测」）；复工收口轮与 dev 同步解冲突后用例零改动复跑全绿（见文末「复工收口轮实测」）。

| 预期行为 | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 beta 可查看和使用所有项目 | SC-01、SC-05（兼 EXPECT-02） | 2 | `scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs` / `testBetaBoardServesPlainProject`；`scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs` / `testBetaBoardDeepLinkOpensPlainProject` |
| EXPECT-02 beta 对普通项目的操作与默认一致 | SC-01（主组 EXPECT-01）、R-01（修订 REQ-20261206-002 SC-04） | 2 | 同上 + `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` / `testBetaAcceptsPlainProjects`（修订） |
| EXPECT-03 默认只列出非 agent-team-board 项目 | SC-02、SC-03 | 2 | `scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs` / `testDefaultHealthProjectsExcludeAtbProject`；`scripts/tests/ui/tasks/project-scope-ui-bug-20261211-002.test.mjs` / `testDefaultProjectSelectExcludesAtbProject` |
| EXPECT-04 过滤后列表为空时的表现 | SC-04 | 1 | `scripts/tests/ui/tasks/project-scope-ui-bug-20261211-002.test.mjs` / `testDefaultEmptyAfterFilterShowsGuide` |
| EXPECT-05 注册表不被改动 | SC-02（主组 EXPECT-03，兼 EXPECT-05） | — | 与 SC-02 同例，统计只计一次 |
| EXPECT-06 beta 徽标提示与实际一致 | SC-06 | 1 | `scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs` / `testBetaBadgeTooltipMatchesNewScope` |
| EXPECT-07 beta 显示反馈入口 | SC-07 | 1 | `scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs` / `testBetaFeedbackEntryVisibleAndSubmits` |

```bash
node --test scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs
node --test scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs
node --test scripts/tests/ui/tasks/project-scope-ui-bug-20261211-002.test.mjs
node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs
```

**分析轮红绿结果**（2026-12-11 分析轮，在条目工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261211-002` 实测；开发轮与复工轮结果见下方「复工轮实测」，开发轮 26 绿 2 红证据在 runtime/dispatch/runs/run-20261212-943/）：

- `serve-project-scope-bug-20261211-002.test.mjs`：2 例实跑 0 绿 2 红，均为预期行为红灯（`failureType: testCodeFailure`、`code: ERR_ASSERTION`）。SC-01 红灯点在「预期 2：beta 导入普通项目应返回 200」（`400 !== 200`——当前实现仍拒绝普通项目）；SC-02 红灯点在「预期 1：下发列表不应包含 agent-team-board 项目」，诊断直接展示当前原样下发的 `["/mock/project","/mock/atb-checkout"]`——默认模式列表污染在同一用例内复现确认（登记时该部分未实测，此为受控看板实例证据，与 8888 真实实例同一代码路径）。
- `beta-board-ui-bug-20261211-002.test.mjs`：3 例实跑 0 绿 3 红（ERR_ASSERTION）。SC-05 红灯点「深链普通项目后应为实时连接（当前：服务离线：数据停止刷新）」；SC-06 红灯点「中文悬停提示…（当前：beta 模式：源码启动的 ATB 开发看板，仅支持 agent-team-board 项目）」——旧文案原文入证；SC-07 红灯点「预期 2：beta 普通项目看板「反馈」按钮应可见（当前恒隐藏）」，其伴随断言 1（ATB 自身看板入口隐藏）已通过。
- `project-scope-ui-bug-20261211-002.test.mjs`：2 例实跑 0 绿 2 红（ERR_ASSERTION）。SC-03 红灯点「下拉框不应出现 agent-team-board 项目（实际 `["/mock/project","/mock/atb-repo"]`）」；SC-04 红灯点「应显示「暂无项目」引导卡（当前隐藏，页面停留错误态）」。
- `serve-beta-mode-req-20261206-002.test.mjs`（修订）：8 例实跑 7 绿 1 红——修订后的 SC-04（`testBetaAcceptsPlainProjects`）红灯属预期（当前实现仍拒绝普通项目），同文件 SC-01～SC-03、SC-05～SC-07 与 BUG-20261204-005 用例全部保持绿，无回归。
- 邻接回归：`scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs` 12 例实跑全绿（分析轮未改任何生产源码，既有用例不受影响；实现轮完成后该文件与其余相关用例随全量 `npm test` 验证）。
- 定向 lint（本单全部改动测试文件）：0 错误、0 警告（退出码 0）。

**复工轮实测**（2026-12-12 复工轮，两例修订后，在条目工作区实跑）：

- `serve-project-scope-bug-20261211-002.test.mjs`：修订后的 SC-01（未初始化前置 + 防覆盖伴随断言）与 SC-02 实跑 2/2 全绿，防覆盖伴随断言（重复初始化 400、config.json 不被改写）同绿。
- `beta-board-ui-bug-20261211-002.test.mjs`（3 例）、`project-scope-ui-bug-20261211-002.test.mjs`（2 例）、`serve-beta-mode-req-20261206-002.test.mjs`（8 例）复跑 14/14 全绿，修订无回归。
- `scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs`：修订后的 SC-02 与其余 11 例实跑 12/12 全绿（跨条目修订无回归）。
- i18n 接线（`scripts/tests/ui/i18n/i18n-wiring.test.mjs`，4 例）与词典（`scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs`，3 例）实跑全绿。
- `npm run lint`（全仓，--max-warnings 0）：0 错误、0 警告（退出码 0）。
- 本轮无新行为红灯用例：两条开发轮红灯均属已确认用例与本单新行为的冲突，修订留证已在开发轮实测（run-20261212-943），修订后全部关联用例绿。

**复工收口轮实测**（2026-12-12，run-20261212-947）：认领复工时工作区正处「同步来源分支 dev」的合并中态（`scripts/server.mjs` 冲突：dev 侧 BUG-20261211-003 把项目解析收敛进 `lib/project-resolve.mjs`，与本单的模式放开 / 下发过滤改动相叠）。本轮解冲突并复验：

- **冲突解法**：模式闸门与 `?project=` 深链采 dev 的 lib 委托形态；本单语义（beta 放开普通项目、默认模式过滤下发列表）改到 lib 的唯一闸门与 server 的下发过滤处落地——`lib/project-resolve.mjs` 拆出共享判定 `i_isAtbProjectRoot` 并删除 beta 拒绝分支，`server.mjs` 的 `f_visibleProjectsByMode` / 薄代理保持本单行为。
- **一处合并回归修复**（回归证据 run-20261212-947）：dev 的注册表路径逐请求读 `process.env.ATB_REGISTRY` 在 spawn 出的看板里取不到值——lite 世界只在入口模块静态导入阶段合并 spawn env，请求期 handler 跑在宿主上下文（旧 server.mjs 的「模块加载期常量」恰好在加载期取到值，合并后语义丢失）；显式 ATB_REGISTRY 起的看板误落默认主目录路径，空表播种 cwd（`/mock`）污染下发列表，本单 SC-01 / SC-02 红灯。修复按既有模式结论的同一装配口径：server.mjs 装配期把入口 env 的 ATB_REGISTRY 注入 lib（新增 `i_setProjectRegistryPath`），lib 请求期「进程环境优先 → 注入值回退 → 默认主目录」三级取径——进程内装配（宿主环境逐请求切换）与 spawn 装配两种测试形态、生产恒定 env 三种场景行为均正确。
- **复跑结果**：本单 4 文件实跑全绿——serve-project-scope 2/2（SC-01 含防覆盖伴随断言）、beta-board-ui 3/3（SC-05/06/07）、project-scope-ui 2/2（SC-03/04）、serve-beta-mode 9/9（8 例 + dev 合入新增 1 例，`testBetaAcceptsPlainProjects` 修订版在列）；反馈渠道 12/12；i18n 接线 4/4、词典 3/3；lib 改动波及面另复跑 deep-link-removed-bug-20261211-003 6/6、req-ui-demo-embed-routes 8/8 全绿，无回归。
- `npm run lint`（全仓，--max-warnings 0）：0 错误、0 警告（退出码 0）。完整输出见 `agent-team-board/runtime/dispatch/runs/run-20261212-947/`。

### 测试入口分区与 helper 链（项目启用 `atb/no-undeclared-entry-in-test`）

- **bin 分区（SC-01 / SC-02 / SC-05 / SC-06 / SC-07 / R-01）**：`scripts/tests/bin/tasks/` 下三个文件——用例实际以 `node <仓库根>/scripts/atb.mjs serve`（package.json `bin.atb` 指向的入口脚本，经 Node 解释器启动）起真实看板服务（源码启动 → beta 模式；经 `bin/atb` 包装器与 npm 安装形态起服务 → 默认模式，装配见 SC-02 与 R-01 所在文件的既有 helper），浏览器经 `litenvi-node/lite-browser.mjs` 导航到业务首页 `http://127.0.0.1:{port}/?project=<项目根>`（端口由 `f_freePort` 预检动态分配，不硬编码），API 断言经 `litenvi-node/lite-http.mjs` 直连公开接口。
- **ui 分区（SC-03 / SC-04）**：`scripts/tests/ui/tasks/project-scope-ui-bug-20261211-002.test.mjs`——用例经 `i_openBoard`（`scripts/tests/lib/lite-board.mjs`）真实执行 `uiTest.startup` 约定的启动命令（装配层 spawn `atb serve`，经 `i_installedAtbEnv` 环境，默认模式），浏览器导航到 `http://127.0.0.1:{port}/?project=<项目根>`（端口动态）。
- 实际调用的 helper 链：`i_openBoard` / `i_PROJECT_ROOT` / `i_BOARD_ROOT` / `i_REGISTRY_FILE` / `i_itemDirectory`（`scripts/tests/lib/lite-board.mjs`）+ `i_createMockAgent` / `i_hookPluginRoot`（`scripts/tests/lib/mock-agent.mjs`）+ litenvi 门面 `lite-fs` / `lite-http` / `lite-server` / `lite-child_process` / `lite-process` / `lite-browser` + `lite-cmd-node` / `lite-cmd-os`（装配边界见 lite-board.mjs 与 serve-beta-mode 文件头注释）；选择器 `i_SEL`（`scripts/tests/lib/req-selectors.mjs`）。
- 文件内私有辅助（f_ 前缀，仅装配 / 读取，不含业务断言）：`f_seedBoardProject`（播种看板项目，packageName 决定是否被识别为 agent-team-board）、`f_seedRegistry`（播种独立注册表）、`f_freePort` / `f_betaServe` / `f_defaultServe` / `f_health` / `f_api` / `f_page`（沿 serve-beta-mode 既有装配 helper 同构）、`f_today`（本地日期戳）、`f_readAtbState`（读 ATB 项目条目状态文件独立观测）。
- UI 首跳页面：`/?project=<项目根>`；SC-05 另以 `/?project=<普通项目>` 深链为真实入口验证。

**litenvi 装配**：文件、子进程、HTTP、浏览器分别走 `lite-fs`、`lite-child_process`/`lite-process`、`lite-http`/`lite-server`、`lite-browser` 门面；`litenvi-node` 复用项目已有依赖（1.1.0），本单没有新增依赖，未发现 litenvi 能力缺口。测试显式 `t_mock` 装配并随文件级 after 统一 `t_unmock` 清理；前置数据必须混入另一类项目（agent-team-board + 普通项目），不使用只含单类项目的干净注册表。

### 用例影响与既有用例修订

本单**推翻**了 REQ-20261206-002 规格 SC-04（「beta 模式项目仅限 agent-team-board」）与 REQ-20261126-002 规格 SC-08（「beta 模式不提供反馈渠道」），据此修订 / 核查既有用例如下（先逐个读了输入和断言再下结论）：

| 用例编号与名称 | 实际文件/方法 | 对应规格或预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| REQ-20261206-002 SC-04 beta 模式项目仅限 agent-team-board | `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` / `testBetaOnlyAcceptsAtbProject`（修订后更名 `testBetaAcceptsPlainProjects`） | 规格 SC-04 被 BUG-20261211-002 EXPECT-01 / 02 推翻：beta 对普通项目从「导入 / 初始化 / 深链一律 400」改为「与默认模式一致可用」 | 输入不变（beta 看板 + 混两类项目的注册表）；预期反转——普通项目导入 / 初始化 / 深链改断 200，agent-team-board 项目导入保持 200；副作用：被拒请求不再写注册表的断言随「不再拒绝」失去意义，改断普通项目成功登记进下发列表 | **修改**：断言与用例名 / 注释按新行为重写，断言意图（模式闸门存在且行为明确）保留；红灯属预期（当前实现仍拒绝普通项目） | `node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` |
| REQ-20261206-002 SC-05 默认模式拒绝导入 agent-team-board 项目 | 同文件 / `testDefaultRejectsAtbProjectImport` | EXPECT-03 明确「现有拒绝行为与文案保持不变」 | 输入、预期均不变 | **保留**，不改。该用例断言的行为正是本单要求保持的约束，红灯/绿灯结论不受本单影响（当前绿，实现后应仍绿；开发实现时若其转红属回归） | 随本单全量验证观察，不单独跑 |
| REQ-20261206-002 SC-06 / SC-07 beta 徽标显示与默认不显示 | 同文件 / `testBetaBoardShowsBetaBadge`、`testDefaultBoardHidesBetaBadge` | EXPECT-06 只改徽标悬停提示文案，徽标的有无与文本 `beta` 不变 | 两例断言对象是 `#betaBadge` 的存在性 / 计数 / 文本 `beta`，不含 `title` 提示 | **保留**，不改；新提示文案由本单 SC-06 新用例覆盖 | 随本单全量验证观察，不单独跑 |
| REQ-20261126-002 SC-08 beta 模式不提供反馈渠道 | 无专用可执行用例（该条目 test-cases.md 中为豁免行） | 规格 SC-08 被本单 EXPECT-07 推翻 | 该规格当时靠「beta 只有 agent-team-board 一个项目」间接保证，从未落地为可执行断言；其默认模式侧基线 SC-02 不受影响 | **无用例可修订**；beta 侧新行为由本单 SC-07 覆盖。已在分析阶段同步更新该条目 README（SC-08 说明）与 design.md 注记 | — |
| REQ-20261126-002 SC-01 / SC-03～SC-07 / SC-09 / SC-10 反馈渠道用例 | `scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs` 各具名用例（SC-02 除外，另见下行） | EXPECT-07 明确「默认模式的入口显隐行为不变」；面板形态沿用 | 其余用例在默认模式骨架（lite-board，default）下运行，输入与断言不含模式分支、不切 ATB 项目；`f_renderFeedbackEntry` 去掉模式判断后默认模式行为不变 | **保留**，不改；复工轮实测 11 例全绿 | `node --test scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs`（复工轮实测） |
| 本单 SC-01 beta 看板普通项目全程可用（自条目登记用例修订） | `scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs` / `testBetaBoardServesPlainProject` | EXPECT-01 / EXPECT-02 行为不变，但初始化入口须与默认模式同遵循「已初始化不覆盖」生产语义（`i_initData` 已初始化即 400） | 前置从「已初始化普通项目」改为「未初始化普通项目（仅根 package.json）」，初始化 200 改为真实建数据成功路径；新增防覆盖伴随断言：重复初始化 400 且错误含「已初始化」、`runtime/config.json` 不被改写 | **修改**（复工轮）：原用例预期写错（播种已初始化项目断言初始化 200 与生产语义矛盾，红灯证据 run-20261212-943）；断言强度只增不减，「beta 不闸门普通项目」的原意图保留 | `node --test scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs`（复工轮实测 2/2 绿） |
| REQ-20261126-002 SC-02 ATB 项目自身看板不显示反馈入口（跨条目修订） | `scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs` / `test_SC_02_默认看板反馈入口可见且项目选择器不出现_ATB_项目`（更名） | SC-02 规格未被推翻；EXPECT-03 使 ATB 项目在默认模式不可达（选择器无选项、导入 / 初始化 / 深链仍拒绝），原「切到 ATB 再切回」验证路径取消 | 断言改为默认模式仍可验证的基线：非 ATB 看板反馈入口可见 + 选择器含普通项目、不含 ATB 项目选项；「ATB 自身隐藏、随切换显隐」移交本单 SC-07（beta 打开 ATB 自身入口隐藏、切普通项目恢复可提交） | **修改**（复工轮，跨条目）：原 `selectOption(ATB)` 超时（红灯证据 run-20261212-943）；验证路径与 EXPECT-03 新行为对齐，业务语义未放宽 | 同上命令（复工轮实测 12/12 绿） |
| 项目选择器既有 UI 用例（REQ-20261021-001 系列，`#projectSel` 切换 / 移出 / 空态） | `scripts/tests/ui/project/project.test.mjs`、`scripts/tests/ui/requirements/requirements-resilience.test.mjs` 等 | 下拉框选项范围按模式过滤，交互形态与空态占位沿用 | 既有用例的注册表均只含普通项目（或经移出后为空），过滤前后选项一致；空态占位「暂无项目」沿用既有形态 | **保留**，不改 | 随本单全量验证观察，不单独跑 |

## 具体用例

### EXPECT-01 beta 模式可查看和使用所有项目

完整预期文字（与 README 逐字一致）：前置：beta 看板已启动（源码 `node scripts/atb.mjs serve`，端口 7777），注册表同时登记普通项目与 agent-team-board 项目。`/api/health` 的 `projects` 列出注册表中的全部项目（普通项目与 agent-team-board 一并显示），前端下拉框展示同一范围；agent-team-board 项目照常可用。选中**已初始化**的普通项目后，页面正常显示其看板数据（需求列表渲染），不再返回「beta 模式仅支持 agent-team-board 项目」；`/api/board?project=<普通项目>` 返回 200。选中**未初始化**的普通项目时，显示与默认模式一致的初始化引导卡（不报错、不空白）。带 `?project=` 指向普通项目的深链同样可正常打开（200）。

#### 正常流程

##### SC-01 beta 看板 API 层：普通项目导入、初始化与看板数据全程可用（初始化遵循防覆盖语义）

对应规格：EXPECT-01 / EXPECT-02（API 入口面）。混两类项目的注册表下，beta 看板健康接口全列项目，普通项目的导入、初始化、看板数据三个入口全部可用，且初始化与默认模式同样遵循「已初始化不覆盖」生产语义。（复工轮修订：原用例播种已初始化普通项目却断言初始化 200，与生产语义矛盾，红灯证据见 run-20261212-943；修订依据见「用例影响与既有用例修订」表。）

- 前置数据：内存卷播种已初始化的 agent-team-board 项目 `/mock/beta-board`（含看板骨架）与**未初始化**的普通项目 `/mock/plain-project`（仅根 package.json，无看板数据——初始化入口走真实建数据分支），注册表两项目混存。
- 入口操作：`node <仓库根>/scripts/atb.mjs serve` 起 beta 看板（显式端口），依次请求 `GET /api/health`、`POST /api/register`（普通项目）、`POST /api/init`（普通项目，两次）、`GET /api/board?project=<普通项目>`。
- 预期：health `projects` 同时含两项目；普通项目导入 200；未初始化普通项目初始化 200（真实建数据）；看板数据 200 且回包 `projectRoot` 为普通项目、`initialized` 为 true；重复初始化 400 且错误含「已初始化」、`runtime/config.json` 不被改写（防覆盖，与默认模式同语义）。
- 观测位置：各接口状态码与 JSON 回包、`/mock/plain-project/agent-team-board/runtime/config.json` 原文（公开 API 与文件独立观测，不经前端）。
- 不应发生的变化：任何回包不含「beta 模式仅支持 agent-team-board 项目」文案；已初始化项目的数据不被重复初始化改写。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs",
  "method": "testBetaBoardServesPlainProject"
}
```

##### SC-05 beta 看板页面：深链直开普通项目正常渲染

对应规格：EXPECT-01（页面入口面，兼 EXPECT-02）。混两类项目的注册表下，`?project=` 深链指向已初始化普通项目时页面正常打开并渲染该项目看板。

- 前置数据：同 SC-01 的两类项目与混存注册表（普通项目条目骨架就绪）。
- 入口操作：浏览器打开 beta 看板首页 `/?project=<普通项目>`（深链直开）。
- 预期：看板加载完成（`#reqView` 可见）；下拉框选项同时含普通项目与 agent-team-board 项目且当前选中普通项目；无 400 错误反馈。
- 观测位置：页面 `#reqView`、`#projectSel` 选项与选中值。
- 不应发生的变化：页面不出现空白 / 错误态（修复前现象）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs",
  "method": "testBetaBoardDeepLinkOpensPlainProject"
}
```

### EXPECT-02 beta 模式对普通项目的操作与默认模式一致

完整预期文字（与 README 逐字一致）：在 beta 看板里对普通项目能做的操作（导入 `/api/register`、初始化 `/api/init`、查看、代码检视、用例执行等）与默认模式相同，不因处于 beta 模式而被拒；现有「beta 模式仅支持 agent-team-board 项目」的拒绝文案不再出现在任何入口。对 agent-team-board 项目自身的导入保持可用。

#### 正常流程

##### R-01（修订 REQ-20261206-002 SC-04）beta 模式开放普通项目导入与初始化

对应规格：EXPECT-02（兼 EXPECT-01 的导入面）。原用例断言「beta 拒绝普通项目」，按被推翻的规格修订为「beta 接受普通项目」；agent-team-board 项目导入保持 200。

- 前置数据：同原用例（agent-team-board 项目 + 普通项目 + 注册表初始只含 agent-team-board 项目）。
- 入口操作：起 beta 看板后依次 `POST /api/register`（普通项目、agent-team-board 项目）、`POST /api/init`（普通项目）、`GET /api/board?project=<普通项目>`。
- 预期：普通项目导入 / 初始化 / 深链一律 200；agent-team-board 项目导入 200；`/api/health` 的 `projects` 经导入后同时含两项目。
- 观测位置：各接口状态码与 JSON 回包。
- 不应发生的变化：没有任何回包携带「beta 模式仅支持 agent-team-board 项目」拒绝文案（原断言反转）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs",
  "method": "testBetaAcceptsPlainProjects"
}
```

### EXPECT-03 默认模式只列出非 agent-team-board 项目

完整预期文字（与 README 逐字一致）：前置：默认模式看板已启动（安装命令，端口 8888），注册表同时登记普通项目与 agent-team-board 项目。`/api/health` 的 `projects` **不包含**项目根 `package.json` 的 `name` 字段为 `agent-team-board` 的项目（判定沿用服务端既有口径 `f_isAtbProjectRoot`：package.json 缺失、不可读或解析失败的项目一律按普通项目保留）；下拉框不出现 agent-team-board，普通项目照常列出。`defaultProject` 与列表同一口径：被过滤场景下不得指向 agent-team-board 项目（否则页面深链仍会去加载被拒项目）。导入 `/api/register`、初始化 `/api/init`、`?project=` 深链指向 agent-team-board 的**现有拒绝行为与文案保持不变**（400「默认模式不支持导入 agent-team-board 项目…」）；对普通项目的导入不受影响。

#### 正常流程

##### SC-02 默认看板 API 层：下发过滤、注册表不变、拒绝入口保持

对应规格：EXPECT-03（兼 EXPECT-05）。混两类项目的注册表下，默认看板下发列表不含 agent-team-board 项目，注册表文件不被改动，三个拒绝入口文案不变（伴随约束断言）。

- 前置数据：内存卷播种已初始化的普通项目 `/mock/project` 与 agent-team-board 项目 `/mock/atb-checkout`，注册表两项目混存；请求前快照注册表文件原文。
- 入口操作：经安装形态 `atb serve`（`bin/atb` 包装器 → npm 安装产物，默认模式）起看板，请求 `GET /api/health`；再依次 `POST /api/register`（agent-team-board 项目）、`POST /api/init`（agent-team-board 项目）、`GET /api/board?project=<agent-team-board 项目>`。
- 预期：health `projects` 含普通项目、不含 agent-team-board 项目；`defaultProject` 非 agent-team-board 项目；注册表文件与快照逐字一致（红灯点在 `projects` 过滤）；三个拒绝入口仍 400 且错误信息含「默认模式不支持导入 agent-team-board」（伴随，当前绿）。
- 观测位置：health JSON、注册表文件原文、各接口状态码与错误文案。
- 不应发生的变化：过滤不增删注册表 `projects` 与 `removed`（切换回 beta 后全部项目照常列出，由 SC-01 的 beta 侧全列伴随佐证）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/serve-project-scope-bug-20261211-002.test.mjs",
  "method": "testDefaultHealthProjectsExcludeAtbProject"
}
```

##### SC-03 默认看板页面：下拉框不出现 agent-team-board 项目

对应规格：EXPECT-03（前端呈现面）。混两类项目的注册表下，默认看板下拉框只列普通项目。

- 前置数据：lite 世界注册表整表覆写为 `/mock/project`（普通项目，当前项目）与 `/mock/atb-repo`（`package.json` name 为 agent-team-board）混存。
- 入口操作：浏览器经 `atb serve` 首页 `/?project=/mock/project` 打开默认看板，读下拉框选项。
- 预期：`#projectSel` 选项值含 `/mock/project`、不含 `/mock/atb-repo`（红灯点：当前原样下发，选项含两者）。
- 观测位置：页面 `#projectSel` 全部 `option` 的 `value`。
- 不应发生的变化：普通项目的选项、顺序与选中态不受影响。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/project-scope-ui-bug-20261211-002.test.mjs",
  "method": "testDefaultProjectSelectExcludesAtbProject"
}
```

### EXPECT-04 默认模式过滤后列表为空时的表现

完整预期文字（与 README 逐字一致）：前置：默认模式看板已启动，注册表里登记的项目全部是 agent-team-board 项目（过滤后为空）。页面不报错、不崩溃：看板区显示既有的「暂无项目」引导卡（`#noProjectCard`，含「管理项目」入口按钮），下拉框显示既有的「暂无项目」禁用占位（悬浮提示「暂无项目：打开「管理项目」初始化或导入」）。从「管理项目」导入一个普通项目后，下拉框列表出现该项目，选中后其看板正常打开。

#### 正常流程

##### SC-04 默认看板空态引导与导入恢复

对应规格：EXPECT-04。注册表只含 agent-team-board 项目时默认看板显示空态引导；导入普通项目后列表恢复。

- 前置数据：lite 世界注册表整表覆写为只含 `/mock/atb-repo`（name 为 agent-team-board）；`/mock/project` 看板骨架就绪但不在注册表（待导入）。
- 入口操作：浏览器打开默认看板首页（深链目标被过滤，无当前项目）；随后 `POST /api/register` 导入 `/mock/project` 并刷新页面。
- 预期：打开后 `#noProjectCard` 可见且含「管理项目」按钮，`#initCard` 隐藏；`#projectSel` 显示「暂无项目」禁用占位且 title 为引导文案（红灯点：当前页面深链尝试加载被拒项目，空态不出现）；导入并刷新后 `#projectSel` 选项含 `/mock/project`（红灯伴随：同时不得再出现 `/mock/atb-repo`）。
- 观测位置：页面 `#noProjectCard` / `#initCard` / `#projectSel`。
- 不应发生的变化：页面不白屏、不报未处理错误；注册表文件的 `removed` 不被过滤行为改动。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/project-scope-ui-bug-20261211-002.test.mjs",
  "method": "testDefaultEmptyAfterFilterShowsGuide"
}
```

### EXPECT-05 注册表不被改动

完整预期文字（与 README 逐字一致）：默认模式的列表过滤只作用于**下发结果**（`/api/health` 的 `projects` 与 `defaultProject`），不增删注册表文件 `projects` 与 `removed` 的内容——切换回 beta 模式后全部项目照常列出。beta 模式本身照常列出全部项目（伴随约束：beta 侧读写注册表的既有行为不变）。

（无独立用例：由 SC-02 的「注册表文件与请求前快照逐字一致」断言与 SC-01 的「beta health 全列」断言合并覆盖，统计只计一次，见统计表。）

##### SC-02 豁免专用用例：理由

EXPECT-05 是 EXPECT-03 过滤行为的副作用约束（「过滤只动下发、不动注册表」），脱离 SC-02 的同一前置（默认看板 + 混两类注册表）无法独立构造；SC-02 已在同一请求序列内完成注册表快照比对，重复建例只会在两例间串快照，故不设专用用例。

### EXPECT-06 beta 徽标提示与实际行为一致

完整预期文字（与 README 逐字一致）：beta 徽标（品牌区旁纯展示元素）的悬停提示当前写「beta 模式：源码启动的 ATB 开发看板，仅支持 agent-team-board 项目」，需改为与「可查看所有项目」相符的说法，中英文同步修改（`scripts/web/i18n.js` 词条与徽标 `title` 写入点同步）。建议文案（实现可微调，语义须相符）：中文「beta 模式：源码启动的 ATB 开发看板，可查看和使用所有项目」，英文「Beta mode: ATB development board launched from source; view and use all projects」。徽标文本 `beta` 本身、显示位置与「默认模式不显示徽标」的既有行为不变。

#### 正常流程

##### SC-06 beta 徽标悬停提示中英文与新模式语义一致

对应规格：EXPECT-06。中文界面徽标 title 为新模式文案；切英文后 title 同步英文词条。

- 前置数据：同 SC-05 的两类项目与混存注册表。
- 入口操作：浏览器打开 beta 看板首页读 `#betaBadge` 的 `title`；点顶栏 `#btnLang` 切英文后再读。
- 预期：中文 title 含「可查看和使用所有项目」且不含「仅支持」（红灯点：当前为旧文案）；英文 title 含「all projects」且不含「only the agent-team-board project」（红灯点）；徽标文本仍为 `beta`。
- 观测位置：页面 `#betaBadge` 的 `title` 属性与文本。
- 不应发生的变化：默认模式不显示徽标的既有行为不变（REQ-20261206-002 SC-07 既有用例继续覆盖）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs",
  "method": "testBetaBadgeTooltipMatchesNewScope"
}
```

### EXPECT-07 beta 模式显示反馈入口

完整预期文字（与 README 逐字一致）：前置：beta 看板已启动，注册表同时登记普通项目与满足识别标准的 agent-team-board 项目（REQ-20261126-002 SC-05 识别标准）。beta 看板里当前项目是**普通项目**时，顶栏显示反馈入口，可以打开面板、填写并提交反馈，流程与默认模式一致（面板目标条、类型、标题、描述、提交落单到 agent-team-board 项目的看板数据）；提交后条目落在 agent-team-board 项目的看板数据里。这样开发时不必切到默认模式就能验证反馈功能。实现要点：`scripts/web/app.js` 的 `f_renderFeedbackEntry` 目前用 `health.mode !== 'beta'` 在 beta 模式下一律隐藏入口，这个模式判断要去掉。当前项目是 agent-team-board **自身**时（无论 beta 还是默认模式），仍按 REQ-20261126-002 的 SC-02 不显示入口（项目自己的看板不给自己提反馈），调试反馈功能时切换到一个普通项目即可。默认模式的入口显隐行为不变（SC-01 / SC-02 既有口径）。

#### 正常流程

##### SC-07 beta 反馈入口显隐与提交落单

对应规格：EXPECT-07。beta 下 ATB 项目自身看板入口隐藏（伴随，既有口径）；切到普通项目后入口可见、可提交、落单到 ATB 项目看板数据。

- 前置数据：beta 世界混存注册表——`/mock/beta-board`（满足识别标准：`scripts/atb.mjs` + name 为 agent-team-board 的 `package.json` + 已初始化 `agent-team-board/data`）与 `/mock/plain-project`（已初始化普通项目）。
- 入口操作：打开 `/?project=/mock/beta-board`（ATB 自身）→ 读反馈按钮 → 下拉框切 `/mock/plain-project` → 点「反馈」→ 填标题描述 → 点「提交反馈」。
- 预期：ATB 自身看板反馈按钮隐藏（伴随，当前绿）；切普通项目后反馈按钮可见（红灯点：当前 beta 恒隐藏）；面板打开且目标条含「提交目标：agent-team-board」；提交后成功提示含当天新单号 `REQ-<今天>-001`（红灯点）；`/mock/beta-board/agent-team-board/runtime/status/REQ-<今天>-001.json` 落盘且 status 为 submitted（独立观测，红灯点）；当前普通项目 requirements / bugs 零落单。
- 观测位置：页面 `#btnFeedback` / `#feedbackPanelWrap` / `#fbBanner` / `#fbTitle` / `#fbDesc` / `#fbSubmit` / toast，磁盘状态文件。
- 不应发生的变化：默认模式的入口显隐行为不变（REQ-20261126-002 SC-01 / SC-02 既有用例继续覆盖）。

```code-ref-js
{
  "path": "scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs",
  "method": "testBetaFeedbackEntryVisibleAndSubmits"
}
```

### 未覆盖范围

- EXPECT-02 所列「代码检视、用例执行等」操作全集未逐入口验证——SC-01 / R-01 覆盖导入、初始化、看板数据三个被闸门拦截的代表性入口，其余操作与默认模式共用同一实现路径、无模式分支，随全量回归覆盖。
- EXPECT-03「package.json 缺失 / 不可读 / 解析失败按普通项目保留」的判定边界未单独建例——判定口径沿用服务端既有函数，其自身边界由实现回归覆盖。
- beta 模式选中**未初始化**普通项目显示初始化引导卡（EXPECT-01 第 4 条）未建例——初始化卡为既有空态形态（`#initCard`），模式闸门放开后自然复用，随全量回归覆盖。
