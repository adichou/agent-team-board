# BUG-20261218-007 合回后全量测试 3 处红灯：lint 配置归类例外、断言校准与技能文档残留单号

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T01:23:29.805Z

## 现象

## 现象
本轮多项条目合回 fix-timer 后，全量测试出现 3 处红灯，修复已经写在主工作区里但没有条目收纳、无法提交：

1. scripts/lib/release-inspect.mjs（约 10 行）：BUG-20261217-024 合回后，共享扩展名清单把 .atb-lintest.yml 与 .swiftlint.yml 无条件归入配置文件，违背 REQ-20261216-018 SPEC-04，导致 release-diff-rules-req-20261216-018 的 SC-07「未声明 atb-lintest 时 lint 配置不进配置变更」红灯。修复：在共享规则中为这两个 lint 配置留 SPEC-04 例外，声明 atb-lintest 时仍由 Swift 精确规则计入。
2. scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs（约 22 行）：SC-13「旧白名单路径不再默认归类」的期望需按 BUG-20261217-024 已确认口径校准——.json 的插件清单进入配置分组是扩展名判定的结果，不是路径白名单；其余四个非配置扩展名路径的主断言保留。
3. skills/atb-dev/core.md、skills/atb-req/SKILL.md、skills/atb-req/closeout.md（各 2～4 行）：正文残留完整条目编号，导致打包扫描守护（stack-support-doc-packaging-bug-20261217-006 的 SC-PACK-01）红灯。修复：改述为不带单号的说明。

## 复现步骤
在 fix-timer 主工作区暂存或还原上述 5 个文件后执行 npm test，对应 3 条用例报红；恢复改动后转绿。

## 期望行为
上述修复经认领后随本单收口提交进 fix-timer。验收：npm run lint 0 错 0 警；release-diff-rules-req-20261216-018 与 stack-support-doc-packaging-bug-20261217-006 两个文件全部通过（当前实测 15 过 0 败）；修订依据已在用例注释与本单 test-cases.md 留痕。不改 lint 规则、配置或忽略项，不放松断言意图。

## 复现步骤

1.

## 期望行为
