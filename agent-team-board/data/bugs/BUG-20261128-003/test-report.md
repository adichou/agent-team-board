# 测试报告 — BUG-20261128-003 atb new 新建条目不检查同号目录是否已存在，计数器重置后复用旧单号并覆盖已有条目

- 时间：2026-11-28T23:27:27.514Z
- 执行者：zcode-batch-143-main
- 测试框架：node:test
- 覆盖率：0%

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-003
- 上报时工作区 HEAD：92025ce1015ee8b314e0c97a5abbf1abbebcf44d

修复 f_reserveItemDir：config.lock 锁内循环跳过已存在条目目录，独占建目录兜底报错「单号 X 已有条目」，计数器重置后顺延不再覆盖；沿用停放工作区实现，按第二轮分析修正 SC-01/SC-03/SC-04 错误断言后关联 6 条用例全绿（CLI 4/4、UI 2/2），eslint 0 错误 0 警告，未测覆盖率

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T23:27:29.415Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-003 · 92025ce1015ee8b314e0c97a5abbf1abbebcf44d · `npm run lint` · 通过（退出码 0）
- 2026-11-28T23:27:36.723Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-003 · 92025ce1015ee8b314e0c97a5abbf1abbebcf44d · `node --test --test-name-pattern ^(?:SC-01 计数器重置后新建条目顺延单号且不覆盖已有条目|SC-02 需求计数器重置后新建需求顺延单号|SC-04 下一号目录已被预放时新建条目跳过它且预放内容不变|SC-06 计数器文件内容损坏时新建条目按计数为 0 顺延且不报错)$ scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 计数器重置后新建条目顺延单号且不覆盖已有条目
ok 2 - SC-02 需求计数器重置后新建需求顺延单号
ok 3 - SC-04 下一号目录已被预放时新建条目跳过它且预放内容不变
ok 4 - SC-06 计数器文件内容损坏时新建条目按计数为 0 顺延且不报错
````

- 2026-11-28T23:27:36.946Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261128-003 · 92025ce1015ee8b314e0c97a5abbf1abbebcf44d · `node --test --test-name-pattern ^(?:SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖|SC-05 看板新建时跳过预放的同号目录且预放内容不变)$ scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖
ok 2 - SC-05 看板新建时跳过预放的同号目录且预放内容不变
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-28T23:27:38.707Z · /Users/adichou/Documents/src/agent-team-board · 4044248235171bd0ab3f69ab957553631cf714d8 · `node --test --test-name-pattern ^(?:SC-01 计数器重置后新建条目顺延单号且不覆盖已有条目|SC-02 需求计数器重置后新建需求顺延单号|SC-04 下一号目录已被预放时新建条目跳过它且预放内容不变|SC-06 计数器文件内容损坏时新建条目按计数为 0 顺延且不报错)$ scripts/tests/bin/commands/new-id-collision-bug-20261128-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 计数器重置后新建条目顺延单号且不覆盖已有条目
ok 2 - SC-02 需求计数器重置后新建需求顺延单号
ok 3 - SC-04 下一号目录已被预放时新建条目跳过它且预放内容不变
ok 4 - SC-06 计数器文件内容损坏时新建条目按计数为 0 顺延且不报错
````

- 2026-11-28T23:27:38.947Z · /Users/adichou/Documents/src/agent-team-board · 4044248235171bd0ab3f69ab957553631cf714d8 · `node --test --test-name-pattern ^(?:SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖|SC-05 看板新建时跳过预放的同号目录且预放内容不变)$ scripts/tests/ui/requirements/new-id-collision-bug-20261128-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-03 看板新建表单在计数器丢失后顺延单号且不覆盖
ok 2 - SC-05 看板新建时跳过预放的同号目录且预放内容不变
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261128-003/1795908449348-fac32c5c`。
