# 实施方案

用户要求删除黑盒测试失败自动重试。本次只修改测试聚合入口、对应合同与工程单据，不修改生产业务代码。

## 执行策略

- `scripts/tests/blackbox.test.mjs` 删除MAX_ATTEMPTS、runWithRetry、重试警告与重试通过汇总，每个文件只调用一次runFileOnce。
- 普通断言失败、连续瞬时失败、SIGSEGV均保留首次结果；继续执行后续文件，汇总真实官方摘要并非零退出。
- 保留文件发现、报告器、独立会话、实验VM模块旗标、现有文件分组、单文件超时与不完整统计诊断；预算字段由perAttempt改为perFile。
- `scripts/tests/run-all.mjs` 对blackbox.test.mjs直接调用runFile，不再经runFileWithRetry整套重跑。其他根测试既有策略及清理、互斥机制保持。

## 测试合同

原 `blackbox-retry-bug-20261022-001.test.mjs` 的重试合同由 `blackbox-once-req-20261026-001.test.mjs` 替换。保留原瞬时/连续失败、原生崩溃及运行旗标输入类型，改按用户新要求断言只执行一次；额外验证失败后仍执行后续文件，以及npm test不整套重跑黑盒。

探针执行完整临时入口副本，以落盘计数验证真实次数，不替换业务函数或截取源码。外层集成使用完整Istanbul插桩入口，断言本次变更函数2/2执行、新增策略分支2/2及原源码/执行副本SHA-256一致性。过程探针只在临时目录，套件内断言不达标即失败。

## 流程边界

当前java-refactor特性分支免认领锁。条目仍为submitted，未代人工接受/计划/完成。原迁移任务已知产品红灯不在本次修复范围；全量不绿前不report；本轮用户随后明确要求提交代码，按要求记录Git提交与真实失败结果，不push。
