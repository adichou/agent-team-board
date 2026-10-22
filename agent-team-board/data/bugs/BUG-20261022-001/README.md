# BUG-20261022-001 黑盒测试文件概率性 SIGSEGV 段错误污染整轮结果

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-22T02:55:51.827Z

## 现象

node scripts/tests/blackbox.test.mjs 概率性整轮失败:单文件子进程在用例装配中段原生段错误(崩溃栈 ModuleWrap::SyntheticModuleEvaluationStepsCallback,文件级 'test failed',用例总数漂移 92-95,失败文件每轮不同)。根因为 Node 并发 GC(marking/sweeping)与 --experimental-vm-modules 的 SyntheticModule 求值竞态(use-after-free 类),v22.12.0/v24.22.0 均复现,任何打印/lldb 附加均扰动时序致不复现。修复:聚合入口改逐文件独立会话+首败重试一次(对齐 run-all BUG-20260922-005 D 语义,已在工作区实施)——重试通过显式留痕,真实回归两次仍失败照常报红;计数跨文件合并恒定,导出面与合同不变。验证:6/6 全绿(4 轮共吸收 5 次真实崩溃)、4 个 blackbox 合同测试全过、人工复跑现场演绎崩溃→重试→95/95 恢复。可选加固:子进程加 --no-concurrent-marking --no-concurrent-sweeping(单文件 0/15 崩溃);上游 Node issue 待报。

## 复现步骤

1. `node scripts/tests/blackbox.test.mjs` 反复执行(或单文件循环 `node --experimental-vm-modules --test scripts/tests/blackbox/requirements/requirements-policy.test.mjs`),约 15%/文件概率出现文件级 `'test failed'`,系统崩溃报告见 `~/Library/Logs/DiagnosticReports/node-*.ips`。

## 期望行为

- 任一轮执行要么 95/95 全绿(允许经显式留痕的单文件重试),要么真实回归报红——不再因概率性原生崩溃污染整轮结果与用例计数;
- 概率性崩溃发生时可见 `⚠ … 首跑失败…重试一次` 与 `Blackbox retried: …` 留痕,不可见时不得伪造计数。

## 验收标准

- [x] 聚合入口逐文件独立会话 + 首败重试一次;真实回归两次仍失败照常退出非零(008 合同失败路径钉死)。
- [x] 末行统计格式、五个导出(BLACKBOX_TIMEOUT_LIMITS/default/formatSummary/readSummary/timeoutBudgetMs)与 007/008/009/010 合同全部保持。
- [x] 计数跨文件合并恒定;两次尝试均无完整摘要时如实报 unavailable。
- [x] 稳定性验证:6/6 全绿(吸收 5 次真实崩溃),人工复跑现场验证崩溃→重试→95/95。
- [ ] (可选后续)子进程 GC 规避旗标开关与上游 Node issue 提交。
