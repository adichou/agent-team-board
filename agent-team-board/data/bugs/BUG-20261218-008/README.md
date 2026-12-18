# BUG-20261218-008 移除 load-stack-support.mjs 的 no-business-imports-in-lib 行内豁免注释

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:28:25.752Z

## 现象

## 现象
scripts/lib/stack-support/load-stack-support.mjs 里加载登记表与栈文件的两处动态加载（requireModule(registryFile)、requireModule(stackFile)），各带一行人工批准的 eslint-disable-next-line atb/no-business-imports-in-lib 注释（REQ-20261218-002 待人工决策，2026-12-18）。这两行豁免使规则对该处不设防。

## 原因
这是临时过渡：atb-eslint-plugin 的 no-business-imports-in-lib 规则对无法静态算出目标的加载一律报 unresolvedTarget，而这两处加载目标其实都在 lib 目录内，属误报。规则侧的修正已在插件仓库登记为 REQ-20261218-001「动态加载目标落在 lib 目录内时不报 unresolvedTarget」。

## 期望行为
插件 REQ-20261218-001 发布到 npm、本项目按依赖升级流程升级到含该修正的版本后，删掉这两行豁免注释，npm run lint 仍为 0 错 0 警。若 REQ-20261218-004（code-parser）合回后带来同文件的其他豁免注释，一并移除。

## 验收
1. scripts/ 下不再有针对 atb/no-business-imports-in-lib 的 eslint-disable 注释。
2. 依赖清单里 atb-eslint-plugin 的版本包含插件 REQ-20261218-001 的修正，licenses.md 同步更新。
3. npm run lint 0 错 0 警；栈目录相关用例全部通过。
4. 本单不得通过改规则、改 eslint 配置或改用例来达成。

## 复现步骤

1.

## 期望行为
