# 测试报告 — BUG-20261129-008 合回复验失败后 dev 已前进，修复入库仍无法重试复验

- 时间：2026-11-29T12:05:42.648Z
- 执行者：zcode-batch-149-9
- 测试框架：node:test
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-008
- 上报时工作区 HEAD：b31eb3a07f4a1e26438c5dbccbf338ae7cfd4c82

新增人工选定的恢复入口：命令行 atb worktree-cleanup <ID> --at-current，看板详情「在当前 dev 上重新复验」按钮（确认框列出原合回提交与本次提交）。服务端核对当前提交包含原合回提交后，在当前提交上重跑 lint 与原登记用例，报告记录实际核验提交；执行期间 dev 再前进则作废，失败如实记录并保留现场，通过后才清理与确认。普通重试与重新认领被挡时的提示改为指向恢复入口。验证：npx eslint . --max-warnings 0 退出码 0；本单 8 条用例全部通过（命令行 7、看板 1），修订的护栏用例 SC-POST-REPORT-08 通过；关联的 15 个测试文件共 136 条中 135 条通过，唯一红灯是既有用例 W1c（app.js 不应含 i18n 字样，dev 上已存在，与本单无关，已登记 BUG-20261129-009）。未测量覆盖率。界面演示稿在复验失败后隐藏新按钮，实现为持续显示以满足 SC-02 再次重试，差异已写入 design.md。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-29T12:06:25.066Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-008 · b31eb3a07f4a1e26438c5dbccbf338ae7cfd4c82 · `npm run lint` · 通过（退出码 0）
- 2026-11-29T12:06:32.982Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-008 · b31eb3a07f4a1e26438c5dbccbf338ae7cfd4c82 · `node --test --test-name-pattern ^(?:SC-01 dev 前进后在当前提交上重新复验通过并完成收口|SC-03 选定版本不包含合回提交时拒绝且不复验|SC-02 当前提交上的复验仍失败时如实记录并保留现场|SC-04 复验期间 dev 再次前进时本次结果作废|SC-07 复验通过并清理后可以重新认领|SC-05 普通重试在 dev 已前进时拒绝并指向恢复入口|SC-06 复验未通过前重新认领被挡住并指向恢复入口)$ scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 dev 前进后在当前提交上重新复验通过并完成收口
ok 2 - SC-02 当前提交上的复验仍失败时如实记录并保留现场
ok 3 - SC-03 选定版本不包含合回提交时拒绝且不复验
ok 4 - SC-04 复验期间 dev 再次前进时本次结果作废
ok 5 - SC-05 普通重试在 dev 已前进时拒绝并指向恢复入口
ok 6 - SC-06 复验未通过前重新认领被挡住并指向恢复入口
ok 7 - SC-07 复验通过并清理后可以重新认领
````

- 2026-11-29T12:06:33.494Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261129-008 · b31eb3a07f4a1e26438c5dbccbf338ae7cfd4c82 · `node --test --test-name-pattern ^(?:SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口)$ scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-11-29T12:06:37.315Z · /Users/adichou/Documents/src/agent-team-board · 6d72872751efa65a7f86620703d7df91f8603c8b · `node --test --test-name-pattern ^(?:SC-01 dev 前进后在当前提交上重新复验通过并完成收口|SC-03 选定版本不包含合回提交时拒绝且不复验|SC-02 当前提交上的复验仍失败时如实记录并保留现场|SC-04 复验期间 dev 再次前进时本次结果作废|SC-07 复验通过并清理后可以重新认领|SC-05 普通重试在 dev 已前进时拒绝并指向恢复入口|SC-06 复验未通过前重新认领被挡住并指向恢复入口)$ scripts/tests/bin/agent/worktree-reverify-bug-20261129-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 dev 前进后在当前提交上重新复验通过并完成收口
ok 2 - SC-02 当前提交上的复验仍失败时如实记录并保留现场
ok 3 - SC-03 选定版本不包含合回提交时拒绝且不复验
ok 4 - SC-04 复验期间 dev 再次前进时本次结果作废
ok 5 - SC-05 普通重试在 dev 已前进时拒绝并指向恢复入口
ok 6 - SC-06 复验未通过前重新认领被挡住并指向恢复入口
ok 7 - SC-07 复验通过并清理后可以重新认领
````

- 2026-11-29T12:06:37.857Z · /Users/adichou/Documents/src/agent-team-board · 6d72872751efa65a7f86620703d7df91f8603c8b · `node --test --test-name-pattern ^(?:SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口)$ scripts/tests/ui/requirements/worktree-reverify-bug-20261129-008.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261129-008/1795953984994-95e01e86`。
