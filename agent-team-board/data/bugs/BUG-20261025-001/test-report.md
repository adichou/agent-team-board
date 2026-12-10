# 测试报告 — BUG-20261025-001 batch check 与 batch next 对「待人工确认提交」挂起的判定不一致

- 时间：2026-11-04T01:53:13.164Z
- 执行者：zcode-batch-127-01
- 测试框架：node:assert 独立脚本套件（8 用例）
- 覆盖率：未统计

## 总结

checkBatch 与 nextItem 挂起守卫同口径对齐：check 顶部一次读取 waitingDevelopConfirm（账本记录为权威事实源，不看可被人工恢复清掉的 pauseRequested 标志），新增独立挂起分支（abortRequested 后、pauseRequested 前、先于队列取空判定），notice 与 next 逐字一致；pauseRequested 分支收敛为单一人工暂停文案。新增 scripts/tests/bug-20261025-001.test.mjs 8 用例，先跑红（C1-C5 共 5 例红：check 误报 continue、误导可启动新一轮、旧双文案）后跑绿（8/8 全过）。按本轮指示仅运行新增测试文件跑红→跑绿，未执行 npm test 全量、未做分支覆盖率插桩自证。同构隐患（checkRefineBatch 分析队列）已按 design 登记 BUG-20261104-001。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
