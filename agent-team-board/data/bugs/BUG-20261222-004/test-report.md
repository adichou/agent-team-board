# 测试报告 — BUG-20261222-004 复验收口与看板交互场景测试失败 9 条待排查

- 时间：2026-12-22T15:35:24.586Z
- 执行者：dev-atb-23
- 测试框架：node:test + Playwright

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-004
- 上报时工作区 HEAD：a32044d6283011cb22a9a0efe9a7d9ab835fa902

复工复核：按分析轮落定的基线核对现现场（不重做实施）。验证：npm run lint 0 错误 0 警告（未改规则配置）；node --test root-doc-delete-reverify-bug-20261221-006.test.mjs 4 条全 ok 退出码 0；node --test project-init.test.mjs 3 条全 ok 退出码 0（含 SC-PROJECT-24）。断言修订归因引入来源 BUG-20261221-008（根文档收口默认值翻转使 4 条收口用例旧断言过时）与 BUG-20261220-019（后台重建预算使单拍收敛断言冲突）；业务源码零改动；已消除的 4 条历史失败不回填（EXPECT-03）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-23T00:20:43.289Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-004 · dd2fde9c13cb15d6be0ccea6c221e5465a71a39b · `npm run lint` · 通过（退出码 0）
- 2026-12-23T00:22:24.837Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-004 · dd2fde9c13cb15d6be0ccea6c221e5465a71a39b · `node --test --test-name-pattern ^(?:SC-01 删除随文档组进 dev，收口一次完成|SC-02 复验失败时文档组提交不回滚，现场保留可重试|SC-03 重试收口幂等复验通过并完成清理|SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理)$ scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 删除随文档组进 dev，收口一次完成
ok 2 - SC-02 复验失败时文档组提交不回滚，现场保留可重试
ok 3 - SC-03 重试收口幂等复验通过并完成清理
ok 4 - SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理
````

- 2026-12-23T00:22:25.546Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261222-004 · dd2fde9c13cb15d6be0ccea6c221e5465a71a39b · `node --test --test-name-pattern ^(?:SC-PROJECT-24 提交索引轮询联动与签名剪枝)$ scripts/tests/ui/project/project-init.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PROJECT-24 提交索引轮询联动与签名剪枝
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-23T00:22:27.715Z · /Users/adichou/Documents/src/agent-team-board · 865cccc28dc0b0492e8f7def5fbb5ed7c35a1ddb · `node --test --test-name-pattern ^(?:SC-01 删除随文档组进 dev，收口一次完成|SC-02 复验失败时文档组提交不回滚，现场保留可重试|SC-03 重试收口幂等复验通过并完成清理|SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理)$ scripts/tests/bin/agent/root-doc-delete-reverify-bug-20261221-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 删除随文档组进 dev，收口一次完成
ok 2 - SC-02 复验失败时文档组提交不回滚，现场保留可重试
ok 3 - SC-03 重试收口幂等复验通过并完成清理
ok 4 - SC-04 dev 前进后在当前 dev 上重新复验通过并完成清理
````

- 2026-12-23T00:22:32.086Z · /Users/adichou/Documents/src/agent-team-board · 865cccc28dc0b0492e8f7def5fbb5ed7c35a1ddb · `node --test --test-name-pattern ^(?:SC-PROJECT-24 提交索引轮询联动与签名剪枝)$ scripts/tests/ui/project/project-init.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-PROJECT-24 提交索引轮询联动与签名剪枝
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261222-004/1797985243120-0320a6b6`。
