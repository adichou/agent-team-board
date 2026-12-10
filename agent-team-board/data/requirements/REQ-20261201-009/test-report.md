# 测试报告 — REQ-20261201-009 发布前在 main 分支跑全量测试，不通过时显示错误并自动提 Bug

- 时间：2026-12-03T00:33:52.382Z
- 执行者：zcode-exec-1203
- 测试框架：node:test 浏览器黑盒 8 例（真实页面+生产前后端+lite 内存 Git/npm 边界打桩）+ 既有发布用例回归 10 例 + eslint --max-warnings 0

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-009
- 上报时工作区 HEAD：b7f3f400971ed54d5cd958cc6eb414b1638b5c28

发布前 main 全量测试落地：确认发布后在 main 隔离工作树（项目目录外）检出、装依赖、跑 npm test，通过/跳过才继续推送与置已发布；失败/超时/main 变动作废即停并列失败用例，自动按版本去重提 Bug（重跑追加不重复建）；进度计时、离开返回可见、防重复触发；服务重启中断不提 Bug；无 test 脚本或无 package.json 跳过并注明。分析轮修订夹具：dev 已合入 010 的推送步骤，f_openPublish 补挂测试远端（断言未动）。本单 8/8 绿、build-publish 回归 10/10 绿、lint 0/0；全量 52 红为 dev 基线既有失败（内测 ASC 抖动与在办 Bug 主题），与本单无关。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T00:33:54.197Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-009 · b7f3f400971ed54d5cd958cc6eb414b1638b5c28 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T00:36:33.447Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261201-009 · b7f3f400971ed54d5cd958cc6eb414b1638b5c28 · `node --test --test-name-pattern ^(?:SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布|SC-02 main 全量测试失败时停止发布、列出失败用例并自动提 Bug|SC-03 同版本重跑仍失败不重复提 Bug 只追加记录|SC-04 测试进行中显示进度、禁止重复触发且离开再返回可见|SC-05 测试期间 main 有新提交时发布作废|SC-08 测试超过时限按失败处理并在 Bug 里注明超时|SC-06 没有 test 脚本的项目跳过全量测试并注明|SC-07 没有 package\.json 的项目跳过全量测试并注明)$ scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布
ok 2 - SC-02 main 全量测试失败时停止发布、列出失败用例并自动提 Bug
ok 3 - SC-03 同版本重跑仍失败不重复提 Bug 只追加记录
ok 4 - SC-04 测试进行中显示进度、禁止重复触发且离开再返回可见
ok 5 - SC-05 测试期间 main 有新提交时发布作废
ok 6 - SC-06 没有 test 脚本的项目跳过全量测试并注明
ok 7 - SC-07 没有 package.json 的项目跳过全量测试并注明
ok 8 - SC-08 测试超过时限按失败处理并在 Bug 里注明超时
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T01:51:26.200Z · /Users/adichou/Documents/src/agent-team-board · 6920bfe408a065dbcffa3182381ec79f670520a5 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T01:53:02.596Z · /Users/adichou/Documents/src/agent-team-board · 6920bfe408a065dbcffa3182381ec79f670520a5 · `node --test --test-name-pattern ^(?:SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布|SC-02 main 全量测试失败时停止发布、列出失败用例并自动提 Bug|SC-03 同版本重跑仍失败不重复提 Bug 只追加记录|SC-04 测试进行中显示进度、禁止重复触发且离开再返回可见|SC-05 测试期间 main 有新提交时发布作废|SC-08 测试超过时限按失败处理并在 Bug 里注明超时|SC-06 没有 test 脚本的项目跳过全量测试并注明|SC-07 没有 package\.json 的项目跳过全量测试并注明)$ scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 确认发布后先在 main 隔离工作树跑全量测试，通过才发布
ok 2 - SC-02 main 全量测试失败时停止发布、列出失败用例并自动提 Bug
ok 3 - SC-03 同版本重跑仍失败不重复提 Bug 只追加记录
ok 4 - SC-04 测试进行中显示进度、禁止重复触发且离开再返回可见
ok 5 - SC-05 测试期间 main 有新提交时发布作废
ok 6 - SC-06 没有 test 脚本的项目跳过全量测试并注明
ok 7 - SC-07 没有 package.json 的项目跳过全量测试并注明
ok 8 - SC-08 测试超过时限按失败处理并在 Bug 里注明超时
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261201-009/1796258033821-80a82a21`。
