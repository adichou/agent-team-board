# BUG-20261225-009 检视归类先走项目目录 catalog 配置默认行，看板数据目录附件 JSON 重新漏进配置变更

- 状态：submitted（待人工接受）
- 引入来源：REQ-20261221-004（功能提交 4a31c4a9b 让代码检视归类先经 f_catalogHit 命中项目目录 catalog，config 默认谓词按共享扩展名命中任意目录 .json，且 catalogHit 分支先于看板数据目录/条目目录排除执行）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25（本轮全量诊断登记）

## 现象

dev 全量测试红灯之一（2026-12-25 13:06 轮）：`scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` 的「SC-04 看板数据目录与未提交文件不进配置变更」断言失败——一笔同时新增 `config/real.json` 与看板条目附件 `agent-team-board/data/requirements/REQ-20261001-001/attachments/extra.json` 的提交，逐笔配置清单应只含 `config/real.json`，实际把看板附件 JSON 也列为配置变更：`["agent-team-board/data/requirements/REQ-20261001-001/attachments/extra.json","config/real.json"]`。主仓单跑 2 遍稳定复现（3 pass / 1 fail）。

这是**产品回归**而非用例过时：REQ-20261213-005 SPEC-03 与 REQ-20261218-017 SPEC-01 确立的「看板数据目录（agent-team-board/data）不进检视配置变更/清单对比」边界被新归类顺序打破；project-dirs-store.mjs 自己的默认行扫描也把 `agent-team-board` 列入跳过目录（f_SKIP_DIRS），说明「看板数据不属项目源码面」是本功能的既定口径，谓词匹配路径与扫描枚举路径口径不一致。

## 复现步骤

```bash
cd /Users/adichou/Documents/src/agent-team-board
node --test scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs
# 期望 4 例全过；实际 not ok 4 - SC-04 看板数据目录与未提交文件不进配置变更
# 逐笔配置清单应只含项目配置，实际：["agent-team-board/data/requirements/REQ-20261001-001/attachments/extra.json","config/real.json"]
```

## 期望行为

看板数据目录（agent-team-board/data 及其子路径，含条目 attachments）不出现在检视报告的聚合配置清单、逐笔配置清单与落盘配置小节（REQ-20261213-005 SPEC-03）；未提交文件照旧不进报告。SC-04 恢复全绿。

## 根因与证据（详见 design.md）

4a31c4a9b 在 case-dev-changes.mjs 聚合与逐笔两条路径头部插入 `const categoryHit = f_catalogHit(p)` 分支（REQ-20261221-004 SPEC-07「命中项目目录条目的文件按条目归类，先于既有自动规则」）。两个叠加缺口：

1. **谓词口径缺口**：config 默认谓词（project-dirs-store.mjs f_configDefaultPredicate → f_isSharedConfigLoose → config-scope.mjs i_isSharedConfigPath）按共享扩展名命中**任意目录**的 .json/.yaml/.toml 等，没有像默认行扫描枚举（f_SKIP_DIRS 含 `agent-team-board`）那样排除看板数据目录——i_matchProjectDir 的 defaults.match 对未枚举路径同样生效；
2. **顺序缺口**：catalogHit 分支在两条路径里都排在 `if (itemRel && p.startsWith(\`${itemRel}/\`)) continue;`（条目目录其余文件排除）与共享扩展名配置分支之前，命中 config 即 `continue`，看板附件 JSON 永远到不了排除行。

旧代码逐笔 config 只认显式声明（declares[p]?.category === 'config'）与固定文件名/扩展名规则，看板附件不可能命中，排除行天然兜底；新顺序让「任意目录 .json」走捷径绕过了兜底。

## 建议修复方向

任一即可（建议两处都做口径对齐）：a) i_matchProjectDir / config 默认谓词在 match 判定内排除 `agent-team-board/`（与 f_SKIP_DIRS 同口径，连带修复清单对比之外的消费方）；b) case-dev-changes.mjs 在聚合与逐笔的 f_catalogHit 调用前先做看板数据目录与条目目录排除（release-inspect.mjs f_releaseDiff 已有现成先例：`if (f_isBoardDataPath(p)) continue;` 先于 i_matchProjectDir）。修复后以 SC-04 与 REQ-20261221-004 自己的 project-dirs-review 用例共同验收，确保不把「手动登记到项目目录的合法文件」误伤。

## 未验证项

- 其他条目目录（非当前检视条目的 REQ-xxx 目录）下的 .md / .json 是否同样被 catalogHit 捷径漏进 docs/config 分类未单独构造用例验证（机制上同一条代码路径，理论同样受影响）；
- 清单对比页（release-inspect f_releaseDiff）因已有 f_isBoardDataPath 前置排除不受影响，此判断来自读码、未单独跑用例验证。
