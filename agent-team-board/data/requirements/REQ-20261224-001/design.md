# 设计 — REQ-20261224-001 改用 atb-eslint-plugin 本地目录完成四要素检查验证与新增差异整改（接手 REQ-20261215-007 SPEC-03）

> 由 Agent 在分析阶段补充，人可随时批注。2026-12-24 按人工决策（「改成用依赖库的本地目录」）收窄改写：不再等待 npm 发布，按 package.json「//」登记键既有的「本地开发链接」方式使用插件本地目录（dev 分支）完成验证与整改；清单升级延后至插件实际发布。

## 背景

REQ-20261215-007 实施时四要素逐项检查尚未发布到 npm，按人工决策以 `npm install --no-save ../atb-eslint-plugin` 临时链接完成整改；package.json / package-lock.json 未动，仍登记 1.3.0。本单原按「发布后升级清单」登记并挂起等发布；人工答复改为本地目录调试，本设计按新口径记录实施方案与现场事实。

## 方案

**开源选型（REQ-20260909-015）**：本单不引入新开源库——只是把已在用的 npm 依赖 atb-eslint-plugin 在开发态切换为登记键既有的本地目录链接用法，无 vendor、无源码复制，无需 licenses.md。

实施路径（全部按 package.json「//」登记键既有步骤执行，不另造流程）：

1. **准备插件目录**：atb-eslint-plugin 仓检出 dev 分支，在其目录内 `npm install` 装好自身依赖（登记键注意事项：本地目录必须先装好它自己的依赖）。
2. **建立链接**：在验证目录执行 `npm install --no-save <插件本地目录相对路径>`，相对路径按验证目录实际层级（登记键示例 `../atb-eslint-plugin` 适用于主仓同级；`agent-team-board-worktrees/<单号>/` 下的工作区用 `../../atb-eslint-plugin`）。
3. **核验链接形态**：`ls -ld node_modules/atb-eslint-plugin` 显示 `->`；`git diff -- package.json package-lock.json` 为空（仍登记 1.3.0）；记录插件仓 commit。
4. **新增差异的修订由 BUG-20261222-008 承接（2026-12-24 交回重析改定）**：影响表 11 处与 008 的 EXPECT-05 是同一批，008 先行合回；本单在其合回后同步 dev、按登记键重建本地链接，复跑 lint 逐项核验消除（清单见本单 test-cases.md 影响表「承接去向」列）。个别残留项由本单补修并逐项留痕，补修只按规则报错提示与源单口径，不改规则、配置或忽略项。
5. **验证**：`npm run lint` 0 错 0 警 → config 守护文件 41 例（含源单 SC-01/SC-02/SC-03）→ 本单 test-cases.md 执行命令清单实跑 → 结果进 test-report.md（含链接指向 commit 与链接形态核验输出）。
6. **收口**：新口径下本单不改清单与锁文件（cron-parser pin 已由 BUG-20261222-008 合回 dev）；无残留补修时改动面只有条目文档，随收口一起提交（系统收口，不手工 commit）；node_modules 的链接形态不进版本控制，无需处理。

升级核对口径不变：以本地链接下真实 lint 与测试输出为准修订，不删改用例或 lint 规则换取通过。

## 分析时核实的现场事实（2026-12-24，本地链接基线）

- npm 上 atb-eslint-plugin 最新发布版本仍为 1.3.0（2026-12-18），包内容无逐项四要素检查、无 `referencesDir`（已下载核对）——清单升级继续不可行，与新口径不冲突（本单不动清单）。
- 插件本地目录：dev 分支 HEAD 8f89d0b（2026-12-24），scripts/ 规则源码无未提交改动（工作区另有未提交的看板数据文档，不影响规则源码）；含四要素逐项检查（`missingElements` 点名缺项 + `requireItemNumber` + `referencesDir` 未传时回落默认目录）、`atb/no-unregistered-eslint-disable`（REQ-20261215-002）、`atb/no-unasserted-page-click-in-test`（REQ-20261217-003）、依赖范围 pin 校验、命名约定修复（BUG-20261224-001/002）。
- 条目工作区已按登记键步骤建立链接实测：`node_modules/atb-eslint-plugin -> ../../../atb-eslint-plugin`，package.json / package-lock.json 逐字节未变；npm 顺带卸掉 npm 版插件自带依赖 44 个包（登记键注意事项所述副作用，预期内）。
- 本地链接下实测基线：
  - `npm run lint`：11 错误 0 警告（1.3.0 基线为 0 错），全部对应插件 dev 新增检查暴露的存量缺口——cron-parser `^5.10.6` 非 pin（package.json:85）、server.mjs:4641 行内禁用未登记、2 处用例注释缺「预期：」（closeout-guard-packagejson-bug-20261223-003.test.mjs:115、dep-debug-world-worktree-bug-20261222-018.test.mjs:89）、4 个页面用例文件 7 处点击后无结果断言。
  - `node --test scripts/tests/config/eslint.config.test.mjs`：41 例全绿（1.3.0 下 39 绿 2 红）——源单 SC-01/SC-02 在本地链接下可达并通过，BUG-20261223-004 所针对的夹具拦截现象已不存在；config 分区 7 个文件现名符合插件新命名约定，无需改名。
- 详细清单与命令见本单 test-cases.md「用例影响」与「分析时点真实结果」。

## 风险与边界

- **链接是开发态形态，不是发布形态**：链接只在验证目录生效，`npm ci` / 普通 `npm install` 会把它换回 npm 版 1.3.0（四要素检查随之消失，需重新执行链接命令）；其他机器、CI 拿到的都是 1.3.0。这是登记键明文的开发态取舍，人工已按该口径决策；清单升级待插件发布后另行执行。
- **插件 dev 是移动目标**：本地链接跟随插件仓 dev 推进变化，验证结论以 test-report.md 记录的插件 commit 为准；若插件 dev 后续又进新检查导致新违规，按 SPEC-02 同一口径修订或如实留痕。
- **清单只许一处改动（2026-12-24 交回重析后口径）**：cron-parser pin 化已移交 BUG-20261222-008 承接（其合回后 dev 即为 pin 形态）；本单自身不再改动清单与锁文件，任何清单改动（含把链接写进清单——会被 REQ-20261116-003 守护拒绝）都不属于本单。
- **与 BUG-20261222-008 的先后依赖**：本单 SPEC-02/SPEC-03 的核验以 008 合回 dev 为前置；008 未合回时复工只做 SPEC-01 重建链接与基线核对，不等 lint 归零。008 对行内禁用采用「移除禁用注释、记录错误」路线，与本单停放现场的「登记豁免」路线等效（lint 同为 0 错）；核验只看 lint 结果与影响表逐项消除，不比对具体修法。
- **BUG-20261223-004 的去向不在本单**：其针对的夹具拦截现象在本地链接下已不存在，该单如何收口由该单自行核对；本单不处理、不代替其结论。
- 原 npm 发布前置解除后，登记键「升级依赖版本」步骤与「本地开发链接」说明原样保留，不做任何登记键改动。

## 实施记录（开发阶段，2026-12-24）

> **2026-12-24 交回重析注记**：SPEC-02 已改为核验项（修订移交 BUG-20261222-008）。以下记录的是停放现场（停放提交 81fcdbdc9）的实测事实，留档备查；复工时按 README「口径变更记录（续）」弃用与本单重叠的文件改动（行内禁用登记与守护期望侧同步在 008 的「移除禁用注释」路线下不再需要），再按新 SPEC-02/SPEC-03 核验。

实施按上述路径完成，全部结果见 test-report.md，要点：

- **SPEC-01**：分析时点建立的链接在本轮开工时复核有效（`node_modules/atb-eslint-plugin -> ../../../atb-eslint-plugin`）；因 SPEC-02 的 cron-parser 命名安装按预期把链接换回 npm 目录，随后按登记键重建（`npm install --no-save ../../atb-eslint-plugin`）。锁文件纯净（无 link:/../ 键，atb-eslint-plugin 仍登记 npm 1.3.0）；清单 diff 仅剩 cron-parser 一行（SPEC-02.1 唯一允许改动）。插件 dev HEAD 8f89d0b。
- **SPEC-02**：11 处按影响表全部修订。行内禁用按 README 既定口径走「登记豁免」（eslint.config.mjs `eslintDisableEntries` 传工厂），不改 server.mjs 行为；7 处点击断言按「helper 等待保留 + 直接 assert 补充」的同构方式补齐（helper 内部断言不满足规则对用例内直接断言的要求，归因到调用点逐个核查后只补确缺的调用点）；2 处注释各补一行「预期：」总起。另有一处非 lint 违规的必要同步：根配置新增工厂选项后，config 守护三个工厂比较用例的期望侧 `f_FACTORY_OPTIONS` 按既有 browserGlobalEntries 先例补同一份镜像（断言零改动，无新增用例）。
- **SPEC-03**：lint 0 错 0 警；config 守护 41 例全绿（含源单 SC-01/SC-02/SC-03）；执行命令清单 13 个文件与本单改动 6 个用例文件全部实跑通过。与 BUG-20261222-008 的重叠按调度口径处理：开工复跑确认 11 处均未被 008 修复，本单照常整改。
