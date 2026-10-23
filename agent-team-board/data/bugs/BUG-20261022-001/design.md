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

## 修复方案(2026-10-23 复验后定稿:有界多次重试)

`scripts/tests/blackbox.test.mjs`:单次全量 spawn 改为逐文件独立会话 + 有界多次重试。要点:

- 重试边界 `MAX_ATTEMPTS = 5`(首跑 + 至多 4 次重试):实测单文件单次尝试崩溃率最高约 28%(detail 7/25),p=28% 文件经 5 次尝试的整轮污染残差约 0.2%;run-all(BUG-20260922-005 D)对聚合器整体外层再重试一次兜底;
- 吸收语义:瞬时失败(含原生 SIGSEGV 崩溃被 node:test 转写的文件级失败)在界内被吸收,重试通过打印 `Blackbox retried: …` 显式留痕;真实回归/恒崩溃耗尽尝试照常报红,不吞观测、不伪造计数;
- 计数跨文件合并、末行统计格式与五个导出(face 合同)一字不变;
- 所有尝试均无完整官方摘要时如实报 unavailable;
- 单次尝试预算 `timeoutBudgetMs(1)`(受 ATB_BLACKBOX_TIMEOUT_MS 与上下限约束);
- GC 规避旗标 `--no-concurrent-marking --no-concurrent-sweeping` 保留透传(node:test 会把 execArgv 转发给最内层测试进程,即崩溃点)作纵深防御——实测无副作用,但**不能**消除触发(见下)。

### 2026-10-23 复验证据(方向修正依据)

| 实验 | 结果 | 结论 |
| --- | --- | --- |
| 加固前聚合 3 轮(policy/transitions/detail 连败) | round3 红:policy 双连击,total 漂移 92 | 首败重试一次吸收不了同文件连续命中 |
| 加固(旗标)后聚合 3 轮 | round4 红:detail、edit 各自双连击;窗口内新增 .ips×3 | GC 旗标不消除触发 |
| 旗标直跑循环 25 次 | policy 1/25、detail 7/25 崩 | 同上(此前 0/15 系样本运气:p=15% 时 15 连不崩概率约 8.7%) |
| `--predictable` 直跑循环 25 次 | policy 1/25、detail 5/25 崩 | 单线程化 V8 也不消除,竞态非仅并发 GC 一路 |
| 失败输出尸检(TAP 明细) | 根用例 `signal: 'SIGSEGV'`、exitCode ~、9 子用例全过 | 循环失败全部为原生崩溃,非用例回归;崩溃由 node:test 父进程转写为文件级 'test failed'+exit 1 |
| 定界后聚合 4 轮 | 4/4 绿;round9 现场吸收 detail/edit/list(连崩 3 次后第 4 次通过);total 恒 95/95;耗时 53-59s 无劣化 | 有界多次重试达成验收;连崩 3 次实证旧语义必红 |

崩溃报告旁证:macOS `~/Library/Logs/DiagnosticReports/node-*.ips` 按签名节流,窗口内计数只作下限;失败形态鉴定以 TAP `signal: 'SIGSEGV'` 为准。

## 不采用(已评估)

- litenvi-node 收敛挂起求值——被数据证伪(7/60 仍崩),代码已回退;
- V8 规避旗标作为**主修复**——直跑循环证伪(见上表),仅保留作纵深防御;
- 崩溃信号分流(仅对 signal 失败重试、断言失败即红)——依赖 node:test 事件 details 形态,跨版本(v22/v24)稳定性差;有界重试对确定性失败永不误吞,语义等价且实现稳健。

上游 Node issue 待提交(附崩溃栈与复现条件)。

## 验证

2026-10-23 复验收口(zcode-blackbox-sigsegv):

- TDD:BB-RETRY-01/02 更新为新语义、新增 04(连败两次后通过)/05(自杀伤 SIGSEGV 单次崩溃被吸收)/06(恒崩溃耗尽报红)先红后绿,合同 6/6 通过;03(旗标透传)保持绿;
- 回归:diagnostic/native-coverage/native-process 自证 3/3、007 rename / 008 groups / 009 reporter / 010 utils / 003 timeout 合同 5/5 全过——008 逐文件合并计数与失败退出、009 五导出清单原样成立;
- 定界后聚合 4/4 轮全绿(total 恒 95/95,53-59s):round7/9 各吸收 1/3 个崩溃文件,round9 的 list 连崩 3 次后第 4 次通过(旧语义必红);
- 全量 `npm test` 结果见 test-report(退出码 0 即本单证据,REQ-20261021-011 口径)。

按 REQ-20261021-011 规约,过程输出不归档进条目目录;本单验证数据如上正文记载。上游 Node issue 待提交(附崩溃栈与复现条件)。
