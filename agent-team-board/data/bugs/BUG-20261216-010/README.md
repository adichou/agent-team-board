# BUG-20261216-010 全量测试红灯：REQ-20261215-003 文档更新把完整单号写回打包 skills 文档，SC-PACK-01 扫描命中 3 文件 6 处

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T03:30:56.763Z

## 现象

现象：同轮全量测试（fulltest-2026-12-16T03-22-05-440Z.log，被测提交 c0ceee5f4）1 例失败：scripts/tests/config/package.test.mjs 的 SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单（日志 3657 行），「打包 skills 文档不应出现完整单号」命中 3 个文件 6 处：skills/atb-req/SKILL.md 3 处（54、64、68 行）、skills/atb-req/batch.md 1 处（65 行）、skills/atb-req/closeout.md 2 处（3、11 行），命中编号全部是 REQ-20261215-003。上一轮全量（提交 80608102f）该例通过（0 命中）。
复现：node --test scripts/tests/config/package.test.mjs 即红。
原因：交付物文档违反既有规则，不是用例问题。BUG-20261212-009（已 done）确立「打包进插件的 skills 文档不应出现需求/Bug 单号」并登记守护用例（skills 会原样复制进其他项目，单号在别的项目里没有意义）；REQ-20261215-003（feat 提交 46ac09064）更新 skills/atb-req 三个文档介绍新状态机与收尾规则时，把自身单号写回了正文（如「merged（已合入，REQ-20261215-003）」「（REQ-20261215-003）」），单号回填。守护用例本身工作正常，命中清单与工作区实测一致。
期望：只改文档——把 skills/atb-req/SKILL.md、batch.md、closeout.md 里 6 处完整单号改为不带编号的表述（如「已合入状态机制」等），扫描清零即转绿；不改测试、不改 scripts/。skills/ 属仓库源码受认领锁保护，需本单登记 → 人工接受、移入计划 → 认领后在独立工作区修改。详细诊断见 agent-team-board/runtime/dispatch/fulltest-diagnosis-2026-12-16.md。

## 复现步骤

1.

## 期望行为
