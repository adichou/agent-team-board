# 工作区验证记录

本次清理和迁移已经完成。该记录说明实际执行结果，不代替 atb report 的状态收口。

## 已完成的变更

- 看板覆盖率夹具改为官方 Linter 执行真实根配置，项目输入仍放内存卷；合法样例零诊断，空 catch 精确检出。覆盖率页面原有报告、Git 留痕与展示断言全部保留。
- 删除内存 ESLint 命令、两份专属测试、helper、六个专属夹具与原生对照中的 ESLint 专属场景；Git 对照的仓库根常量独立保留。
- 删除看板临时 ESLint 配置 helper 与复制接线，清理插件的装配映射和 litenvi-node 的现行文档、技能、模块地图及失去消费者的包内作用域查询入口。
- 保留真实 ESLint 开发依赖及项目自身的 lint 命令，不调整规则、忽略范围或扫描配置。

## 实测结果

| 范围 | 命令 | 结果 |
| --- | --- | --- |
| litenvi-node 保留能力全量 | npm test | 261 个用例全部通过 |
| 插件全量与静态检查 | npm test（含 pretest lint） | 279 个用例全部通过，lint 通过 |
| 看板测试用例与覆盖率页面 | node --test scripts/tests/requirements/req-detail-testcase.test.mjs | 7 个用例全部通过，含 SC-CASES-TAB-07 |
| 覆盖率执行夹具 | node --test scripts/tests/requirements/fixtures/coverage-rule.fixture.mjs | 通过 |
| 覆盖率真实归属 | 上述夹具加 --experimental-test-coverage | 通过，报告含真实 atb-eslint-plugin 目录、no-out-of-level-access.mjs 与 no-silent-catch.mjs |
| 看板静态检查 | npm run lint | 651 个既存错误，和改动前诊断一致，无新增 |
| litenvi-node 静态检查 | npm run lint（测试结束后单独运行） | 6 个既存错误；改动前为 17 个，无新增，退役资产清理消除 11 个 |

litenvi-node 剩余 lint 涉及 i-http-transport 的 i_createClient、两个命令测试的未使用导入，以及原生对照中的三个已有导出；看板剩余 lint 来自其他在途代码。未修改这些无关实现，也未放宽静态检查。

清理前直接执行覆盖率夹具失败：旧的 export const value 同时触发访问级别和死导出规则。已按本条目 test-cases.md 记录的依据改用合法输入，并增加真实规则必须检出的反例。

## 收口状态

看板处于 subcutaneous-refact 特性分支，本次按免锁源码写入例外实施；条目仍为 submitted。执行 atb report REQ-20261116-002 被拒，原因为只有 in-progress 条目可上报。未改变人工专属状态，未将本次源码提交或推送。

atb commit log 目前只有系统创建条目的文档提交 84c4e89c64。源代码与本轮文档变更留在三个工作区，不能描述为已收口或待测试状态。

调试日志保存在本地 /tmp 下，前缀为 atb-eslint-cleanup、litenvi-eslint-cleanup 和 plugin-eslint-cleanup。看板已开启 litenvi，本次按关联范围验证，未运行看板全量测试。
