# 测试报告 — BUG-20261204-009 文档右键的讨论菜单无法打开（右键报错，讨论引用复制不可用）

- 时间：2026-12-05T23:40:11.910Z
- 执行者：sess_subagent_agent_6ba918e3-b03b-4a91-9e15-66b6a7f6a0de
- 测试框架：Node.js (node:test + Playwright UI)

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-009
- 上报时工作区 HEAD：59b96d053a86a03b5f5d73b075c87a3884c62b2c

按删除前实现恢复文档右键「💬 讨论」引用链路五段（docContextAvailable、docSelLines、docRefPath、buildDocRef 转发、copyDocumentReference）与 .doc-ctx-menu/.doc-ctx-item 样式，并恢复抽屉重绘/切页签/关抽屉收起菜单与 contextmenu 唯一注册点；另修 cases 页签剥首标题导致的块行号偏移（f_strippedLeadLineCount 补回前缀行数），更正 requirements-document-rules.test.mjs 头部说明。复核分析轮修订后的用例（SC-03 期望行号改为真实第 8–9 行）无需再动实现。验证：npx eslint 六个涉及文件 --max-warnings 0 通过；node --test doc-ctx-menu-bug-20261204-009.test.mjs 6 例 6 绿（约 3 秒）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-05T23:40:22.252Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-009 · 59b96d053a86a03b5f5d73b075c87a3884c62b2c · `npm run lint` · 通过（退出码 0）
- 2026-12-05T23:41:30.000Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261204-009 · 59b96d053a86a03b5f5d73b075c87a3884c62b2c · `node --test --test-name-pattern ^(?:SC-01 文档页签右键弹出讨论菜单且零页面报错|SC-02 复制引用逐字等于删除前格式且反馈正确|SC-03 围栏内选区行号按围栏修正|SC-05 工作区文档引用指向工作区并带讨论要求|SC-04 页签失配与链接右键放行原生且零报错|SC-06 复制失败降级手动复制且恢复后可重试)$ scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 文档页签右键弹出讨论菜单且零页面报错
ok 2 - SC-02 复制引用逐字等于删除前格式且反馈正确
ok 3 - SC-03 围栏内选区行号按围栏修正
ok 4 - SC-04 页签失配与链接右键放行原生且零报错
ok 5 - SC-05 工作区文档引用指向工作区并带讨论要求
ok 6 - SC-06 复制失败降级手动复制且恢复后可重试
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-05T23:41:33.084Z · /Users/adichou/Documents/src/agent-team-board · 534c86a5e6c65a80ebe55c4e50f0af2eda3da1a0 · `node --test --test-name-pattern ^(?:SC-01 文档页签右键弹出讨论菜单且零页面报错|SC-02 复制引用逐字等于删除前格式且反馈正确|SC-03 围栏内选区行号按围栏修正|SC-05 工作区文档引用指向工作区并带讨论要求|SC-04 页签失配与链接右键放行原生且零报错|SC-06 复制失败降级手动复制且恢复后可重试)$ scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 文档页签右键弹出讨论菜单且零页面报错
ok 2 - SC-02 复制引用逐字等于删除前格式且反馈正确
ok 3 - SC-03 围栏内选区行号按围栏修正
ok 4 - SC-04 页签失配与链接右键放行原生且零报错
ok 5 - SC-05 工作区文档引用指向工作区并带讨论要求
ok 6 - SC-06 复制失败降级手动复制且恢复后可重试
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261204-009/1796514022161-95f0d9bc`。
