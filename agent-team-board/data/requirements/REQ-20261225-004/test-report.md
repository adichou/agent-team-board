# 测试报告 — REQ-20261225-004 设置「项目目录」分区去掉「所有代码」配置项

- 时间：2026-12-25T05:51:49.815Z
- 执行者：worker-k7f2
- 测试框架：node --test（litenvi-node lite 装配，真实页面黑盒）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261225-004
- 上报时工作区 HEAD：dd9db2cb66f1f16a5e091bce59528561befa56a3

实现已在上一轮完成并停放，本轮复工核验现场后复测跑绿：分类键表 scripts/lib/project-dirs-store.mjs 去 allCode，前端 PD_CATEGORIES/PD_DIR_CATEGORIES 去 allCode、提示改七行，i18n.js 七行词条中英文同步、删八行词条，style.css 注释同步。验证：npm run lint 0 错 0 警；新用例 3 例（七行表/七行提示与词典/旧 allCode 丢弃不写回）单跑3次全绿；既有面板用例按七行口径修订后 6 例全绿；两文件并行 9/9 绿。清单对比、代码检视与测试运行器不读 allCode，无行为变化。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-25T06:09:15.929Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261225-004 · fa405c2103fb0227364bc81077310fd173a8d548 · `npm run lint` · 通过（退出码 0）
- 2026-12-25T06:11:02.892Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261225-004 · fa405c2103fb0227364bc81077310fd173a8d548 · `node --test --test-name-pattern ^(?:SC-01 分类表收敛为七行且无所有代码行|SC-02 提示文案七行与中英文词典同步|SC-03 旧所有代码条目读取丢弃且保存不再写回)$ scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分类表收敛为七行且无所有代码行
ok 2 - SC-02 提示文案七行与中英文词典同步
ok 3 - SC-03 旧所有代码条目读取丢弃且保存不再写回
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-25T06:11:05.585Z · /Users/adichou/Documents/src/agent-team-board · 836c4fef5bcc2bebc5bfc1f2e886fe4c546dcbfb · `node --test --test-name-pattern ^(?:SC-01 分类表收敛为七行且无所有代码行|SC-02 提示文案七行与中英文词典同步|SC-03 旧所有代码条目读取丢弃且保存不再写回)$ scripts/tests/ui/setting/project-dirs-panel-req-20261225-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分类表收敛为七行且无所有代码行
ok 2 - SC-02 提示文案七行与中英文词典同步
ok 3 - SC-03 旧所有代码条目读取丢弃且保存不再写回
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261225-004/1798178955800-cdf13d70`。
