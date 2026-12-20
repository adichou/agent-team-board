# 测试报告 — BUG-20261221-001 清单对比的「复制分析提示词」漏掉手动补充归类的文件：提示词不带手动声明，与页签显示不一致

- 时间：2026-12-20T18:40:41.836Z
- 执行者：sess_subagent_agent_ab5432da-b89d-4686-ad1a-1fa3f7fc86d9
- 测试框架：未填写

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-001
- 上报时工作区 HEAD：de7ace3c59ab59f488169881079398fc6df4e3b1

（未填写）

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T19:16:48.657Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-001 · b747bd5f267d98797725497ea801813d9ab64d6f · `npm run lint` · 通过（退出码 0）
- 2026-12-20T19:18:28.730Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261221-001 · b747bd5f267d98797725497ea801813d9ab64d6f · `node --test --test-name-pattern ^(?:SC-01 提示词清单带手动补充归类且与页签一致|SC-02 已发布版本提示词同样带手动补充归类)$ scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 提示词清单带手动补充归类且与页签一致
ok 2 - SC-02 已发布版本提示词同样带手动补充归类
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-20T19:18:30.507Z · /Users/adichou/Documents/src/agent-team-board · 153409d60d3f2b123dc6b5075df76cce34a9cac2 · `node --test --test-name-pattern ^(?:SC-01 提示词清单带手动补充归类且与页签一致|SC-02 已发布版本提示词同样带手动补充归类)$ scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 提示词清单带手动补充归类且与页签一致
ok 2 - SC-02 已发布版本提示词同样带手动补充归类
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261221-001/1797794208508-69975fdb`。
