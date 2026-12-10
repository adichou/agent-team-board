# 测试报告 — REQ-20261021-011 条目过程证据改为套件内断言并清理既有归档

- 时间：2026-10-21T19:25:42.203Z
- 执行者：zcode-batch-110-011
- 测试框架：node:test + istanbul-lib-instrument（模块钩子插桩自证）
- 覆盖率：100%

## 总结

规约改为套件内断言+退出码：AGENTS.md/AGENTS_en.md 证据条款、.trae/.codex atb-test-writing skill、core.mjs test-report 模板同步；新增 selfverify 模块钩子与自证用例（插桩执行 core.mjs 变更范围，SHA-256 一致性校验，分支 35/35=100%）；一次性删除 REQ-007/008 目录 10 个过程证据文件（删除差异归属他单目录，不随本单自动提交，留工作区待人工）。全量回归 node@24 npm test 440 文件 0 失败。

## 明细

（过程证据口径 REQ-20261021-011：套件内断言 + 退出码——「npm test」全量退出码 0 即为本单证据，
覆盖率由套件内自证用例插桩断言变更范围分支 100%；执行留痕 txt 与 coverage/execution/case-catalog
等过程输出不再写入条目目录，仅留存本地临时目录调试）
