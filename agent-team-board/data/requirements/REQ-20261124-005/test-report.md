# 测试报告 — REQ-20261124-005 需求说明和设计文档中待确认部分需要高亮显示

- 时间：2026-11-26T16:42:13.758Z
- 执行者：zcode-batch-135-1
- 测试框架：node:test+playwright
- 覆盖率：未统计

## 总结

需求说明/设计文档页签高亮待确认内容：标题恰为待确认(事项)的小节、独占段落的待确认：标签及紧邻列表、显式前缀段落与列表条目（含加粗写法）在原位置挂琥珀淡底与左侧色条；代码与普通提及不受影响，格式保留。实现为 app.js f_docPendingPlan/f_decorateDocPending 展示层标注（写缓存前处理），style.css 新增 .doc-pending 与深浅色 --pending-bg。lint 0 错 0 警；登记用例先红后绿 3/3，受影响既有用例 58 个回归通过；未测覆盖率。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
