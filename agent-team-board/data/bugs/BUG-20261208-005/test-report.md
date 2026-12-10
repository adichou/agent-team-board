# 测试报告 — BUG-20261208-005 英文界面在 1440 宽度下顶栏溢出、标题折行

- 时间：2026-12-09T00:01:52.851Z
- 执行者：zcode-dev-b005
- 测试框架：node --test + eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-005
- 上报时工作区 HEAD：b55913491c82f7092a5a038d6b5677b0c66bc02a

修复 1440 宽英文顶栏溢出：根因实测为英文标签总宽 1487px 超可用宽度 47px，缺口全由品牌区吸收致标题折行顶栏增高；引入来源 REQ-20261126-002（新增反馈按钮）。改 style.css：标题恒单行省略号截断，顶栏/页签/按钮间距内边距收紧让出约 60px，语言等四键设中英同宽下限，页签与按钮行高固定 19px 消除中英 1-4px 高度差。关联用例 topbar-bug-20261208-005 两例修复前双红修复后全绿；SC-SITE-01、layout-req-20261124-001、反馈入口、站点 i18n 共 44 例实跑通过，eslint 全量 0 告警。无文案改动，不涉及 i18n 同步。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-09T00:02:01.713Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-005 · b55913491c82f7092a5a038d6b5677b0c66bc02a · `npm run lint` · 通过（退出码 0）
- 2026-12-09T00:03:35.327Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261208-005 · b55913491c82f7092a5a038d6b5677b0c66bc02a · `node --test --test-name-pattern ^(?:SC-01 切英文后标题和顶栏不增高|SC-02 两次点击同一位置后回到中文)$ scripts/tests/ui/site/topbar-bug-20261208-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 切英文后标题和顶栏不增高
ok 2 - SC-02 两次点击同一位置后回到中文
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-09T00:03:37.243Z · /Users/adichou/Documents/src/agent-team-board · 93f296f7d641212fc2d3e62fd72c03e2168ca24e · `node --test --test-name-pattern ^(?:SC-01 切英文后标题和顶栏不增高|SC-02 两次点击同一位置后回到中文)$ scripts/tests/ui/site/topbar-bug-20261208-005.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 切英文后标题和顶栏不增高
ok 2 - SC-02 两次点击同一位置后回到中文
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261208-005/1796774521649-42d1edca`。
