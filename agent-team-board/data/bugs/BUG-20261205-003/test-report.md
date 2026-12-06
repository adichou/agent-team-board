# 测试报告 — BUG-20261205-003 条目详情抽屉重建后滚动位置未恢复到原位（摘要区异步装载后内容变高，页面跳动）

- 时间：2026-12-06T00:16:23.022Z
- 执行者：sess_subagent_agent_8ff11f07-4c22-4757-887c-50e29619d7a7
- 测试框架：node:test + litenvi-node lite 浏览器黑盒（Playwright）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-003
- 上报时工作区 HEAD：ac0884011e699c85e3f4b22e090144762591bf73

根因为摘要区异步装载完成后缺第二次滚动回填；修复主体已随 dev 并行合入（BUG-20261204-005 提交 773f78ea 的 pendingScroll 机制），本单临时禁用回填实测复现分析期红灯签名（1491→153）确认归属。补齐 design 明确口径缺口：f_renderReportSummary 入口即取走重建待恢复值，无报告早退时不残留，避免泄漏给「代码检视」就地重读；竞态窗口采用「用户未再下滚才回填」。验证：本单 SC-01/02 与 SC-CASES-TAB-06、摘要区/页签恢复护栏 21 例全过，全仓 eslint --max-warnings 0 通过；未新增或修改任何用例与 lint 配置。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T00:16:45.131Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-003 · ac0884011e699c85e3f4b22e090144762591bf73 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T00:17:51.642Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-003 · ac0884011e699c85e3f4b22e090144762591bf73 · `node --test --test-name-pattern ^(?:SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置|SC-REBUILD-SCROLL-02 摘要装载晚于重建完成仍恢复滚动位置)$ scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置
ok 2 - SC-REBUILD-SCROLL-02 摘要装载晚于重建完成仍恢复滚动位置
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T00:17:53.181Z · /Users/adichou/Documents/src/agent-team-board · fd5d2870892235cbbfa90862729518c42ba18dcf · `node --test --test-name-pattern ^(?:SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置|SC-REBUILD-SCROLL-02 摘要装载晚于重建完成仍恢复滚动位置)$ scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置
ok 2 - SC-REBUILD-SCROLL-02 摘要装载晚于重建完成仍恢复滚动位置
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261205-003/1796516205072-12afdc41`。
