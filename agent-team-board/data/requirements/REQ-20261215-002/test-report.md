# 测试报告 — REQ-20261215-002 ATB 支持 Swift 技术栈优化

- 时间：2026-12-15T07:47:17.159Z
- 执行者：zcode-worker-20261215-glm
- 测试框架：node --test（litenvi-node 装配）+ ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-002
- 上报时工作区 HEAD：9a37f090935e0fef87ad6cb5fda6688eb5b03f8c

Swift 技术栈接入 V2 闭环：规格映射与上报核验识别 code-ref-swift 并按 Swift 运行器核验红灯；登记检查扫描 Swift 测试文件；合回前后按 swift test --filter 运行登记用例（测试目标限定过滤、零匹配不放行）；全量验证按 Package.swift 选 atb-lintest / swift test，Node 行为不变。验证：npm run lint 0 错误 0 警告，本单 9 个关联用例 9/9 通过。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-15T07:48:00.784Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-002 · 9a37f090935e0fef87ad6cb5fda6688eb5b03f8c · `npm run lint` · 通过（退出码 0）
- 2026-12-15T07:49:41.627Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261215-002 · 9a37f090935e0fef87ad6cb5fda6688eb5b03f8c · `node --test --test-name-pattern ^(?:SC-01 分析上报识别 code-ref-swift 并按 Swift 语言核验|SC-04 未登记的 Swift 用例拦下开发上报|SC-02 多语言并存时 Swift 引用按各自语言校验|SC-03 扩展名与语言不符时分析上报被拒|SC-05 合回验证按目标过滤运行登记的 Swift 用例|SC-06 Swift 用例编译与断言失败的原因可定位|SC-07 空匹配不按退出码放行|SC-08 atb-lintest 包全量验证选 swift package 并真实留痕|SC-09 普通 Swift 包全量验证选 swift test)$ scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析上报识别 code-ref-swift 并按 Swift 语言核验
ok 2 - SC-02 多语言并存时 Swift 引用按各自语言校验
ok 3 - SC-03 扩展名与语言不符时分析上报被拒
ok 4 - SC-04 未登记的 Swift 用例拦下开发上报
ok 5 - SC-05 合回验证按目标过滤运行登记的 Swift 用例
ok 6 - SC-06 Swift 用例编译与断言失败的原因可定位
ok 7 - SC-07 空匹配不按退出码放行
ok 8 - SC-08 atb-lintest 包全量验证选 swift package 并真实留痕
ok 9 - SC-09 普通 Swift 包全量验证选 swift test
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-15T07:49:42.820Z · /Users/adichou/Documents/src/agent-team-board · a8ee73c02504ac9d69128217d7816bcc12b62477 · `node --test --test-name-pattern ^(?:SC-01 分析上报识别 code-ref-swift 并按 Swift 语言核验|SC-04 未登记的 Swift 用例拦下开发上报|SC-02 多语言并存时 Swift 引用按各自语言校验|SC-03 扩展名与语言不符时分析上报被拒|SC-05 合回验证按目标过滤运行登记的 Swift 用例|SC-06 Swift 用例编译与断言失败的原因可定位|SC-07 空匹配不按退出码放行|SC-08 atb-lintest 包全量验证选 swift package 并真实留痕|SC-09 普通 Swift 包全量验证选 swift test)$ scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 分析上报识别 code-ref-swift 并按 Swift 语言核验
ok 2 - SC-02 多语言并存时 Swift 引用按各自语言校验
ok 3 - SC-03 扩展名与语言不符时分析上报被拒
ok 4 - SC-04 未登记的 Swift 用例拦下开发上报
ok 5 - SC-05 合回验证按目标过滤运行登记的 Swift 用例
ok 6 - SC-06 Swift 用例编译与断言失败的原因可定位
ok 7 - SC-07 空匹配不按退出码放行
ok 8 - SC-08 atb-lintest 包全量验证选 swift package 并真实留痕
ok 9 - SC-09 普通 Swift 包全量验证选 swift test
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261215-002/1797320880672-cdf11735`。
