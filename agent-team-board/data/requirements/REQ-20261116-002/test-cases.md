# 清理与迁移的验证依据

本次涉及一个看板页面用例、一条覆盖率执行夹具、litenvi-node 的原生对照套件，以及插件既有规则与配置测试。

## 覆盖率归属保持不变

- SC-CASES-TAB-07：仍从真实页面生成覆盖率报告，核验原生覆盖率表、真实插件源码目录与规则文件行覆盖数据、报告持久化、仅报告文件的 Git 留痕和页面预览。全部现有断言保留，仅迁移夹具装配。
- coverage-rule.fixture.mjs：以真实配置检查内存项目的合法源码，断言零诊断；追加空 catch 违规输入，确认引擎与真实规则实际执行并报告 swallowedError。原来的命令退出码、管道 JSON 与临时配置断言随命令接口退役，改为直接检查引擎诊断。
- 合法输入改为 console.log(1)，避免旧夹具未被消费的 value 导出触发现已启用的死导出规则；不放宽任何规则或忽略范围。

## 模块退役范围

lite-cmd-eslint.test.mjs、lite-cmd-eslint-no-restricted-syntax.test.mjs、helper 与六个专属夹具，以及 native-reference.test.mjs 的 ESLint 专属对照随能力下线移除。这是用户明确要求的功能退役，不是以删除失败用例换取通过。其他模块用例保留，尤其将 Git 对照所用的共享仓库路径移入 native-reference.test.mjs，避免引用已删除 helper。

## 验证命令与范围

- litenvi-node：npm run lint、npm test；确认 Git、Node、文件系统与原生对照等保留能力不受影响。
- atb-eslint-plugin：npm test（含 lint）；只清除已退役模块的装配映射。
- 看板：npm run lint；node --test scripts/tests/requirements/fixtures/coverage-rule.fixture.mjs；node --test scripts/tests/requirements/req-detail-testcase.test.mjs。当前 litenvi 已启用，按仓库规则运行关联用例，无需运行看板全量。
- 覆盖率：真实夹具通过 node --test --experimental-test-coverage 执行，并由 SC-CASES-TAB-07 验证页面生成的报告；不以只加载规则文件冒充规则执行。
