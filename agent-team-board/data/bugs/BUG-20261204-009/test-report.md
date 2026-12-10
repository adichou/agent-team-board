# 测试报告 — BUG-20261204-009 文档右键的讨论菜单无法打开（右键报错，讨论引用复制不可用）

- 时间：2026-12-06T08:22:06.241Z
- 执行者：zcode-loop-1206j
- 测试框架：Node.js (node:test + Playwright UI)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-009
- 上报时工作区 HEAD：7fa432ed0175be999889230d328f81e636fe5f39

按 README 规格补齐 QA 红灯三处行为：SC-08 段内选区取到块末时行范围覆盖源文件块末行（app.js f_resolveDocSelection 判定 + items.mjs f_docSelLines 加 endAtBlockEnd 参）、SC-10 菜单贴视口右/下缘内收到距边至少 8px（f_openDocCtxMenu 定位）、SC-13 成功提示写页签背后实际文件名（f_onDocCtxMenu 改传 filename）。关联用例 SC-01～SC-16 共 16 例全绿（两文件 node --test），npm run lint 通过。引入来源：REQ-20261201-005（提交 3d417870 误删文档右键链路五段与样式；第一轮已按删除前实现恢复，本轮按规格补齐三处实现与规格差异）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-06T08:22:09.422Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-009 · 409db6d2d29ade511c8ee4cceb33c7a165b38f7c · `npm run lint` · 通过（退出码 0）
- 2026-12-06T08:23:32.033Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-009 · 409db6d2d29ade511c8ee4cceb33c7a165b38f7c · `node --test --test-name-pattern ^(?:SC-01 文档页签右键弹出讨论菜单且零页面报错|SC-02 复制引用逐字等于删除前格式且反馈正确|SC-03 围栏内选区行号按围栏修正|SC-05 工作区文档引用指向工作区并带讨论要求|SC-04 页签失配与链接右键放行原生且零报错|SC-06 复制失败降级手动复制且恢复后可重试)$ scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 文档页签右键弹出讨论菜单且零页面报错
ok 2 - SC-02 复制引用逐字等于删除前格式且反馈正确
ok 3 - SC-03 围栏内选区行号按围栏修正
ok 4 - SC-04 页签失配与链接右键放行原生且零报错
ok 5 - SC-05 工作区文档引用指向工作区并带讨论要求
ok 6 - SC-06 复制失败降级手动复制且恢复后可重试
````

- 2026-12-06T08:23:35.263Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-009 · 409db6d2d29ade511c8ee4cceb33c7a165b38f7c · `node --test --test-name-pattern ^(?:SC-09 点外部滚动视口变化收起菜单且重复右键不叠加|SC-10 菜单贴近视口右下缘时内收且距边至少 8px|SC-15 菜单打开时切换页签会收起且不复制|SC-07 不选文字右键按落点块取行范围且不带原文|SC-08 段内部分选区与列表选区的行范围|SC-12 Bug 详情右键出菜单且独立与归属两种路径正确|SC-13 用例页签引用写 test-cases\.md 且行号不偏移|SC-16 工作区与看板目录两边内容不同时引用不串源|SC-11 图片右键放行原生且不阻止默认行为|SC-14 首选复制被拒但降级复制成功时按成功处理)$ scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 不选文字右键按落点块取行范围且不带原文
ok 2 - SC-08 段内部分选区与列表选区的行范围
ok 3 - SC-09 点外部滚动视口变化收起菜单且重复右键不叠加
ok 4 - SC-10 菜单贴近视口右下缘时内收且距边至少 8px
ok 5 - SC-11 图片右键放行原生且不阻止默认行为
ok 6 - SC-12 Bug 详情右键出菜单且独立与归属两种路径正确
ok 7 - SC-13 用例页签引用写 test-cases.md 且行号不偏移
ok 8 - SC-14 首选复制被拒但降级复制成功时按成功处理
ok 9 - SC-15 菜单打开时切换页签会收起且不复制
ok 10 - SC-16 工作区与看板目录两边内容不同时引用不串源
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-06T08:23:41.075Z · /Users/adichou/Documents/src/agent-team-board · dab2e32d9b20a16169f31e91210561a7bca37ce6 · `node --test --test-name-pattern ^(?:SC-01 文档页签右键弹出讨论菜单且零页面报错|SC-02 复制引用逐字等于删除前格式且反馈正确|SC-03 围栏内选区行号按围栏修正|SC-05 工作区文档引用指向工作区并带讨论要求|SC-04 页签失配与链接右键放行原生且零报错|SC-06 复制失败降级手动复制且恢复后可重试)$ scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 文档页签右键弹出讨论菜单且零页面报错
ok 2 - SC-02 复制引用逐字等于删除前格式且反馈正确
ok 3 - SC-03 围栏内选区行号按围栏修正
ok 4 - SC-04 页签失配与链接右键放行原生且零报错
ok 5 - SC-05 工作区文档引用指向工作区并带讨论要求
ok 6 - SC-06 复制失败降级手动复制且恢复后可重试
````

- 2026-12-06T08:23:43.981Z · /Users/adichou/Documents/src/agent-team-board · dab2e32d9b20a16169f31e91210561a7bca37ce6 · `node --test --test-name-pattern ^(?:SC-09 点外部滚动视口变化收起菜单且重复右键不叠加|SC-10 菜单贴近视口右下缘时内收且距边至少 8px|SC-15 菜单打开时切换页签会收起且不复制|SC-07 不选文字右键按落点块取行范围且不带原文|SC-08 段内部分选区与列表选区的行范围|SC-12 Bug 详情右键出菜单且独立与归属两种路径正确|SC-13 用例页签引用写 test-cases\.md 且行号不偏移|SC-16 工作区与看板目录两边内容不同时引用不串源|SC-11 图片右键放行原生且不阻止默认行为|SC-14 首选复制被拒但降级复制成功时按成功处理)$ scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-07 不选文字右键按落点块取行范围且不带原文
ok 2 - SC-08 段内部分选区与列表选区的行范围
ok 3 - SC-09 点外部滚动视口变化收起菜单且重复右键不叠加
ok 4 - SC-10 菜单贴近视口右下缘时内收且距边至少 8px
ok 5 - SC-11 图片右键放行原生且不阻止默认行为
ok 6 - SC-12 Bug 详情右键出菜单且独立与归属两种路径正确
ok 7 - SC-13 用例页签引用写 test-cases.md 且行号不偏移
ok 8 - SC-14 首选复制被拒但降级复制成功时按成功处理
ok 9 - SC-15 菜单打开时切换页签会收起且不复制
ok 10 - SC-16 工作区与看板目录两边内容不同时引用不串源
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-009/1796545329272-5e64bff2`。
