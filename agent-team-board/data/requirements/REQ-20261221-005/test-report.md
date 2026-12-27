# 测试报告 — REQ-20261221-005 公共接口清单与一致性规则：新建 arch 目录，用 lint 保证清单、路由导出、栈对象三者一致

- 时间：2026-12-21T15:05:57.077Z
- 执行者：dev-14
- 测试框架：Node.js（node:test + ESLint 真实引擎；v2 口径：npm run lint + 本单关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-005
- 上报时工作区 HEAD：7b30abc2103a8bc4427edc216fa60934977a33e9

按 19 条已确认红灯用例实施，无新增用例：①清单沿用分析轮对象口径草稿 arch/stack-public-api.json（SC-01～03 实现前已绿）；②新增一致性规则 atb-local/stack-api-manifest-consistency（espree 静态核对清单/门面导出/i_stackOf 装配三方一致，原门禁的版本/必选/扩展名三项检查迁入，版本沿再导出链解析，插件读盘走 lite-fs 门面），eslint.config.mjs 以 error 接线 scripts/lib/stack-support/；③删除 atb.mjs 启动门禁（三符号、三调用点、i_stackOf 导入及注释），f_ROUTE_LANGUAGES 按规格保留；④指南第一节改「新增三步＋在 arch/ 清单里登记＋由 lint 在开发期检查＋命名约定（裸名、同一能力不同语言同名）」，第七节加接口变更流程约定，lang-router 头注释、atb-refine/atb-dev 两技能、AGENTS.md/AGENTS_en.md 同步补约定，分发文档无条目编号。验证：npm run lint 0 错 0 警；红灯基线实测（7+9 红）后本单 4 个测试文件 22 例全绿，护栏完好仓库零诊断；受影响既有用例（code-parser-req-20261218-004、SC-PACK-01 打包守护等）合计 37 例全绿。dry-run 提示的 1 个未登记用例是分析轮所写护栏（用例文档已注明护栏不登记），非开发新增。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-21T16:16:34.152Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-005 · 74dff696a65f35772b414e21cec550a04be8d793 · `npm run lint` · 通过（退出码 0）
- 2026-12-21T16:18:25.153Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-005 · 74dff696a65f35772b414e21cec550a04be8d793 · `node --test --test-name-pattern ^(?:REQ-20261221-005 SC-01 清单存在且导出清单与门面实际导出一致|REQ-20261221-005 SC-02 每种语言的分组与方法覆盖实际装配|REQ-20261221-005 SC-03 必选标记与现行必选方法表一致|REQ-20261221-005 SC-04 一致性规则以 error 级接线到栈目录|REQ-20261221-005 SC-05 多导出一个函数被一致性规则报错|REQ-20261221-005 SC-06 少导出一个函数被一致性规则报错|REQ-20261221-005 SC-07 多装配一个方法被一致性规则报错|REQ-20261221-005 SC-08 少装配必选方法被一致性规则报错|REQ-20261221-005 SC-09 版本号改坏被一致性规则报错|REQ-20261221-005 SC-10 两个语言声明同一扩展名被一致性规则报错)$ scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - REQ-20261221-005 SC-01 清单存在且导出清单与门面实际导出一致
ok 2 - REQ-20261221-005 SC-02 每种语言的分组与方法覆盖实际装配
ok 3 - REQ-20261221-005 SC-03 必选标记与现行必选方法表一致
ok 4 - REQ-20261221-005 SC-04 一致性规则以 error 级接线到栈目录
ok 5 - REQ-20261221-005 SC-05 多导出一个函数被一致性规则报错
ok 6 - REQ-20261221-005 SC-06 少导出一个函数被一致性规则报错
ok 7 - REQ-20261221-005 SC-07 多装配一个方法被一致性规则报错
ok 8 - REQ-20261221-005 SC-08 少装配必选方法被一致性规则报错
ok 9 - REQ-20261221-005 SC-09 版本号改坏被一致性规则报错
ok 10 - REQ-20261221-005 SC-10 两个语言声明同一扩展名被一致性规则报错
````

- 2026-12-21T16:18:27.289Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-005 · 74dff696a65f35772b414e21cec550a04be8d793 · `node --test --test-name-pattern ^(?:REQ-20261221-005 SC-11 命令入口不再含启动门禁符号)$ scripts/tests/bin/commands/stack-gate-retire-req-20261221-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - REQ-20261221-005 SC-11 命令入口不再含启动门禁符号
````

- 2026-12-21T16:18:27.540Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-005 · 74dff696a65f35772b414e21cec550a04be8d793 · `node --test --test-name-pattern ^(?:REQ-20261221-005 SC-13 指南新增步骤改为 arch 清单登记|REQ-20261221-005 SC-16 指南写明对外方法命名约定|REQ-20261221-005 SC-17 lang-router 头注释写明命名约定|REQ-20261221-005 SC-18 指南写明接口变更流程约定|REQ-20261221-005 SC-19 两份技能写明接口变更流程约定|REQ-20261221-005 SC-20 根 AGENTS 中英文版写明接口变更流程约定)$ scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - REQ-20261221-005 SC-13 指南新增步骤改为 arch 清单登记
ok 2 - REQ-20261221-005 SC-16 指南写明对外方法命名约定
ok 3 - REQ-20261221-005 SC-17 lang-router 头注释写明命名约定
ok 4 - REQ-20261221-005 SC-18 指南写明接口变更流程约定
ok 5 - REQ-20261221-005 SC-19 两份技能写明接口变更流程约定
ok 6 - REQ-20261221-005 SC-20 根 AGENTS 中英文版写明接口变更流程约定
````

- 2026-12-21T16:18:28.317Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261221-005 · 74dff696a65f35772b414e21cec550a04be8d793 · `node --test --test-name-pattern ^(?:SC-02 指南按新结构先讲栈目录要新增哪些文件|SC-03 指南写明栈文件契约必读规则)$ scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 指南按新结构先讲栈目录要新增哪些文件
ok 2 - SC-03 指南写明栈文件契约必读规则
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-21T16:18:29.405Z · /Users/adichou/Documents/src/agent-team-board · 4aeb81d25ff5372c2ac481155752786fab406147 · `node --test --test-name-pattern ^(?:REQ-20261221-005 SC-01 清单存在且导出清单与门面实际导出一致|REQ-20261221-005 SC-02 每种语言的分组与方法覆盖实际装配|REQ-20261221-005 SC-03 必选标记与现行必选方法表一致|REQ-20261221-005 SC-04 一致性规则以 error 级接线到栈目录|REQ-20261221-005 SC-05 多导出一个函数被一致性规则报错|REQ-20261221-005 SC-06 少导出一个函数被一致性规则报错|REQ-20261221-005 SC-07 多装配一个方法被一致性规则报错|REQ-20261221-005 SC-08 少装配必选方法被一致性规则报错|REQ-20261221-005 SC-09 版本号改坏被一致性规则报错|REQ-20261221-005 SC-10 两个语言声明同一扩展名被一致性规则报错)$ scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - REQ-20261221-005 SC-01 清单存在且导出清单与门面实际导出一致
ok 2 - REQ-20261221-005 SC-02 每种语言的分组与方法覆盖实际装配
ok 3 - REQ-20261221-005 SC-03 必选标记与现行必选方法表一致
ok 4 - REQ-20261221-005 SC-04 一致性规则以 error 级接线到栈目录
ok 5 - REQ-20261221-005 SC-05 多导出一个函数被一致性规则报错
ok 6 - REQ-20261221-005 SC-06 少导出一个函数被一致性规则报错
ok 7 - REQ-20261221-005 SC-07 多装配一个方法被一致性规则报错
ok 8 - REQ-20261221-005 SC-08 少装配必选方法被一致性规则报错
ok 9 - REQ-20261221-005 SC-09 版本号改坏被一致性规则报错
ok 10 - REQ-20261221-005 SC-10 两个语言声明同一扩展名被一致性规则报错
````

- 2026-12-21T16:18:38.241Z · /Users/adichou/Documents/src/agent-team-board · 4aeb81d25ff5372c2ac481155752786fab406147 · `node --test --test-name-pattern ^(?:REQ-20261221-005 SC-11 命令入口不再含启动门禁符号)$ scripts/tests/bin/commands/stack-gate-retire-req-20261221-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - REQ-20261221-005 SC-11 命令入口不再含启动门禁符号
````

- 2026-12-21T16:18:39.100Z · /Users/adichou/Documents/src/agent-team-board · 4aeb81d25ff5372c2ac481155752786fab406147 · `node --test --test-name-pattern ^(?:REQ-20261221-005 SC-13 指南新增步骤改为 arch 清单登记|REQ-20261221-005 SC-16 指南写明对外方法命名约定|REQ-20261221-005 SC-17 lang-router 头注释写明命名约定|REQ-20261221-005 SC-18 指南写明接口变更流程约定|REQ-20261221-005 SC-19 两份技能写明接口变更流程约定|REQ-20261221-005 SC-20 根 AGENTS 中英文版写明接口变更流程约定)$ scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs` · 失败（退出码 1）

````text
ok 1 - REQ-20261221-005 SC-13 指南新增步骤改为 arch 清单登记
ok 2 - REQ-20261221-005 SC-16 指南写明对外方法命名约定
ok 3 - REQ-20261221-005 SC-17 lang-router 头注释写明命名约定
ok 4 - REQ-20261221-005 SC-18 指南写明接口变更流程约定
ok 5 - REQ-20261221-005 SC-19 两份技能写明接口变更流程约定
not ok 6 - REQ-20261221-005 SC-20 根 AGENTS 中英文版写明接口变更流程约定
````

- 2026-12-21T16:18:43.460Z · /Users/adichou/Documents/src/agent-team-board · 4aeb81d25ff5372c2ac481155752786fab406147 · `node --test --test-name-pattern ^(?:SC-02 指南按新结构先讲栈目录要新增哪些文件|SC-03 指南写明栈文件契约必读规则)$ scripts/tests/bin/commands/stack-support-dist-req-20261218-010.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 指南按新结构先讲栈目录要新增哪些文件
ok 2 - SC-03 指南写明栈文件契约必读规则
````


已合回，复验失败：关联用例未通过（1 条）：REQ-20261221-005 SC-20 根 AGENTS 中英文版写明接口变更流程约定；'AGENTS.md 应写明「新增、修改、删除公共接口」的约定范围'

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261221-005/1797869793935-75147562`。
