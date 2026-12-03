# 测试报告 — BUG-20261203-006 合回整理提交时漏掉业务组：实现留在工作区没进 dev，合回前验证通过、合回后复验必败且无报错

- 时间：2026-12-03T12:05:42.452Z
- 执行者：zcode-dev-170-7
- 测试框架：Node.js（node:test + 模拟 Git）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-006
- 上报时工作区 HEAD：ce98ba83bd8ddb5822bd3eec5f8f4ef83276399d

合回整理提交后加兜底闸：工作区仍有未提交改动时列出遗留路径、停止快进并保留工作区，避免本单实现被静默漏在 dev 之外；按分析意见把用例注入点改到业务组提交（feat:/fix: 主题 commit --only）真实命中缺陷。lint 与关联用例全绿。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T12:06:46.413Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-006 · ce98ba83bd8ddb5822bd3eec5f8f4ef83276399d · `npm run lint` · 通过（退出码 0）
- 2026-12-03T12:07:52.548Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261203-006 · ce98ba83bd8ddb5822bd3eec5f8f4ef83276399d · `node --test --test-name-pattern ^(?:BUG-20261203-006 整理后仍有未提交业务文件时停止合回)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - BUG-20261203-006 整理后仍有未提交业务文件时停止合回
````


## 合回后复验

- 2026-12-03T14:59:05.069Z · /Users/adichou/Documents/src/agent-team-board · 34d0171864b6b3a273425486e332721a80f2e60a · `npm install` · 通过（退出码 0）

- 2026-12-03T14:59:05.820Z · /Users/adichou/Documents/src/agent-team-board · 34d0171864b6b3a273425486e332721a80f2e60a · `npm run lint` · 通过（退出码 0）
- 2026-12-03T15:00:09.122Z · /Users/adichou/Documents/src/agent-team-board · 34d0171864b6b3a273425486e332721a80f2e60a · `node --test --test-name-pattern ^(?:BUG-20261203-006 整理后仍有未提交业务文件时停止合回)$ scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs` · 失败（退出码 1）

````text
not ok 1 - BUG-20261203-006 整理后仍有未提交业务文件时停止合回
````


已合回，复验失败：关联用例未通过（1 条）：BUG-20261203-006 整理后仍有未提交业务文件时停止合回；期望 '378b21ed963e86642bf4146e910a258e7f1b6fe7'，实际 'afc22c863d928504bd652e957574b03f60de7e6e'

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261203-006/1796299606331-c99420a8`。
