# 测试报告 — BUG-20261214-003 REQ-20261214-003/004 合回后全量测试 6 例既有用例确定性失败（创建 409 拦截与 V1 提示文案断言过时）

- 时间：2026-12-14T02:17:05.718Z
- 执行者：BUG-20261214-003
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261214-003
- 上报时工作区 HEAD：57b2ba935c7c5970afad3c69075617f067a776af

分析阶段修订已在工作区核验一致并复核通过：cron-tick-log 5/5、cron-tasks-ui 9/9、case-registration 16/16 全绿，三文件 npx eslint --max-warnings 0 为 0 错误 0 警告，生产源码零改动。引入来源：REQ-20261214-003（5 例 fixture 缺 lint/test:coverage 种子被创建 409 拦截）、REQ-20261214-004（1 例 SC-15 断言旧文案失配）。偶发 2 例（cron-create-script-setup SC-CS-09、scheduled-release-skip-reason 1113）按登记范围不做。本次仅同步对齐 test-cases.md 用例块编号（SC-01～SC-06）与统计表，不改用例内容。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-14T02:17:32.223Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261214-003 · 57b2ba935c7c5970afad3c69075617f067a776af · `npm run lint` · 通过（退出码 0）

## 合回后复验

依赖清单和锁文件无变更，无需安装。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261214-003/1797214652156-9bdcc657`。
