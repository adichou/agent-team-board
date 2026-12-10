# 测试报告 — BUG-20261024-001 npm test 偶发红：action.test.mjs 聚合器子进程 stdout 超 spawnSync 默认上限被截断，网络审计/用例汇总行丢失按文件判红

- 时间：2026-10-26T17:03:18.552Z
- 执行者：zcode-batch-121-7
- 测试框架：node:assert+spawnSync 子进程集成自证
- 覆盖率：100%

## 总结

聚合入口 spawnSync 未设 maxBuffer（默认 1MiB），大 MIGRATION_CASES/CASES_SUMMARY 行使输出超限即 ENOBUFS 截断、网络审计与用例汇总两行齐丢误判文件级红。新增统一 spawn 层 lib/test-case-spawn.mjs（spawnTestCase：guard 预载/vm modules/TZ 口径不变，显式 maxBuffer 32MiB），action.test.mjs 改经其执行并移除内联 spawnSync。TDD 5 用例先红后绿：C1 默认上限确定性复现截断，U1 真实 guard 实跑 2.4MiB 输出完整收集两行齐全，W1 锁接线；bug-20261023-002 回归 14 用例全绿，action.test.mjs exit 0（vm skip 未动）。引入来源归因 REQ-20261007-001（design.md 已补）。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
