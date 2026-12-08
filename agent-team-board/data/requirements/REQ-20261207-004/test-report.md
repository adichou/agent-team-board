# 测试报告 — REQ-20261207-004 发布模块布局优化

- 时间：2026-12-08T19:15:33.052Z
- 执行者：REQ-20261207-004
- 测试框架：node-js

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-004
- 上报时工作区 HEAD：a9ae01e6fb4cc50bb1e9521e071c50410210af99

按 SPEC-05 修订口径（2026-12-08 创建人裁定）把「AI 完善 → 编辑 → 删除」三键自概况步内容区顶部迁至详情标题栏右侧（header.rel-detail-head，左栏 .bld-detail-head-main 占满剩余宽度可换行，操作行靠右贴齐、行内不换行、窄屏整组折到左栏下方），仅「选择条目与提交」步渲染，切其余四步整组隐藏、切回恢复；删除键 data-ver-delete / quiet / aria-label、禁用与确认弹窗、防重复口径不变。仅改 scripts/web/build.js 与 scripts/web/style.css，无新增用例。验证：修复前 VC-03 红于「详情标题栏应恰三键 0 !== 3」（还原实现复跑取证）；修复后 build-ver-card 8 例、build-layout-req-20261207-004 8 例全绿；波及邻近套件 build-edit 12 例 + build-time 1 例、build-i18n-bug-20261208-001 10 例全绿无回归；ESLint 改动文件与两测试文件 0 错误 0 警告。证据落盘 runs/run-20261209-872/。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-08T19:15:37.153Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-004 · a9ae01e6fb4cc50bb1e9521e071c50410210af99 · `npm run lint` · 通过（退出码 0）
- 2026-12-08T19:17:01.583Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-004 · a9ae01e6fb4cc50bb1e9521e071c50410210af99 · `node --test --test-name-pattern ^(?:SC-BLD-LAYOUT-01 左缘竖向导航结构与顶部页签退场|SC-BLD-LAYOUT-02 左缘导航切换与选中记忆|SC-BLD-LAYOUT-03 版本页签行与全宽详情切换|SC-BLD-LAYOUT-04 默认三页签与更多展开|SC-BLD-LAYOUT-05 少于等于三个版本无更多按钮|SC-BLD-LAYOUT-06 模块搜索全局面板且页签行不收窄|SC-BLD-LAYOUT-07 非git仓库导航与空态|SC-BLD-LAYOUT-08 零版本页签行空态)$ scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs` · 通过（退出码 0）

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

- 2026-12-08T19:17:04.156Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-004 · a9ae01e6fb4cc50bb1e9521e071c50410210af99 · `node --test --test-name-pattern ^(?:SC-BUILD-VC-07 无版本空态引导|SC-BUILD-VC-02 页签精简与删除键详情位|SC-BUILD-VC-03 标题栏三键与切步隐藏|SC-BUILD-VC-04 切换版本换绑与弹窗对单|SC-BUILD-VC-08 版本号与发布于显示)$ scripts/tests/ui/build/build-ver-card.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUILD-VC-02 页签精简与删除键详情位
ok 2 - SC-BUILD-VC-03 标题栏三键与切步隐藏
ok 3 - SC-BUILD-VC-04 切换版本换绑与弹窗对单
ok 4 - SC-BUILD-VC-07 无版本空态引导
ok 5 - SC-BUILD-VC-08 版本号与发布于显示
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-08T19:17:07.088Z · /Users/adichou/Documents/src/agent-team-board · 4e0cb071642bf8962212fd1812f234b8a2201eb3 · `node --test --test-name-pattern ^(?:SC-BLD-LAYOUT-01 左缘竖向导航结构与顶部页签退场|SC-BLD-LAYOUT-02 左缘导航切换与选中记忆|SC-BLD-LAYOUT-03 版本页签行与全宽详情切换|SC-BLD-LAYOUT-04 默认三页签与更多展开|SC-BLD-LAYOUT-05 少于等于三个版本无更多按钮|SC-BLD-LAYOUT-06 模块搜索全局面板且页签行不收窄|SC-BLD-LAYOUT-07 非git仓库导航与空态|SC-BLD-LAYOUT-08 零版本页签行空态)$ scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs` · 通过（退出码 0）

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

- 2026-12-08T19:17:09.639Z · /Users/adichou/Documents/src/agent-team-board · 4e0cb071642bf8962212fd1812f234b8a2201eb3 · `node --test --test-name-pattern ^(?:SC-BUILD-VC-07 无版本空态引导|SC-BUILD-VC-02 页签精简与删除键详情位|SC-BUILD-VC-03 标题栏三键与切步隐藏|SC-BUILD-VC-04 切换版本换绑与弹窗对单|SC-BUILD-VC-08 版本号与发布于显示)$ scripts/tests/ui/build/build-ver-card.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-BUILD-VC-02 页签精简与删除键详情位
ok 2 - SC-BUILD-VC-03 标题栏三键与切步隐藏
ok 3 - SC-BUILD-VC-04 切换版本换绑与弹窗对单
ok 4 - SC-BUILD-VC-07 无版本空态引导
ok 5 - SC-BUILD-VC-08 版本号与发布于显示
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261207-004/1796757337072-7ad23805`。
