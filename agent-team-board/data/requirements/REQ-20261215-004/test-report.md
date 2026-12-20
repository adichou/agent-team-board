# 测试报告 — REQ-20261215-004 发布模块整体流程优化：版本计划按版本号组织，稳定性驱动发布检查，清单对比后一键发布

- 时间：2026-12-16T06:14:50.177Z
- 执行者：dev-main
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-004
- 上报时工作区 HEAD：232386934da26e0b2c02dfee854fa409aa0010cc

合回冲突解决后重新上报：dev 并行修订的两个旧机制用例文件（build-publish 的 BUG-20261216-003 弹窗 DOM 适配、build-i18n 的 BUG-20261216-002 锚点竞态修订）断言对象均随 SPEC-20 等已确认规格删除的旧界面淘汰，处置逐条登记 test-cases.md；其中「发布在途防重复发起」业务保障在新流程存活，新登记携带用例 SC-06（release-info-tabs testPublishStartBusyGuard）钉住新页面契约，用例统计 22→23。冲突以合并提交 fc24d0371 收尾。本轮复验：npm run lint 0 错误 0 警告；本单 6 文件 23 例并行全绿；新增页面用例单跑 5 轮全过；ui/build 全族并行 12 文件 38 例全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T06:27:29.661Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-004 · acafa9ce999c5a32bc20b35a54f81f56865ab4da · `npm run lint` · 通过（退出码 0）
- 2026-12-16T06:28:50.494Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-004 · acafa9ce999c5a32bc20b35a54f81f56865ab4da · `node --test --test-name-pattern ^(?:SC-01 只填版本号创建且范围自动为已合入条目|SC-02 变更记录按版本号取 CHANGELOG 且缺失时标记未生成)$ scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 只填版本号创建且范围自动为已合入条目
ok 2 - SC-02 变更记录按版本号取 CHANGELOG 且缺失时标记未生成
````

- 2026-12-16T06:28:51.461Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-004 · acafa9ce999c5a32bc20b35a54f81f56865ab4da · `node --test --test-name-pattern ^(?:SC-01 版本页签显示编号与版本号|SC-02 四个页签与基本信息字段|SC-05 变更记录引用展示与未生成提示|SC-03 未稳定显示不建议发布|SC-04 稳定显示可以准备发布|SC-06 发布启动在途防重复发起)$ scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 版本页签显示编号与版本号
ok 2 - SC-02 四个页签与基本信息字段
ok 3 - SC-03 未稳定显示不建议发布
ok 4 - SC-04 稳定显示可以准备发布
ok 5 - SC-05 变更记录引用展示与未生成提示
ok 6 - SC-06 发布启动在途防重复发起
````

- 2026-12-16T06:28:53.786Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-004 · acafa9ce999c5a32bc20b35a54f81f56865ab4da · `node --test --test-name-pattern ^(?:SC-01 一键发布按十三步顺序成功|SC-03 检查不通过停在第一步|SC-02 全量测试失败只重跑失败用例一次)$ scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 一键发布按十三步顺序成功
ok 2 - SC-02 全量测试失败只重跑失败用例一次
ok 3 - SC-03 检查不通过停在第一步
````

- 2026-12-16T06:28:54.811Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-004 · acafa9ce999c5a32bc20b35a54f81f56865ab4da · `node --test --test-name-pattern ^(?:SC-01 有进行中条目时版本未稳定|SC-02 待接受已合入已完成不影响稳定|SC-03 稳定性随状态变化重判定并落盘|SC-04 创建即稳定同样触发第 1 次|SC-05 不稳定变稳定触发第 1 次|SC-06 再次触发时序号递增|SC-07 第一次发布检查需求说明留痕|SC-08 第二次发布检查只针对新建 Bug)$ scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 有进行中条目时版本未稳定
ok 2 - SC-02 待接受已合入已完成不影响稳定
ok 3 - SC-03 稳定性随状态变化重判定并落盘
ok 4 - SC-04 创建即稳定同样触发第 1 次
ok 5 - SC-05 不稳定变稳定触发第 1 次
ok 6 - SC-06 再次触发时序号递增
ok 7 - SC-07 第一次发布检查需求说明留痕
ok 8 - SC-08 第二次发布检查只针对新建 Bug
````

- 2026-12-16T06:28:56.374Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-004 · acafa9ce999c5a32bc20b35a54f81f56865ab4da · `node --test --test-name-pattern ^(?:SC-01 清单对比按三类分组列出发布文件|SC-02 仅内部实现改动时三类均为空)$ scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 清单对比按三类分组列出发布文件
ok 2 - SC-02 仅内部实现改动时三类均为空
````

- 2026-12-16T06:28:57.298Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-004 · acafa9ce999c5a32bc20b35a54f81f56865ab4da · `node --test --test-name-pattern ^(?:SC-AUTH-01 发布步404配合whoami未登录被定性为凭证失效|SC-WEB-01 网页验证script启动失败给出包装命令提示)$ scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-AUTH-01 发布步404配合whoami未登录被定性为凭证失效
ok 2 - SC-WEB-01 网页验证script启动失败给出包装命令提示
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T06:28:59.035Z · /Users/adichou/Documents/src/agent-team-board · b1336ad304a978f493d190daaa2a3df198ed8160 · `node --test --test-name-pattern ^(?:SC-01 只填版本号创建且范围自动为已合入条目|SC-02 变更记录按版本号取 CHANGELOG 且缺失时标记未生成)$ scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 只填版本号创建且范围自动为已合入条目
ok 2 - SC-02 变更记录按版本号取 CHANGELOG 且缺失时标记未生成
````

- 2026-12-16T06:28:59.993Z · /Users/adichou/Documents/src/agent-team-board · b1336ad304a978f493d190daaa2a3df198ed8160 · `node --test --test-name-pattern ^(?:SC-01 版本页签显示编号与版本号|SC-02 四个页签与基本信息字段|SC-05 变更记录引用展示与未生成提示|SC-03 未稳定显示不建议发布|SC-04 稳定显示可以准备发布|SC-06 发布启动在途防重复发起)$ scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 版本页签显示编号与版本号
ok 2 - SC-02 四个页签与基本信息字段
ok 3 - SC-03 未稳定显示不建议发布
ok 4 - SC-04 稳定显示可以准备发布
ok 5 - SC-05 变更记录引用展示与未生成提示
ok 6 - SC-06 发布启动在途防重复发起
````

- 2026-12-16T06:29:02.374Z · /Users/adichou/Documents/src/agent-team-board · b1336ad304a978f493d190daaa2a3df198ed8160 · `node --test --test-name-pattern ^(?:SC-01 一键发布按十三步顺序成功|SC-03 检查不通过停在第一步|SC-02 全量测试失败只重跑失败用例一次)$ scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 一键发布按十三步顺序成功
ok 2 - SC-02 全量测试失败只重跑失败用例一次
ok 3 - SC-03 检查不通过停在第一步
````

- 2026-12-16T06:29:03.405Z · /Users/adichou/Documents/src/agent-team-board · b1336ad304a978f493d190daaa2a3df198ed8160 · `node --test --test-name-pattern ^(?:SC-01 有进行中条目时版本未稳定|SC-02 待接受已合入已完成不影响稳定|SC-03 稳定性随状态变化重判定并落盘|SC-04 创建即稳定同样触发第 1 次|SC-05 不稳定变稳定触发第 1 次|SC-06 再次触发时序号递增|SC-07 第一次发布检查需求说明留痕|SC-08 第二次发布检查只针对新建 Bug)$ scripts/tests/ui/build/release-stability-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 有进行中条目时版本未稳定
ok 2 - SC-02 待接受已合入已完成不影响稳定
ok 3 - SC-03 稳定性随状态变化重判定并落盘
ok 4 - SC-04 创建即稳定同样触发第 1 次
ok 5 - SC-05 不稳定变稳定触发第 1 次
ok 6 - SC-06 再次触发时序号递增
ok 7 - SC-07 第一次发布检查需求说明留痕
ok 8 - SC-08 第二次发布检查只针对新建 Bug
````

- 2026-12-16T06:29:04.984Z · /Users/adichou/Documents/src/agent-team-board · b1336ad304a978f493d190daaa2a3df198ed8160 · `node --test --test-name-pattern ^(?:SC-01 清单对比按三类分组列出发布文件|SC-02 仅内部实现改动时三类均为空)$ scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 清单对比按三类分组列出发布文件
ok 2 - SC-02 仅内部实现改动时三类均为空
````

- 2026-12-16T06:29:05.896Z · /Users/adichou/Documents/src/agent-team-board · b1336ad304a978f493d190daaa2a3df198ed8160 · `node --test --test-name-pattern ^(?:SC-AUTH-01 发布步404配合whoami未登录被定性为凭证失效|SC-WEB-01 网页验证script启动失败给出包装命令提示)$ scripts/tests/ui/build/release-publish-auth-req-20261215-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-AUTH-01 发布步404配合whoami未登录被定性为凭证失效
ok 2 - SC-WEB-01 网页验证script启动失败给出包装命令提示
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261215-004/1797402449481-a8c5882f`。
