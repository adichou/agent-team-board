# 测试报告 — BUG-20261215-009 发布到 npm 时登录凭证失效只报 404：无登录态预检、文案误导、无看板内登录入口

- 时间：2026-12-15T23:35:27.272Z
- 执行者：dev-i1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-009
- 上报时工作区 HEAD：caddd38beeac6082c5375b7b5497b4b80722d978

复工复验（人工退回已计划后重跑）：上轮改动完整停放在工作区分支，本轮未改代码未删改用例，复验全绿——npm run lint 0 错误 0 警告；本单 9 用例单跑 2 轮均绿；与 npm-otp 同族并行 21/21 绿；11 个关联既有用例文件 126/126 绿。修复内容：①发布前自动检查新增「npm 登录态」（whoami 指向 publishConfig.registry，未登录拦住发布不跑动作清单并给「去登录」，查询无答复标注未知不阻断）；②npm 失败分类新拆凭证失效一类（E401/ENEEDAUTH 直接定性，404 补 whoami 佐证才定性；authRequired 标记、完整 stderr 留痕、版本保持已发布）；③失败区「登录 npm」主按钮 + 看板内伪终端登录（网址只在内存不落盘，成功展示账号，重试只补 npm 一步）；i18n 中英同步。引入来源 REQ-20261201-010。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:08:27.590Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-009 · dc7dd10dd87bc53a396415d05fb8b1ba9468fba3 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:10:15.037Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-009 · dc7dd10dd87bc53a396415d05fb8b1ba9468fba3 · `node --test --test-name-pattern ^(?:SC-01 已登录时检查通过且确认窗展示账号名|SC-02 未登录时自动检查拦住发布并给出登录入口|SC-03 登录态查询未能确认时标注结果且不阻断确认|SC-04 失效token的404被拒定性为凭证失效并给出登录入口|SC-05 未登录的ENEEDAUTH被拒同样定性为凭证失效|SC-06 登录npm面板展示网址登录成功展示账号且网址不落盘|SC-07 登录成功后重试只补npm一步并发布成功|SC-08 登录等待中取消回到失败终态且可再次登录|SC-09 登录命令失败如实展示报错并提示终端登录)$ scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 未登录时自动检查拦住发布并给出登录入口
ok 2 - SC-01 已登录时检查通过且确认窗展示账号名
ok 3 - SC-03 登录态查询未能确认时标注结果且不阻断确认
ok 4 - SC-04 失效token的404被拒定性为凭证失效并给出登录入口
ok 5 - SC-05 未登录的ENEEDAUTH被拒同样定性为凭证失效
ok 6 - SC-06 登录npm面板展示网址登录成功展示账号且网址不落盘
ok 7 - SC-07 登录成功后重试只补npm一步并发布成功
ok 8 - SC-08 登录等待中取消回到失败终态且可再次登录
ok 9 - SC-09 登录命令失败如实展示报错并提示终端登录
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:10:21.874Z · /Users/adichou/Documents/src/agent-team-board · cdeb11ccb476279629cb5f8d2a4f8fda60702665 · `node --test --test-name-pattern ^(?:SC-01 已登录时检查通过且确认窗展示账号名|SC-02 未登录时自动检查拦住发布并给出登录入口|SC-03 登录态查询未能确认时标注结果且不阻断确认|SC-04 失效token的404被拒定性为凭证失效并给出登录入口|SC-05 未登录的ENEEDAUTH被拒同样定性为凭证失效|SC-06 登录npm面板展示网址登录成功展示账号且网址不落盘|SC-07 登录成功后重试只补npm一步并发布成功|SC-08 登录等待中取消回到失败终态且可再次登录|SC-09 登录命令失败如实展示报错并提示终端登录)$ scripts/tests/ui/build/publish-npm-auth-bug-20261215-009.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-02 未登录时自动检查拦住发布并给出登录入口
ok 2 - SC-01 已登录时检查通过且确认窗展示账号名
ok 3 - SC-03 登录态查询未能确认时标注结果且不阻断确认
ok 4 - SC-04 失效token的404被拒定性为凭证失效并给出登录入口
ok 5 - SC-05 未登录的ENEEDAUTH被拒同样定性为凭证失效
ok 6 - SC-06 登录npm面板展示网址登录成功展示账号且网址不落盘
ok 7 - SC-07 登录成功后重试只补npm一步并发布成功
ok 8 - SC-08 登录等待中取消回到失败终态且可再次登录
ok 9 - SC-09 登录命令失败如实展示报错并提示终端登录
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-009/1797379707444-9a7d5406`。
