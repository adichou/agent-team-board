# 测试报告 — REQ-20261203-001 测试复验按文件类型选择运行器：支持 Swift Testing / XCTest 与 Python，不再对非 JS 用例执行 node --test

- 时间：2026-12-03T12:01:35.027Z
- 执行者：zcode-dev-170-6
- 测试框架：Node.js（node --test + Playwright 黑盒，litenvi-node 口径：lint + 本单关联用例）

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-001
- 上报时工作区 HEAD：02aeceac6c9860ac4a3c163569ed99cce5a5af49

复验按文件类型选运行器：testing 设置分区（声明测试目录/Swift target/scheme/destination/Python 命令）保存读回；复验范围扩为 scripts/tests 前缀+声明目录，运行器分组 node --test / python3 / SwiftPM swift test --filter，组外文件跳过并说明（skippedFiles），各组记录实际命令与失败组文案；case-run 支持 wholeFile 整文件运行、Python 脚本单用例明确拒绝；Python/Swift 用例输出进度识别；任务设置页新增「测试运行器」分区与用例卡「运行整个文件」按钮，i18n 中英文同步。验证：本单 5 用例全绿（node --test scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs，pass 5 / fail 0）；受影响既有用例 confirm-scoped-tests / verify-async / settings / i18n-wiring 通过（settings 套件 SC-SETTING-04/05/17/18 为既有失败，主仓 dev 基线同样失败，与本单无关）；改动文件定向 eslint --max-warnings 0 退出码 0。未覆盖：Xcode 工程 scheme/destination 与模拟器自动启动等真实工程维度（README 开发阶段补充验证维度，本机无工程夹具）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-03T12:01:37.751Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-001 · 02aeceac6c9860ac4a3c163569ed99cce5a5af49 · `npm run lint` · 通过（退出码 0）
- 2026-12-03T12:02:47.634Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261203-001 · 02aeceac6c9860ac4a3c163569ed99cce5a5af49 · `node --test --test-name-pattern ^(?:SC-TR-03 项目声明的测试运行器设置保存后原样读回|SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度|SC-TR-02 未知类型文件跳过并说明且不判失败|SC-TR-04 Python 脚本点单用例明确提示不支持且不执行命令|SC-TR-05 显式运行整个文件按类型选择 python3)$ scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度
ok 2 - SC-TR-02 未知类型文件跳过并说明且不判失败
ok 3 - SC-TR-03 项目声明的测试运行器设置保存后原样读回
ok 4 - SC-TR-04 Python 脚本点单用例明确提示不支持且不执行命令
ok 5 - SC-TR-05 显式运行整个文件按类型选择 python3
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-03T12:02:54.350Z · /Users/adichou/Documents/src/agent-team-board · e0ba8f16bc274d2921366dc9463a22ba248eec87 · `node --test --test-name-pattern ^(?:SC-TR-03 项目声明的测试运行器设置保存后原样读回|SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度|SC-TR-02 未知类型文件跳过并说明且不判失败|SC-TR-04 Python 脚本点单用例明确提示不支持且不执行命令|SC-TR-05 显式运行整个文件按类型选择 python3)$ scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度
ok 2 - SC-TR-02 未知类型文件跳过并说明且不判失败
ok 3 - SC-TR-03 项目声明的测试运行器设置保存后原样读回
ok 4 - SC-TR-04 Python 脚本点单用例明确提示不支持且不执行命令
ok 5 - SC-TR-05 显式运行整个文件按类型选择 python3
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261203-001/1796299297684-e7a49481`。
