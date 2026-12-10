# 测试报告 — REQ-20261124-001 界面布局优化

- 时间：2026-11-28T11:38:37.879Z
- 执行者：zcode-batch-138-2
- 测试框架：node:test + Playwright
- 覆盖率：未统计

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-001
- 上报时工作区 HEAD：9b987b9399915ec0dc4a11b54fe0b77c07ed18ae

续跑停放工作区：修复 SC-17 英文界面排序提示夹中文（翻译层动态词条占位符现按静态词典翻译）与点选后提示延迟更新；关联用例 34+73 全绿、lint 退出 0；既有失败 W1c（app.js 注释含 i18n 字样）非本单改动，详见 test-report.md

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率统一以「npm run test:coverage」
（node --test --experimental-test-coverage）内置报告为准，仅作报告不设套件内自证门槛；
过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-11-28T11:38:40.062Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-001 · 9b987b9399915ec0dc4a11b54fe0b77c07ed18ae · `npm run lint` · 通过（退出码 0）
- 2026-11-28T11:38:47.491Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-001 · 9b987b9399915ec0dc4a11b54fe0b77c07ed18ae · `node --test --test-name-pattern ^(?:SC-01 需求发布任务不再显示副标题且副标题行不占高度|SC-02 搜索入口固定在窗口左下角且默认收起|SC-03 点击搜索图标展开输入框并聚焦|SC-04 快捷键斜杠展开搜索且Esc收起|SC-05 三个模块共用同一搜索入口且关键词保留|SC-06 空输入点击外部或Esc收起而有内容时不收起|SC-07 刷新后有关键词直接展开而无关键词保持收起|SC-08 搜索失败保留关键词并保持展开且重试后恢复|SC-09 搜索在途时切换模块迟到的旧响应不改变入口状态|SC-10 排序图标位于筛选栏底部六档之下|SC-11 点击排序图标展开五项菜单且当前项选中|SC-12 选择排序后列表重排菜单收起并记住选择|SC-13 排序入口只在需求模块且看板已初始化时显示|SC-14 点击菜单外或Esc只收起菜单不改变排序|SC-15 排序菜单展开时自动刷新不重建入口|SC-16 窄屏详情覆盖层出现时搜索图标仍可见可点|SC-17 英文界面下新入口的文案同步)$ scripts/tests/ui/site/layout-req-20261124-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 需求发布任务不再显示副标题且副标题行不占高度
ok 2 - SC-02 搜索入口固定在窗口左下角且默认收起
ok 3 - SC-03 点击搜索图标展开输入框并聚焦
ok 4 - SC-04 快捷键斜杠展开搜索且Esc收起
ok 5 - SC-05 三个模块共用同一搜索入口且关键词保留
ok 6 - SC-06 空输入点击外部或Esc收起而有内容时不收起
ok 7 - SC-07 刷新后有关键词直接展开而无关键词保持收起
ok 8 - SC-08 搜索失败保留关键词并保持展开且重试后恢复
ok 9 - SC-09 搜索在途时切换模块迟到的旧响应不改变入口状态
ok 10 - SC-10 排序图标位于筛选栏底部六档之下
ok 11 - SC-11 点击排序图标展开五项菜单且当前项选中
ok 12 - SC-12 选择排序后列表重排菜单收起并记住选择
ok 13 - SC-13 排序入口只在需求模块且看板已初始化时显示
ok 14 - SC-14 点击菜单外或Esc只收起菜单不改变排序
ok 15 - SC-15 排序菜单展开时自动刷新不重建入口
ok 16 - SC-16 窄屏详情覆盖层出现时搜索图标仍可见可点
ok 17 - SC-17 英文界面下新入口的文案同步
````

- 2026-11-28T11:38:55.032Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261124-001 · 9b987b9399915ec0dc4a11b54fe0b77c07ed18ae · `node --test --test-name-pattern ^(?:SC-REQ-VISUAL-03 排序搜索分置不重叠)$ scripts/tests/ui/requirements/requirements-list.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-REQ-VISUAL-03 排序搜索分置不重叠
````


## 合回后复验

依赖安装尚未运行。

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261124-001/1795865919927-609a81e9`。
