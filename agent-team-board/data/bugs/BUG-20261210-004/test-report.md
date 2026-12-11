# 测试报告 — BUG-20261210-004 发布到 npm 失败时，失败原因被截断成安装包文件清单，看不到 npm 的真实报错

- 时间：2026-12-11T00:56:30.546Z
- 执行者：dev-loop
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-004
- 上报时工作区 HEAD：27213f6134cdb619a2bd03cd53f3def0fc6b54b0

发布失败提示改以报错行为准：npm 取 npm error 行、git 取拒绝块行，超长末尾截断加省略号；f_npmExec 不再从开头截断 stderr，明确拒绝/结果不明判定恢复保真；失败运行记录 error.stderr 保留原始输出。引入来源 REQ-20261201-010（atb list 核验 done）。本单 7 例先红后绿，关联回归 79 例全绿，lint 通过，无新增用例。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-11T00:56:49.794Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-004 · 27213f6134cdb619a2bd03cd53f3def0fc6b54b0 · `npm run lint` · 通过（退出码 0）
- 2026-12-11T00:58:20.339Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261210-004 · 27213f6134cdb619a2bd03cd53f3def0fc6b54b0 · `node --test --test-name-pattern ^(?:SC-01 失败提示取末尾 EOTP 报错、不取开头文件清单|SC-02 超长报错行末尾截断并以省略号标注|SC-03 取不到错误行时退回 stderr 末尾内容|SC-04 运行记录保留开头片段与末尾完整报错行|SC-05 长清单加末尾 E403 仍按明确拒绝且提示含 E403|SC-06 长清单加末尾网络错误码按结果不明转对账|SC-07 推送被拒时提示含末尾拒绝原因、不含开头进度噪声)$ scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 失败提示取末尾 EOTP 报错、不取开头文件清单
ok 2 - SC-02 超长报错行末尾截断并以省略号标注
ok 3 - SC-03 取不到错误行时退回 stderr 末尾内容
ok 4 - SC-04 运行记录保留开头片段与末尾完整报错行
ok 5 - SC-05 长清单加末尾 E403 仍按明确拒绝且提示含 E403
ok 6 - SC-06 长清单加末尾网络错误码按结果不明转对账
ok 7 - SC-07 推送被拒时提示含末尾拒绝原因、不含开头进度噪声
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-11T00:58:24.785Z · /Users/adichou/Documents/src/agent-team-board · 0593a58c560c6200907887298a9396801a649d06 · `node --test --test-name-pattern ^(?:SC-01 失败提示取末尾 EOTP 报错、不取开头文件清单|SC-02 超长报错行末尾截断并以省略号标注|SC-03 取不到错误行时退回 stderr 末尾内容|SC-04 运行记录保留开头片段与末尾完整报错行|SC-05 长清单加末尾 E403 仍按明确拒绝且提示含 E403|SC-06 长清单加末尾网络错误码按结果不明转对账|SC-07 推送被拒时提示含末尾拒绝原因、不含开头进度噪声)$ scripts/tests/ui/build/publish-npm-reason-bug-20261210-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 失败提示取末尾 EOTP 报错、不取开头文件清单
ok 2 - SC-02 超长报错行末尾截断并以省略号标注
ok 3 - SC-03 取不到错误行时退回 stderr 末尾内容
ok 4 - SC-04 运行记录保留开头片段与末尾完整报错行
ok 5 - SC-05 长清单加末尾 E403 仍按明确拒绝且提示含 E403
ok 6 - SC-06 长清单加末尾网络错误码按结果不明转对账
ok 7 - SC-07 推送被拒时提示含末尾拒绝原因、不含开头进度噪声
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261210-004/1796950609724-c2fdbbe7`。
