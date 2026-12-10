# BUG-20261022-001 黑盒测试文件概率性 SIGSEGV 段错误污染整轮结果

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261021-001（其引入的黑盒测试栈为暴露面；根因为 Node.js --experimental-vm-modules × 并发 GC 的原生缺陷，非本仓库业务代码回归）
- 创建：2026-10-22T02:55:51.827Z

## 现象

node scripts/tests/blackbox.test.mjs 概率性整轮失败:单文件子进程在用例装配中段原生段错误(崩溃栈 ModuleWrap::SyntheticModuleEvaluationStepsCallback,文件级 'test failed',用例总数漂移 92-95,失败文件每轮不同)。根因为 Node 并发 GC(marking/sweeping)与 --experimental-vm-modules 的 SyntheticModule 求值竞态(use-after-free 类),v22.12.0/v24.22.0 均复现,任何打印/lldb 附加均扰动时序致不复现。2026-10-23 复验收敛:竞态命中时崩溃进程被 node:test 父进程转写为文件级 'test failed'(TAP 明细 signal: 'SIGSEGV')+exit 1;V8 层规避旗标实测不能消除触发(--no-concurrent-marking/--no-concurrent-sweeping 下 detail 7/25、--predictable 下 5/25 仍崩,此前 0/15 系样本运气),且同一文件可连续命中(round 9 实测 list 连崩 3 次),首败重试一次挡不住。修复:聚合入口逐文件独立会话+有界多次重试(首跑+至多 4 次重试,run-all BUG-20260922-005 D 外层再兜底一次),GC 旗标保留透传至最内层测试进程作纵深防御;重试逐次显式留痕,真实回归耗尽尝试照常报红,计数跨文件合并恒定,导出面与合同不变。上游 Node issue 待报。

## 复现步骤

1. `node scripts/tests/blackbox.test.mjs` 反复执行(或单文件循环 `node --experimental-vm-modules --test scripts/tests/blackbox/requirements/requirements-policy.test.mjs`),约 15%/文件概率出现文件级 `'test failed'`,系统崩溃报告见 `~/Library/Logs/DiagnosticReports/node-*.ips`。

## 期望行为

- 任一轮执行要么 95/95 全绿(允许经显式留痕的单文件有界重试,首跑+至多 4 次),要么真实回归报红——不再因概率性原生崩溃污染整轮结果与用例计数;
- 概率性崩溃发生时可见 `⚠ … 第 n/5 次尝试失败…重试` 与 `Blackbox retried: …` 留痕,不可见时不得伪造计数。

## 验收标准

- [x] 聚合入口逐文件独立会话 + 有界多次重试(首跑+至多 4 次);真实回归与恒崩溃耗尽尝试仍照常退出非零(BB-RETRY-02/06 钉死)。
- [x] 末行统计格式、五个导出(BLACKBOX_TIMEOUT_LIMITS/default/formatSummary/readSummary/timeoutBudgetMs)与 007/008/009/010/003 合同全部保持。
- [x] 计数跨文件合并恒定;所有尝试均无完整摘要时如实报 unavailable。
- [x] GC 规避旗标透传至最内层测试进程(BB-RETRY-03;实测不能消除触发,保留作纵深防御)。
- [x] 稳定性验证:有界重试下 4/4 全绿(现场吸收同文件连崩 3 次),计数恒定 95/95。
- [ ] (可选后续)上游 Node issue 提交(附崩溃栈与复现条件)。
