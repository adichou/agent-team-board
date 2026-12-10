# 测试报告 — BUG-20261025-003 版本信息编辑点击保存将 MouseEvent 误当表单输入，合法名称被判空

- 时间：2026-10-26T18:08:59.944Z
- 执行者：zcode-batch-121-001
- 测试框架：node:test + Playwright 黑盒页面回归
- 覆盖率：100%

## 总结

点击接线停止向 submitPlanEdit/applyParsed 透传 MouseEvent（#bldPlanSave/#bldApplyBtn 改无参调用）；干净 HEAD worktree 复现 4 红（SC-BUILD-EDIT-02/03/04、SC-BUILD-ANSWER-04），当前工作区两文件 10/10 全绿；修复为工作区既有本单未提交改动，本轮红绿双向验证闭环，未再改生产码

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）

## 红绿验证留痕（worker run-20261027-461）

- 修复内容：scripts/web/build.js 两处点击接线停止向 action 透传 DOM 事件——`#bldPlanSave` 由
  `addEventListener('click', submitPlanEdit)` 改为 `() => submitPlanEdit()`，`#bldApplyBtn` 同改
  `() => applyParsed()`。无参走 `syncPlanEditDraft()` / `syncAnswerDraft()` 以表单当前值为准，
  合法输入正常发出 `/api/build/version/save`。该两处修复在本轮认领前已作为本单未提交改动存在于
  工作区（run-20261027-460 findings 归因 BUG-20261025-003 → scripts/web/build.js），本轮独立完成
  红/绿双向验证，未再修改生产码；build.js 中 `enter()` 重发 `atb:build-state` 的未提交 hunk 属
  他单工作，本单未触碰。
- 红验证：`git worktree add --detach /tmp/atb-red-461 213d315`（不含任何修复，验证后已清理）跑
  build-edit + build-answer 两文件：SC-BUILD-EDIT-02/03/04、SC-BUILD-ANSWER-04 共 4 红
  （tests 10 pass 6 fail 4，exit 1），与缺陷登记轮失败集合一致。日志：
  runtime/dispatch/runs/run-20261027-461/red-head-build-edit-answer.log
- 绿验证：当前工作区同两文件 10/10 全绿（exit 0，≈11.4s）。日志：
  runtime/dispatch/runs/run-20261027-461/green-build-edit-answer.log
- 调用点核验：`submitPlanEdit` / `applyParsed` 仅上述两处 click 接线透传事件（均已修复）；名称
  输入框 Enter 键路径本就是无参箭头调用，安全。
- 引入来源核验：REQ-20261007-001 经 `atb show` 确认存在；e4984b3c 引入 input 形参并保留 View
  `...arguments` 转发，click 接线未同步收口即引入点，与 design.md 归因一致。
