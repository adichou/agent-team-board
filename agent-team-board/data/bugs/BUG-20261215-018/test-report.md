# 测试报告 — BUG-20261215-018 在 swift 项目的测试用例中不支持运行指定用例，同时运行整个文件报错

- 时间：2026-12-15T23:48:14.104Z
- 执行者：dev-q1
- 测试框架：node

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-018
- 上报时工作区 HEAD：7998767f70614ca776b9c09afe4eabbbbcf0fb99

Swift 用例运行入口接线复用合回验证装配（来源 REQ-20261203-001，其 .swift 分支「暂不支持」前提在 REQ-20261215-002 后已不成立）：case-run.mjs 单跑经引用解析+目标推导+字面量实参执行 swift test --filter（零匹配不假通过）；整文件跑按文件枚举全部测试方法逐方法一条命令，枚举空返回提示不执行；case-ref.js Swift 卡补「运行」按钮，运行全部显式限定 JS 卡；i18n 新增词条中英文同步。验证：lint 0 错误 0 警告；本单关联用例 6 绿 0 红；受影响既有用例 req-detail-testcase 10 绿 0 红（SC-CASES-TAB-01 修订转绿、护栏 SC-CASES-TAB-04 保持绿）；i18n-wiring 4 绿 0 红；稳定性复核 SC-06 单跑 5 次、同族并行 16/16 全过。未覆盖：真实 swift 工具链执行结果（命令形态与合回验证同源）、运行全部纳入 Swift 卡（规格显式保持 JS-only）。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T00:19:39.626Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-018 · d06ee18a82dca1ed75ec367ea3c264aae5f7342d · `npm run lint` · 通过（退出码 0）
- 2026-12-16T00:21:23.474Z · /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261215-018 · d06ee18a82dca1ed75ec367ea3c264aae5f7342d · `node --test --test-name-pattern ^(?:SC-01 Swift 卡单跑按字面量实参真实运行并通过|SC-03 整文件运行枚举文件内全部测试方法并通过|SC-06 整文件枚举不到测试方法不执行命令|SC-02 零匹配退出码 0 不假通过|SC-04 整文件部分失败判失败且错误详情可定位|SC-05 方法定位失败不执行命令)$ scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Swift 卡单跑按字面量实参真实运行并通过
ok 2 - SC-02 零匹配退出码 0 不假通过
ok 3 - SC-03 整文件运行枚举文件内全部测试方法并通过
ok 4 - SC-04 整文件部分失败判失败且错误详情可定位
ok 5 - SC-05 方法定位失败不执行命令
ok 6 - SC-06 整文件枚举不到测试方法不执行命令
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T00:21:26.073Z · /Users/adichou/Documents/src/agent-team-board · c9d066e1a09f67e3387f1b3bb1fc639cc290a420 · `node --test --test-name-pattern ^(?:SC-01 Swift 卡单跑按字面量实参真实运行并通过|SC-03 整文件运行枚举文件内全部测试方法并通过|SC-06 整文件枚举不到测试方法不执行命令|SC-02 零匹配退出码 0 不假通过|SC-04 整文件部分失败判失败且错误详情可定位|SC-05 方法定位失败不执行命令)$ scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 Swift 卡单跑按字面量实参真实运行并通过
ok 2 - SC-02 零匹配退出码 0 不假通过
ok 3 - SC-03 整文件运行枚举文件内全部测试方法并通过
ok 4 - SC-04 整文件部分失败判失败且错误详情可定位
ok 5 - SC-05 方法定位失败不执行命令
ok 6 - SC-06 整文件枚举不到测试方法不执行命令
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/BUG-20261215-018/1797380379461-57d34ce6`。
