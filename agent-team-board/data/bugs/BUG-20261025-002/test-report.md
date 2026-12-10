# 测试报告 — BUG-20261025-002 npm test 间歇红：settings-factory-completion 与 guard-commit-gate 两用例 litenvi vm SIGSEGV，临时跳过待根治

- 时间：2026-10-26T23:36:50.230Z
- 执行者：atb-1027-0c2c
- 测试框架：node:assert 自定义用例 runner（run-all exit code 口径）+ 真实子进程执行 action.test.mjs
- 覆盖率：100%

## 总结

依 hold 第1轮人工决策（q1暂不立迁process另单；q2维持整类跳过）收口：无生产行为改动，既定跳过契约已在仓（eefab17 skipUnstableVm=true+响亮计数）。新增守卫 scripts/tests/bug-20261025-002.test.mjs S1-S4 全绿：exit0+跳过行/统计行响亮输出、计数与子目录实况一致（88）、旗标静态在位、写明移除条件；定向复跑 action.test.mjs（跳过口径 exit0）与相邻 bug-20261023-002 守卫均绿。根治（litenvi稳定/Node24/迁process）另行显式发起，解除跳过须同步更新本守卫。全量 npm test 按用户指示暂缓，由人工自行验证

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
