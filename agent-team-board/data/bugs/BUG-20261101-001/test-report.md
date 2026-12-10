# 测试报告 — BUG-20261101-001 SC-DISPATCH-10 脆弱：Playwright dispatchEvent 在 busy 禁用按钮上仍触发监听致计数竞态

- 时间：2026-11-02T00:27:48.462Z
- 执行者：zcode-batch-126-1
- 测试框架：node:test + istanbul-lib-instrument（套件内自证）
- 覆盖率：100%

## 总结

retryCodex 补 codex.retrying 在途状态守卫（对齐 probeModel probing 单飞模式，finally 复位，成功路径占位至 refreshCodex 完成）+ createState 初始值；黑盒 SC-DISPATCH-10 预期 4 改回 dispatchEvent 复现（先红 3!==2 复现原登记现象后绿，保留 busy 禁用断言）；新增 bug-20261101-001.test.mjs：vm 片段真实函数矩阵（在途重复触发零新请求/成功/失败双分支/异常/视图切换/复位再重试）+ 变更函数（retryCodex、createState）分支覆盖套件内自证 3/3 函数 12/12 分支 100%、HEAD 基线比对、SHA-256 一致性。npm test 全量 194 文件唯一失败 SC-DISPATCH-08（HEAD 同形可复现的聚合入口 --experimental-vm-modules/NODE_OPTIONS 环境响应闸门失效，已登记 BUG-20261102-003，与本单 retry 侧不同链路；SC-DISPATCH-10 在该调用形态下亦通过）。归因 REQ-20260906-024（design.md）。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
