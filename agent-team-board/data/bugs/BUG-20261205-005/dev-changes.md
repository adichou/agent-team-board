## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：3 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：无法准确区分 AI 开发后变更——开发中途退回已计划后重新认领。撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。下列差异按 Git 提交逐笔展示，不等于开发新增
- 用例总数：5（test-cases.md 登记引用解析到的现存用例；下列差异为 Git 提交逐笔口径，不等于开发新增）
- 2b5a554 test: 定时测试失败：SC-SITE-I18N-01 顶栏切换往返 BUG-20261205-005
  - `scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs`（修改文件）：修改用例「SC-BUG-20261205-005-05 块内首行多缩进时后续行不丢失」；未改 3 个；行 +1 −1
    - +   assert.match(message, /^ *UNEVEN 首行$/m, '错误信息应带首行（额外缩进原样保留）');
    - −   assert.match(message, /^ *UNEVEN 首行$/, '错误信息应带首行（额外缩进原样保留）');

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 6c0c5b1 doc: 定时测试失败：SC-SITE-I18N-01 顶栏切换往返 BUG-20261205-005
  - `agent-team-board/data/bugs/BUG-20261205-005/README.md`（修改文件）：行 +2 −0
    - + - 引入来源：REQ-20261030-001（定时运行自动化测试的 TAP 失败逐行解析）+ REQ-20261201-009（补 `location:` / `error:` 单行兼容，未覆盖多行块标量）；界面缺陷现象与 BUG-20261205-004 同源，作 004 补充证据（归因见 design.md）
    - + 

## 本次合回的文件

- `scripts/lib/cron-tasks.mjs`
- `scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs`
- `agent-team-board/data/bugs/BUG-20261205-005/README.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261205-005","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"6c0c5b1","subject":"doc: 定时测试失败：SC-SITE-I18N-01 顶栏切换往返 BUG-20261205-005","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261205-005/README.md","status":"M","lines":{"added":["- 引入来源：REQ-20261030-001（定时运行自动化测试的 TAP 失败逐行解析）+ REQ-20261201-009（补 \u0060location:\u0060 / \u0060error:\u0060 单行兼容，未覆盖多行块标量）；界面缺陷现象与 BUG-20261205-004 同源，作 004 补充证据（归因见 design.md）",""],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"# BUG-20261205-005 定时测试失败：SC-SITE-I18N-01 顶栏切换往返"},{"k":"ctx","t":""},{"k":"add","t":"- 引入来源：REQ-20261030-001（定时运行自动化测试的 TAP 失败逐行解析）+ REQ-20261201-009（补 \u0060location:\u0060 / \u0060error:\u0060 单行兼容，未覆盖多行块标量）；界面缺陷现象与 BUG-20261205-004 同源，作 004 补充证据（归因见 design.md）"},{"k":"add","t":""},{"k":"ctx","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"ctx","t":"看板定时任务在 2026-12-05T14:30:00.000Z 触发的全量测试失败，自动登记本单（运行 cr-mxaieyw7-dc9i，退出码 1，重跑两轮仍失败），失败用例是 SC-SITE-I18N-01 顶栏切换往返。"}]}]}}],"entryFields":[]},{"short":"2b5a554","subject":"test: 定时测试失败：SC-SITE-I18N-01 顶栏切换往返 BUG-20261205-005","config":[],"tests":[{"path":"scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs","status":"M","added":[],"removed":[],"modified":["SC-BUG-20261205-005-05 块内首行多缩进时后续行不丢失"],"unchanged":["SC-BUG-20261205-005-02 块标量变体与 message 键都保留正文","SC-BUG-20261205-005-03 长块标量正文不因扫描窗口被截断","SC-BUG-20261205-005-04 空块体不留下标记也不编造内容"],"harness":false,"unknown":false,"lines":{"added":["  assert.match(message, /^ *UNEVEN 首行$/m, '错误信息应带首行（额外缩进原样保留）');"],"removed":["  assert.match(message, /^ *UNEVEN 首行$/, '错误信息应带首行（额外缩进原样保留）');"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":260,"rows":[{"k":"ctx","t":"  assert.ok(uneven, \u0060失败明细应登记 SC-UNEVEN-01：${JSON.stringify(run.failures || []).slice(0, 300)}\u0060);"},{"k":"ctx","t":"  const message = String(uneven.message);"},{"k":"ctx","t":"  assert.equal(message.split('\\n').length, 2, \u0060两行正文都应保留（实际：${JSON.stringify(message)}）\u0060);"},{"k":"del","t":"  assert.match(message, /^ *UNEVEN 首行$/, '错误信息应带首行（额外缩进原样保留）');"},{"k":"add","t":"  assert.match(message, /^ *UNEVEN 首行$/m, '错误信息应带首行（额外缩进原样保留）');"},{"k":"ctx","t":"  assert.match(message, /\\n *UNEVEN 次行$/, '错误信息应带次行，不得因缩进少于首行被吞掉');"},{"k":"ctx","t":"  assert.match(readme, /错误信息：[^\\n]*UNEVEN 首行\\n *UNEVEN 次行/, 'Bug 正文错误信息应带首行与次行');"},{"k":"ctx","t":"});"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"1ffd107","subject":"fix: 定时测试失败：SC-SITE-I18N-01 顶栏切换往返 BUG-20261205-005","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/tasks/cron-failure-message-variants-bug-20261205-005.test.mjs","status":"M","added":[],"removed":[],"lines":{"added":["  assert.match(message, /^ *UNEVEN 首行$/m, '错误信息应带首行（额外缩进原样保留）');"],"removed":["  assert.match(message, /^ *UNEVEN 首行$/, '错误信息应带首行（额外缩进原样保留）');"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":260,"rows":[{"k":"ctx","t":"  assert.ok(uneven, \u0060失败明细应登记 SC-UNEVEN-01：${JSON.stringify(run.failures || []).slice(0, 300)}\u0060);"},{"k":"ctx","t":"  const message = String(uneven.message);"},{"k":"ctx","t":"  assert.equal(message.split('\\n').length, 2, \u0060两行正文都应保留（实际：${JSON.stringify(message)}）\u0060);"},{"k":"del","t":"  assert.match(message, /^ *UNEVEN 首行$/, '错误信息应带首行（额外缩进原样保留）');"},{"k":"add","t":"  assert.match(message, /^ *UNEVEN 首行$/m, '错误信息应带首行（额外缩进原样保留）');"},{"k":"ctx","t":"  assert.match(message, /\\n *UNEVEN 次行$/, '错误信息应带次行，不得因缩进少于首行被吞掉');"},{"k":"ctx","t":"  assert.match(readme, /错误信息：[^\\n]*UNEVEN 首行\\n *UNEVEN 次行/, 'Bug 正文错误信息应带首行与次行');"},{"k":"ctx","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261205-005/README.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"missing","reason":"开发中途退回已计划后重新认领","detail":"撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。"},"testCases":{"total":5,"invalidRefs":[],"added":null,"modified":null,"removed":null,"unknownFiles":0}}
```
