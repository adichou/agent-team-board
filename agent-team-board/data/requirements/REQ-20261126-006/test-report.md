# 测试报告 — REQ-20261126-006 覆盖率报告的运行输出后面去掉执行日期

- 时间：2026-11-27T07:14:51.426Z
- 执行者：zcode-batch-136-3
- 测试框架：Node test runner / Playwright / litenvi-node
- 覆盖率：未统计

## 总结

移除覆盖率报告的执行日期及未覆盖源码弹层的日期；跨日相同内容不再重复提交。项目 lint 通过，报告 4 例、弹层 7 例、报告护栏 1 例、i18n 4 例通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
