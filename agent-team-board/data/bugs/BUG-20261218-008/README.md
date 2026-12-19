# BUG-20261218-008 移除 load-stack-support.mjs 的 no-business-imports-in-lib 行内豁免注释

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:28:25.752Z

## 问题现象

登记时的事实：`scripts/lib/stack-support/load-stack-support.mjs` 里加载登记表与栈文件的两处动态加载（`requireModule(registryFile)`、`requireModule(stackFile)`），各带一行人工批准的 `eslint-disable-next-line atb/no-business-imports-in-lib` 豁免注释（REQ-20261218-002 待人工决策期间批准，2026-12-18）。这两行豁免让规则对这两处动态加载不设防。

产生原因：atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的加载一律报 unresolvedTarget，而这两处加载目标其实都在 lib 目录内，属误报。当时规则侧的修正已在插件仓库（atb-eslint-plugin 自己的看板，编号 REQ-20261218-001；注意它与本仓库同号条目「优化测试运行器设置」无关）登记，本单原计划等修正发布、升级插件后删掉豁免注释。

## 复现步骤

登记时静态检查即可复现：打开 `scripts/lib/stack-support/load-stack-support.mjs`，可见两处 `requireModule` 调用上方的豁免注释。

现在已无法复现：该文件随 REQ-20261218-011「技术栈单文件接入：栈目录改为静态路由，取消动态加载」（提交 09faf2150）整体移除；本单工作区 `scripts/` 全目录检索，已无任何针对 `atb/no-business-imports-in-lib` 的豁免注释。

## 处置（人工已答，第 1 轮）

人工裁定：按「问题已随加载器移除而消失」收尾本单，要点如下——

- 目标文件 `scripts/lib/stack-support/load-stack-support.mjs` 已不存在，行内豁免注释不复存在；
- atb-eslint-plugin 最新正式版 1.3.0 的变更记录未引用上游 REQ-20261218-001（插件侧修正尚未发布），但动态加载已随 REQ-20261218-011 取消，本单不再需要等该修正、也不需要升级插件；
- 替代加载路径 `scripts/lib/stack-support/lang-router.mjs` 采用静态路由，文件内注释明确不做动态 require / import()，无需在新路径继续清理；
- 不在其他文件里另找清理目标。

## 收尾核验（2026-12-19，refine-17，在条目工作区内逐项核验）

1. `scripts/lib/stack-support/load-stack-support.mjs` 已不存在：该目录下仅剩 `js/`、`swift/`、`ts/` 子目录与 `lang-router.mjs`，全仓检索无 `load-stack-support` 代码引用（仅 lang-router.mjs 注释提及历史）。已核验。
2. `scripts/` 全目录（排除 node_modules）检索：无针对 `atb/no-business-imports-in-lib` 的 eslint-disable 注释；现存的唯一豁免是 `scripts/server.mjs` 针对 `atb/no-silent-catch` 的一行，属其他单范围，本单不动。已核验。
3. `package.json` 声明 `atb-eslint-plugin=1.2.0`；问题已消失，本单不做插件升级，依赖清单与 licenses.md 无需变更。已核验。

结论：无行为变化、无红灯用例，按 no-red-tests 回执收尾；收尾理由与人工答复原文一致。
