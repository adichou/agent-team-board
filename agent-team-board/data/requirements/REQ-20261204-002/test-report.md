# 测试报告 — REQ-20261204-002 定时测试运行结果在任务模块页面展示，不再只出现在全局任务面板

- 时间：2026-12-05T15:22:05.335Z
- 执行者：zcode-loop-w10
- 测试框架：node:test + Playwright(lite ui)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-002
- 上报时工作区 HEAD：0d19659134d23e958df11457e8d5d56d539f14b7

按分析裁定修复唯一实现缺口：f_cronRunDetailHtml 保留失败行引导词独占文本节点、用例名包 span（仅 scripts/web/app.js 一行，未动用例）。本单 14 条用例全绿（SC-14 转绿），eslint --max-warnings 0 通过；受影响回归 cron-truncated-output/cron-run-failure/cron-tasks-ui/cron-footer/cron-run-now/cron-run-trigger/stage-view/stage-marker/i18n-wiring 全部通过；stage-run SC-02 与 site-i18n SC-SITE-I18N-01 为已留档的 dev 基线既有失败，与本单无关。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-05T15:22:07.247Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-002 · 0d19659134d23e958df11457e8d5d56d539f14b7 · `npm run lint` · 通过（退出码 0）
- 2026-12-05T15:23:13.960Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-002 · 0d19659134d23e958df11457e8d5d56d539f14b7 · `node --test --test-name-pattern ^(?:SC-02 最近一次摘要常显且查看输出就地展开明细|SC-03 历史运行默认收起且某一轮明细按需读取|SC-04 任务页结果与全局面板同一轮运行一致|SC-05 多条任务的运行各归各且改名与已删除任务不混淆|SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签|SC-06 无运行记录与无定时任务两种空态不报错)$ scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签
ok 2 - SC-02 最近一次摘要常显且查看输出就地展开明细
ok 3 - SC-03 历史运行默认收起且某一轮明细按需读取
ok 4 - SC-04 任务页结果与全局面板同一轮运行一致
ok 5 - SC-05 多条任务的运行各归各且改名与已删除任务不混淆
ok 6 - SC-06 无运行记录与无定时任务两种空态不报错
````

- 2026-12-05T15:23:33.671Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-002 · 0d19659134d23e958df11457e8d5d56d539f14b7 · `node --test --test-name-pattern ^(?:SC-12 Bug编号鼠标点击与键盘回车都可直达条目详情|SC-13 已不存在的Bug编号给出既有提示并保持详情关闭|SC-14 切换英文后结果区新增文案全部显示英文)$ scripts/tests/ui/tasks/cron-tasks-result-link-i18n-req-20261204-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-12 Bug编号鼠标点击与键盘回车都可直达条目详情
ok 2 - SC-13 已不存在的Bug编号给出既有提示并保持详情关闭
ok 3 - SC-14 切换英文后结果区新增文案全部显示英文
````

- 2026-12-05T15:23:43.001Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-002 · 0d19659134d23e958df11457e8d5d56d539f14b7 · `node --test --test-name-pattern ^(?:SC-07 运行中显示运行状态结束后同一位置显示结果|SC-08 运行被人工终止后结果区显示已人工终止|SC-09 明细读取失败时留在原行并可重试|SC-10 读取中收起后迟到响应不重开且不重复读取|SC-11 轮询重绘保持展开状态且查看不产生写请求)$ scripts/tests/ui/tasks/cron-tasks-result-run-req-20261204-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 运行中显示运行状态结束后同一位置显示结果
ok 2 - SC-08 运行被人工终止后结果区显示已人工终止
ok 3 - SC-09 明细读取失败时留在原行并可重试
ok 4 - SC-10 读取中收起后迟到响应不重开且不重复读取
ok 5 - SC-11 轮询重绘保持展开状态且查看不产生写请求
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-05T15:23:47.131Z · /Users/adichou/Documents/src/agent-team-board · b8449a9120fb088bad1e19a962ca70de552b3fa7 · `node --test --test-name-pattern ^(?:SC-02 最近一次摘要常显且查看输出就地展开明细|SC-03 历史运行默认收起且某一轮明细按需读取|SC-04 任务页结果与全局面板同一轮运行一致|SC-05 多条任务的运行各归各且改名与已删除任务不混淆|SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签|SC-06 无运行记录与无定时任务两种空态不报错)$ scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 运行结果区位于任务卡片与底部说明之间且不新开页签
ok 2 - SC-02 最近一次摘要常显且查看输出就地展开明细
ok 3 - SC-03 历史运行默认收起且某一轮明细按需读取
ok 4 - SC-04 任务页结果与全局面板同一轮运行一致
ok 5 - SC-05 多条任务的运行各归各且改名与已删除任务不混淆
ok 6 - SC-06 无运行记录与无定时任务两种空态不报错
````

- 2026-12-05T15:24:06.643Z · /Users/adichou/Documents/src/agent-team-board · b8449a9120fb088bad1e19a962ca70de552b3fa7 · `node --test --test-name-pattern ^(?:SC-12 Bug编号鼠标点击与键盘回车都可直达条目详情|SC-13 已不存在的Bug编号给出既有提示并保持详情关闭|SC-14 切换英文后结果区新增文案全部显示英文)$ scripts/tests/ui/tasks/cron-tasks-result-link-i18n-req-20261204-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-12 Bug编号鼠标点击与键盘回车都可直达条目详情
ok 2 - SC-13 已不存在的Bug编号给出既有提示并保持详情关闭
ok 3 - SC-14 切换英文后结果区新增文案全部显示英文
````

- 2026-12-05T15:24:15.866Z · /Users/adichou/Documents/src/agent-team-board · b8449a9120fb088bad1e19a962ca70de552b3fa7 · `node --test --test-name-pattern ^(?:SC-07 运行中显示运行状态结束后同一位置显示结果|SC-08 运行被人工终止后结果区显示已人工终止|SC-09 明细读取失败时留在原行并可重试|SC-10 读取中收起后迟到响应不重开且不重复读取|SC-11 轮询重绘保持展开状态且查看不产生写请求)$ scripts/tests/ui/tasks/cron-tasks-result-run-req-20261204-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 运行中显示运行状态结束后同一位置显示结果
ok 2 - SC-08 运行被人工终止后结果区显示已人工终止
ok 3 - SC-09 明细读取失败时留在原行并可重试
ok 4 - SC-10 读取中收起后迟到响应不重开且不重复读取
ok 5 - SC-11 轮询重绘保持展开状态且查看不产生写请求
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261204-002/1796484127123-18046587`。
