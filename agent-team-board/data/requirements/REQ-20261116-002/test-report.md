# 测试报告 — REQ-20261116-002 移除 lite-cmd-eslint 并迁移覆盖率归属夹具

- 时间：2026-11-26T16:30:02.882Z
- 执行者：zcode-batch-135-1
- 测试框架：node:test
- 覆盖率：未统计

## 总结

SPEC-04 收尾：litenvi-refine/references/node.md 与 litenvi-dev/SKILL.md 的 ESLint 旧口径改为官方 API（RuleTester / Linter.verify + 项目配置工厂 + lite-fs 装配）。TDD：SC-SKILL-04-01/02 实施前复跑 2 例 ERR_ASSERTION 红，改后转绿 2/2；关联回归 req-detail-testcase 9/9、夹具直跑 1/1、夹具覆盖率直跑归属表含 atb-eslint-plugin/no-silent-catch.mjs 且排除 litenvi-node；lite-cmd-eslint 导入 ERR_MODULE_NOT_FOUND；npm run lint 全范围退出 0 无新增诊断。未动用例断言与 lint 配置，条目待人工验收。

## 明细

本项目已开启 litenvi 关联测试策略：本单只运行 lint 静态扫描与关联用例，未运行全量 npm test；
未测量的覆盖率不报数字。实施前红灯与全部实测命令、退出码见条目 test-cases.md「开发轮执行记录」
与 test-report 历史（工作区验证记录）。

- 技能用例（SC-SKILL-04-01/02）：实施前复跑 2 例 ERR_ASSERTION；实施后 `node --test
  scripts/tests/bin/commands/skill-eslint-wording-req-20261116-002.test.mjs` 退出 0，2/2 通过
- 页面回归：`node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs` 退出 0，9/9 通过
- 夹具直跑：`node --test scripts/tests/lib/fixtures/coverage-rule-attribution.fixture.mjs` 退出 0，1/1 通过
- 夹具覆盖率直跑：加 `--experimental-test-coverage` 与 `**/node_modules/**`、litenvi-node 根
  排除项，退出 0，1/1；原生表含 atb-eslint-plugin 目录与 no-silent-catch.mjs、
  no-out-of-level-access.mjs、eslint.config.mjs 行覆盖数据，无 litenvi-node 条目
- SPEC-03 导入核查：`import('litenvi-node/lite-cmd-eslint.mjs')` 输出 ERR_MODULE_NOT_FOUND
- 静态扫描：`npm run lint` 全范围退出 0，0 错误 0 警告，本单改动（两处技能文档）无新增诊断
