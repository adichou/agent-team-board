# 测试报告 — BUG-20261022-001 黑盒测试文件概率性 SIGSEGV 段错误污染整轮结果

- 时间：2026-10-23T01:06:25.069Z
- 执行者：atb-1023-8186
- 测试框架：node:test
- 覆盖率：未统计

## 总结

复验收口:实测证伪 V8 层规避(--no-concurrent-marking/--no-concurrent-sweeping 下 detail 7/25、--predictable 下 5/25 仍崩,原 0/15 系样本运气),且同文件可连续命中(round9 list 连崩 3 次),首败重试一次挡不住;TAP 尸检确认失败全为原生 SIGSEGV(signal 字段)被 node:test 转写为文件级 'test failed'。修复改为有界多次重试:MAX_ATTEMPTS=5(首跑+至多 4 次,run-all 外层再兜底),GC 旗标保留透传最内层进程作纵深防御(BB-RETRY-03),每次重试显式留痕,真实回归/恒崩溃耗尽尝试照常报红(BB-RETRY-02/06),计数不伪造。TDD:BB-RETRY-01/02 改新语义先红,新增 04(连败两次后通过)/05(自杀伤 SIGSEGV 单次吸收)/06(恒崩溃耗尽报红),合同 6/6 绿;回归 diagnostic/native 自证 3/3 与 007/008/009/010/003 合同全过,五导出清单与逐文件合并计数不变。稳定性:定界后聚合 4/4 轮绿(total 恒 95/95,53-59s,现场吸收连崩 3 次);全量 npm test 444 文件 0 失败退出码 0(blackbox 段内吸收 detail 连崩 2 次)。上游 Node issue 待报。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
