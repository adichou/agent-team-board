# 设计 — BUG-20261022-001

## 引入来源

独立缺陷,非本仓库业务代码回归。外部根因为 Node.js 原生缺陷:`--experimental-vm-modules`(vm.SourceTextModule / vm.SyntheticModule)与并发 GC(marking/sweeping)存在竞态。暴露面为 REQ-20261021-001 引入的黑盒测试栈(每用例经 litenvi-node 构建 VM 模块图 + 真实浏览器装配);run-all 路径因 BUG-20260922-005 D 的既有单文件重试一直静默吸收同类崩溃,黑盒聚合入口无重试,故以整轮失败形态显性暴露。

## 根因证据矩阵(单文件循环复现,policy 文件)

| 实验 | 结果 | 结论 |
| --- | --- | --- |
| 基线循环 | 3/20、7/60 SIGSEGV(~15%/文件) | 可稳定复现 |
| `--no-concurrent-marking --no-concurrent-sweeping` | 0/15 | 并发 GC 为触发源 |
| `--predictable`(隐含禁并发 GC) | 0/15 | 交叉印证 |
| `--no-concurrent-recompilation` | 4/15 | 排除后台 JIT |
| `--stack-size=2000` | 4/25 | 排除栈溢出 |
| 纯 VM 循环 90 次 build/dispose | 0 崩 | 需浏览器链路时序配合 |
| litenvi-node dispose 收敛挂起求值(方向 2) | 7/60 仍崩 | 排除「收尾挂起求值」假设并已回退 |

崩溃栈(macOS .ips):`node::loader::ModuleWrap::SyntheticModuleEvaluationStepsCallback` ← `v8::internal::SyntheticModule::Evaluate` ← `SourceTextModule::InnerModuleEvaluation` ← `ModuleWrap::Evaluate`(async 续链,CheckImmediate 微任务检查点)。崩点为新环境装配的 `entry.evaluate()` 中段,非收尾阶段。

## 修复方案(方向 1,已实施)

`scripts/tests/blackbox.test.mjs`:单次全量 spawn 改为逐文件独立会话 + 首败重试一次。要点:

- 重试语义对齐 run-all BUG-20260922-005 D:瞬时失败(含原生 SIGSEGV/超时)被吸收,真实回归两次仍失败照常报红;
- 计数跨文件合并、末行统计格式与五个导出(face 合同)一字不变;
- 两次尝试均无完整官方摘要时如实报 unavailable,不伪造计数;
- 重试通过打印 `Blackbox retried: …` 显式留痕;
- 单次尝试预算 `timeoutBudgetMs(1)`(受 ATB_BLACKBOX_TIMEOUT_MS 与上下限约束)。

不采用(已评估):litenvi-node 收敛挂起求值——被数据证伪,代码已回退。可选加固(未加):子进程 `--no-concurrent-marking --no-concurrent-sweeping`(单文件实测 0/15),留作后续按需开关。

## 验证

- 聚合入口 6/6 全绿,total 恒定 95/95;其中 4 轮共触发 5 次重试并全部吸收(重试文件:detail、edit、policy 等,即崩溃签名文件);
- blackbox 合同测试(007 rename / 008 groups / 009 reporter / 010 utils)4/4 通过——008 的逐文件合并计数与失败退出断言原样成立;
- 人工复跑现场演绎:policy 首跑 SIGSEGV → 重试 5/5 → 末行 95/95,时长 53.29s(无崩溃轮 49-55s 同量级)。

按 REQ-20261021-011 规约,过程输出不归档进条目目录;本单验证数据如上正文记载。上游 Node issue 待提交(附崩溃栈与复现条件)。
