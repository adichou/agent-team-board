# 测试报告 — REQ-20261213-004 发布自动检查：确认变更后的依赖版本在 npm 上存在，不存在时点名提示

- 时间：2026-12-13T13:13:39.189Z
- 执行者：req-20261213-004
- 测试框架：node:test + ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-004
- 上报时工作区 HEAD：40d696e9152b8c57e5b94f0c1892c69e11cab2ec

复工第2轮开发（run-20261213-1013）：核对第1轮实现与夹具修订均在现场；npm run lint 0错误0警告；本单关联用例 11/11 全绿（dep-baseline 2/2、dep-versions 9/9，SC-05/SC-08 夹具修订后已跑到页面断言并通过）。无新增用例，未删改任何用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-13T13:21:46.600Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-004 · a5d5c8c9c79d08ae00cde27cfc417777a46f1864 · `npm run lint` · 通过（退出码 0）
- 2026-12-13T13:25:56.688Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-004 · a5d5c8c9c79d08ae00cde27cfc417777a46f1864 · `node --test --test-name-pattern ^(?:第一次合并开始时把合并前 main 头记入版本记录|之后的合并不覆盖已记录的合并前基线)$ scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - 第一次合并开始时把合并前 main 头记入版本记录
ok 2 - 之后的合并不覆盖已记录的合并前基线
````

- 2026-12-13T13:26:00.225Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261213-004 · a5d5c8c9c79d08ae00cde27cfc417777a46f1864 · `node --test --test-name-pattern ^(?:不可校验声明形态不查询并如实列出未校验|file 声明由既有本地依赖检查负责且新检查项不重复报告|读不到合并前基线时按全部依赖确认并说明|只对新增与版本变化的依赖在项目根发起查询|变更依赖全部存在时通过并写明确认个数|依赖无变化时通过且不查询仓库|版本不存在时点名依赖并拦住发布|查询失败按无法确认拦住发布|无 package\.json 项目通过并如实标注未检测)$ scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - 不可校验声明形态不查询并如实列出未校验
ok 2 - file 声明由既有本地依赖检查负责且新检查项不重复报告
ok 3 - 读不到合并前基线时按全部依赖确认并说明
ok 4 - 只对新增与版本变化的依赖在项目根发起查询
ok 5 - 变更依赖全部存在时通过并写明确认个数
ok 6 - 依赖无变化时通过且不查询仓库
ok 7 - 版本不存在时点名依赖并拦住发布
ok 8 - 查询失败按无法确认拦住发布
ok 9 - 无 package.json 项目通过并如实标注未检测
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-13T13:26:06.944Z · /Users/adichou/Documents/src/agent-team-board · 2fa55e1b936a4c5a2d215cc623a2b8335f98b296 · `node --test --test-name-pattern ^(?:第一次合并开始时把合并前 main 头记入版本记录|之后的合并不覆盖已记录的合并前基线)$ scripts/tests/ui/build/dep-baseline-req-20261213-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - 第一次合并开始时把合并前 main 头记入版本记录
ok 2 - 之后的合并不覆盖已记录的合并前基线
````

- 2026-12-13T13:26:10.128Z · /Users/adichou/Documents/src/agent-team-board · 2fa55e1b936a4c5a2d215cc623a2b8335f98b296 · `node --test --test-name-pattern ^(?:不可校验声明形态不查询并如实列出未校验|file 声明由既有本地依赖检查负责且新检查项不重复报告|读不到合并前基线时按全部依赖确认并说明|只对新增与版本变化的依赖在项目根发起查询|变更依赖全部存在时通过并写明确认个数|依赖无变化时通过且不查询仓库|版本不存在时点名依赖并拦住发布|查询失败按无法确认拦住发布|无 package\.json 项目通过并如实标注未检测)$ scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - 不可校验声明形态不查询并如实列出未校验
ok 2 - file 声明由既有本地依赖检查负责且新检查项不重复报告
ok 3 - 读不到合并前基线时按全部依赖确认并说明
ok 4 - 只对新增与版本变化的依赖在项目根发起查询
ok 5 - 变更依赖全部存在时通过并写明确认个数
ok 6 - 依赖无变化时通过且不查询仓库
ok 7 - 版本不存在时点名依赖并拦住发布
ok 8 - 查询失败按无法确认拦住发布
ok 9 - 无 package.json 项目通过并如实标注未检测
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261213-004/1797168106273-b3859c89`。
