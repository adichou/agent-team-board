# 测试报告 — REQ-20261110-001 覆盖率报告的运行输出后面带上执行日期，需要是本地时间

- 时间：2026-11-25T15:37:42.310Z
- 执行者：zcode-batch-135-2
- 测试框架：node:test + Playwright
- 覆盖率：未统计

## 总结

覆盖率报告在「覆盖率」节之后、「标准错误输出」之前新增独立一行执行日期（new Date() 本地年月日分量拼装，不经UTC口径），同日重复生成内容不变仍跳过留痕、跨日重新留痕；同步头注释与 f_reportText 注释口径。验证：npm run lint 退出0；本单4例（SC-01~04，coverage-report-date-req-20261110-001.test.mjs）先红后绿 4/4 通过；受影响回归 req-detail-testcase.test.mjs 9/9 通过。未测量覆盖率，不报数字；未覆盖600秒超时与spawn失败路径。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）
