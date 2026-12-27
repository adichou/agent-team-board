## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：4 个
- 变更行数：新增 27 行 · 修改 7 行 · 删除 0 行

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：2（test-cases.md 登记引用解析到的现存用例）
- 692d99a test: 收口零匹配确认不认 Swift Testing 显示名：带 @Test 标题的用例合回前验证被误拒 BUG-20261222-005
  - `scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`（修改文件）：行 +39 −0
    - + 
    - + /**
    - +  * 场景：收口复验识别 Swift Testing 的自定义显示名。
    - +  * 输入：suite 内具名用例，Swift 输出仅有中文标题。
    - +  * 预期：匹配标题通过，其他标题仍判零匹配。
    - +  * 单号：BUG-20261222-005。
    - +  */
    - + test('显示名可作为 Swift 收口复验的执行证据', async function testMergebackRecognizesSwiftDisplayName(t) {
    - +   const merge = await f_runDisplayNameMerge(t, '无后台任务时可以省略任务断言');
    - +   // 预期 1：匹配的显示名允许合回。
    - +   assert.equal(merge.merged, 1, JSON.stringify(merge.results));
    - + });
    - + 
    - + /**
    - +  * 场景：Swift 输出其他用例的显示名。
    - +  * 输入：退出码 0，输出标题与登记方法不符。
    - +  * 预期：收口仍判零匹配。
    - +  * 单号：BUG-20261222-005。
    - +  */
    - + test('其他显示名不能放行 Swift 收口', async function testMergebackRejectsOtherSwiftDisplayName(t) {
    - +   const merge = await f_runDisplayNameMerge(t, '另一个测试');
    - +   // 预期 1：不匹配的显示名仍按零匹配拦截。
    - +   assert.equal(merge.merged, 0, JSON.stringify(merge.results));
    - +   assert.match(JSON.stringify(merge.results), /零匹配/, "不同显示名应保留零匹配诊断");
    - + });
    - + 
    - + async function f_runDisplayNameMerge(t, reportedTitle) {
    - +   // 输入：登记方法名与 Swift Testing 显示名不同。
    - +   const title = '无后台任务时可以省略任务断言';
    - +   const source = f_suiteSample(f_SUITE, [f_METHOD]).replace('@Test', `@Test("${title}")`);
    - +   const { agent } = f_loopWorld(t, {
    - +     packageSwift: f_MANIFEST_V1,
    - +     seedFiles: [[f_SUITE_FILE, source]],
    - +     slots: { filter: { status: 0, stdout: `✔ Test "${reportedTitle}" passed after 0.001 seconds.\n`, stderr: '' } },
    - +   });
    - +   const docs = f_itemDocs([f_ref(f_SUITE_FILE, f_METHOD)]);
    - +   await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);
    - +   return f_mergeback(agent);
    - + }

## 公开接口变更

- 本轮无

## 需求说明文档变更

- fb28860 doc: 收口零匹配确认不认 Swift Testing 显示名：带 @Test 标题的用例合回前验证被误拒 BUG-20261222-005
  - `agent-team-board/data/bugs/BUG-20261222-005/README.md`（修改文件）：行 +1 −0
    - + - 引入来源：REQ-20261215-002（收口按方法名确认运行）
## 产品文档变更

- 本轮无

## 本次合回的文件

- `scripts/lib/stack-support/swift/lintest-info.mjs`
- `scripts/lib/worktree-verification.mjs`
- `scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs`
- `agent-team-board/data/bugs/BUG-20261222-005/README.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261222-005","commits":3,"excluded":0,"unreadable":[],"lineStats":{"added":27,"modified":7,"deleted":0},"timeline":[{"short":"fb28860","subject":"doc: 收口零匹配确认不认 Swift Testing 显示名：带 @Test 标题的用例合回前验证被误拒 BUG-20261222-005","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261222-005/README.md","status":"M","lines":{"added":["- 引入来源：REQ-20261215-002（收口按方法名确认运行）"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":2,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"- 状态：submitted（待人工接受）"},{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"add","t":"- 引入来源：REQ-20261215-002（收口按方法名确认运行）"},{"k":"ctx","t":"- 创建：2026-12-21T18:20:47.045Z"},{"k":"ctx","t":""},{"k":"ctx","t":"## 现象"}]}]}}],"productDocs":[],"entryFields":[]},{"short":"692d99a","subject":"test: 收口零匹配确认不认 Swift Testing 显示名：带 @Test 标题的用例合回前验证被误拒 BUG-20261222-005","config":[],"tests":[{"path":"scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs","status":"M","added":["显示名可作为 Swift 收口复验的执行证据","其他显示名不能放行 Swift 收口"],"removed":[],"modified":[],"unchanged":["SC-01 分析核验对 suite 内用例生成带链过滤实参","SC-02 合回验证对 suite 内用例生成带链过滤实参","SC-03 嵌套 suite 用例实参带完整类型链","SC-04 XCTestCase 类方法实参同规则覆盖","SC-05 全量失败重跑实参带 suite 链"],"harness":true,"unknown":false,"lines":{"added":["","/**"," * 场景：收口复验识别 Swift Testing 的自定义显示名。"," * 输入：suite 内具名用例，Swift 输出仅有中文标题。"," * 预期：匹配标题通过，其他标题仍判零匹配。"," * 单号：BUG-20261222-005。"," */","test('显示名可作为 Swift 收口复验的执行证据', async function testMergebackRecognizesSwiftDisplayName(t) {","  const merge = await f_runDisplayNameMerge(t, '无后台任务时可以省略任务断言');","  // 预期 1：匹配的显示名允许合回。","  assert.equal(merge.merged, 1, JSON.stringify(merge.results));","});","","/**"," * 场景：Swift 输出其他用例的显示名。"," * 输入：退出码 0，输出标题与登记方法不符。"," * 预期：收口仍判零匹配。"," * 单号：BUG-20261222-005。"," */","test('其他显示名不能放行 Swift 收口', async function testMergebackRejectsOtherSwiftDisplayName(t) {","  const merge = await f_runDisplayNameMerge(t, '另一个测试');","  // 预期 1：不匹配的显示名仍按零匹配拦截。","  assert.equal(merge.merged, 0, JSON.stringify(merge.results));","  assert.match(JSON.stringify(merge.results), /零匹配/, \"不同显示名应保留零匹配诊断\");","});","","async function f_runDisplayNameMerge(t, reportedTitle) {","  // 输入：登记方法名与 Swift Testing 显示名不同。","  const title = '无后台任务时可以省略任务断言';","  const source = f_suiteSample(f_SUITE, [f_METHOD]).replace('@Test', \u0060@Test(\"${title}\")\u0060);","  const { agent } = f_loopWorld(t, {","    packageSwift: f_MANIFEST_V1,","    seedFiles: [[f_SUITE_FILE, source]],","    slots: { filter: { status: 0, stdout: \u0060✔ Test \"${reportedTitle}\" passed after 0.001 seconds.\\n\u0060, stderr: '' } },","  });","  const docs = f_itemDocs([f_ref(f_SUITE_FILE, f_METHOD)]);","  await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);","  return f_mergeback(agent);","}"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":488,"rows":[{"k":"ctx","t":"  const rerunArgs = f_filterArgsOf(swiftCalls.slice(callsBeforeRerun));"},{"k":"ctx","t":"  assert.deepEqual(rerunArgs, ['DemoTests.DemoSuite/testSave', 'DemoTests.DemoSuite/testDelete'], \u0060重跑过滤实参应为带 suite 链形态，实际 ${JSON.stringify(rerunArgs)}\u0060);"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：收口复验识别 Swift Testing 的自定义显示名。"},{"k":"add","t":" * 输入：suite 内具名用例，Swift 输出仅有中文标题。"},{"k":"add","t":" * 预期：匹配标题通过，其他标题仍判零匹配。"},{"k":"add","t":" * 单号：BUG-20261222-005。"},{"k":"add","t":" */"},{"k":"add","t":"test('显示名可作为 Swift 收口复验的执行证据', async function testMergebackRecognizesSwiftDisplayName(t) {"},{"k":"add","t":"  const merge = await f_runDisplayNameMerge(t, '无后台任务时可以省略任务断言');"},{"k":"add","t":"  // 预期 1：匹配的显示名允许合回。"},{"k":"add","t":"  assert.equal(merge.merged, 1, JSON.stringify(merge.results));"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：Swift 输出其他用例的显示名。"},{"k":"add","t":" * 输入：退出码 0，输出标题与登记方法不符。"},{"k":"add","t":" * 预期：收口仍判零匹配。"},{"k":"add","t":" * 单号：BUG-20261222-005。"},{"k":"add","t":" */"},{"k":"add","t":"test('其他显示名不能放行 Swift 收口', async function testMergebackRejectsOtherSwiftDisplayName(t) {"},{"k":"add","t":"  const merge = await f_runDisplayNameMerge(t, '另一个测试');"},{"k":"add","t":"  // 预期 1：不匹配的显示名仍按零匹配拦截。"},{"k":"add","t":"  assert.equal(merge.merged, 0, JSON.stringify(merge.results));"},{"k":"add","t":"  assert.match(JSON.stringify(merge.results), /零匹配/, \"不同显示名应保留零匹配诊断\");"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"async function f_runDisplayNameMerge(t, reportedTitle) {"},{"k":"add","t":"  // 输入：登记方法名与 Swift Testing 显示名不同。"},{"k":"add","t":"  const title = '无后台任务时可以省略任务断言';"},{"k":"add","t":"  const source = f_suiteSample(f_SUITE, [f_METHOD]).replace('@Test', \u0060@Test(\"${title}\")\u0060);"},{"k":"add","t":"  const { agent } = f_loopWorld(t, {"},{"k":"add","t":"    packageSwift: f_MANIFEST_V1,"},{"k":"add","t":"    seedFiles: [[f_SUITE_FILE, source]],"},{"k":"add","t":"    slots: { filter: { status: 0, stdout: \u0060✔ Test \"${reportedTitle}\" passed after 0.001 seconds.\\n\u0060, stderr: '' } },"},{"k":"add","t":"  });"},{"k":"add","t":"  const docs = f_itemDocs([f_ref(f_SUITE_FILE, f_METHOD)]);"},{"k":"add","t":"  await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);"},{"k":"add","t":"  return f_mergeback(agent);"},{"k":"add","t":"}"}]}]}}],"api":[],"docs":[],"productDocs":[],"entryFields":[]},{"short":"0697e64","subject":"fix: 收口零匹配确认不认 Swift Testing 显示名：带 @Test 标题的用例合回前验证被误拒 BUG-20261222-005","config":[],"tests":[],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs","status":"M","added":["显示名可作为 Swift 收口复验的执行证据","其他显示名不能放行 Swift 收口"],"removed":[],"lines":{"added":["","/**"," * 场景：收口复验识别 Swift Testing 的自定义显示名。"," * 输入：suite 内具名用例，Swift 输出仅有中文标题。"," * 预期：匹配标题通过，其他标题仍判零匹配。"," * 单号：BUG-20261222-005。"," */","test('显示名可作为 Swift 收口复验的执行证据', async function testMergebackRecognizesSwiftDisplayName(t) {","  const merge = await f_runDisplayNameMerge(t, '无后台任务时可以省略任务断言');","  // 预期 1：匹配的显示名允许合回。","  assert.equal(merge.merged, 1, JSON.stringify(merge.results));","});","","/**"," * 场景：Swift 输出其他用例的显示名。"," * 输入：退出码 0，输出标题与登记方法不符。"," * 预期：收口仍判零匹配。"," * 单号：BUG-20261222-005。"," */","test('其他显示名不能放行 Swift 收口', async function testMergebackRejectsOtherSwiftDisplayName(t) {","  const merge = await f_runDisplayNameMerge(t, '另一个测试');","  // 预期 1：不匹配的显示名仍按零匹配拦截。","  assert.equal(merge.merged, 0, JSON.stringify(merge.results));","  assert.match(JSON.stringify(merge.results), /零匹配/, \"不同显示名应保留零匹配诊断\");","});","","async function f_runDisplayNameMerge(t, reportedTitle) {","  // 输入：登记方法名与 Swift Testing 显示名不同。","  const title = '无后台任务时可以省略任务断言';","  const source = f_suiteSample(f_SUITE, [f_METHOD]).replace('@Test', \u0060@Test(\"${title}\")\u0060);","  const { agent } = f_loopWorld(t, {","    packageSwift: f_MANIFEST_V1,","    seedFiles: [[f_SUITE_FILE, source]],","    slots: { filter: { status: 0, stdout: \u0060✔ Test \"${reportedTitle}\" passed after 0.001 seconds.\\n\u0060, stderr: '' } },","  });","  const docs = f_itemDocs([f_ref(f_SUITE_FILE, f_METHOD)]);","  await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);","  return f_mergeback(agent);","}"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":488,"rows":[{"k":"ctx","t":"  const rerunArgs = f_filterArgsOf(swiftCalls.slice(callsBeforeRerun));"},{"k":"ctx","t":"  assert.deepEqual(rerunArgs, ['DemoTests.DemoSuite/testSave', 'DemoTests.DemoSuite/testDelete'], \u0060重跑过滤实参应为带 suite 链形态，实际 ${JSON.stringify(rerunArgs)}\u0060);"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：收口复验识别 Swift Testing 的自定义显示名。"},{"k":"add","t":" * 输入：suite 内具名用例，Swift 输出仅有中文标题。"},{"k":"add","t":" * 预期：匹配标题通过，其他标题仍判零匹配。"},{"k":"add","t":" * 单号：BUG-20261222-005。"},{"k":"add","t":" */"},{"k":"add","t":"test('显示名可作为 Swift 收口复验的执行证据', async function testMergebackRecognizesSwiftDisplayName(t) {"},{"k":"add","t":"  const merge = await f_runDisplayNameMerge(t, '无后台任务时可以省略任务断言');"},{"k":"add","t":"  // 预期 1：匹配的显示名允许合回。"},{"k":"add","t":"  assert.equal(merge.merged, 1, JSON.stringify(merge.results));"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：Swift 输出其他用例的显示名。"},{"k":"add","t":" * 输入：退出码 0，输出标题与登记方法不符。"},{"k":"add","t":" * 预期：收口仍判零匹配。"},{"k":"add","t":" * 单号：BUG-20261222-005。"},{"k":"add","t":" */"},{"k":"add","t":"test('其他显示名不能放行 Swift 收口', async function testMergebackRejectsOtherSwiftDisplayName(t) {"},{"k":"add","t":"  const merge = await f_runDisplayNameMerge(t, '另一个测试');"},{"k":"add","t":"  // 预期 1：不匹配的显示名仍按零匹配拦截。"},{"k":"add","t":"  assert.equal(merge.merged, 0, JSON.stringify(merge.results));"},{"k":"add","t":"  assert.match(JSON.stringify(merge.results), /零匹配/, \"不同显示名应保留零匹配诊断\");"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"async function f_runDisplayNameMerge(t, reportedTitle) {"},{"k":"add","t":"  // 输入：登记方法名与 Swift Testing 显示名不同。"},{"k":"add","t":"  const title = '无后台任务时可以省略任务断言';"},{"k":"add","t":"  const source = f_suiteSample(f_SUITE, [f_METHOD]).replace('@Test', \u0060@Test(\"${title}\")\u0060);"},{"k":"add","t":"  const { agent } = f_loopWorld(t, {"},{"k":"add","t":"    packageSwift: f_MANIFEST_V1,"},{"k":"add","t":"    seedFiles: [[f_SUITE_FILE, source]],"},{"k":"add","t":"    slots: { filter: { status: 0, stdout: \u0060✔ Test \"${reportedTitle}\" passed after 0.001 seconds.\\n\u0060, stderr: '' } },"},{"k":"add","t":"  });"},{"k":"add","t":"  const docs = f_itemDocs([f_ref(f_SUITE_FILE, f_METHOD)]);"},{"k":"add","t":"  await f_reportCycle(agent, 'w1', [['README.md', docs.readme], ['test-cases.md', docs.cases]]);"},{"k":"add","t":"  return f_mergeback(agent);"},{"k":"add","t":"}"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261222-005/README.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":2,"invalidRefs":[]}}
```
