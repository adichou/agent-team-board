# 测试报告 — BUG-20261027-003 action 聚合入口改经 test-case-spawn 后网络合同测试断言旧内联装配，全量确定性红

- 时间：2026-11-04T03:12:19.682Z
- 执行者：zcode-batch-127-1
- 测试框架：node:assert 原生脚本（node scripts/tests/bug-20261027-003.test.mjs，单文件红→绿各跑一遍并复跑验稳）
- 覆盖率：未统计

## 总结

网络合同重建并与统一 spawn 层对齐：新增 scripts/tests/bug-20261027-003.test.mjs（C1/C2/U1/U2/U3a/U3b 六用例）。红阶段按历史写法断言 action.test.mjs 内联装配复现确定性红（C1 必红，与登记现象一致）；绿阶段改指 lib/test-case-spawn.mjs 真实出处后全部通过。经 spawnTestCase 实测守卫真实加载：正常隔离通过（attempts=0）、try/catch 吞掉的 9 类真实网络违规仍退出 1 且 channels 如实、守卫缺失（内联无守卫不产审计行 + 变异源码不匹配合同）可识别。前置排查确认无等价替代覆盖（原合同随 REQ-20261031-004 迁移删除，退役副本不在主链）。纯测试新增零源码改动；按批次指示未跑 npm test 全量、未做插桩覆盖率自证，coverage 如实留空（未统计）。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
