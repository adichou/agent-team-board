# 测试报告 — REQ-20261207-004 发布模块布局优化

- 时间：2026-12-07T17:49:18.589Z
- 执行者：sess_subagent_agent_400d2f71-5353-416c-afd3-14033f033ea9
- 测试框架：Node.js（node --test + Playwright UI 黑盒）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-004
- 上报时工作区 HEAD：f1fcb4a6587e2b237285fa57c95cb2aec240ab24

布局实现（停放提交 9ba2d591 复工）与规格逐条核对一致：左缘导航、顶部页签、更多展开不进快照、全宽详情、删除迁概况行、i18n 中英同步。npm run lint 0 错 0 警；布局套件 8/8、VC 套件 8/8 全绿，两套件连跑 2 轮均 16/16 稳定。未新增用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-07T17:49:20.897Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-004 · f1fcb4a6587e2b237285fa57c95cb2aec240ab24 · `npm run lint` · 通过（退出码 0）
- 2026-12-07T17:50:48.807Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-004 · f1fcb4a6587e2b237285fa57c95cb2aec240ab24 · `node --test --test-name-pattern ^(?:SC-BLD-LAYOUT-01 左缘竖向导航结构与顶部页签退场|SC-BLD-LAYOUT-02 左缘导航切换与选中记忆|SC-BLD-LAYOUT-03 版本页签行与全宽详情切换|SC-BLD-LAYOUT-04 默认三页签与更多展开|SC-BLD-LAYOUT-05 少于等于三个版本无更多按钮|SC-BLD-LAYOUT-06 模块搜索全局面板且页签行不收窄|SC-BLD-LAYOUT-07 非git仓库导航与空态|SC-BLD-LAYOUT-08 零版本页签行空态)$ scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BLD-LAYOUT-01 左缘竖向导航结构与顶部页签退场
ok 2 - SC-BLD-LAYOUT-02 左缘导航切换与选中记忆
ok 3 - SC-BLD-LAYOUT-03 版本页签行与全宽详情切换
ok 4 - SC-BLD-LAYOUT-04 默认三页签与更多展开
ok 5 - SC-BLD-LAYOUT-05 少于等于三个版本无更多按钮
ok 6 - SC-BLD-LAYOUT-06 模块搜索全局面板且页签行不收窄
ok 7 - SC-BLD-LAYOUT-07 非git仓库导航与空态
ok 8 - SC-BLD-LAYOUT-08 零版本页签行空态
````

- 2026-12-07T17:50:51.529Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-004 · f1fcb4a6587e2b237285fa57c95cb2aec240ab24 · `node --test --test-name-pattern ^(?:SC-BUILD-VC-07 无版本空态引导|SC-BUILD-VC-02 页签精简与删除键详情位|SC-BUILD-VC-03 概况操作行三键与切步隐藏|SC-BUILD-VC-04 切换版本换绑与弹窗对单|SC-BUILD-VC-08 版本号与发布于显示)$ scripts/tests/ui/build/build-ver-card.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUILD-VC-02 页签精简与删除键详情位
ok 2 - SC-BUILD-VC-03 概况操作行三键与切步隐藏
ok 3 - SC-BUILD-VC-04 切换版本换绑与弹窗对单
ok 4 - SC-BUILD-VC-07 无版本空态引导
ok 5 - SC-BUILD-VC-08 版本号与发布于显示
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-07T17:50:54.468Z · /Users/adichou/Documents/src/agent-team-board · db2dcd25eca1c8b2078a9c0bb74fec0b464ab193 · `node --test --test-name-pattern ^(?:SC-BLD-LAYOUT-01 左缘竖向导航结构与顶部页签退场|SC-BLD-LAYOUT-02 左缘导航切换与选中记忆|SC-BLD-LAYOUT-03 版本页签行与全宽详情切换|SC-BLD-LAYOUT-04 默认三页签与更多展开|SC-BLD-LAYOUT-05 少于等于三个版本无更多按钮|SC-BLD-LAYOUT-06 模块搜索全局面板且页签行不收窄|SC-BLD-LAYOUT-07 非git仓库导航与空态|SC-BLD-LAYOUT-08 零版本页签行空态)$ scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BLD-LAYOUT-01 左缘竖向导航结构与顶部页签退场
ok 2 - SC-BLD-LAYOUT-02 左缘导航切换与选中记忆
ok 3 - SC-BLD-LAYOUT-03 版本页签行与全宽详情切换
ok 4 - SC-BLD-LAYOUT-04 默认三页签与更多展开
ok 5 - SC-BLD-LAYOUT-05 少于等于三个版本无更多按钮
ok 6 - SC-BLD-LAYOUT-06 模块搜索全局面板且页签行不收窄
ok 7 - SC-BLD-LAYOUT-07 非git仓库导航与空态
ok 8 - SC-BLD-LAYOUT-08 零版本页签行空态
````

- 2026-12-07T17:50:57.010Z · /Users/adichou/Documents/src/agent-team-board · db2dcd25eca1c8b2078a9c0bb74fec0b464ab193 · `node --test --test-name-pattern ^(?:SC-BUILD-VC-07 无版本空态引导|SC-BUILD-VC-02 页签精简与删除键详情位|SC-BUILD-VC-03 概况操作行三键与切步隐藏|SC-BUILD-VC-04 切换版本换绑与弹窗对单|SC-BUILD-VC-08 版本号与发布于显示)$ scripts/tests/ui/build/build-ver-card.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUILD-VC-02 页签精简与删除键详情位
ok 2 - SC-BUILD-VC-03 概况操作行三键与切步隐藏
ok 3 - SC-BUILD-VC-04 切换版本换绑与弹窗对单
ok 4 - SC-BUILD-VC-07 无版本空态引导
ok 5 - SC-BUILD-VC-08 版本号与发布于显示
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261207-004/1796665760802-41f7273d`。
