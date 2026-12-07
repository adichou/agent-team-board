# 测试报告 — REQ-20261204-006 需求抽屉栏按钮布局优化

- 时间：2026-12-07T12:39:31.675Z
- 执行者：dev-loop-1207g
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-006
- 上报时工作区 HEAD：ebdb70429ce6c441b4b95f133941d2818cbaebea

复验收口轮：复跑本单登记用例 SC-06～SC-12 共 7 例全部通过（0 失败），eslint --max-warnings 0 检查 0 错误 0 警告；未改业务源码与测试文件，design.md 已补 2026-12-07 收口记录，现行界面满足 SPEC-01～SPEC-05 验收口径。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T12:42:37.437Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-006 · 09f573eb6ff6893266bec924fa130aafa47c46de · `npm run lint` · 通过（退出码 0）
- 2026-12-07T12:45:28.708Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-006 · 09f573eb6ff6893266bec924fa130aafa47c46de · `node --test --test-name-pattern ^(?:SC-06 列表头不留双入口且筛选栏控件 DOM 顺序即纵排顺序|SC-07 无候选时 AI 快捷入口禁用并保留原因说明、紧贴排序按钮上方|SC-08 空档下批量入口保留、全选与流转项禁用|SC-09 全选只作用于搜索命中的条目、无命中时禁用|SC-12 移入计划在途时入口区忙碌禁用、放行后恢复且不重复请求|SC-10 栏高不足时档位区滚动让位、迁入入口与排序按钮保持可见可点|SC-11 轮询刷新不重建筛选栏入口、勾选与显隐保持)$ scripts/tests/ui/requirements/rail-actions-paths-req-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 列表头不留双入口且筛选栏控件 DOM 顺序即纵排顺序
ok 2 - SC-07 无候选时 AI 快捷入口禁用并保留原因说明、紧贴排序按钮上方
ok 3 - SC-08 空档下批量入口保留、全选与流转项禁用
ok 4 - SC-09 全选只作用于搜索命中的条目、无命中时禁用
ok 5 - SC-10 栏高不足时档位区滚动让位、迁入入口与排序按钮保持可见可点
ok 6 - SC-11 轮询刷新不重建筛选栏入口、勾选与显隐保持
ok 7 - SC-12 移入计划在途时入口区忙碌禁用、放行后恢复且不重复请求
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T12:45:32.489Z · /Users/adichou/Documents/src/agent-team-board · 6ba772f79c26a8333a23c1c341c7d5451eeae4be · `node --test --test-name-pattern ^(?:SC-06 列表头不留双入口且筛选栏控件 DOM 顺序即纵排顺序|SC-07 无候选时 AI 快捷入口禁用并保留原因说明、紧贴排序按钮上方|SC-08 空档下批量入口保留、全选与流转项禁用|SC-09 全选只作用于搜索命中的条目、无命中时禁用|SC-12 移入计划在途时入口区忙碌禁用、放行后恢复且不重复请求|SC-10 栏高不足时档位区滚动让位、迁入入口与排序按钮保持可见可点|SC-11 轮询刷新不重建筛选栏入口、勾选与显隐保持)$ scripts/tests/ui/requirements/rail-actions-paths-req-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 列表头不留双入口且筛选栏控件 DOM 顺序即纵排顺序
ok 2 - SC-07 无候选时 AI 快捷入口禁用并保留原因说明、紧贴排序按钮上方
ok 3 - SC-08 空档下批量入口保留、全选与流转项禁用
ok 4 - SC-09 全选只作用于搜索命中的条目、无命中时禁用
ok 5 - SC-10 栏高不足时档位区滚动让位、迁入入口与排序按钮保持可见可点
ok 6 - SC-11 轮询刷新不重建筛选栏入口、勾选与显隐保持
ok 7 - SC-12 移入计划在途时入口区忙碌禁用、放行后恢复且不重复请求
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261204-006/1796647174349-b9c26109`。
