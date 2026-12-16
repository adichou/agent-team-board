# BUG-20261216-009 全量测试红灯：REQ-20261215-003 改包内 atb-req 技能 description 未同步宿主插件壳文件，SC-07 断言壳与包内一致失败

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T03:30:49.415Z

## 现象

现象：同轮全量测试（fulltest-2026-12-16T03-22-05-440Z.log，被测提交 c0ceee5f4）1 例失败：scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs 的 SC-07 宿主插件技能改壳且清单指向壳目录（日志 859 行），199 行断言「atb-req 壳与包内技能的 description 应一致」失败：包内 skills/atb-req/SKILL.md 已是「…「已计划」「已合入」…」，壳 plugin/skills/atb-req/SKILL.md 还是旧文案「…「已计划」「待测试」…」。上一轮全量（提交 80608102f）该例通过。
复现：node --test scripts/tests/bin/agent/skills-runtime-prompts-req-20261215-008.test.mjs 即红。
原因：交付物文件未同步，不是产品代码缺陷、也不是用例问题。REQ-20261215-003（feat 提交 46ac09064）因「待测试」状态取消，把包内 atb-req 技能 frontmatter description 的触发词由「待测试」改为「已合入」，但没有同步宿主插件壳目录 plugin/skills/（该范围内 plugin/skills 无任何改动）；REQ-20261215-008 的守护用例 SC-07 要求壳与包内 name/description 完全一致。已逐个核对三个壳：atb-refine、atb-dev 均与包内一致，仅 atb-req 一处失配。
期望：只改交付物 1 行——plugin/skills/atb-req/SKILL.md 的 description 与包内对齐（「待测试」改「已合入」），不改测试、不改 scripts/。plugin/ 与插件清单属仓库源码，受认领锁保护，需本单登记 → 人工接受、移入计划 → 认领后在独立工作区修改。详细诊断见 agent-team-board/runtime/dispatch/fulltest-diagnosis-2026-12-16.md。

## 复现步骤

1.

## 期望行为
