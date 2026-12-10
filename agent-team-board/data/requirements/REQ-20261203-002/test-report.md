# 测试报告 — REQ-20261203-002 启用 ESLint 未定义名字检查（no-undef），防止删除模块后遗留悬空引用

- 时间：2026-12-04T01:10:21.697Z
- 执行者：zcode-dev-reqeslint
- 测试框架：node:test+playwright+eslint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-002
- 上报时工作区 HEAD：ee8ec6ba0f932954eec7acf9c2f166290542451f

启用 ESLint no-undef（SPEC-01）：工厂无开关，接线落在本仓库 eslint.config.mjs 追加三分片 flat config 块（scripts/web 浏览器全局、scripts 根/lib/tests/hooks/commands Node 全局、UI 用例页面片段分片补 Node+浏览器+看板页面自定义全局），globals 预设+es2025，无 disable/ignores/降级/缩范围（SPEC-04 只动本仓库，插件仓库零写入）。SPEC-02 不误报：evaluate 页面片段与页面自定义全局按 scripts/web 现状如实声明。SPEC-03 清理 f_renderBanner 死链四处置点（app.js 端口项、application.mjs 解构 renderBanner/scrollLastLayer/showFile、fileInteractionActions、get files），全库检索零残留；接线后真实红态输出 scripts/web/app.js 75:32 f_renderBanner is not defined（design.md 存证）。10 用例全部登记可执行并全绿（9 条 config 守护 + SC-3.3 看板回归）；lint 0 错 0 警；抽样 project/site-layout/setting/tasks：setting 4 失败与 tasks 22 失败经 stash 对照证实为本分支既有失败，与本单无关；saveFileSnapshot/initFileBoard 两处链外死值按授权范围保留并记入 design。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-04T01:10:21.941Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-002 · ee8ec6ba0f932954eec7acf9c2f166290542451f · `npm run lint` · 通过（退出码 0）
- 2026-12-04T01:11:23.243Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-002 · ee8ec6ba0f932954eec7acf9c2f166290542451f · `node --test --test-name-pattern ^(?:SC-1\.1 人为未定义名字让 lint 失败并指出文件与行号|SC-1\.2 全仓 lint 无错误无警告|SC-1\.3 npm test 经 pretest 先过 lint 门面|SC-2\.1 浏览器全局不误报且 scripts/web 零未定义名字|SC-2\.2 Node 全局不误报且 Node 侧源码零未定义名字|SC-3\.1 规则红态抓到 f_renderBanner 悬空引用|SC-3\.2 全源码扫描无指向已删除代码的引用|SC-4\.1 接线落在本仓库配置，工厂保持无 no-undef 接线|SC-4\.2 no-undef 无降级无忽略且受管面全在检查范围内)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1.1 人为未定义名字让 lint 失败并指出文件与行号
ok 2 - SC-1.2 全仓 lint 无错误无警告
ok 3 - SC-1.3 npm test 经 pretest 先过 lint 门面
ok 4 - SC-2.1 浏览器全局不误报且 scripts/web 零未定义名字
ok 5 - SC-2.2 Node 全局不误报且 Node 侧源码零未定义名字
ok 6 - SC-3.1 规则红态抓到 f_renderBanner 悬空引用
ok 7 - SC-3.2 全源码扫描无指向已删除代码的引用
ok 8 - SC-4.1 接线落在本仓库配置，工厂保持无 no-undef 接线
ok 9 - SC-4.2 no-undef 无降级无忽略且受管面全在检查范围内
````

- 2026-12-04T01:12:23.481Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-002 · ee8ec6ba0f932954eec7acf9c2f166290542451f · `node --test --test-name-pattern ^(?:SC-3\.3 清理死链后看板首页与面板视图切换无未定义名字报错)$ scripts/tests/ui/board/no-undef-cleanup-board-req-20261203-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-3.3 清理死链后看板首页与面板视图切换无未定义名字报错
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-04T01:12:25.182Z · /Users/adichou/Documents/src/agent-team-board · 26ebd0de9acbe22d21b37c4ed44825836f2398ea · `node --test --test-name-pattern ^(?:SC-1\.1 人为未定义名字让 lint 失败并指出文件与行号|SC-1\.2 全仓 lint 无错误无警告|SC-1\.3 npm test 经 pretest 先过 lint 门面|SC-2\.1 浏览器全局不误报且 scripts/web 零未定义名字|SC-2\.2 Node 全局不误报且 Node 侧源码零未定义名字|SC-3\.1 规则红态抓到 f_renderBanner 悬空引用|SC-3\.2 全源码扫描无指向已删除代码的引用|SC-4\.1 接线落在本仓库配置，工厂保持无 no-undef 接线|SC-4\.2 no-undef 无降级无忽略且受管面全在检查范围内)$ scripts/tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-1.1 人为未定义名字让 lint 失败并指出文件与行号
ok 2 - SC-1.2 全仓 lint 无错误无警告
ok 3 - SC-1.3 npm test 经 pretest 先过 lint 门面
ok 4 - SC-2.1 浏览器全局不误报且 scripts/web 零未定义名字
ok 5 - SC-2.2 Node 全局不误报且 Node 侧源码零未定义名字
ok 6 - SC-3.1 规则红态抓到 f_renderBanner 悬空引用
ok 7 - SC-3.2 全源码扫描无指向已删除代码的引用
ok 8 - SC-4.1 接线落在本仓库配置，工厂保持无 no-undef 接线
ok 9 - SC-4.2 no-undef 无降级无忽略且受管面全在检查范围内
````

- 2026-12-04T01:13:33.004Z · /Users/adichou/Documents/src/agent-team-board · 26ebd0de9acbe22d21b37c4ed44825836f2398ea · `node --test --test-name-pattern ^(?:SC-3\.3 清理死链后看板首页与面板视图切换无未定义名字报错)$ scripts/tests/ui/board/no-undef-cleanup-board-req-20261203-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-3.3 清理死链后看板首页与面板视图切换无未定义名字报错
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261203-002/1796346621874-9171d5f3`。
