# 设计 — BUG-20261223-003 合回前验证把 package.json 暂换成 dev 版，新增 npm 依赖的条目必报未声明依赖而无法自动合回

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261220-004 SPEC-06（收口守卫以主分支版本为准）。该规格实现时 f_guardConfigPathOf 把 package.json 整体列为守卫配置，只考虑了它「lint 脚本声明」的守卫属性，没有考虑它同时是「依赖声明事实源」——新增依赖的合法改动被当成守卫改动一起暂换，由此引入本 Bug。首例受影响条目为 BUG-20261222-014（引入 node-diff3，自动合回连续两次失败，现象记录见本条目 README 问题现象；该单 design.md 的「遗留」节在后续收口中被模板覆盖，原始记录以 runtime 验证留痕与本 README 为准）。

## 根因分析

调用链（2026-12-23 在本单工作区逐环核实）：

1. 条目新增 npm 依赖 → 改动集必然含 package.json（`f_reportedChangeSet` 按工作分支与 dev 的差异 + 未提交路径计算，scripts/lib/worktree.mjs）。
2. 合回前验证（同步体 worktree.mjs:1861、异步体 :2173，两体同构）调 `f_stageGuardConfigsForVerify(rec.path, targetTip, changedPaths)`（:1078）：`f_guardConfigPathOf`（:1050）把根目录 package.json 与任意层级 ESLint 配置都判为守卫配置 → package.json 被整文件 `git checkout <dev> -- package.json` 临时换成 dev 版。
3. 随后 `i_runCloseoutChecks`（scripts/lib/worktree-verification.mjs:256 / 异步 :334）以 spawn 子进程在条目工作区执行 `npm run lint`——真实 lint 进程读的是暂换后的磁盘清单。
4. 依赖声明规则按「受检文件向上找最近 package.json」读取所属包清单（node_modules/atb-eslint-plugin/scripts/rules/no-undeclared-dependencies-imports.mjs 头注释与实现；no-business-imports-in-lib.mjs 同口径读 manifest）→ 读到 dev 版清单 → 本单新依赖未声明 → 报 atb/no-undeclared-dependencies-imports，scripts/lib 下文件另报 atb/no-business-imports-in-lib → lint 退出码非 0 → 合回前验证失败 → 合回失败挂起。
5. `guardStage.restore()`（finally，worktree.mjs:1881-1883 / :2193-2195）按验证前快照写回并 `git reset -q HEAD --` 还原 → 手工复查时一切正常，现象只在自动验证那一刻出现。

实测佐证：在本单工作区把 package.json 临时换成不含 litenvi-node 声明的版本（等价于 dev 版暂换效果）后，`npm run lint` 立即报出与登记现象措辞一致的两类错误；还原后全绿，git 状态干净。

其他使用点核查：`f_guardConfigPathOf` 在生产代码中仅被 `f_stageGuardConfigsForVerify` 一处调用（同步/异步两体共用），无第二个使用点需要同步修改；`f_targetHasLintScript` / `i_closeoutLintStepOf` 的 lintStep 推导发生在暂换之前、按清单文件读取，与本暂换无耦合；合回后依赖安装 `f_dependenciesChanged` 按 Git 树比对、不读工作区暂换态；受保护路径拦截、state-guard 文档提交拦截均不读暂换态——均不受影响。

## 方案

**修法：保留依赖声明节（README 修法节所列候选 ②，分析阶段选定）**：`f_stageGuardConfigsForVerify` 对根目录 package.json 且目标分支上存在该文件的暂换，不再整文件 checkout，而是合成暂换版：

- 读 dev 版（`git show <targetTip>:package.json`）与工作区版（验证前快照）并各自 JSON 解析；
- 两者都解析成功 → 暂换版 = dev 版整体，其 `dependencies`、`devDependencies`、`optionalDependencies`、`peerDependencies` 四个依赖段整段用工作区版的值覆盖（含段不存在时删除该段——段级覆盖，不是键级并集：工作区删除依赖的改动同样如实进入暂换版，源码残留 import 时 lint 照拦，这正是依赖规则应抓的真违规）；
- 任一版本解析失败（JSON 损坏）→ 退回现状整文件 checkout 口径（守卫优先，lint 如实反映 dev 版损坏）；
- 目标分支上没有 package.json（本单新增整个清单）→ 维持既有「dev 版语义 = 文件不存在」的暂移口径不变；
- 其余守卫配置（ESLint 配置文件）暂换行为不变；快照还原机制（restore 写回 + reset）不变。

要点与理由：

- **守卫语义完整保留**：scripts.lint 等非依赖字段按 dev 版生效，工作区改松 scripts 不能让收口 lint 放水（SPEC-06 原意）；依赖声明不是守卫松紧而是环境事实——本单新增依赖有锁文件一致性检查（BUG-20261215-004 口径）、licenses.md 登记与人工核对约束，不属于 SPEC-06 要防的「改松守卫」。
- **单点修改、两体自动生效**：同步/异步合回两体共用 `f_stageGuardConfigsForVerify`，改一处即覆盖两条路径。
- **排除候选①「并集判定」**：需改 atb-eslint-plugin 规则并把 dev 清单经配置传入，跨仓改动、侵入面大；「并集」语义还会放过工作区删除依赖后源码残留 import 的场景（并集里仍有该依赖），不如段级覆盖语义准确。
- **排除候选③「不暂换 package.json」**：lintStep 推导虽在暂换前完成，但 `npm run lint` 实际执行读的是磁盘清单的 scripts——不暂换则工作区把 scripts.lint 改成空命令即可让收口静态检查整段放水，重新打开 SPEC-06 要堵的洞。
- 既有用例回归面：`scripts/tests/` 中种子含 package.json 的合回用例改动集不含清单、不触发暂换；工作区改 package.json 的既有用例（BUG-20261217-023 SC-03 走 state-guard 钩子、BUG-20261212-012 仅软链接）不经合回前验证——均为零影响，详见 test-cases.md 影响说明。REQ-20261220-004 SC-05（eslint.config.mjs 场景）不走本分支，行为不变。

**开源选型（REQ-20260909-015）**：本单为自研收口逻辑的行为修正，不引入新依赖，不涉及开源库引入；无 licenses.md。

## 风险与边界

- 暂换版是合成 JSON（重新序列化），与 dev 版原文格式可能有差异——暂换版只存在于验证期间、验证后按快照还原，不进任何提交，无格式残留风险。
- dev 版依赖段之外字段若引用工作区未合入的内容（理论上不存在——dev 版来自 dev 提交树），不受本改动影响。
- 合成路径只在「dev 有 package.json 且本单改动集含它」时激活，普通条目（改动集无清单）不进合成分支，行为与现状完全一致。

## 实施记录（开发阶段，2026-12-23）

按方案在 `scripts/lib/worktree.mjs` 落地，单点修改、同步 / 异步两体共用：

- 新增文件私有函数 `f_stagedManifestContentOf(devRaw, workspaceRaw)`：dev 版整体 + 工作区版四个依赖段（dependencies / devDependencies / optionalDependencies / peerDependencies）整段覆盖（段不存在即删除）；任一版 JSON 解析失败（损坏或不是对象）返回 null。
- `f_stageGuardConfigsForVerify` 暂换循环调整：目标分支上有该文件时先读一次 `git show`，根目录 package.json 且合成成功 → 照旧 `git checkout` 对齐索引与磁盘后，把磁盘覆写为合成版（暂存区仍为 dev 版，还原口径不变；快照先入还原清单再覆写，覆写失败也必走还原）；合成返回 null（清单损坏）→ 退回整文件 checkout；目标分支上没有 package.json → 维持「dev 版语义 = 文件不存在」的暂移口径。ESLint 配置文件的暂换行为未动。
- 验证（v2 口径）：`node --test scripts/tests/bin/agent/closeout-guard-packagejson-bug-20261223-003.test.mjs` 通过（SC-01 一例，修复前红灯、修复后转绿）；`npm run lint` 通过（0 错误 0 警告）。既有用例回归面经反查无需修订（见 test-cases.md 用例影响）。
