## 概览

- 关联提交：1 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：2 个
- 变更行数：无变更

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- daec006 doc: 移除 load-stack-support.mjs 的 no-business-imports-in-lib 行内豁免注释 BUG-20261218-008
  - `agent-team-board/data/bugs/BUG-20261218-008/README.md`（修改文件）：行 +21 −15
    - + ## 问题现象
    - + 登记时的事实：`scripts/lib/stack-support/load-stack-support.mjs` 里加载登记表与栈文件的两处动态加载（`requireModule(registryFile)`、`requireModule(stackFile)`），各带一行人工批准的 `eslint-disable-next-line atb/no-business-imports-in-lib` 豁免注释（REQ-20261218-002 待人工决策期间批准，2026-12-18）。这两行豁免让规则对这两处动态加载不设防。
    - + 产生原因：atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的加载一律报 unresolvedTarget，而这两处加载目标其实都在 lib 目录内，属误报。当时规则侧的修正已在插件仓库（atb-eslint-plugin 自己的看板，编号 REQ-20261218-001；注意它与本仓库同号条目「优化测试运行器设置」无关）登记，本单原计划等修正发布、升级插件后删掉豁免注释。
    - + ## 复现步骤
    - + 登记时静态检查即可复现：打开 `scripts/lib/stack-support/load-stack-support.mjs`，可见两处 `requireModule` 调用上方的豁免注释。
    - + 现在已无法复现：该文件随 REQ-20261218-011「技术栈单文件接入：栈目录改为静态路由，取消动态加载」（提交 09faf2150）整体移除；本单工作区 `scripts/` 全目录检索，已无任何针对 `atb/no-business-imports-in-lib` 的豁免注释。
    - + ## 处置（人工已答，第 1 轮）
    - + 人工裁定：按「问题已随加载器移除而消失」收尾本单，要点如下——
    - + 
    - + - 目标文件 `scripts/lib/stack-support/load-stack-support.mjs` 已不存在，行内豁免注释不复存在；
    - + - atb-eslint-plugin 最新正式版 1.3.0 的变更记录未引用上游 REQ-20261218-001（插件侧修正尚未发布），但动态加载已随 REQ-20261218-011 取消，本单不再需要等该修正、也不需要升级插件；
    - + - 替代加载路径 `scripts/lib/stack-support/lang-router.mjs` 采用静态路由，文件内注释明确不做动态 require / import()，无需在新路径继续清理；
    - + - 不在其他文件里另找清理目标。
    - + 
    - + ## 收尾核验（2026-12-19，refine-17，在条目工作区内逐项核验）
    - + 
    - + 1. `scripts/lib/stack-support/load-stack-support.mjs` 已不存在：该目录下仅剩 `js/`、`swift/`、`ts/` 子目录与 `lang-router.mjs`，全仓检索无 `load-stack-support` 代码引用（仅 lang-router.mjs 注释提及历史）。已核验。
    - + 2. `scripts/` 全目录（排除 node_modules）检索：无针对 `atb/no-business-imports-in-lib` 的 eslint-disable 注释；现存的唯一豁免是 `scripts/server.mjs` 针对 `atb/no-silent-catch` 的一行，属其他单范围，本单不动。已核验。
    - + 3. `package.json` 声明 `atb-eslint-plugin=1.2.0`；问题已消失，本单不做插件升级，依赖清单与 licenses.md 无需变更。已核验。
    - + 
    - + 结论：无行为变化、无红灯用例，按 no-red-tests 回执收尾；收尾理由与人工答复原文一致。
    - − ## 现象
    - − ## 现象
    - − scripts/lib/stack-support/load-stack-support.mjs 里加载登记表与栈文件的两处动态加载（requireModule(registryFile)、requireModule(stackFile)），各带一行人工批准的 eslint-disable-next-line atb/no-business-imports-in-lib 注释（REQ-20261218-002 待人工决策，2026-12-18）。这两行豁免使规则对该处不设防。
    - − ## 原因
    - − 这是临时过渡：atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的加载一律报 unresolvedTarget，而这两处加载目标其实都在 lib 目录内，属误报。规则侧的修正已在插件仓库登记为 REQ-20261218-001「动态加载目标落在 lib 目录内时不报 unresolvedTarget」。
    - − ## 期望行为
    - − 插件 REQ-20261218-001 发布到 npm、本项目按依赖升级流程升级到含该修正的版本后，删掉这两行豁免注释，npm run lint 仍为 0 错 0 警。若 REQ-20261218-004（code-parser）合回后带来同文件的其他豁免注释，一并移除。
    - − ## 验收
    - − 1. scripts/ 下不再有针对 atb/no-business-imports-in-lib 的 eslint-disable 注释。
    - − 2. 依赖清单里 atb-eslint-plugin 的版本包含插件 REQ-20261218-001 的修正，licenses.md 同步更新。
    - − 3. npm run lint 0 错 0 警；栈目录相关用例全部通过。
    - − 4. 本单不得通过改规则、改 eslint 配置或改用例来达成。
    - − ## 复现步骤
    - − 1.
    - − ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261218-008/design.md`（修改文件）：行 +11 −5
    - + - 引入来源：REQ-20261218-002「技术栈单文件接入：建立 stack-support 栈目录骨架与语言路由」（编号经 `atb list` 核验真实存在，状态已合入）——两行豁免注释随该单引入的动态加载器文件进入仓库（提交 0351de321）。
    - + atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的动态加载报 unresolvedTarget；`load-stack-support.mjs` 两处 `requireModule` 的目标其实都在 lib 目录内，属规则误报，当时以人工批准的行内豁免过渡，计划等插件修正（插件仓库 REQ-20261218-001）发布后移除。
    - + 
    - + 问题最终没有走「升级插件」这条路消失：REQ-20261218-011「技术栈单文件接入：栈目录改为静态路由，取消动态加载」（提交 09faf2150）把栈目录改为静态路由，动态加载器文件整体删除，豁免注释随之消失；替代的 `lang-router.mjs` 不做动态 require / import()，不再需要豁免。插件侧修正截至 1.3.0 未发布（变更记录未引用上游单），但已不是本单前置。
    - + 
    - + 无代码改动。按人工第 1 轮答复（2026-12-19）以「问题已随加载器移除而消失」收尾：不升级插件、不在其他文件另找清理目标；无行为变化，无红灯用例，按 `refine done --no-red-tests` 收尾。核验明细见 README「收尾核验」节。
    - + 
    - + 
    - + - 本单不改动任何源码、规则、ESLint 配置或用例，也就不存在用例与 lint 回归风险；收尾只更新条目文档。
    - + - `scripts/server.mjs` 现存的 `atb/no-silent-catch` 行内豁免与本单规则无关，不属本单范围；按人工答复，不在其他文件里另找清理目标。
    - + - 插件侧修正（插件仓库 REQ-20261218-001）未发布不影响本单收尾；若未来插件重新引入动态加载形态，属新单范围。
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
    - − 
## 产品文档变更

- 本轮无

## 本次合回的文件

- `agent-team-board/data/bugs/BUG-20261218-008/README.md`
- `agent-team-board/data/bugs/BUG-20261218-008/design.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261218-008","commits":1,"excluded":0,"unreadable":[],"lineStats":{"added":0,"modified":0,"deleted":0},"timeline":[{"short":"daec006","subject":"doc: 移除 load-stack-support.mjs 的 no-business-imports-in-lib 行内豁免注释 BUG-20261218-008","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261218-008/README.md","status":"M","lines":{"added":["## 问题现象","登记时的事实：\u0060scripts/lib/stack-support/load-stack-support.mjs\u0060 里加载登记表与栈文件的两处动态加载（\u0060requireModule(registryFile)\u0060、\u0060requireModule(stackFile)\u0060），各带一行人工批准的 \u0060eslint-disable-next-line atb/no-business-imports-in-lib\u0060 豁免注释（REQ-20261218-002 待人工决策期间批准，2026-12-18）。这两行豁免让规则对这两处动态加载不设防。","产生原因：atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的加载一律报 unresolvedTarget，而这两处加载目标其实都在 lib 目录内，属误报。当时规则侧的修正已在插件仓库（atb-eslint-plugin 自己的看板，编号 REQ-20261218-001；注意它与本仓库同号条目「优化测试运行器设置」无关）登记，本单原计划等修正发布、升级插件后删掉豁免注释。","## 复现步骤","登记时静态检查即可复现：打开 \u0060scripts/lib/stack-support/load-stack-support.mjs\u0060，可见两处 \u0060requireModule\u0060 调用上方的豁免注释。","现在已无法复现：该文件随 REQ-20261218-011「技术栈单文件接入：栈目录改为静态路由，取消动态加载」（提交 09faf2150）整体移除；本单工作区 \u0060scripts/\u0060 全目录检索，已无任何针对 \u0060atb/no-business-imports-in-lib\u0060 的豁免注释。","## 处置（人工已答，第 1 轮）","人工裁定：按「问题已随加载器移除而消失」收尾本单，要点如下——","","- 目标文件 \u0060scripts/lib/stack-support/load-stack-support.mjs\u0060 已不存在，行内豁免注释不复存在；","- atb-eslint-plugin 最新正式版 1.3.0 的变更记录未引用上游 REQ-20261218-001（插件侧修正尚未发布），但动态加载已随 REQ-20261218-011 取消，本单不再需要等该修正、也不需要升级插件；","- 替代加载路径 \u0060scripts/lib/stack-support/lang-router.mjs\u0060 采用静态路由，文件内注释明确不做动态 require / import()，无需在新路径继续清理；","- 不在其他文件里另找清理目标。","","## 收尾核验（2026-12-19，refine-17，在条目工作区内逐项核验）","","1. \u0060scripts/lib/stack-support/load-stack-support.mjs\u0060 已不存在：该目录下仅剩 \u0060js/\u0060、\u0060swift/\u0060、\u0060ts/\u0060 子目录与 \u0060lang-router.mjs\u0060，全仓检索无 \u0060load-stack-support\u0060 代码引用（仅 lang-router.mjs 注释提及历史）。已核验。","2. \u0060scripts/\u0060 全目录（排除 node_modules）检索：无针对 \u0060atb/no-business-imports-in-lib\u0060 的 eslint-disable 注释；现存的唯一豁免是 \u0060scripts/server.mjs\u0060 针对 \u0060atb/no-silent-catch\u0060 的一行，属其他单范围，本单不动。已核验。","3. \u0060package.json\u0060 声明 \u0060atb-eslint-plugin=1.2.0\u0060；问题已消失，本单不做插件升级，依赖清单与 licenses.md 无需变更。已核验。","","结论：无行为变化、无红灯用例，按 no-red-tests 回执收尾；收尾理由与人工答复原文一致。"],"removed":["## 现象","## 现象","scripts/lib/stack-support/load-stack-support.mjs 里加载登记表与栈文件的两处动态加载（requireModule(registryFile)、requireModule(stackFile)），各带一行人工批准的 eslint-disable-next-line atb/no-business-imports-in-lib 注释（REQ-20261218-002 待人工决策，2026-12-18）。这两行豁免使规则对该处不设防。","## 原因","这是临时过渡：atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的加载一律报 unresolvedTarget，而这两处加载目标其实都在 lib 目录内，属误报。规则侧的修正已在插件仓库登记为 REQ-20261218-001「动态加载目标落在 lib 目录内时不报 unresolvedTarget」。","## 期望行为","插件 REQ-20261218-001 发布到 npm、本项目按依赖升级流程升级到含该修正的版本后，删掉这两行豁免注释，npm run lint 仍为 0 错 0 警。若 REQ-20261218-004（code-parser）合回后带来同文件的其他豁免注释，一并移除。","## 验收","1. scripts/ 下不再有针对 atb/no-business-imports-in-lib 的 eslint-disable 注释。","2. 依赖清单里 atb-eslint-plugin 的版本包含插件 REQ-20261218-001 的修正，licenses.md 同步更新。","3. npm run lint 0 错 0 警；栈目录相关用例全部通过。","4. 本单不得通过改规则、改 eslint 配置或改用例来达成。","## 复现步骤","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-12-18T01:28:25.752Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"del","t":"scripts/lib/stack-support/load-stack-support.mjs 里加载登记表与栈文件的两处动态加载（requireModule(registryFile)、requireModule(stackFile)），各带一行人工批准的 eslint-disable-next-line atb/no-business-imports-in-lib 注释（REQ-20261218-002 待人工决策，2026-12-18）。这两行豁免使规则对该处不设防。"},{"k":"add","t":"登记时的事实：\u0060scripts/lib/stack-support/load-stack-support.mjs\u0060 里加载登记表与栈文件的两处动态加载（\u0060requireModule(registryFile)\u0060、\u0060requireModule(stackFile)\u0060），各带一行人工批准的 \u0060eslint-disable-next-line atb/no-business-imports-in-lib\u0060 豁免注释（REQ-20261218-002 待人工决策期间批准，2026-12-18）。这两行豁免让规则对这两处动态加载不设防。"},{"k":"ctx","t":""},{"k":"del","t":"## 原因"},{"k":"del","t":"这是临时过渡：atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的加载一律报 unresolvedTarget，而这两处加载目标其实都在 lib 目录内，属误报。规则侧的修正已在插件仓库登记为 REQ-20261218-001「动态加载目标落在 lib 目录内时不报 unresolvedTarget」。"},{"k":"add","t":"产生原因：atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的加载一律报 unresolvedTarget，而这两处加载目标其实都在 lib 目录内，属误报。当时规则侧的修正已在插件仓库（atb-eslint-plugin 自己的看板，编号 REQ-20261218-001；注意它与本仓库同号条目「优化测试运行器设置」无关）登记，本单原计划等修正发布、升级插件后删掉豁免注释。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"del","t":"插件 REQ-20261218-001 发布到 npm、本项目按依赖升级流程升级到含该修正的版本后，删掉这两行豁免注释，npm run lint 仍为 0 错 0 警。若 REQ-20261218-004（code-parser）合回后带来同文件的其他豁免注释，一并移除。"},{"k":"add","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"## 验收"},{"k":"del","t":"1. scripts/ 下不再有针对 atb/no-business-imports-in-lib 的 eslint-disable 注释。"},{"k":"del","t":"2. 依赖清单里 atb-eslint-plugin 的版本包含插件 REQ-20261218-001 的修正，licenses.md 同步更新。"},{"k":"del","t":"3. npm run lint 0 错 0 警；栈目录相关用例全部通过。"},{"k":"del","t":"4. 本单不得通过改规则、改 eslint 配置或改用例来达成。"},{"k":"add","t":"登记时静态检查即可复现：打开 \u0060scripts/lib/stack-support/load-stack-support.mjs\u0060，可见两处 \u0060requireModule\u0060 调用上方的豁免注释。"},{"k":"ctx","t":""},{"k":"del","t":"## 复现步骤"},{"k":"add","t":"现在已无法复现：该文件随 REQ-20261218-011「技术栈单文件接入：栈目录改为静态路由，取消动态加载」（提交 09faf2150）整体移除；本单工作区 \u0060scripts/\u0060 全目录检索，已无任何针对 \u0060atb/no-business-imports-in-lib\u0060 的豁免注释。"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"## 处置（人工已答，第 1 轮）"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"人工裁定：按「问题已随加载器移除而消失」收尾本单，要点如下——"},{"k":"add","t":""},{"k":"add","t":"- 目标文件 \u0060scripts/lib/stack-support/load-stack-support.mjs\u0060 已不存在，行内豁免注释不复存在；"},{"k":"add","t":"- atb-eslint-plugin 最新正式版 1.3.0 的变更记录未引用上游 REQ-20261218-001（插件侧修正尚未发布），但动态加载已随 REQ-20261218-011 取消，本单不再需要等该修正、也不需要升级插件；"},{"k":"add","t":"- 替代加载路径 \u0060scripts/lib/stack-support/lang-router.mjs\u0060 采用静态路由，文件内注释明确不做动态 require / import()，无需在新路径继续清理；"},{"k":"add","t":"- 不在其他文件里另找清理目标。"},{"k":"add","t":""},{"k":"add","t":"## 收尾核验（2026-12-19，refine-17，在条目工作区内逐项核验）"},{"k":"add","t":""},{"k":"add","t":"1. \u0060scripts/lib/stack-support/load-stack-support.mjs\u0060 已不存在：该目录下仅剩 \u0060js/\u0060、\u0060swift/\u0060、\u0060ts/\u0060 子目录与 \u0060lang-router.mjs\u0060，全仓检索无 \u0060load-stack-support\u0060 代码引用（仅 lang-router.mjs 注释提及历史）。已核验。"},{"k":"add","t":"2. \u0060scripts/\u0060 全目录（排除 node_modules）检索：无针对 \u0060atb/no-business-imports-in-lib\u0060 的 eslint-disable 注释；现存的唯一豁免是 \u0060scripts/server.mjs\u0060 针对 \u0060atb/no-silent-catch\u0060 的一行，属其他单范围，本单不动。已核验。"},{"k":"add","t":"3. \u0060package.json\u0060 声明 \u0060atb-eslint-plugin=1.2.0\u0060；问题已消失，本单不做插件升级，依赖清单与 licenses.md 无需变更。已核验。"},{"k":"add","t":""},{"k":"add","t":"结论：无行为变化、无红灯用例，按 no-red-tests 回执收尾；收尾理由与人工答复原文一致。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261218-008/design.md","status":"M","lines":{"added":["- 引入来源：REQ-20261218-002「技术栈单文件接入：建立 stack-support 栈目录骨架与语言路由」（编号经 \u0060atb list\u0060 核验真实存在，状态已合入）——两行豁免注释随该单引入的动态加载器文件进入仓库（提交 0351de321）。","atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的动态加载报 unresolvedTarget；\u0060load-stack-support.mjs\u0060 两处 \u0060requireModule\u0060 的目标其实都在 lib 目录内，属规则误报，当时以人工批准的行内豁免过渡，计划等插件修正（插件仓库 REQ-20261218-001）发布后移除。","","问题最终没有走「升级插件」这条路消失：REQ-20261218-011「技术栈单文件接入：栈目录改为静态路由，取消动态加载」（提交 09faf2150）把栈目录改为静态路由，动态加载器文件整体删除，豁免注释随之消失；替代的 \u0060lang-router.mjs\u0060 不做动态 require / import()，不再需要豁免。插件侧修正截至 1.3.0 未发布（变更记录未引用上游单），但已不是本单前置。","","无代码改动。按人工第 1 轮答复（2026-12-19）以「问题已随加载器移除而消失」收尾：不升级插件、不在其他文件另找清理目标；无行为变化，无红灯用例，按 \u0060refine done --no-red-tests\u0060 收尾。核验明细见 README「收尾核验」节。","","","- 本单不改动任何源码、规则、ESLint 配置或用例，也就不存在用例与 lint 回归风险；收尾只更新条目文档。","- \u0060scripts/server.mjs\u0060 现存的 \u0060atb/no-silent-catch\u0060 行内豁免与本单规则无关，不属本单范围；按人工答复，不在其他文件里另找清理目标。","- 插件侧修正（插件仓库 REQ-20261218-001）未发布不影响本单收尾；若未来插件重新引入动态加载形态，属新单范围。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）",""],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"- 引入来源：REQ-20261218-002「技术栈单文件接入：建立 stack-support 栈目录骨架与语言路由」（编号经 \u0060atb list\u0060 核验真实存在，状态已合入）——两行豁免注释随该单引入的动态加载器文件进入仓库（提交 0351de321）。"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"del","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的动态加载报 unresolvedTarget；\u0060load-stack-support.mjs\u0060 两处 \u0060requireModule\u0060 的目标其实都在 lib 目录内，属规则误报，当时以人工批准的行内豁免过渡，计划等插件修正（插件仓库 REQ-20261218-001）发布后移除。"},{"k":"add","t":""},{"k":"add","t":"问题最终没有走「升级插件」这条路消失：REQ-20261218-011「技术栈单文件接入：栈目录改为静态路由，取消动态加载」（提交 09faf2150）把栈目录改为静态路由，动态加载器文件整体删除，豁免注释随之消失；替代的 \u0060lang-router.mjs\u0060 不做动态 require / import()，不再需要豁免。插件侧修正截至 1.3.0 未发布（变更记录未引用上游单），但已不是本单前置。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"add","t":"无代码改动。按人工第 1 轮答复（2026-12-19）以「问题已随加载器移除而消失」收尾：不升级插件、不在其他文件另找清理目标；无行为变化，无红灯用例，按 \u0060refine done --no-red-tests\u0060 收尾。核验明细见 README「收尾核验」节。"},{"k":"add","t":""},{"k":"ctx","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"ctx","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"ctx","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："}]},{"start":23,"rows":[{"k":"ctx","t":"未使用开源库的条目不创建该文件。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- 本单不改动任何源码、规则、ESLint 配置或用例，也就不存在用例与 lint 回归风险；收尾只更新条目文档。"},{"k":"add","t":"- \u0060scripts/server.mjs\u0060 现存的 \u0060atb/no-silent-catch\u0060 行内豁免与本单规则无关，不属本单范围；按人工答复，不在其他文件里另找清理目标。"},{"k":"add","t":"- 插件侧修正（插件仓库 REQ-20261218-001）未发布不影响本单收尾；若未来插件重新引入动态加载形态，属新单范围。"}]}]}}],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261218-008/README.md","status":"M"},{"path":"agent-team-board/data/bugs/BUG-20261218-008/design.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":null,"invalidRefs":[]}}
```
