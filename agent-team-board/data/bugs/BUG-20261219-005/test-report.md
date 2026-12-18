# 测试报告 — BUG-20261219-005 清单对比页面，左栏每次点击一个文件，滚动条都会自动滚动到顶部，不能停留在当前位置

- 时间：2026-12-18T19:03:01.422Z
- 执行者：dev-loop-17
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-005
- 上报时工作区 HEAD：df2c2f2f8ca69865232ba699a065f720cd81d8ce

修复清单对比左栏点选文件后滚动跳顶：整页重绘前记录左栏滚动位置与内容签名（可见文件顺序+分组展开态），重绘后同版本同一清单即恢复位置；点选、加载反馈与重试均不跳顶。引入来源 REQ-20261216-016 提交 8957ce323 已核验。lint 通过；本单 2 条用例单跑循环 10 次通过，与同族 8 个测试文件并行 38 条全过；REQ-20261216-016 既有布局用例通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T20:06:30.227Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-005 · 88e73a3ef540f2c452278a802ae7d7fd09532b6d · `npm run lint` · 通过（退出码 0）
- 2026-12-18T20:08:01.828Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261219-005 · 88e73a3ef540f2c452278a802ae7d7fd09532b6d · `node --test --test-name-pattern ^(?:SC-01 点选文件并加载差异后左栏不跳顶|SC-02 读取失败及重试保留左栏位置)$ scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 点选文件并加载差异后左栏不跳顶
ok 2 - SC-02 读取失败及重试保留左栏位置
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T20:08:03.867Z · /Users/adichou/Documents/src/agent-team-board · 5f5c3bf29b2c401850d7ad39c6de4d27acd3bbb7 · `node --test --test-name-pattern ^(?:SC-01 点选文件并加载差异后左栏不跳顶|SC-02 读取失败及重试保留左栏位置)$ scripts/tests/ui/build/release-diff-scroll-bug-20261219-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 点选文件并加载差异后左栏不跳顶
ok 2 - SC-02 读取失败及重试保留左栏位置
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261219-005/1797624390108-b26ec80a`。
