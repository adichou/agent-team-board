# 测试覆盖率报告 — REQ-20261031-001

- 生成时间：2026-11-09T14:24:57.016Z
- 覆盖机制：Node 内置 --experimental-test-coverage（npm run test:coverage 同口径，按文件整体运行）
- 测试文件（2）：scripts/tests/lint/roles-req-20261031-001.test.mjs、scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs
- 命令：node --test --experimental-test-coverage /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs
- 退出结果：退出码：1

## 运行输出

````text
TAP version 13
# (node:15939) ExperimentalWarning: CommonJS module /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs is loading ES Module /Users/adichou/Documents/src/agent-team-board/node_modules/eslint-plugin-package-json/lib/index.mjs using require().
# Support for loading ES Module in require() is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: SC-LINT-IMPORT-001 生产、测试及工具代码均禁止内部原名与改名导入
ok 1 - SC-LINT-IMPORT-001 生产、测试及工具代码均禁止内部原名与改名导入
  ---
  duration_ms: 1138.311875
  ...
# Subtest: SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查
ok 2 - SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查
  ---
  duration_ms: 391.059959
  ...
# Subtest: SC-LINT-PLUGIN-002 清单字段规则通过真实项目配置接线
ok 3 - SC-LINT-PLUGIN-002 清单字段规则通过真实项目配置接线
  ---
  duration_ms: 651.087208
  ...
# Subtest: SC-LINT-PLUGIN-003 四类依赖的版本与标签政策真实执行
ok 4 - SC-LINT-PLUGIN-003 四类依赖的版本与标签政策真实执行
  ---
  duration_ms: 1173.454958
  ...
# Subtest: SC-LINT-PLUGIN-004 重复依赖规则符合项目配套政策
ok 5 - SC-LINT-PLUGIN-004 重复依赖规则符合项目配套政策
  ---
  duration_ms: 147.81775
  ...
# (node:15940) ExperimentalWarning: CommonJS module /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs is loading ES Module /Users/adichou/Documents/src/agent-team-board/node_modules/eslint-plugin-package-json/lib/index.mjs using require().
# Support for loading ES Module in require() is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: SC-LINT-IMPORT-001 内部原名与改名导入均由专用规则拒绝
ok 6 - SC-LINT-IMPORT-001 内部原名与改名导入均由专用规则拒绝
  ---
  duration_ms: 401.572084
  ...
# Subtest: SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查
ok 7 - SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查
  ---
  duration_ms: 397.745292
  ...
# Subtest: SC-LINT-ROLE-001 受管代码和依赖清单进入检查
ok 8 - SC-LINT-ROLE-001 受管代码和依赖清单进入检查
  ---
  duration_ms: 1797.417708
  ...
# Subtest: SC-LINT-ROLE-002 排除路径不被递归审计
not ok 9 - SC-LINT-ROLE-002 排除路径不被递归审计
  ---
  duration_ms: 0.267375
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:307:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-002 尚未实现行为验证：排除路径不被递归审计'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleExcludedPathsAreNotRecursivelyAudited (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:311:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-003 角色由路径确定而非文件名
not ok 10 - SC-LINT-ROLE-003 角色由路径确定而非文件名
  ---
  duration_ms: 0.053375
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:320:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-003 尚未实现行为验证：角色由路径确定而非文件名'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePathsDetermineCallerPermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:324:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-004 新增未知文件与跨角色移动不能漏检
not ok 11 - SC-LINT-ROLE-004 新增未知文件与跨角色移动不能漏检
  ---
  duration_ms: 0.041209
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:333:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-004 尚未实现行为验证：新增未知文件与跨角色移动不能漏检'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleNewAndMovedFilesAreReclassified (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:337:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-005 模块体系与 Node 和浏览器环境匹配
not ok 12 - SC-LINT-ROLE-005 模块体系与 Node 和浏览器环境匹配
  ---
  duration_ms: 0.041542
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:346:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-005 尚未实现行为验证：模块体系与 Node 和浏览器环境匹配'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleRuntimeModuleModesAreRespected (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:350:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-059 接口级别由当前实际引用位置决定
not ok 13 - SC-LINT-ROLE-059 接口级别由当前实际引用位置决定
  ---
  duration_ms: 436.344125
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:361:1'
  failureType: 'testCodeFailure'
  error: |-
    仅本文件使用，声明 calculate，要求 f_：正确分级应通过，错误分级应阻断；实际报告：[
      {
        "filePath": "/mock/lint-access-levels/lint-rules/provider.mjs",
        "messages": [],
        "errorCount": 0,
        "warningCount": 0,
        "fatalErrorCount": 0,
        "fixableErrorCount": 0,
        "fixableWarningCount": 0
      }
    ]
    
    
    0 !== 1
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 1
  actual: 0
  operator: 'strictEqual'
  stack: |-
    TestContext.testRoleAccessLevelsFollowCurrentCallSites (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:415:14)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-006 未导出实现须明确文件私有
not ok 14 - SC-LINT-ROLE-006 未导出实现须明确文件私有
  ---
  duration_ms: 0.121708
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:441:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-006 尚未实现行为验证：未导出实现须明确文件私有'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePrivateDefinitionsRequireFileScopePrefix (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:445:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-007 文件私有实现不得经不同导出形式泄漏
not ok 15 - SC-LINT-ROLE-007 文件私有实现不得经不同导出形式泄漏
  ---
  duration_ms: 0.042542
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:454:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-007 尚未实现行为验证：文件私有实现不得经不同导出形式泄漏'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePrivateExportsAreRejectedInEveryForm (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:458:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-008 权限分类注释与实际级别一致
not ok 16 - SC-LINT-ROLE-008 权限分类注释与实际级别一致
  ---
  duration_ms: 0.035125
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:467:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-008 尚未实现行为验证：权限分类注释与实际级别一致'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAccessCommentsMatchDeclaredPermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:471:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-009 允许提供测试接口但禁止公开别名
not ok 17 - SC-LINT-ROLE-009 允许提供测试接口但禁止公开别名
  ---
  duration_ms: 0.033708
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:480:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-009 尚未实现行为验证：允许提供测试接口但禁止公开别名'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleTestApiDefinitionsDoNotPermitPublicAliases (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:484:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-010 普通数据和协议成员不被前缀误伤
not ok 18 - SC-LINT-ROLE-010 普通数据和协议成员不被前缀误伤
  ---
  duration_ms: 0.031416
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:493:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-010 尚未实现行为验证：普通数据和协议成员不被前缀误伤'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleUnrelatedNamesAndProtocolMembersAreAccepted (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:497:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-011 各模块加载形式执行同一权限
not ok 19 - SC-LINT-ROLE-011 各模块加载形式执行同一权限
  ---
  duration_ms: 0.030584
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:506:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-011 尚未实现行为验证：各模块加载形式执行同一权限'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleLoadersPreserveSourcePermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:510:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-012 别名解构及返回句柄不能放宽权限
not ok 20 - SC-LINT-ROLE-012 别名解构及返回句柄不能放宽权限
  ---
  duration_ms: 0.031625
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:519:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-012 尚未实现行为验证：别名解构及返回句柄不能放宽权限'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAliasesAndReturnedHandlesPreservePermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:523:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-013 真实路径与软链决定包归属
not ok 21 - SC-LINT-ROLE-013 真实路径与软链决定包归属
  ---
  duration_ms: 0.029625
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:532:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-013 尚未实现行为验证：真实路径与软链决定包归属'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleRealPathsDeterminePackageBoundaries (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:536:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-014 登记动态入口中的静态脚本同样受检
not ok 22 - SC-LINT-ROLE-014 登记动态入口中的静态脚本同样受检
  ---
  duration_ms: 0.029625
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:545:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-014 尚未实现行为验证：登记动态入口中的静态脚本同样受检'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleRegisteredExecutionPayloadsAreChecked (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:549:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-015 所有代码角色禁止通配符导入
not ok 23 - SC-LINT-ROLE-015 所有代码角色禁止通配符导入
  ---
  duration_ms: 0.0285
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:560:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-015 尚未实现行为验证：所有代码角色禁止通配符导入'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleNamespaceImportsAreRejected (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:564:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-016 各角色的未声明依赖均报错
not ok 24 - SC-LINT-ROLE-016 各角色的未声明依赖均报错
  ---
  duration_ms: 0.0315
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:573:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-016 尚未实现行为验证：各角色的未声明依赖均报错'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleUndeclaredDependenciesAreRejected (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:577:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-017 依赖循环与已明确分层方向可检查
not ok 25 - SC-LINT-ROLE-017 依赖循环与已明确分层方向可检查
  ---
  duration_ms: 0.027542
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:586:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-017 尚未实现行为验证：依赖循环与已明确分层方向可检查'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleDependencyCyclesAndKnownLayersAreChecked (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:590:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-018 未使用绑定与无效语句被检出
not ok 26 - SC-LINT-ROLE-018 未使用绑定与无效语句被检出
  ---
  duration_ms: 0.029083
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:599:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-018 尚未实现行为验证：未使用绑定与无效语句被检出'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleUnusedCodeCannotBeHiddenByRenaming (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:603:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-019 必要初始化与副作用不能误删
not ok 27 - SC-LINT-ROLE-019 必要初始化与副作用不能误删
  ---
  duration_ms: 0.027833
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:612:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-019 尚未实现行为验证：必要初始化与副作用不能误删'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleNecessarySideEffectsArePreserved (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:616:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-020 吞错与 finally 覆盖失败被检出
not ok 28 - SC-LINT-ROLE-020 吞错与 finally 覆盖失败被检出
  ---
  duration_ms: 0.032042
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:625:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-020 尚未实现行为验证：吞错与 finally 覆盖失败被检出'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleSwallowedErrorsAndUnsafeFinallyAreRejected (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:629:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-021 生产调用只能在定义文件内使用私有实现
not ok 29 - SC-LINT-ROLE-021 生产调用只能在定义文件内使用私有实现
  ---
  duration_ms: 0.027458
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:640:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-021 尚未实现行为验证：生产调用只能在定义文件内使用私有实现'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionFileScopeIsEnforced (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:644:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-022 生产代码同包内部与跨包公开访问有区分
not ok 30 - SC-LINT-ROLE-022 生产代码同包内部与跨包公开访问有区分
  ---
  duration_ms: 0.027625
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:653:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-022 尚未实现行为验证：生产代码同包内部与跨包公开访问有区分'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionPackageScopeIsEnforced (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:657:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-023 生产代码不得引用或调用测试专用接口
not ok 31 - SC-LINT-ROLE-023 生产代码不得引用或调用测试专用接口
  ---
  duration_ms: 0.027292
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:666:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-023 尚未实现行为验证：生产代码不得引用或调用测试专用接口'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionCannotConsumeTestInterfaces (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:670:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-024 生产代码不能经测试 helper 取得测试能力
not ok 32 - SC-LINT-ROLE-024 生产代码不能经测试 helper 取得测试能力
  ---
  duration_ms: 0.027375
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:679:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-024 尚未实现行为验证：生产代码不能经测试 helper 取得测试能力'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionCannotTransitTestHelpers (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:683:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-025 生产代码不能依赖仅开发依赖
not ok 33 - SC-LINT-ROLE-025 生产代码不能依赖仅开发依赖
  ---
  duration_ms: 0.026959
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:692:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-025 尚未实现行为验证：生产代码不能依赖仅开发依赖'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionCannotUseDevelopmentOnlyDependencies (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:696:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-026 生产文件不获得测试全局变量
not ok 34 - SC-LINT-ROLE-026 生产文件不获得测试全局变量
  ---
  duration_ms: 0.026417
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:705:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-026 尚未实现行为验证：生产文件不获得测试全局变量'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionGlobalsFollowActualRuntime (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:709:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-027 工具代码访问权限与生产一致
not ok 35 - SC-LINT-ROLE-027 工具代码访问权限与生产一致
  ---
  duration_ms: 0.027292
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:720:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-027 尚未实现行为验证：工具代码访问权限与生产一致'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleToolsUseProductionAccessPermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:724:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-028 工具允许已声明开发依赖
not ok 36 - SC-LINT-ROLE-028 工具允许已声明开发依赖
  ---
  duration_ms: 0.0265
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:733:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-028 尚未实现行为验证：工具允许已声明开发依赖'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleToolsCanUseDeclaredDevelopmentDependencies (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:737:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-029 检查器源码自身也执行共同检查
not ok 37 - SC-LINT-ROLE-029 检查器源码自身也执行共同检查
  ---
  duration_ms: 0.026708
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:746:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-029 尚未实现行为验证：检查器源码自身也执行共同检查'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleToolsAreNotExemptFromCommonChecks (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:750:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-030 工具中的规则描述不是测试用例
not ok 38 - SC-LINT-ROLE-030 工具中的规则描述不是测试用例
  ---
  duration_ms: 0.026625
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:759:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-030 尚未实现行为验证：工具中的规则描述不是测试用例'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleToolDefinitionsAreNotMistakenForTestRegistrations (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:763:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-031 用例装配与辅助文件具有相同接口权限
not ok 39 - SC-LINT-ROLE-031 用例装配与辅助文件具有相同接口权限
  ---
  duration_ms: 0.02625
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:774:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-031 尚未实现行为验证：用例装配与辅助文件具有相同接口权限'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAllTestFilesSharePublicAndTestOnlyPermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:778:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-032 测试能力例外按文件和能力登记
not ok 40 - SC-LINT-ROLE-032 测试能力例外按文件和能力登记
  ---
  duration_ms: 0.027916
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:787:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-032 尚未实现行为验证：测试能力例外按文件和能力登记'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleCapabilitiesRemainFileSpecific (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:791:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-033 装配必须实际连接公开入口
not ok 41 - SC-LINT-ROLE-033 装配必须实际连接公开入口
  ---
  duration_ms: 0.028
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:800:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-033 尚未实现行为验证：装配必须实际连接公开入口'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAssemblyRequiresARealPublicEntryChain (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:804:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-034 测试不得越过环境门面边界
not ok 42 - SC-LINT-ROLE-034 测试不得越过环境门面边界
  ---
  duration_ms: 0.033708
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:813:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-034 尚未实现行为验证：测试不得越过环境门面边界'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleTestsCannotBypassEnvironmentFacades (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:817:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-035 真实用例必须具名且有自己的注释
not ok 43 - SC-LINT-ROLE-035 真实用例必须具名且有自己的注释
  ---
  duration_ms: 0.029875
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:826:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-035 尚未实现行为验证：真实用例必须具名且有自己的注释'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleRealCasesNeedNamesAndOwnComments (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:830:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-036 每条断言提供非空诊断说明
not ok 44 - SC-LINT-ROLE-036 每条断言提供非空诊断说明
  ---
  duration_ms: 0.026709
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:839:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-036 尚未实现行为验证：每条断言提供非空诊断说明'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAssertionsNeedExplicitFailureMessages (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:843:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-037 断言直接写在当前用例预期组内
not ok 45 - SC-LINT-ROLE-037 断言直接写在当前用例预期组内
  ---
  duration_ms: 0.027084
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:852:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-037 尚未实现行为验证：断言直接写在当前用例预期组内'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAssertionsRemainInsideCurrentCases (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:856:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-038 操作观测和恒真断言不能冒充验证
not ok 46 - SC-LINT-ROLE-038 操作观测和恒真断言不能冒充验证
  ---
  duration_ms: 0.026084
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:865:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-038 尚未实现行为验证：操作观测和恒真断言不能冒充验证'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleObservationsDoNotReplaceAssertions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:869:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-039 固定睡眠与合法条件等待有区分
not ok 47 - SC-LINT-ROLE-039 固定睡眠与合法条件等待有区分
  ---
  duration_ms: 0.026375
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:878:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-039 尚未实现行为验证：固定睡眠与合法条件等待有区分'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleTestsWaitForObservableCompletion (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:882:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-040 异步操作断言与子测试不能丢弃
not ok 48 - SC-LINT-ROLE-040 异步操作断言与子测试不能丢弃
  ---
  duration_ms: 0.025959
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:891:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-040 尚未实现行为验证：异步操作断言与子测试不能丢弃'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAsyncOperationsAndAssertionsAreObserved (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:895:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-041 异常断言和完成机制不能混用
not ok 49 - SC-LINT-ROLE-041 异常断言和完成机制不能混用
  ---
  duration_ms: 0.027458
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:904:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-041 尚未实现行为验证：异常断言和完成机制不能混用'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleExceptionAssertionsAndCompletionModesAreValid (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:908:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-042 页面操作不能强制越过交互条件
not ok 50 - SC-LINT-ROLE-042 页面操作不能强制越过交互条件
  ---
  duration_ms: 0.026
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:917:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-042 尚未实现行为验证：页面操作不能强制越过交互条件'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePageActionsRespectRealInteractionConditions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:921:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-043 执行缩减标记不得换取通过
not ok 51 - SC-LINT-ROLE-043 执行缩减标记不得换取通过
  ---
  duration_ms: 0.027042
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:930:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-043 尚未实现行为验证：执行缩减标记不得换取通过'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleOnlySkipAndTodoCannotReduceExecution (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:934:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-044 故障闸门及临时资源有清理归属
not ok 52 - SC-LINT-ROLE-044 故障闸门及临时资源有清理归属
  ---
  duration_ms: 0.027208
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:943:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-044 尚未实现行为验证：故障闸门及临时资源有清理归属'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleResourcesHaveExplicitCleanupOwnership (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:947:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-045 依赖清单使用独立 JSON 检查
ok 53 - SC-LINT-ROLE-045 依赖清单使用独立 JSON 检查
  ---
  duration_ms: 688.8925
  ...
# Subtest: SC-LINT-ROLE-046 四类直接依赖精确版本政策一致
ok 54 - SC-LINT-ROLE-046 四类直接依赖精确版本政策一致
  ---
  duration_ms: 1269.691667
  ...
# Subtest: SC-LINT-ROLE-047 重复依赖检查保留合法 peer 与开发配套
ok 55 - SC-LINT-ROLE-047 重复依赖检查保留合法 peer 与开发配套
  ---
  duration_ms: 157.631334
  ...
# Subtest: SC-LINT-ROLE-048 本地依赖按包名和真实目标放行
not ok 56 - SC-LINT-ROLE-048 本地依赖按包名和真实目标放行
  ---
  duration_ms: 0.062708
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1147:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-048 尚未实现行为验证：本地依赖按包名和真实目标放行'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleApprovedLocalDependencyUsesRealTarget (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1151:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-049 声明合法不能替代导入依赖分组检查
not ok 57 - SC-LINT-ROLE-049 声明合法不能替代导入依赖分组检查
  ---
  duration_ms: 0.038792
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1160:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-049 尚未实现行为验证：声明合法不能替代导入依赖分组检查'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleManifestAndImportsAreCheckedTogether (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1164:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-050 待确认来源政策不被虚构为已实施
not ok 58 - SC-LINT-ROLE-050 待确认来源政策不被虚构为已实施
  ---
  duration_ms: 0.033041
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1173:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-050 尚未实现行为验证：待确认来源政策不被虚构为已实施'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleUndecidedGitAndUrlPoliciesStayExplicit (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1177:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-051 检查入口复用同一配置和角色定义
not ok 59 - SC-LINT-ROLE-051 检查入口复用同一配置和角色定义
  ---
  duration_ms: 0.031625
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1188:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-051 尚未实现行为验证：检查入口复用同一配置和角色定义'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleLintPretestEditorAndCiShareConfiguration (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1192:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-052 角色与检查矩阵具有合法违规对照
not ok 60 - SC-LINT-ROLE-052 角色与检查矩阵具有合法违规对照
  ---
  duration_ms: 0.03
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1201:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-052 尚未实现行为验证：角色与检查矩阵具有合法违规对照'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleEveryApplicableCheckHasPositiveAndNegativeInputs (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1205:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-053 诊断可直接定位权限和依赖问题
not ok 61 - SC-LINT-ROLE-053 诊断可直接定位权限和依赖问题
  ---
  duration_ms: 0.03
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1214:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-053 尚未实现行为验证：诊断可直接定位权限和依赖问题'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleDiagnosticsExposeLocationRoleAndSource (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1218:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-054 窄例外不能掩盖同文件其他违规
not ok 62 - SC-LINT-ROLE-054 窄例外不能掩盖同文件其他违规
  ---
  duration_ms: 0.029959
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1227:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-054 尚未实现行为验证：窄例外不能掩盖同文件其他违规'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleNarrowExceptionsCannotHideOtherViolations (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1231:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-055 消费 ESLint 模拟命令时真实执行规则
not ok 63 - SC-LINT-ROLE-055 消费 ESLint 模拟命令时真实执行规则
  ---
  duration_ms: 0.027834
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1240:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-055 尚未实现行为验证：消费 ESLint 模拟命令时真实执行规则'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleEslintCommandRunsActualRulesAgainstMemoryFiles (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1244:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-056 ESLint 命令不静默越过内存边界
not ok 64 - SC-LINT-ROLE-056 ESLint 命令不静默越过内存边界
  ---
  duration_ms: 0.027917
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1253:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-056 尚未实现行为验证：ESLint 命令不静默越过内存边界'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleEslintCommandRespectsMemoryFilesystemBoundary (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1257:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-057 静态结论不冒充语义及运行时验收
not ok 65 - SC-LINT-ROLE-057 静态结论不冒充语义及运行时验收
  ---
  duration_ms: 0.02725
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1266:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-057 尚未实现行为验证：静态结论不冒充语义及运行时验收'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleStaticResultsDoNotReplaceRuntimeAndReviewEvidence (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1270:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
# Subtest: SC-LINT-ROLE-058 占位和历史结果不被计为本轮交付
not ok 66 - SC-LINT-ROLE-058 占位和历史结果不被计为本轮交付
  ---
  duration_ms: 0.02775
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1279:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-058 尚未实现行为验证：占位和历史结果不被计为本轮交付'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePendingCasesAndHistoricalReportsDoNotProveCompletion (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1283:10)
    Test.runInAsyncScope (node:async_hooks:211:14)
    Test.run (node:internal/test_runner/test:934:25)
    Test.processPendingSubtests (node:internal/test_runner/test:633:18)
    Test.postRun (node:internal/test_runner/test:1045:19)
    Test.run (node:internal/test_runner/test:973:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:633:7)
  ...
1..66
# tests 66
# suites 0
# pass 11
# fail 55
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5268.216416
# start of coverage report
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# file                                            | line % | branch % | funcs % | uncovered lines
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# scripts                                         |        |          |         | 
#  tests                                          |        |          |         | 
#   lint                                          |        |          |         | 
#    plugin-integration-req-20261031-001.test.mjs | 100.00 |   100.00 |  100.00 | 
#    roles-req-20261031-001.test.mjs              |  99.38 |    97.93 |   96.47 | 420-427
# ..                                              |        |          |         | 
#  litenvi-node                                   |        |          |         | 
#   lite-child_process.mjs                        |  31.76 |    36.54 |   25.93 | 30-38 42-58 80-83 92-94 102-104 109-136 138-144 152-197 200-215 219-220 224-228 232-233 237-240 249-258 265-287 289-319 323-328 330-337 339-353 355-367 369-373 384-404 408-468 489-490 497-507 510-517 520-536 544-685 694-696 704-707 723-728 734-736 768-771 780-782 788-790 795-797
#   lite-cmd-eslint.mjs                           |  84.36 |    73.26 |   82.69 | 93-94 96 122-125 130-149 174-178 180-184 209-214 300 370-371 404-405 424-433 435-436 439-440 444-450 453-456 482 508 548-554 572-575 609-610 663-664 667-668 686-708 738-739 743 748 762-763 768-771 799-800
#   lite-cmd-mgr.mjs                              |  67.00 |    56.41 |   50.00 | 42-74 77-85 93-96 111-128 147-162 192-203 258-259 284-287
#   lite-cmd-node.mjs                             |  20.31 |   100.00 |    0.00 | 50-141 144-159 162-183 186-197 200-230 233-405 410-416 420-421 445-450
#   lite-cmd-os.mjs                               |  42.09 |   100.00 |    0.00 | 39-46 54-58 60-62 65-74 78-81 85-91 95-105 109-129 133-141 145-160 164-169 173-181 187-211 217-218 230-248 252-259 270-284 291-296 308-320 333-334 339-341 345-347
#   lite-fs.mjs                                   |  64.78 |    63.58 |   49.35 | 77-80 90-96 104-108 117 136-139 157-162 171-179 186-191 225-231 235-244 248-255 259-263 267-295 299-307 311-320 324-326 337-343 362-366 371-384 388-389 395-402 416-438 442-450 469-475 495-497 517-526 540-546 566-568 572-574 599-601 641-642 647-653
#   lite-http.mjs                                 |  23.19 |   100.00 |    0.00 | 18-29 36-179 201-203
#   lite-process.mjs                              |  61.69 |    44.44 |   15.79 | 50-55 64-82 103-107 115-130 137-147 151-152
#   lite-server.mjs                               |  14.99 |   100.00 |    0.00 | 20-31 34-346 367 375-377
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# all files                                       |  62.58 |    74.34 |   54.34 | 
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# end of coverage report

````

## 标准错误输出

````text
（无）
````
