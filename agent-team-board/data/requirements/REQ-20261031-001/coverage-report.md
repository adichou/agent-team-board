# 测试覆盖率报告 — REQ-20261031-001

- 生成时间：2026-11-09T15:45:40.064Z
- 覆盖机制：Node 内置 --experimental-test-coverage（npm run test:coverage 同口径，按文件整体运行；统计范围：项目及其真实引用源码，排除 node_modules 依赖与测试门面）
- 测试文件（2）：scripts/tests/lint/roles-req-20261031-001.test.mjs、scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs
- 命令：node --test --experimental-test-coverage --test-coverage-exclude=**/node_modules/** --test-coverage-exclude=/Users/adichou/Documents/src/litenvi-node/** /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs
- 退出结果：退出码：1

## 运行输出

````text
TAP version 13
# (node:66573) ExperimentalWarning: CommonJS module /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs is loading ES Module /Users/adichou/Documents/src/agent-team-board/node_modules/eslint-plugin-package-json/lib/index.mjs using require().
# Support for loading ES Module in require() is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: SC-LINT-IMPORT-001 生产、测试及工具代码均禁止内部原名与改名导入
ok 1 - SC-LINT-IMPORT-001 生产、测试及工具代码均禁止内部原名与改名导入
  ---
  duration_ms: 1180.4435
  ...
# Subtest: SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查
ok 2 - SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查
  ---
  duration_ms: 399.6675
  ...
# Subtest: SC-LINT-PLUGIN-002 清单字段规则通过真实项目配置接线
ok 3 - SC-LINT-PLUGIN-002 清单字段规则通过真实项目配置接线
  ---
  duration_ms: 677.043416
  ...
# Subtest: SC-LINT-PLUGIN-003 四类依赖的版本与标签政策真实执行
ok 4 - SC-LINT-PLUGIN-003 四类依赖的版本与标签政策真实执行
  ---
  duration_ms: 1297.693041
  ...
# Subtest: SC-LINT-PLUGIN-004 重复依赖规则符合项目配套政策
ok 5 - SC-LINT-PLUGIN-004 重复依赖规则符合项目配套政策
  ---
  duration_ms: 173.154042
  ...
# (node:66574) ExperimentalWarning: CommonJS module /Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs is loading ES Module /Users/adichou/Documents/src/agent-team-board/node_modules/eslint-plugin-package-json/lib/index.mjs using require().
# Support for loading ES Module in require() is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: SC-LINT-IMPORT-001 内部原名与改名导入均由专用规则拒绝
ok 6 - SC-LINT-IMPORT-001 内部原名与改名导入均由专用规则拒绝
  ---
  duration_ms: 423.430209
  ...
# Subtest: SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查
ok 7 - SC-LINT-PLUGIN-001 Playwright 真实规则直接参与项目检查
  ---
  duration_ms: 437.584333
  ...
# Subtest: SC-LINT-ROLE-001 受管代码和依赖清单进入检查
ok 8 - SC-LINT-ROLE-001 受管代码和依赖清单进入检查
  ---
  duration_ms: 714.685667
  ...
# Subtest: SC-LINT-ROLE-002 排除路径不被递归审计
not ok 9 - SC-LINT-ROLE-002 排除路径不被递归审计
  ---
  duration_ms: 0.27875
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:303:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-002 尚未实现行为验证：排除路径不被递归审计'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleExcludedPathsAreNotRecursivelyAudited (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:307:10)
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
  duration_ms: 0.058917
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:316:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-003 尚未实现行为验证：角色由路径确定而非文件名'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePathsDetermineCallerPermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:320:10)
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
  duration_ms: 0.043541
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:329:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-004 尚未实现行为验证：新增未知文件与跨角色移动不能漏检'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleNewAndMovedFilesAreReclassified (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:333:10)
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
  duration_ms: 0.039459
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:342:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-005 尚未实现行为验证：模块体系与 Node 和浏览器环境匹配'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleRuntimeModuleModesAreRespected (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:346:10)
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
  duration_ms: 0.363041
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:357:1'
  failureType: 'testCodeFailure'
  error: 'ENOENT: open 失败（lite-fs 内存卷）：/mock/lint-access-levels/lint-rules/provider.mjs'
  code: 'ENOENT'
  stack: |-
    f_fail (file:///Users/adichou/Documents/src/litenvi-node/lite-fs.mjs:43:23)
    writeFileSync (file:///Users/adichou/Documents/src/litenvi-node/lite-fs.mjs:166:17)
    Proxy.<anonymous> (file:///Users/adichou/Documents/src/litenvi-node/lite-fs.mjs:675:24)
    TestContext.testRoleAccessLevelsFollowCurrentCallSites (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:381:16)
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
  duration_ms: 0.052125
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:437:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-006 尚未实现行为验证：未导出实现须明确文件私有'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePrivateDefinitionsRequireFileScopePrefix (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:441:10)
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
  duration_ms: 0.040333
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:450:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-007 尚未实现行为验证：文件私有实现不得经不同导出形式泄漏'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePrivateExportsAreRejectedInEveryForm (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:454:10)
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
  duration_ms: 0.035875
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:463:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-008 尚未实现行为验证：权限分类注释与实际级别一致'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAccessCommentsMatchDeclaredPermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:467:10)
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
  duration_ms: 0.035
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:476:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-009 尚未实现行为验证：允许提供测试接口但禁止公开别名'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleTestApiDefinitionsDoNotPermitPublicAliases (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:480:10)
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
  duration_ms: 0.033584
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:489:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-010 尚未实现行为验证：普通数据和协议成员不被前缀误伤'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleUnrelatedNamesAndProtocolMembersAreAccepted (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:493:10)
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
  duration_ms: 0.03325
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:502:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-011 尚未实现行为验证：各模块加载形式执行同一权限'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleLoadersPreserveSourcePermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:506:10)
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
  duration_ms: 0.03525
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:515:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-012 尚未实现行为验证：别名解构及返回句柄不能放宽权限'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAliasesAndReturnedHandlesPreservePermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:519:10)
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
  duration_ms: 0.033083
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:528:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-013 尚未实现行为验证：真实路径与软链决定包归属'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleRealPathsDeterminePackageBoundaries (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:532:10)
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
  duration_ms: 0.033959
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:541:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-014 尚未实现行为验证：登记动态入口中的静态脚本同样受检'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleRegisteredExecutionPayloadsAreChecked (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:545:10)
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
  duration_ms: 0.034125
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:556:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-015 尚未实现行为验证：所有代码角色禁止通配符导入'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleNamespaceImportsAreRejected (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:560:10)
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
  duration_ms: 0.039333
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:569:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-016 尚未实现行为验证：各角色的未声明依赖均报错'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleUndeclaredDependenciesAreRejected (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:573:10)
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
  duration_ms: 0.032375
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:582:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-017 尚未实现行为验证：依赖循环与已明确分层方向可检查'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleDependencyCyclesAndKnownLayersAreChecked (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:586:10)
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
  duration_ms: 0.032125
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:595:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-018 尚未实现行为验证：未使用绑定与无效语句被检出'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleUnusedCodeCannotBeHiddenByRenaming (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:599:10)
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
  duration_ms: 0.031583
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:608:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-019 尚未实现行为验证：必要初始化与副作用不能误删'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleNecessarySideEffectsArePreserved (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:612:10)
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
  duration_ms: 0.032209
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:621:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-020 尚未实现行为验证：吞错与 finally 覆盖失败被检出'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleSwallowedErrorsAndUnsafeFinallyAreRejected (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:625:10)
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
  duration_ms: 0.031791
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:636:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-021 尚未实现行为验证：生产调用只能在定义文件内使用私有实现'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionFileScopeIsEnforced (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:640:10)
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
  duration_ms: 0.030667
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:649:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-022 尚未实现行为验证：生产代码同包内部与跨包公开访问有区分'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionPackageScopeIsEnforced (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:653:10)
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
  duration_ms: 0.031583
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:662:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-023 尚未实现行为验证：生产代码不得引用或调用测试专用接口'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionCannotConsumeTestInterfaces (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:666:10)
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
  duration_ms: 0.039084
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:675:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-024 尚未实现行为验证：生产代码不能经测试 helper 取得测试能力'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionCannotTransitTestHelpers (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:679:10)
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
  duration_ms: 0.044708
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:688:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-025 尚未实现行为验证：生产代码不能依赖仅开发依赖'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionCannotUseDevelopmentOnlyDependencies (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:692:10)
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
  duration_ms: 0.029583
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:701:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-026 尚未实现行为验证：生产文件不获得测试全局变量'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleProductionGlobalsFollowActualRuntime (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:705:10)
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
  duration_ms: 0.029959
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:716:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-027 尚未实现行为验证：工具代码访问权限与生产一致'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleToolsUseProductionAccessPermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:720:10)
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
  duration_ms: 0.0985
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:729:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-028 尚未实现行为验证：工具允许已声明开发依赖'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleToolsCanUseDeclaredDevelopmentDependencies (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:733:10)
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
  duration_ms: 0.038292
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:742:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-029 尚未实现行为验证：检查器源码自身也执行共同检查'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleToolsAreNotExemptFromCommonChecks (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:746:10)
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
  duration_ms: 0.034959
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:755:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-030 尚未实现行为验证：工具中的规则描述不是测试用例'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleToolDefinitionsAreNotMistakenForTestRegistrations (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:759:10)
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
  duration_ms: 0.031292
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:770:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-031 尚未实现行为验证：用例装配与辅助文件具有相同接口权限'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAllTestFilesSharePublicAndTestOnlyPermissions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:774:10)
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
  duration_ms: 0.029791
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:783:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-032 尚未实现行为验证：测试能力例外按文件和能力登记'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleCapabilitiesRemainFileSpecific (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:787:10)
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
  duration_ms: 0.029584
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:796:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-033 尚未实现行为验证：装配必须实际连接公开入口'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAssemblyRequiresARealPublicEntryChain (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:800:10)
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
  duration_ms: 0.029666
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:809:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-034 尚未实现行为验证：测试不得越过环境门面边界'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleTestsCannotBypassEnvironmentFacades (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:813:10)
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
  duration_ms: 0.02875
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:822:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-035 尚未实现行为验证：真实用例必须具名且有自己的注释'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleRealCasesNeedNamesAndOwnComments (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:826:10)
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
  duration_ms: 0.0285
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:835:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-036 尚未实现行为验证：每条断言提供非空诊断说明'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAssertionsNeedExplicitFailureMessages (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:839:10)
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
  duration_ms: 0.027834
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:848:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-037 尚未实现行为验证：断言直接写在当前用例预期组内'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAssertionsRemainInsideCurrentCases (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:852:10)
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
  duration_ms: 0.028375
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:861:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-038 尚未实现行为验证：操作观测和恒真断言不能冒充验证'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleObservationsDoNotReplaceAssertions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:865:10)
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
  duration_ms: 0.027709
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:874:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-039 尚未实现行为验证：固定睡眠与合法条件等待有区分'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleTestsWaitForObservableCompletion (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:878:10)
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
  duration_ms: 0.028708
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:887:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-040 尚未实现行为验证：异步操作断言与子测试不能丢弃'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleAsyncOperationsAndAssertionsAreObserved (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:891:10)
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
  duration_ms: 0.032584
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:900:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-041 尚未实现行为验证：异常断言和完成机制不能混用'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleExceptionAssertionsAndCompletionModesAreValid (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:904:10)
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
  duration_ms: 0.033
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:913:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-042 尚未实现行为验证：页面操作不能强制越过交互条件'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePageActionsRespectRealInteractionConditions (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:917:10)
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
  duration_ms: 0.030959
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:926:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-043 尚未实现行为验证：执行缩减标记不得换取通过'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleOnlySkipAndTodoCannotReduceExecution (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:930:10)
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
  duration_ms: 0.03275
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:939:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-044 尚未实现行为验证：故障闸门及临时资源有清理归属'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleResourcesHaveExplicitCleanupOwnership (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:943:10)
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
  duration_ms: 683.124042
  ...
# Subtest: SC-LINT-ROLE-046 四类直接依赖精确版本政策一致
ok 54 - SC-LINT-ROLE-046 四类直接依赖精确版本政策一致
  ---
  duration_ms: 1387.713125
  ...
# Subtest: SC-LINT-ROLE-047 重复依赖检查保留合法 peer 与开发配套
ok 55 - SC-LINT-ROLE-047 重复依赖检查保留合法 peer 与开发配套
  ---
  duration_ms: 160.376459
  ...
# Subtest: SC-LINT-ROLE-048 本地依赖按包名和真实目标放行
not ok 56 - SC-LINT-ROLE-048 本地依赖按包名和真实目标放行
  ---
  duration_ms: 0.078959
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1143:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-048 尚未实现行为验证：本地依赖按包名和真实目标放行'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleApprovedLocalDependencyUsesRealTarget (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1147:10)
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
  duration_ms: 0.041833
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1156:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-049 尚未实现行为验证：声明合法不能替代导入依赖分组检查'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleManifestAndImportsAreCheckedTogether (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1160:10)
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
  duration_ms: 0.0365
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1169:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-050 尚未实现行为验证：待确认来源政策不被虚构为已实施'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleUndecidedGitAndUrlPoliciesStayExplicit (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1173:10)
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
  duration_ms: 0.031875
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1184:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-051 尚未实现行为验证：检查入口复用同一配置和角色定义'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleLintPretestEditorAndCiShareConfiguration (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1188:10)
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
  duration_ms: 0.032375
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1197:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-052 尚未实现行为验证：角色与检查矩阵具有合法违规对照'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleEveryApplicableCheckHasPositiveAndNegativeInputs (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1201:10)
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
  duration_ms: 0.029625
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1210:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-053 尚未实现行为验证：诊断可直接定位权限和依赖问题'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleDiagnosticsExposeLocationRoleAndSource (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1214:10)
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
  duration_ms: 0.028167
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1223:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-054 尚未实现行为验证：窄例外不能掩盖同文件其他违规'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleNarrowExceptionsCannotHideOtherViolations (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1227:10)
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
  duration_ms: 0.02825
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1236:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-055 尚未实现行为验证：消费 ESLint 模拟命令时真实执行规则'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleEslintCommandRunsActualRulesAgainstMemoryFiles (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1240:10)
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
  duration_ms: 0.029916
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1249:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-056 尚未实现行为验证：ESLint 命令不静默越过内存边界'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleEslintCommandRespectsMemoryFilesystemBoundary (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1253:10)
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
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1262:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-057 尚未实现行为验证：静态结论不冒充语义及运行时验收'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRoleStaticResultsDoNotReplaceRuntimeAndReviewEvidence (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1266:10)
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
  duration_ms: 0.027875
  location: '/Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1275:1'
  failureType: 'testCodeFailure'
  error: 'SC-LINT-ROLE-058 尚未实现行为验证：占位和历史结果不被计为本轮交付'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.testRolePendingCasesAndHistoricalReportsDoNotProveCompletion (file:///Users/adichou/Documents/src/agent-team-board/scripts/tests/lint/roles-req-20261031-001.test.mjs:1279:10)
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
# duration_ms 3929.531167
# start of coverage report
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# file                                            | line % | branch % | funcs % | uncovered lines
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# lint-rules                                      |        |          |         | 
#  blackbox-page.mjs                              |  58.68 |    36.96 |   70.00 | 66-76 81-82 86-90 94-96 98-100 103-104 106-110 114 117-128 134-135 139-140 142-148 151-164
#  case-comments.mjs                              |  83.40 |    56.38 |   88.00 | 108 110-112 114-120 139-140 146-147 157-161 172-174 176-178 189-191 211-212 216-220 224-226 234-236
#  function-body-bans.mjs                         |  68.75 |    26.32 |   57.14 | 38 42-43 54-75
#  lib                                            |        |          |         | 
#   attributions.mjs                              |  76.92 |    83.33 |   92.31 | 71-91
#  manifest-sources.mjs                           |  83.51 |    80.00 |   80.00 | 57-58 64-75 77-78
#  method-access-comment.mjs                      |  36.51 |   100.00 |    0.00 | 13-19 21-30 32-40 72-125
#  prefix-boundary.mjs                            |  58.96 |    54.88 |   70.59 | 85-86 90-91 101-132 142-144 151 172 174-177 179 181-185 194-209 212-219 223-241 244-248 257-260 268-270 273-279 296-302 326-328 330-332 334-336 354-357 363 365-367 417-427 429-434 445-467 475-486 488-496 501-502 528-532 540-542 546-576 588-593
#  test-quality.mjs                               |  65.69 |    68.42 |   60.00 | 18-25 27-29 34 134-136 145-163 171-178 183-214 225-228 247-248 250-253 255-256 261-265 336-342 353-354 358-363 367-371 375-398 401-405
#  test-sources.mjs                               |  69.48 |    57.53 |   66.67 | 94-95 114-115 121-125 128-130 148-152 162-164 167-169 171-172 181-204 209-219 234-243 265-266 268-275 283-289 297-299 301-304
# scripts                                         |        |          |         | 
#  tests                                          |        |          |         | 
#   lint                                          |        |          |         | 
#    plugin-integration-req-20261031-001.test.mjs | 100.00 |   100.00 |  100.00 | 
#    roles-req-20261031-001.test.mjs              |  96.88 |    95.73 |   93.90 | 385-424
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# all files                                       |  78.99 |    67.17 |   79.85 | 
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# end of coverage report

````

## 标准错误输出

````text
(node:66572) ExperimentalWarning: glob is an experimental feature and might change at any time
(Use `node --trace-warnings ...` to show where the warning was created)

````
