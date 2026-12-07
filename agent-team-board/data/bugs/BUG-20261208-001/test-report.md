# 测试报告 — BUG-20261208-001 发布模块存在多处没有 i18n 的文本

- 时间：2026-12-07T19:47:52.583Z
- 执行者：zcode-dev-w11
- 测试框架：Node.js node:test + Playwright expect（lite-browser 真实浏览器黑盒）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-001
- 上报时工作区 HEAD：cb32308a9a6f880920d4d285313a32ee067dc758

收口轮：停放实现（83efa84c）与三版用例复核齐全，本轮零代码改动。本单套件 10/10 绿 exit 0；lint 四改动文件 0 错 0 警；i18n-wiring 4/4；同族回归 site 往返 12/13、build-edit 11/12，各 1 例失败经核为 dev 基线既有（SC-BUG-004-08 语言按钮连点、SC-BUILD-EDIT-10 操作行键数断言过期），非本单责任。引入来源：未定位（排查过程）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T19:47:56.904Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-001 · cb32308a9a6f880920d4d285313a32ee067dc758 · `npm run lint` · 通过（退出码 0）
- 2026-12-07T19:49:22.210Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-001 · cb32308a9a6f880920d4d285313a32ee067dc758 · `node --test --test-name-pattern ^(?:SC-BUG-20261208-001-01 英文模式版本列表区无残留中文|SC-BUG-20261208-001-02 英文模式版本列表空态无残留中文|SC-BUG-20261208-001-03 英文模式卡片操作与删除确认无残留中文|SC-BUG-20261208-001-04 英文模式新建版本面板无残留中文|SC-BUG-20261208-001-05 英文模式概况详情头与添加条目无残留中文|SC-BUG-20261208-001-06 英文模式挑选合并步与确认框无残留中文|SC-BUG-20261208-001-07 英文模式文档与翻译步组合句无残留中文|SC-BUG-20261208-001-08 英文模式文档合并步无残留中文|SC-BUG-20261208-001-10 英文模式步骤条门禁提示无残留中文)$ scripts/tests/ui/build/build-i18n-bug-20261208-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUG-20261208-001-01 英文模式版本列表区无残留中文
ok 2 - SC-BUG-20261208-001-02 英文模式版本列表空态无残留中文
ok 3 - SC-BUG-20261208-001-03 英文模式卡片操作与删除确认无残留中文
ok 4 - SC-BUG-20261208-001-04 英文模式新建版本面板无残留中文
ok 5 - SC-BUG-20261208-001-05 英文模式概况详情头与添加条目无残留中文
ok 6 - SC-BUG-20261208-001-06 英文模式挑选合并步与确认框无残留中文
ok 7 - SC-BUG-20261208-001-07 英文模式文档与翻译步组合句无残留中文
ok 8 - SC-BUG-20261208-001-08 英文模式文档合并步无残留中文
ok 9 - SC-BUG-20261208-001-10 英文模式步骤条门禁提示无残留中文
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261208-001/1796672876830-9e57e983`。
