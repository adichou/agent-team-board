# 测试报告 — BUG-20261216-020 选中已发布版本时「＋ 新建版本」按钮被禁用，点不了；清单对比行与条目跳转也被一并锁住

- 时间：2026-12-16T20:06:13.697Z
- 执行者：dev-fix2
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-020
- 上报时工作区 HEAD：9d7a7b47dc93be6763d5ead75a0b8fda8ca21b54

认领复核轮：认领时 dev 已移动（REQ-20261216-017 落账），工作区同步对 scripts/web/build.js 两处冲突按已确认口径取并集零回退解决（合并提交 153a62d3e）——写锁清单维持本单 4 写控件收窄（全局新建/清单对比行/条目跳转维持移出，注释保留 015/BUG-016/本单出处）并保留 017 确认的 [data-diff-prompt] 随锁禁用；条目跳转保留本单 atb:open-item 事件通道，017 的 copyDiffPrompt 绑定原样并入。验证：npm run lint 0 错 0 警；本单关联用例 4/4 全绿（含修订后 SC-03），另抽查 017 两文件 6/6 全绿（SC-04 锁清单口径一致）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T20:06:16.255Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-020 · 9d7a7b47dc93be6763d5ead75a0b8fda8ca21b54 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T20:07:40.613Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-020 · 9d7a7b47dc93be6763d5ead75a0b8fda8ca21b54 · `node --test --test-name-pattern ^(?:SC-01 已发布版本选中时新建版本可点可建|SC-03 已发布版本的清单对比行可点开看差异|SC-04 已发布版本的重试与条目跳转可用|SC-02 已发布版本的删除与发布保持锁定)$ scripts/tests/ui/build/build-published-lock-bug-20261216-020.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布版本选中时新建版本可点可建
ok 2 - SC-02 已发布版本的删除与发布保持锁定
ok 3 - SC-03 已发布版本的清单对比行可点开看差异
ok 4 - SC-04 已发布版本的重试与条目跳转可用
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T20:07:43.291Z · /Users/adichou/Documents/src/agent-team-board · 9affd2d0007ae9d3775c5a47e345162bb9aea304 · `node --test --test-name-pattern ^(?:SC-01 已发布版本选中时新建版本可点可建|SC-03 已发布版本的清单对比行可点开看差异|SC-04 已发布版本的重试与条目跳转可用|SC-02 已发布版本的删除与发布保持锁定)$ scripts/tests/ui/build/build-published-lock-bug-20261216-020.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 已发布版本选中时新建版本可点可建
ok 2 - SC-02 已发布版本的删除与发布保持锁定
ok 3 - SC-03 已发布版本的清单对比行可点开看差异
ok 4 - SC-04 已发布版本的重试与条目跳转可用
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261216-020/1797451576184-377db91b`。
