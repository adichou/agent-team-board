# 测试报告 — REQ-20261218-005 技术栈单文件接入：lintest-info 统一 lint 与测试命令模板

- 时间：2026-12-17T23:51:23.739Z
- 执行者：zcode-dev-d7
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-005
- 上报时工作区 HEAD：69aa631a1405594809380ed641a20e4398c0530d

复工收口（run-20261218-1206）：实现未重做，停放现场完好。认领同步冲突已解（package.json exports 两侧并集：REQ-002 栈骨架三条 + 本单 lintest-info 三条）。按人工授权（hold q1/q2「并入本单 doc 组」）处理主仓两文件：AGENTS.md 未提交版与本分支版逐字一致；stack-support.md 33/66 行人工措辞改动逐字并入分支版形成并集，两文件主仓脏态恢复为 HEAD 由 doc 组落账承载，其余主仓改动未碰。验证：npm run lint 0 错 0 警；本单关联用例 6/6 绿；迁移涉及调用方回归 12 文件 104 例全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-17T23:51:57.777Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-005 · 69aa631a1405594809380ed641a20e4398c0530d · `npm run lint` · 通过（退出码 0）
- 2026-12-17T23:53:23.055Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261218-005 · 69aa631a1405594809380ed641a20e4398c0530d · `node --test --test-name-pattern ^(?:SC-01 JS 模板生成单条、整文件与 lint→全量命令|SC-02 parseResults 从真实 TAP 解析执行记录且零匹配为空|SC-05 Swift 模板按插件声明切换且过滤实参为字面量|SC-04 覆盖率模板用内置默认命令不依赖清单脚本|SC-03 TS 运行器按声明优先推导且缺 tsx 时点名原因|SC-06 模板转义方法名并拒绝项目根外路径)$ scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 JS 模板生成单条、整文件与 lint→全量命令
ok 2 - SC-02 parseResults 从真实 TAP 解析执行记录且零匹配为空
ok 3 - SC-03 TS 运行器按声明优先推导且缺 tsx 时点名原因
ok 4 - SC-04 覆盖率模板用内置默认命令不依赖清单脚本
ok 5 - SC-05 Swift 模板按插件声明切换且过滤实参为字面量
ok 6 - SC-06 模板转义方法名并拒绝项目根外路径
````


## 合回后复验

- 2026-12-17T23:53:23.925Z · /Users/adichou/Documents/src/agent-team-board · 70219f648ea2bf610ed74e7a20032c633cfbcc9b · `npm install` · 通过（退出码 0）

- 2026-12-17T23:53:24.455Z · /Users/adichou/Documents/src/agent-team-board · 70219f648ea2bf610ed74e7a20032c633cfbcc9b · `node --test --test-name-pattern ^(?:SC-01 JS 模板生成单条、整文件与 lint→全量命令|SC-02 parseResults 从真实 TAP 解析执行记录且零匹配为空|SC-05 Swift 模板按插件声明切换且过滤实参为字面量|SC-04 覆盖率模板用内置默认命令不依赖清单脚本|SC-03 TS 运行器按声明优先推导且缺 tsx 时点名原因|SC-06 模板转义方法名并拒绝项目根外路径)$ scripts/tests/bin/stack/lintest-info-req-20261218-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 JS 模板生成单条、整文件与 lint→全量命令
ok 2 - SC-02 parseResults 从真实 TAP 解析执行记录且零匹配为空
ok 3 - SC-03 TS 运行器按声明优先推导且缺 tsx 时点名原因
ok 4 - SC-04 覆盖率模板用内置默认命令不依赖清单脚本
ok 5 - SC-05 Swift 模板按插件声明切换且过滤实参为字面量
ok 6 - SC-06 模板转义方法名并拒绝项目根外路径
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261218-005/1797551517672-465333cf`。
