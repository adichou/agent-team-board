# 测试报告 — REQ-20261124-004 下线详情页「批量执行设置」的依赖与 Codex 本项模型，并在原位置增加代码检视报告摘要区

- 时间：2026-12-01T15:26:12.919Z
- 执行者：zcode-dev-loop-1201
- 测试框架：node:test + playwright（lite 链黑盒：真实页面 / 真实 atb CLI / 公开 HTTP）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-004
- 上报时工作区 HEAD：a1a5b231defae16eeed54026bd95006c00d91152

下线详情页「批量执行设置」（依赖与本项 Codex 模型）：删除整块 UI、条目策略接口按未知接口 404、policies.json 停用（初始化不再新建、旧文件初始化时删除）、AI 开发领取与 Codex 派发不再检查依赖、运行模型只取项目设置；原位置新增「代码检视报告摘要」区，与「代码检视」页签同源渲染（同一份 dev-changes/coverage 报告），摘要区按钮效果与页签一致、生成中两处按钮同步禁用、任一处重新生成另一处随之更新；中英文文案同步删除/新增。本轮为停放工作区复工收口：lint 全部 22 个改动文件零诊断，登记 15 条用例全绿（retire-batch-settings 8、retire-dep-blocked 2、dispatch-scheduling 8、batch-lifecycle 7、batch-commit-confirm 10 文件级全绿），i18n-wiring 4 例通过；无新增用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-01T15:26:13.316Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-004 · a1a5b231defae16eeed54026bd95006c00d91152 · `npm run lint` · 通过（退出码 0）
- 2026-12-01T15:27:54.323Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-004 · a1a5b231defae16eeed54026bd95006c00d91152 · `node --test --test-name-pattern ^(?:SC-01 详情页不再出现批量执行设置|SC-02 条目策略接口按未知接口返回|SC-03 派发目录初始化不再新建策略文件|SC-04 旧策略文件在初始化时被删除|SC-05 检视报告摘要区与页签内容一致|SC-06 摘要区按钮与页签按钮效果相同|SC-07 未生成报告时从摘要区生成并就地填入|SC-08 重新生成后摘要区与页签同步更新)$ scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 详情页不再出现批量执行设置
ok 2 - SC-02 条目策略接口按未知接口返回
ok 3 - SC-03 派发目录初始化不再新建策略文件
ok 4 - SC-04 旧策略文件在初始化时被删除
ok 5 - SC-05 检视报告摘要区与页签内容一致
ok 6 - SC-06 摘要区按钮与页签按钮效果相同
ok 7 - SC-07 未生成报告时从摘要区生成并就地填入
ok 8 - SC-08 重新生成后摘要区与页签同步更新
````

- 2026-12-01T15:27:59.123Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-004 · a1a5b231defae16eeed54026bd95006c00d91152 · `node --test --test-name-pattern ^(?:SC-BATCH-03 存量依赖条目照常进入批次)$ scripts/tests/ui/batch/batch-lifecycle.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BATCH-03 存量依赖条目照常进入批次
````

- 2026-12-01T15:28:00.752Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-004 · a1a5b231defae16eeed54026bd95006c00d91152 · `node --test --test-name-pattern ^(?:SC-D02 存量依赖记录不再阻止领取后续条目|SC-D09 存量依赖条目按队列顺序照常可领)$ scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-D02 存量依赖记录不再阻止领取后续条目
ok 2 - SC-D09 存量依赖条目按队列顺序照常可领
````

- 2026-12-01T15:28:02.550Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-004 · a1a5b231defae16eeed54026bd95006c00d91152 · `node --test --test-name-pattern ^(?:SC-09 AI 开发面板不再提受依赖阻塞|SC-10 批次命令输出不再提依赖受阻)$ scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 AI 开发面板不再提受依赖阻塞
ok 2 - SC-10 批次命令输出不再提依赖受阻
````

- 2026-12-01T15:28:04.447Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-004 · a1a5b231defae16eeed54026bd95006c00d91152 · `node --test --test-name-pattern ^(?:SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目|SC-11 存量本项模型不生效运行模型只取项目设置)$ scripts/tests/ui/tasks/dispatch-scheduling.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目
ok 2 - SC-11 存量本项模型不生效运行模型只取项目设置
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-01T15:28:08.194Z · /Users/adichou/Documents/src/agent-team-board · c7c72aad717421a6b62d5ff9ec3942d3cb63daed · `node --test --test-name-pattern ^(?:SC-01 详情页不再出现批量执行设置|SC-02 条目策略接口按未知接口返回|SC-03 派发目录初始化不再新建策略文件|SC-04 旧策略文件在初始化时被删除|SC-05 检视报告摘要区与页签内容一致|SC-06 摘要区按钮与页签按钮效果相同|SC-07 未生成报告时从摘要区生成并就地填入|SC-08 重新生成后摘要区与页签同步更新)$ scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 详情页不再出现批量执行设置
ok 2 - SC-02 条目策略接口按未知接口返回
ok 3 - SC-03 派发目录初始化不再新建策略文件
ok 4 - SC-04 旧策略文件在初始化时被删除
ok 5 - SC-05 检视报告摘要区与页签内容一致
ok 6 - SC-06 摘要区按钮与页签按钮效果相同
ok 7 - SC-07 未生成报告时从摘要区生成并就地填入
ok 8 - SC-08 重新生成后摘要区与页签同步更新
````

- 2026-12-01T15:28:13.101Z · /Users/adichou/Documents/src/agent-team-board · c7c72aad717421a6b62d5ff9ec3942d3cb63daed · `node --test --test-name-pattern ^(?:SC-BATCH-03 存量依赖条目照常进入批次)$ scripts/tests/ui/batch/batch-lifecycle.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BATCH-03 存量依赖条目照常进入批次
````

- 2026-12-01T15:28:15.064Z · /Users/adichou/Documents/src/agent-team-board · c7c72aad717421a6b62d5ff9ec3942d3cb63daed · `node --test --test-name-pattern ^(?:SC-D02 存量依赖记录不再阻止领取后续条目|SC-D09 存量依赖条目按队列顺序照常可领)$ scripts/tests/ui/batch/batch-commit-confirm-continue-req-20261129-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-D02 存量依赖记录不再阻止领取后续条目
ok 2 - SC-D09 存量依赖条目按队列顺序照常可领
````

- 2026-12-01T15:28:17.157Z · /Users/adichou/Documents/src/agent-team-board · c7c72aad717421a6b62d5ff9ec3942d3cb63daed · `node --test --test-name-pattern ^(?:SC-09 AI 开发面板不再提受依赖阻塞|SC-10 批次命令输出不再提依赖受阻)$ scripts/tests/ui/batch/retire-dep-blocked-req-20261124-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-09 AI 开发面板不再提受依赖阻塞
ok 2 - SC-10 批次命令输出不再提依赖受阻
````

- 2026-12-01T15:28:19.443Z · /Users/adichou/Documents/src/agent-team-board · c7c72aad717421a6b62d5ff9ec3942d3cb63daed · `node --test --test-name-pattern ^(?:SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目|SC-11 存量本项模型不生效运行模型只取项目设置)$ scripts/tests/ui/tasks/dispatch-scheduling.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-DISPATCH-21 选单最旧优先且存量依赖不再排除条目
ok 2 - SC-11 存量本项模型不生效运行模型只取项目设置
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261124-004/1796138773130-5beea6c1`。
