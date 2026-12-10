# 测试报告 — BUG-20261101-002 撤单重排后重新认领：首轮遗留改动对收口与确认补交双通道不可见

- 时间：2026-11-01T12:58:57.612Z
- 执行者：zcode-batch-125-1
- 测试框架：node:test
- 覆盖率：100%

## 总结

方向B修复撤单重排遗留双通道不可见：git-flow 新增未收口链基线（runs 账本+manual覆写归档lineage账本，回溯止于最近reported），收口与确认候选把「当前仍脏∧本轮差集不可见∧基线中干净」遗留挂 pendingManual/uncertain 经确认补交入库；幂等块计入遗留防历史含单号误判完整；runs扫描以目录mtime缓存防面板轮询放大。新增 lineage-bug-20261101-002.test.mjs 20 例（SC-LIN/F-AC/F-CS/U/EV），EV 按 REQ-20261021-011 插桩自证变更函数分支 100%；npm test 全量 195 文件通过（第二轮 EXIT=0；首轮 blackbox SC-DISPATCH-10 为负载瞬时偶发，单跑与复跑均通过）。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
