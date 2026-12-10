# 测试报告 — BUG-20261205-003 条目详情抽屉重建后滚动位置未恢复到原位（摘要区异步装载后内容变高，页面跳动）

- 时间：2026-12-06T11:26:21.864Z
- 执行者：sess_46f53ced-3c13-4d51-9843-6a64f58d1c55
- 测试框架：node:test + litenvi-node lite 浏览器黑盒（Playwright）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-003
- 上报时工作区 HEAD：c27f5b43696deb2d7c3e2cd9e4b55938ef5ffdc4

返工修复 SC-05 红灯：摘要装载窗口内同条目重建不再用被钳低的 scrollTop 覆盖在途待恢复值（f_renderDrawer.flightScroll 登记/解除），恢复目标保持重建前用户位置。本单 7 例修复前 6 绿 1 红（SC-05 期望 1491 实际 153）、修复后全绿；受影响既有用例 req-detail-testcase 10 例全绿（含 SC-CASES-TAB-06）。lint app.js --max-warnings 0 通过。未改任何用例与 lint 配置。引入来源：REQ-20261124-004 + BUG-20261202-005。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T11:26:26.173Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-003 · c27f5b43696deb2d7c3e2cd9e4b55938ef5ffdc4 · `npm run lint` · 通过（退出码 0）
- 2026-12-06T11:28:18.982Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261205-003 · c27f5b43696deb2d7c3e2cd9e4b55938ef5ffdc4 · `node --test --test-name-pattern ^(?:SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置|SC-REBUILD-SCROLL-02 摘要装载晚于重建完成仍恢复滚动位置|SC-REBUILD-SCROLL-03 只有覆盖率报告时重建后恢复滚动位置|SC-REBUILD-SCROLL-04 只有开发代码变更报告时重建后恢复滚动位置|SC-REBUILD-SCROLL-05 摘要装载窗口内连续两次重建仍恢复原滚动位置|SC-REBUILD-SCROLL-06 摘要装载窗口内切换条目不受待恢复位置影响|SC-REBUILD-SCROLL-07 重建后报告读取失败时摘要区隐藏且位置无异常)$ scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置
ok 2 - SC-REBUILD-SCROLL-02 摘要装载晚于重建完成仍恢复滚动位置
ok 3 - SC-REBUILD-SCROLL-03 只有覆盖率报告时重建后恢复滚动位置
ok 4 - SC-REBUILD-SCROLL-04 只有开发代码变更报告时重建后恢复滚动位置
ok 5 - SC-REBUILD-SCROLL-05 摘要装载窗口内连续两次重建仍恢复原滚动位置
ok 6 - SC-REBUILD-SCROLL-06 摘要装载窗口内切换条目不受待恢复位置影响
ok 7 - SC-REBUILD-SCROLL-07 重建后报告读取失败时摘要区隐藏且位置无异常
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T11:28:22.110Z · /Users/adichou/Documents/src/agent-team-board · 4209a9eeb147223b470f16aab2325d8b82013ea3 · `node --test --test-name-pattern ^(?:SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置|SC-REBUILD-SCROLL-02 摘要装载晚于重建完成仍恢复滚动位置|SC-REBUILD-SCROLL-03 只有覆盖率报告时重建后恢复滚动位置|SC-REBUILD-SCROLL-04 只有开发代码变更报告时重建后恢复滚动位置|SC-REBUILD-SCROLL-05 摘要装载窗口内连续两次重建仍恢复原滚动位置|SC-REBUILD-SCROLL-06 摘要装载窗口内切换条目不受待恢复位置影响|SC-REBUILD-SCROLL-07 重建后报告读取失败时摘要区隐藏且位置无异常)$ scripts/tests/ui/requirements/drawer-summary-scroll-bug-20261205-003.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REBUILD-SCROLL-01 轮询重建后摘要区装载完成恢复滚动位置
ok 2 - SC-REBUILD-SCROLL-02 摘要装载晚于重建完成仍恢复滚动位置
ok 3 - SC-REBUILD-SCROLL-03 只有覆盖率报告时重建后恢复滚动位置
ok 4 - SC-REBUILD-SCROLL-04 只有开发代码变更报告时重建后恢复滚动位置
ok 5 - SC-REBUILD-SCROLL-05 摘要装载窗口内连续两次重建仍恢复原滚动位置
ok 6 - SC-REBUILD-SCROLL-06 摘要装载窗口内切换条目不受待恢复位置影响
ok 7 - SC-REBUILD-SCROLL-07 重建后报告读取失败时摘要区隐藏且位置无异常
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261205-003/1796556386097-dc38d44b`。
