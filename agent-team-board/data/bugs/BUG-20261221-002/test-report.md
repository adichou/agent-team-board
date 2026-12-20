# 测试报告 — BUG-20261221-002 发布第⑦步合并 dev 到 main 发生冲突时只显示「git merge 失败：未提供错误信息」，看不到冲突文件

- 时间：2026-12-20T18:31:37.017Z
- 执行者：sess_subagent_agent_1b9ded87-0818-4f84-8c76-6fd45b1d41f4
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-002
- 上报时工作区 HEAD：3f4f9f25e0af380aa91b799515d9fe5ba44bc28b

（未填写）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T19:12:57.435Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-002 · cb8596c728369b74c321b6d7bbfa79f0ea015a3b · `npm run lint` · 通过（退出码 0）
- 2026-12-20T19:14:54.544Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-002 · cb8596c728369b74c321b6d7bbfa79f0ea015a3b · `node --test --test-name-pattern ^(?:SC-01 合并冲突时错误信息列出冲突文件且 main 不动|SC-02 冲突文件很多时列出前若干个并写明总数)$ scripts/tests/ui/build/release-merge-conflict-bug-20261221-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合并冲突时错误信息列出冲突文件且 main 不动
ok 2 - SC-02 冲突文件很多时列出前若干个并写明总数
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T19:14:56.308Z · /Users/adichou/Documents/src/agent-team-board · af01489af38163818ce76bcdea18909827618eb3 · `node --test --test-name-pattern ^(?:SC-01 合并冲突时错误信息列出冲突文件且 main 不动|SC-02 冲突文件很多时列出前若干个并写明总数)$ scripts/tests/ui/build/release-merge-conflict-bug-20261221-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 合并冲突时错误信息列出冲突文件且 main 不动
ok 2 - SC-02 冲突文件很多时列出前若干个并写明总数
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-002/1797793977268-f7951d12`。
