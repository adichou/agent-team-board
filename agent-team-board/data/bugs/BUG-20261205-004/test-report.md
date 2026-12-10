# 测试报告 — BUG-20261205-004 站点 i18n 精确词典同值覆盖：中文下筛选档「待接受」显示为「等待中」（SC-SITE-I18N-01 稳定红）

- 时间：2026-12-06T00:33:04.562Z
- 执行者：sess_subagent_agent_3ea3438a-3124-4b22-927c-41c02c3a752e
- 测试框架：litenvi-node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-004
- 上报时工作区 HEAD：041dad9e1dd520426842501a4542f335b60e9b8b

复工复核通过：词典修复（i18n.js WeakMap 记录 zh→en 原文、切回 zh 校验还原、过期落词典反查兜底）与分析修订后的 SC-SITE-I18N-01（toHaveText 空白归一化断言）均在现场。SC-SITE-I18N-01 绿；site-i18n 全文件 3/3、i18n-wiring 4/4、i18n-toast 2/2 无回归；npm run lint（--max-warnings 0）通过。未改用例、未改 lint 配置。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T00:33:07.839Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-004 · 041dad9e1dd520426842501a4542f335b60e9b8b · `npm run lint` · 通过（退出码 0）
- 2026-12-06T00:34:15.851Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-004 · 041dad9e1dd520426842501a4542f335b60e9b8b · `node --test --test-name-pattern ^(?:SC-SITE-I18N-01 顶栏切换往返)$ scripts/tests/ui/site/site-i18n.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SITE-I18N-01 顶栏切换往返
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T00:34:17.229Z · /Users/adichou/Documents/src/agent-team-board · b68f53e018fe47bd5577fad8e3e0605cf5d96c61 · `node --test --test-name-pattern ^(?:SC-SITE-I18N-01 顶栏切换往返)$ scripts/tests/ui/site/site-i18n.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-SITE-I18N-01 顶栏切换往返
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261205-004/1796517187766-a4dce3ec`。
