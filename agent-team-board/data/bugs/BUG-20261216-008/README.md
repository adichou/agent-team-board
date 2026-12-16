# BUG-20261216-008 全量测试红灯：REQ-20261215-003 取消「待测试」档后 product-docs 用例仍点 confirming 档，SC-01～04 共 4 例等待超时

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T03:30:43.662Z

## 现象

现象：合回 REQ-20261215-003 后的自动全量测试（fulltest-2026-12-16T03-22-05-440Z.log，被测提交 c0ceee5f4）2450 例中 4 例失败：scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs 的 SC-01（日志 7612 行）、SC-02（7630）、SC-03（7648）、SC-04（7666），四例全在同一公共步骤失败——f_review（75 行）i_lane(f, "confirming") 点击 #filterBar [data-filter="confirming"] 等待 30 秒超时（TimeoutError，元素不存在）。上一轮全量（02:55 日志，提交 80608102f）同 4 例全部通过。
复现：node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs 任一用例即红。
原因：用例未同步，不是产品代码缺陷。REQ-20261215-003（feat 提交 46ac09064）把看板档位从含 confirming（待测试）的六档改为 submitted/accepted/planned/developing/merged/done（scripts/web/actions/board.mjs f_LANES 与 f_laneOf：已上报未合入归 developing，merged 成独立档，confirming 档按其 SPEC 取消）；该单 test 提交 2318f9b32 已把同款写法的 5 个用例文件（retire-batch-settings、commit-hash-facade、test-change-details、test-changes、tests-row-timeline）的 confirming 改成 developing，唯独漏改本文件 75 行。
期望：只改测试 1 行——75 行 confirming 改 developing（用例种子 in-progress 条目在新口径正落在 developing 档，与同批修订口径一致），不改产品代码，无业务取舍。scripts/tests/ 受认领锁保护，需本单登记 → 人工接受、移入计划 → 认领后在独立工作区修改。详细诊断见 agent-team-board/runtime/dispatch/fulltest-diagnosis-2026-12-16.md。

## 复现步骤

1.

## 期望行为
