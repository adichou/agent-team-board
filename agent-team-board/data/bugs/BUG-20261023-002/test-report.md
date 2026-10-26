# 测试报告 — BUG-20261023-002 npm test 全量偶发失败：web/cli-actions 子进程随机 SIGSEGV（Node v22.12.0），action.test.mjs 误报网络审计缺失

- 时间：2026-10-26T16:55:09.594Z
- 执行者：zcode-batch-121-w1
- 测试框架：node:assert+spawnSync 子进程集成自证
- 覆盖率：100%

## 总结

聚合入口崩溃分类落地：新增 lib/child-crash.mjs（childCrashSignal 识别 signal/128+N 退出码/UNKNOWN，spawn 失败与正常退出排除；runChildWithCrashRetry 崩溃单次有界重试），action.test.mjs 子进程经其执行，网络隔离判定加非崩溃前提（!crashed && attempts!==0），崩溃文件改报「子进程崩溃：<信号>」不再误报网络审计缺失；迁移登记与文件级兜底同样以非崩溃为前提。TDD：bug-20261023-002.test.mjs 14 用例（U1-U7/R1-R6/W1）先红后绿；临时解除 skipUnstableVm 实跑 88 文件实锤有效——commands-migration.mjs 真实 SIGSEGV 被单次重试吸收（skipcheck-full.log:114），其余全绿。skip 保持 true 不动（归 BUG-20261025-002/REQ-20261024-001），Node 升级属环境层未动。引入来源已归因 REQ-20261007-001（design.md）。新问题已登记 BUG-20261027-002（confirms-verify continueCommitsAndResolves 环境收口失败，归属探测进程调用未声明，稳定复现，与本单改动无关）。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
