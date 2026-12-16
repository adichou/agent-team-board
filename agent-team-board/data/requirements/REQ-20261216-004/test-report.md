# 测试报告 — REQ-20261216-004 设置模块支持配置依赖库本地调试模式

- 时间：2026-12-16T17:58:53.543Z
- 执行者：dev-a
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-004
- 上报时工作区 HEAD：a82b76e55c3005cff726fa6813195e9fcbed988f

复工轮（2026-12-17 分析处置后）：按执行契约在条目工作区 npm install（typescript 就位、清单锁文件无变化）后复跑验证；复跑发现并修复本单实现引入的 SC-PK-01 护栏回归——deps debug 命令注册描述含「swift package edit」的 pack 子串使命令页搜索「pack」命中该命令，改描述措辞修复（未动任何用例与断言，引入来源即本单自身描述文案）；npm run lint 0 错误 0 警告，本单 12 例全绿（UI 文件单跑 2 轮稳定 + 同族并行），settings-layout / homepage-offline / commands 注册表同步 14 例 / apidocs / i18n-wiring / SC-PK-01 护栏全部绿灯

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T18:25:58.572Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-004 · a82b76e55c3005cff726fa6813195e9fcbed988f · `npm run lint` · 通过（退出码 0）
- 2026-12-16T18:27:22.070Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-004 · a82b76e55c3005cff726fa6813195e9fcbed988f · `node --test --test-name-pattern ^(?:SC-01 设置页出现依赖库调试分区与默认形态|SC-02 保存父目录落盘 depDebug 分区并回显|SC-04 服务契约拒绝非法 depDebug 分区且不落盘|SC-05 读取缺省与损坏形态回退默认|SC-03 依赖清单识别展示与开关可用性|SC-12 页面开关打开与关闭调试模式)$ scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置页出现依赖库调试分区与默认形态
ok 2 - SC-02 保存父目录落盘 depDebug 分区并回显
ok 3 - SC-03 依赖清单识别展示与开关可用性
ok 4 - SC-04 服务契约拒绝非法 depDebug 分区且不落盘
ok 5 - SC-05 读取缺省与损坏形态回退默认
ok 6 - SC-12 页面开关打开与关闭调试模式
````

- 2026-12-16T18:27:24.646Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261216-004 · a82b76e55c3005cff726fa6813195e9fcbed988f · `node --test --test-name-pattern ^(?:SC-06 atb deps list 输出清单与调试状态|SC-10 deps list 识别 SwiftPM 与 xcode 边界|SC-07 atb deps debug --on 打开调试并落盘|SC-09 打开失败不置位且未声明库被拒|SC-08 atb deps debug --off 关闭恢复 npm 版本|SC-11 SwiftPM 调试开关走 swift package 联调)$ scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 atb deps list 输出清单与调试状态
ok 2 - SC-07 atb deps debug --on 打开调试并落盘
ok 3 - SC-08 atb deps debug --off 关闭恢复 npm 版本
ok 4 - SC-09 打开失败不置位且未声明库被拒
ok 5 - SC-10 deps list 识别 SwiftPM 与 xcode 边界
ok 6 - SC-11 SwiftPM 调试开关走 swift package 联调
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T18:27:25.476Z · /Users/adichou/Documents/src/agent-team-board · 261a9209beec334e744cad319e3e0871a5bed380 · `node --test --test-name-pattern ^(?:SC-01 设置页出现依赖库调试分区与默认形态|SC-02 保存父目录落盘 depDebug 分区并回显|SC-04 服务契约拒绝非法 depDebug 分区且不落盘|SC-05 读取缺省与损坏形态回退默认|SC-03 依赖清单识别展示与开关可用性|SC-12 页面开关打开与关闭调试模式)$ scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 设置页出现依赖库调试分区与默认形态
ok 2 - SC-02 保存父目录落盘 depDebug 分区并回显
ok 3 - SC-03 依赖清单识别展示与开关可用性
ok 4 - SC-04 服务契约拒绝非法 depDebug 分区且不落盘
ok 5 - SC-05 读取缺省与损坏形态回退默认
ok 6 - SC-12 页面开关打开与关闭调试模式
````

- 2026-12-16T18:27:28.017Z · /Users/adichou/Documents/src/agent-team-board · 261a9209beec334e744cad319e3e0871a5bed380 · `node --test --test-name-pattern ^(?:SC-06 atb deps list 输出清单与调试状态|SC-10 deps list 识别 SwiftPM 与 xcode 边界|SC-07 atb deps debug --on 打开调试并落盘|SC-09 打开失败不置位且未声明库被拒|SC-08 atb deps debug --off 关闭恢复 npm 版本|SC-11 SwiftPM 调试开关走 swift package 联调)$ scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-06 atb deps list 输出清单与调试状态
ok 2 - SC-07 atb deps debug --on 打开调试并落盘
ok 3 - SC-08 atb deps debug --off 关闭恢复 npm 版本
ok 4 - SC-09 打开失败不置位且未声明库被拒
ok 5 - SC-10 deps list 识别 SwiftPM 与 xcode 边界
ok 6 - SC-11 SwiftPM 调试开关走 swift package 联调
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261216-004/1797445558474-cd1b24c3`。
