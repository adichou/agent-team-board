# 设计 — BUG-20261224-001 合回前验证把 ESLint 配置暂换成 dev 版，往 eslint.config 登记规则选项的条目必败而无法合回

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261220-004 SPEC-06（收口守卫以主分支版本为准）。该规格实现时把「任意层级的 ESLint 配置」整体列为守卫配置，验证期间一律换成 dev 版。它只考虑了「工作区把规则改松」这一种改动，没有考虑「工作区往配置里加登记」这种合法改动——登记只存在于工作区版配置里，换成 dev 版后源码里依赖登记的写法（如已登记的行内豁免注释）必然报错。与 BUG-20261223-003（package.json 被同样暂换）是同一成因的两个面，首例受影响条目为 litenvi-node 仓 REQ-20261213-001（两次合回前验证失败，现象见本条目 README）。

## 根因分析

登记时（2026-12-24）在已装插件 2.0.2 源码上核实，工作区逐环复现；开发前请在当时源码上复核行号。

1. 条目改了 `eslint.config.mjs` → 改动集含该文件。
2. 合回前验证（同步体与异步体同构，`scripts/lib/worktree.mjs`）调用 `f_stageGuardConfigsForVerify(rec.path, targetTip, changedPaths)`；`f_guardConfigPathOf` 把 `eslint.config.(mjs|js|cjs|ts)` 与 `.eslintrc*` 判为守卫配置 → `git checkout <dev> -- eslint.config.mjs` 整文件换成 dev 版。
3. 随后在条目工作区执行 `npm run lint`，lint 进程读到的是 dev 版配置。
4. dev 版配置没有本单登记的工厂选项 → atb-eslint-plugin 的 `atb/no-unregistered-eslint-disable` 按空清单核对，源码里每条行内豁免都报「未登记」（error）；同时被豁免的那条规则没有接线，ESLint 报「未使用的禁用指令」（warning）。项目开了 `--max-warnings 0`，两类都让 lint 退出码非 0 → 合回前验证失败 → 合回失败挂起。
5. `guardStage.restore()` 在 finally 中按快照还原 → 工作区手工复查全绿，现象只在自动验证那一刻出现。

实测（litenvi-node 工作区 `284d5a4`，仓库外临时副本，不触碰停放现场）：工作区自身配置 lint 退出码 0；仅把 `eslint.config.mjs` 换成 dev 版（`5cde793`）后报 `42 problems (21 errors, 21 warnings)`，与该单 run-20261223-031 的合回失败记录逐字一致。

为什么不暂换 ESLint 配置替代不了人工：配置是代码，「哪些参数算登记、哪些算改松」无法通用判定；按工厂参数名做合成（照 BUG-20261223-003 对依赖段的做法）每加一个工厂选项都要跟着改，脆弱。

## 方案

**修法（人工于 2026-12-24 定案）：ESLint 配置不再暂换，改为每单人工确认。**

- `f_guardConfigPathOf` 不再把 ESLint 配置（`eslint.config.*`、`.eslintrc*`）算作暂换对象；根目录 package.json 口径不变（BUG-20261223-003 的依赖段合成保留）。
- 改动集含 ESLint 配置（任意层级）的条目，自动合回路径一律转人工确认差异，沿用 REQ-20261220-004 的受保护路径通道（转确认、退回修改、确认记录进条目历史）。该判定内置，不依赖项目是否配置了受保护路径清单——否则没配清单的项目里这类条目会在无人过目的情况下按工作区版配置自动合回。
- 人工确认合回后，合回前验证直接用工作区版 ESLint 配置跑 lint；其余核验（登记用例、依赖一致性、兜底闸、快进核对）照旧。
- 同步 CLI 与看板异步两条合回路径行为一致。

选型理由：改 `eslint.config.mjs` 就是改规则松紧，本来就该每单过目；由人看差异把关，替代机器暂换。

**开源选型（REQ-20260909-015）**：自研，无合适库——改动是看板自身合回流程里的两处判定，不涉及可复用的通用能力。

## 风险与边界

- 守卫语义变化：ESLint 配置改松不再由机器在合回前验证时拦下，改由人工确认把关。这是定案接受的取舍；`package.json` 的 lint 脚本声明仍按 dev 版生效。
- 「改 ESLint 配置」的条目会多一步人工确认，包括只加登记项的条目——预期行为，见 README。
- 目标分支上没有该配置文件（本单新增配置）时同样转人工确认。
- 合回前验证之外读取 ESLint 配置的环节（如 BUG-20261218-013 的执行构建一致性校验）是否受影响，登记时未核查，分析阶段需确认。
- REQ-20261220-004 SPEC-06 的文字（守卫配置含 ESLint 配置）需随本单修订，否则规格与实现不一致。


## 分析复核

- 同步 `report` 与异步合回都先调用配置暂换、再执行核验，受保护路径判定晚于这一段。修复需要在两条路径上保证 ESLint 配置改动先进入人工确认。仅调整暂换名单会让未配置受保护路径清单的项目绕过此次人工审阅。
- 看板确认详情读取同一挂起记录，CLI `confirm show` 同样读取它。原因、配置文件与普通文件应在两个入口一致可查。
- 确认合回走看板的异步合回任务。核验读到的内容与最终落入 dev 的内容分开验证。退回修改沿用原有确认记录、条目历史与工作区恢复机制。
- 本单替换 REQ-20261220-004 SPEC-06 中 ESLint 配置的验证规则。执行期间所用清单合成仍以 BUG-20261223-003 为准。
- 公开接口清单无新增、修改或删除。本单针对自动合回及人工确认通道；执行构建一致性校验的基线与职责独立，仍适用原有规则。

## 实施记录（2026-12-24 开发轮）

落点与方案一致，同步 / 异步两条合回路径同口径：

- `scripts/lib/worktree.mjs`：`f_guardConfigPathOf` 暂换名单只剩根目录 package.json；新增 `f_eslintConfigPathOf`（任意层级 ESLint 配置判定）；`f_protectedInterceptOf` 对改动集含 ESLint 配置的条目内置转人工确认（`listPath: null` 如实区分「无清单的内置确认」与「清单命中」，原因点名配置文件并说明确认后按工作区版配置验证）；同步体与异步体的 `rec.protectedBlock.listPath` 改取拦截结果自带值。
- `scripts/lib/git-flow.mjs` + `scripts/server.mjs`：新增 `i_fileDiffTextBetween`，受保护挂起前现场保存已收编改动、工作区相对 HEAD 干净时，「查看差异」按认领基点 → HEAD 兜底读，不误报「无差异」。
- `scripts/atb.mjs`、`scripts/web/app.js`、`scripts/web/i18n.js`：CLI `confirm` 与看板确认面板对 `listPath` 为空的内置确认如实提示来源与确认后的验证口径，中英文案同步。
- `agent-team-board/data/requirements/REQ-20261220-004/README.md`：SPEC-06 正文、细则与验收清单随本单修订（ESLint 配置退出暂换、改走人工确认）。

验证（复跑口径见 test-cases.md「本轮结果」）：CLI 关联用例 8/8、看板用例 2/2、BUG-20261223-003 回归 1/1、同族并行 5/5 全部通过；本单两份测试文件单独 lint 0 错 0 警告。全仓 `npm run lint` 退出码 1，22 条错误逐文件与 dev 主仓比对为同一批既有问题（eslint.config.mjs 11、其余 7 个测试与配置文件 10、server.mjs 1——该条在 dev 第 4641 行，本单在上方加 9 行后移到 4650，非本单引入）。已知影响：合回前验证跑全仓 lint，会因这批 dev 既有错误挂起转人工确认，属系统既有「待人工确认」通道，非本单改动引入。
