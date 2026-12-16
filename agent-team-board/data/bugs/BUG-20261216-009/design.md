# 设计 — BUG-20261216-009 全量测试红灯：REQ-20261215-003 改包内 atb-req 技能 description 未同步宿主插件壳文件，SC-07 断言壳与包内一致失败

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261215-003（单号经 `atb show` 核验真实存在，状态 merged）。
  feat 提交 46ac09064「feat: 「已合入」成为独立状态：状态机、看板分栏、发布自动完成、atb 命令与文档一起调整」把包内 `skills/atb-req/SKILL.md` frontmatter description 的触发词由「待测试」改为「已合入」（`git show 46ac09064` 已核对 diff），同一提交没有触及 `plugin/skills/` 下任何文件（提交 stat 已核对），宿主插件壳因此停留旧文案。REQ-20261215-008 的守护用例 SC-07 要求壳与包内 name/description 完全一致，下一次全量测试由此红灯。

## 根因分析

交付物同步遗漏，不是产品代码缺陷、也不是用例问题：

- 状态词改名的落点有两处交付物——包内技能正文（`skills/atb-req/SKILL.md`）和宿主插件壳（`plugin/skills/atb-req/SKILL.md`，只保留 frontmatter 与包内一致的薄壳，正文指向项目 runtime 目录）。提交 46ac09064 只改了前者。
- 壳与包内的一致性目前由 REQ-20261215-008 SC-07 在全量测试层守护，提交时没有即时校验，失配要等下一轮全量才暴露（本次即是）。
- 反查全部使用点（分析时完成）：全仓读取 `plugin/skills/` 的测试只有 SC-07 所在的 `scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` 一处；其余引用 `skills/atb-req/` 的测试（skills-runtime-sync、merged-state-docs、plugin-publish 等）读的都是包内文件或 runtime 副本，不受本修复影响。壳文件的消费方是两份插件清单（`.zcode-plugin/plugin.json`、`.codex-plugin/plugin.json` 的 skills 字段指向 `./plugin/skills`）和 `package.json` files 收录的 `plugin` 目录——都只透传文件、不复制内容，因此同步这一行即可，清单与打包逻辑无需改动。

## 方案

只改交付物 1 行：`plugin/skills/atb-req/SKILL.md` 第 3 行 description 的「待测试」改为「已合入」，与包内 `skills/atb-req/SKILL.md` 逐字对齐。不改测试、不改 `scripts/`、不引入新依赖。

## 实施记录

- 修复动作：在工作区把 `plugin/skills/atb-req/SKILL.md` 第 3 行 description 里「已计划」「待测试」的「待测试」改为「已合入」，其余字符未动；与包内 `skills/atb-req/SKILL.md` 第 3 行逐字一致。
- 红灯基线（修复前，本单工作区）：`node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` 7 例 6 通过 1 失败，失败即 SC-07 第 199 行「atb-req 壳与包内技能的 description 应一致」——与 README 复现步骤一致。
- 验证（修复后，本单工作区，v2 口径只跑 lint 与本单关联用例）：
  - `node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs` 退出码 0，7/7 通过（SC-07 由红转绿）。
  - `npm run lint` 退出码 0，0 错误 0 警告。
- `git diff` 范围核验：只含 `plugin/skills/atb-req/SKILL.md` 一个文件、一行替换；测试、`scripts/`、包内技能正文、atb-refine / atb-dev 壳、runtime 副本、两份插件清单与 `package.json` 均零改动。
- 引入来源核验：REQ-20261215-003 经 `atb show` 核验存在（merged），feat 提交 46ac09064 只改包内技能 description、未触及 `plugin/skills/`，归因不变。

**开源选型（REQ-20260909-015）**：本单为交付物文本同步，不引入任何开源库，不创建 licenses.md。

## 风险与边界

- 修复后 SC-07 转绿即验收完成；本单没有新增行为，因此没有新增红灯用例（声明与依据见 test-cases.md 用例统计）。
- 边界：只动壳文件这一行。仓库里其余「待测试」字样——历史条目数据（`agent-team-board/data/` 的过程记录）和既有用例的既定注释口径（如 rail-actions-paths-req-20261204-006 按当时事实修订过的档位注释）——都是历史留痕或另行修订过的现状，全量测试当前通过，不属本单范围。
