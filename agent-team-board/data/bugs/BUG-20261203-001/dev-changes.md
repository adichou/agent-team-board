## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：2 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：1（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0
- 43c00be test: 变更明细弹层界面优化，去掉右侧的顶部用例说明和中间的用例变更标题列表 BUG-20261203-001
  - `scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs`（修改文件）：新增用例「SC-01 右栏直接显示代码差异」；修改用例「用例外代码判定护栏保留文件归类和计数」；移除用例「SC-01 用例明细分框并提示用例外代码变化」；未改 4 个；用例外代码有变更；行 +17 −31
    - +     'production.mjs': 'export const value = 1;\n',
    - +   fs.writeFileSync(`${worktree.path}/production.mjs`, 'export const value = 2;\n');
    - +   await agent.call(['report', a.id, '--summary', '生成检视报告用的开发输入']);
    - +   // 在开发上报后制造后续关联提交，避免把变更已保护的用例伪装成可上报改动。
    - +   const root = i_PROJECT_ROOT;
    - +   const git = f.environment.git;
    - +   const button = left.getByRole('button', { name: new RegExp(file.split('/').at(-1).replaceAll('.', '\\.')) });
    - + /** 场景：从检视摘要选择同时有用例和装配改动的文件。
    - +  * 预期：右栏直接显示逐行差异；文件摘要在左栏，右栏省去用例名单。
    - +  * 单号：BUG-20261203-001。 */
    - + test('SC-01 右栏直接显示代码差异', async function testCaseDetailsSections(t) {
    - +   await expect(code, '右栏应呈现这一笔相对上一笔的代码差异').toContainText('const early = 11;');
    - +   await expect(f.page.getByRole('dialog').locator('.case-tips-split-left'), '左栏仍列出所选测试文件').toContainText(f_MIXED.split('/').at(-1));
    - +   assert.deepEqual({
    - +     summary: await detail.getByText(f_MIXED, { exact: false }).count(),
    - +     caseList: await detail.getByRole('region', { name: '用例明细' }).count(),
    - +   }, { summary: 0, caseList: 0 }, '右栏应移除重复的文件摘要和用例名单');
    - − import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
    - −   const root = worktree.path;
    - −   const git = i_gitFace(root);
    - −   await agent.call(['report', a.id, '--summary', '生成检视报告用的开发输入']);
    - − 
    - −   const button = left.getByRole('button', { name: new RegExp(file.replaceAll('.', '\\.')) });
    - −   // 预期 4：详情中两个只改辅助代码的文件都提示原因。
    - −   const detail = await f_details(f, '测试用例变更', f_SETUP_ONLY);
    - −   const outsideNote = detail.getByText('用例正文未变，用例外代码（导入 / 辅助函数 / 装配）有变更', { exact: true });
    - −   await expect(outsideNote, '同文件仅辅助代码变化时右侧详情给出完整提示').toBeVisible();
    - −   await f.page.getByRole('dialog').locator('.case-tips-split-left').getByRole('button', { name: /fixture-data\.mjs/ }).click();
    - −   await expect(outsideNote, '独立辅助文件虽无测试用例也应保留完整提示').toBeVisible();
    - − /** 场景：检查同时有四类用例和装配改动的文件。
    - −  * 输入：【文件】新增、修改、删除、未改各一例并改前后两处装配；【界面】从代码检视打开测试详情并选择 mixed.test.mjs。
    - −  * 预期：两个带标题的独立区域，四类用例为普通标签，混合场景提示在用例区。单号：REQ-20261125-002。 */
    - − test('SC-01 用例明细分框并提示用例外代码变化', async function testCaseDetailsSections(t) {
    - −   // 输入：一份同时有四种用例状态和装配改动的报告。
    - −   const cases = detail.getByRole('region', { name: '用例明细' });
    - −   // 预期 1：用例名单独立显示，名单只用状态标签，不使用代码行。
    - −   assert.equal(await cases.isVisible(), true, '混合改动文件应有具名的用例明细区域');
    - −   for (const label of ['新增：新增的用例', '修改：修改的用例（标题未变）', '删除：删除的用例', '未改：保持的用例']) {
    - −     await expect(cases.getByText(label, { exact: true }), `用例明细应显示原名及状态 ${label}`).toBeVisible();
    - −   }
    - −   await expect(cases.locator('.dv-line.add, .dv-line.del'), '用例名称不能画成绿色或红色的代码差异行').toHaveCount(0);
    - −   await expect(cases.getByText('用例外代码有变更', { exact: true }), '用例同步变化时仍应提示辅助代码变更').toBeVisible();
    - − 
    - −   // 预期 2：源码仅出现在差异区，且静态提示来自真实生成的报告内容。
    - −   // BUG-20261201-005：夹具只有一笔提交，相对上一笔与相对开发开始的差异相同，差异行断言不变。
    - −   await expect(code, '右栏应独立呈现这一笔相对上一笔的代码框').toContainText('const early = 11;');
    - −   await expect(cases, '用例明细框不能混入代码正文').not.toContainText('const early = 11;');
    - −   assert.match(f.report, /用例外代码有变更/, '代码检视的文本产物应同步记录用例外代码变化');
  - `scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs`（修改文件）：修改用例「SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情」「SC-BUG-05-03 左栏按提交时间线列出有文件的提交」；未改 1 个；行 +1 −18
    - +   // 预期 4：第一笔下的文件带「新增」标记，点选后右栏显示这一笔的行级差异。
    - −   // 预期 4：第一笔下的文件带「新增」标记，点选后右栏显示这一笔的行级差异与提交编号。
    - −   const rightFirst = await f_text(right);
    - −   assert.ok(rightFirst.includes(f_DEV_TEST) && rightFirst.includes(first), `右栏应显示这一笔的测试文件路径与提交编号，实际：${rightFirst}`);
    - −   // 预期 4b：测试行右栏保留两个分框（人工确认，EXPECT-01-3）——用例明细按这一笔计算，代码框标题为「相对上一笔」。
    - −   const regionsFirst = right.getByRole('region');
    - −   assert.deepEqual(await regionsFirst.evaluateAll(els => els.map(el => el.getAttribute('aria-label'))), ['用例明细', '代码变更（相对上一笔）'], `右栏应先「用例明细」后「代码变更（相对上一笔）」，实际：${rightFirst}`);
    - −   assert.match(await f_text(regionsFirst.nth(0)), /新增：开发新增用例/, '第一笔的用例明细应列出这一笔新增的用例');
    - −   assert.doesNotMatch(await f_text(regionsFirst.nth(0)), /const |test\(/, '用例明细框不能混入代码正文');
    - −   assert.match(await f_text(regionsFirst.nth(1)), /test\("开发新增用例"/, '代码变更框应只放这一笔的逐行差异');
    - −   assert.doesNotMatch(await f_text(regionsFirst.nth(1)), /新增：开发新增用例/, '代码变更框不能混入用例名单');
    - −   const rightSecond = await f_text(right);
    - −   assert.ok(rightSecond.includes(second), `右栏应切到第二笔的提交编号，实际：${rightSecond}`);
    - −   // 预期 5b：切到第二笔后两个分框都以第二笔为准——用例明细变为这一笔删除的用例，不残留第一笔的内容。
    - −   const regionsSecond = right.getByRole('region');
    - −   assert.match(await f_text(regionsSecond.nth(0)), /删除：开发新增用例/, '第二笔的用例明细应列出这一笔删除的用例');
    - −   assert.doesNotMatch(await f_text(regionsSecond.nth(0)), /新增：开发新增用例/, '切到第二笔后不应残留第一笔的用例明细');
    - −   const rightFirst = await f_text(right);
    - −   assert.ok(rightFirst.includes(f_DEV_TEST) && rightFirst.includes(first), `右栏默认显示第一笔的测试文件与提交编号，实际：${rightFirst}`);

## 公开接口变更

- 本轮无

## 需求说明文档变更

- c93ee9a doc: 变更明细弹层界面优化，去掉右侧的顶部用例说明和中间的用例变更标题列表 BUG-20261203-001
  - `agent-team-board/data/bugs/BUG-20261203-001/README.md`（修改文件）：行 +24 −4
    - + - 状态：accepted（已接受）
    - + ## 问题现象
    - + 「测试用例变更 · 变更明细」右栏先重复显示左栏已有的文件、计数和提交信息，再列出用例状态及标题。查看逐行差异时，两块内容占用了代码区上方的空间。
    - + 
    - + 1. 准备一个已生成代码检视报告的条目，报告包含带逐行差异和用例标题的测试文件改动。截图对应的现场版本待确认。
    - + 2. 在看板打开该条目的「基本信息」，找到代码检视报告摘要，从「测试用例变更」一行打开「详情」。
    - + 3. 在左栏展开提交并选择测试文件。右栏代码差异上方显示文件摘要和「用例明细」名单。
    - + ## 预期行为
    - + 
    - + ### 正常流程
    - + 
    - + - EXPECT-01 选择带逐行差异的测试文件后，右栏直接展示该文件的代码差异，移除顶部文件摘要及中间的用例明细名单。
    - + 
    - + 左栏继续标识当前选中的文件及其计数。选中另一文件时，右栏随选中项切换。保留逐行差异标题、增删行及复制入口，报告落盘内容及现有复制载荷沿用现状。本轮以截图所示的测试文件逐笔详情为验收范围。
    - + 
    - + ### 异常流程
    - + 
    - + 分类为空时沿用现有空态。报告无逐行差异的旧格式继续沿用现有回退。
    - + 
    - + ### 界面展示
    - + 
    - + 弹层左栏仍可展开提交、选择文件，右栏从代码差异标题开始展示内容，复制按钮与代码区同栏。无选项时给出空态，警告信息仍在两栏上方。演示可切换改动前后和空态，并通过左栏切换文件。
    - + 
    - + [打开交互演示](./ui-demo.html)
    - − - 状态：submitted（待人工接受）
    - − ## 现象
    - − 1.
    - − ## 期望行为

## 本次合回的文件

- `scripts/web/app.js`
- `scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs`
- `scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs`
- `agent-team-board/data/bugs/BUG-20261203-001/README.md`

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261203-001","commits":3,"excluded":0,"unreadable":[],"timeline":[{"short":"c93ee9a","subject":"doc: 变更明细弹层界面优化，去掉右侧的顶部用例说明和中间的用例变更标题列表 BUG-20261203-001","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-001/README.md","status":"M","lines":{"added":["- 状态：accepted（已接受）","## 问题现象","「测试用例变更 · 变更明细」右栏先重复显示左栏已有的文件、计数和提交信息，再列出用例状态及标题。查看逐行差异时，两块内容占用了代码区上方的空间。","","1. 准备一个已生成代码检视报告的条目，报告包含带逐行差异和用例标题的测试文件改动。截图对应的现场版本待确认。","2. 在看板打开该条目的「基本信息」，找到代码检视报告摘要，从「测试用例变更」一行打开「详情」。","3. 在左栏展开提交并选择测试文件。右栏代码差异上方显示文件摘要和「用例明细」名单。","## 预期行为","","### 正常流程","","- EXPECT-01 选择带逐行差异的测试文件后，右栏直接展示该文件的代码差异，移除顶部文件摘要及中间的用例明细名单。","","左栏继续标识当前选中的文件及其计数。选中另一文件时，右栏随选中项切换。保留逐行差异标题、增删行及复制入口，报告落盘内容及现有复制载荷沿用现状。本轮以截图所示的测试文件逐笔详情为验收范围。","","### 异常流程","","分类为空时沿用现有空态。报告无逐行差异的旧格式继续沿用现有回退。","","### 界面展示","","弹层左栏仍可展开提交、选择文件，右栏从代码差异标题开始展示内容，复制按钮与代码区同栏。无选项时给出空态，警告信息仍在两栏上方。演示可切换改动前后和空态，并通过左栏切换文件。","","[打开交互演示](./ui-demo.html)"],"removed":["- 状态：submitted（待人工接受）","## 现象","1.","## 期望行为"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"# BUG-20261203-001 变更明细弹层界面优化，去掉右侧的顶部用例说明和中间的用例变更标题列表"},{"k":"ctx","t":""},{"k":"del","t":"- 状态：submitted（待人工接受）"},{"k":"add","t":"- 状态：accepted（已接受）"},{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-12-02T17:49:15.359Z"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"add","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"add","t":"「测试用例变更 · 变更明细」右栏先重复显示左栏已有的文件、计数和提交信息，再列出用例状态及标题。查看逐行差异时，两块内容占用了代码区上方的空间。"},{"k":"add","t":""},{"k":"ctx","t":"![截图](attachments/paste-1796233722446.png)"},{"k":"ctx","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 准备一个已生成代码检视报告的条目，报告包含带逐行差异和用例标题的测试文件改动。截图对应的现场版本待确认。"},{"k":"add","t":"2. 在看板打开该条目的「基本信息」，找到代码检视报告摘要，从「测试用例变更」一行打开「详情」。"},{"k":"add","t":"3. 在左栏展开提交并选择测试文件。右栏代码差异上方显示文件摘要和「用例明细」名单。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望行为"},{"k":"add","t":"## 预期行为"},{"k":"add","t":""},{"k":"add","t":"### 正常流程"},{"k":"add","t":""},{"k":"add","t":"- EXPECT-01 选择带逐行差异的测试文件后，右栏直接展示该文件的代码差异，移除顶部文件摘要及中间的用例明细名单。"},{"k":"add","t":""},{"k":"add","t":"左栏继续标识当前选中的文件及其计数。选中另一文件时，右栏随选中项切换。保留逐行差异标题、增删行及复制入口，报告落盘内容及现有复制载荷沿用现状。本轮以截图所示的测试文件逐笔详情为验收范围。"},{"k":"add","t":""},{"k":"add","t":"### 异常流程"},{"k":"add","t":""},{"k":"add","t":"分类为空时沿用现有空态。报告无逐行差异的旧格式继续沿用现有回退。"},{"k":"add","t":""},{"k":"add","t":"### 界面展示"},{"k":"add","t":""},{"k":"add","t":"弹层左栏仍可展开提交、选择文件，右栏从代码差异标题开始展示内容，复制按钮与代码区同栏。无选项时给出空态，警告信息仍在两栏上方。演示可切换改动前后和空态，并通过左栏切换文件。"},{"k":"add","t":""},{"k":"add","t":"[打开交互演示](./ui-demo.html)"}]}]}}],"entryFields":[]},{"short":"43c00be","subject":"test: 变更明细弹层界面优化，去掉右侧的顶部用例说明和中间的用例变更标题列表 BUG-20261203-001","config":[],"tests":[{"path":"scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs","status":"M","added":["SC-01 右栏直接显示代码差异"],"removed":["SC-01 用例明细分框并提示用例外代码变化"],"modified":["用例外代码判定护栏保留文件归类和计数"],"unchanged":["SC-02 测试差异把同处旧行和新行放在一起","SC-03 配置差异沿用同一种文件内顺序","SC-04 复制结果保留区域标题提示和差异顺序","SC-05 新增删除和长差异在独立代码区展示"],"harness":true,"unknown":false,"lines":{"added":["    'production.mjs': 'export const value = 1;\\n',","  fs.writeFileSync(\u0060${worktree.path}/production.mjs\u0060, 'export const value = 2;\\n');","  await agent.call(['report', a.id, '--summary', '生成检视报告用的开发输入']);","  // 在开发上报后制造后续关联提交，避免把变更已保护的用例伪装成可上报改动。","  const root = i_PROJECT_ROOT;","  const git = f.environment.git;","  const button = left.getByRole('button', { name: new RegExp(file.split('/').at(-1).replaceAll('.', '\\\\.')) });","/** 场景：从检视摘要选择同时有用例和装配改动的文件。"," * 预期：右栏直接显示逐行差异；文件摘要在左栏，右栏省去用例名单。"," * 单号：BUG-20261203-001。 */","test('SC-01 右栏直接显示代码差异', async function testCaseDetailsSections(t) {","  await expect(code, '右栏应呈现这一笔相对上一笔的代码差异').toContainText('const early = 11;');","  await expect(f.page.getByRole('dialog').locator('.case-tips-split-left'), '左栏仍列出所选测试文件').toContainText(f_MIXED.split('/').at(-1));","  assert.deepEqual({","    summary: await detail.getByText(f_MIXED, { exact: false }).count(),","    caseList: await detail.getByRole('region', { name: '用例明细' }).count(),","  }, { summary: 0, caseList: 0 }, '右栏应移除重复的文件摘要和用例名单');"],"removed":["import { i_gitFace } from '../../lib/atb-git-proxy.mjs';","  const root = worktree.path;","  const git = i_gitFace(root);","  await agent.call(['report', a.id, '--summary', '生成检视报告用的开发输入']);","","  const button = left.getByRole('button', { name: new RegExp(file.replaceAll('.', '\\\\.')) });","  // 预期 4：详情中两个只改辅助代码的文件都提示原因。","  const detail = await f_details(f, '测试用例变更', f_SETUP_ONLY);","  const outsideNote = detail.getByText('用例正文未变，用例外代码（导入 / 辅助函数 / 装配）有变更', { exact: true });","  await expect(outsideNote, '同文件仅辅助代码变化时右侧详情给出完整提示').toBeVisible();","  await f.page.getByRole('dialog').locator('.case-tips-split-left').getByRole('button', { name: /fixture-data\\.mjs/ }).click();","  await expect(outsideNote, '独立辅助文件虽无测试用例也应保留完整提示').toBeVisible();","/** 场景：检查同时有四类用例和装配改动的文件。"," * 输入：【文件】新增、修改、删除、未改各一例并改前后两处装配；【界面】从代码检视打开测试详情并选择 mixed.test.mjs。"," * 预期：两个带标题的独立区域，四类用例为普通标签，混合场景提示在用例区。单号：REQ-20261125-002。 */","test('SC-01 用例明细分框并提示用例外代码变化', async function testCaseDetailsSections(t) {","  // 输入：一份同时有四种用例状态和装配改动的报告。","  const cases = detail.getByRole('region', { name: '用例明细' });","  // 预期 1：用例名单独立显示，名单只用状态标签，不使用代码行。","  assert.equal(await cases.isVisible(), true, '混合改动文件应有具名的用例明细区域');","  for (const label of ['新增：新增的用例', '修改：修改的用例（标题未变）', '删除：删除的用例', '未改：保持的用例']) {","    await expect(cases.getByText(label, { exact: true }), \u0060用例明细应显示原名及状态 ${label}\u0060).toBeVisible();","  }","  await expect(cases.locator('.dv-line.add, .dv-line.del'), '用例名称不能画成绿色或红色的代码差异行').toHaveCount(0);","  await expect(cases.getByText('用例外代码有变更', { exact: true }), '用例同步变化时仍应提示辅助代码变更').toBeVisible();","","  // 预期 2：源码仅出现在差异区，且静态提示来自真实生成的报告内容。","  // BUG-20261201-005：夹具只有一笔提交，相对上一笔与相对开发开始的差异相同，差异行断言不变。","  await expect(code, '右栏应独立呈现这一笔相对上一笔的代码框').toContainText('const early = 11;');","  await expect(cases, '用例明细框不能混入代码正文').not.toContainText('const early = 11;');","  assert.match(f.report, /用例外代码有变更/, '代码检视的文本产物应同步记录用例外代码变化');"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":"import fs from 'litenvi-node/lite-fs.mjs';"},{"k":"ctx","t":"import mgr from 'litenvi-node/lite-cmd-mgr.mjs';"},{"k":"ctx","t":"import { i_boardData, i_clipboard, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';"},{"k":"del","t":"import { i_gitFace } from '../../lib/atb-git-proxy.mjs';"},{"k":"ctx","t":"import { i_createMockAgent } from '../../lib/mock-agent.mjs';"},{"k":"ctx","t":"import { i_drawerTab, i_lane, i_openItem } from '../../lib/req-selectors.mjs';"},{"k":"ctx","t":""}]},{"start":58,"rows":[{"k":"ctx","t":"    [f_HELPER]: 'export const fixtureValue = 10;\\n',"},{"k":"ctx","t":"    [f_CONFIG]: f_CONFIG_SOURCE,"},{"k":"ctx","t":"    [f_REMOVED]: \u0060${f_IMPORTS}${f_OLD}\\n\u0060,"},{"k":"add","t":"    'production.mjs': 'export const value = 1;\\n',"},{"k":"ctx","t":"    'package.json': '{\"name\":\"review-fixture\",\"type\":\"module\"}',"},{"k":"ctx","t":"  };"},{"k":"ctx","t":"  const f = await i_openReqBoard(t, i_boardData({"}]},{"start":79,"rows":[{"k":"ctx","t":"  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });"},{"k":"ctx","t":"  await agent.call(['claim', a.id, '--by', 'test-review']);"},{"k":"ctx","t":"  const { worktree } = await agent.json(['show', a.id]);"},{"k":"del","t":"  const root = worktree.path;"},{"k":"add","t":"  fs.writeFileSync(\u0060${worktree.path}/production.mjs\u0060, 'export const value = 2;\\n');"},{"k":"add","t":"  await agent.call(['report', a.id, '--summary', '生成检视报告用的开发输入']);"},{"k":"add","t":"  // 在开发上报后制造后续关联提交，避免把变更已保护的用例伪装成可上报改动。"},{"k":"add","t":"  const root = i_PROJECT_ROOT;"},{"k":"ctx","t":"  const helperNext = longDiff"},{"k":"ctx","t":"    ? Array.from({ length: 2010 }, (_, index) => \u0060// 新增差异行 ${index + 1}\u0060).join('\\n')"},{"k":"ctx","t":"    : 'export const fixtureValue = 20;\\n';"}]},{"start":96,"rows":[{"k":"ctx","t":"    fs.writeFileSync(\u0060${root}/${file}\u0060, content);"},{"k":"ctx","t":"  }"},{"k":"ctx","t":"  fs.rmSync(\u0060${root}/${f_REMOVED}\u0060);"},{"k":"del","t":"  const git = i_gitFace(root);"},{"k":"add","t":"  const git = f.environment.git;"},{"k":"ctx","t":"  git.i_run(['add', '--', ...Object.keys(changes), f_REMOVED]);"},{"k":"ctx","t":"  git.i_run(['commit', '-m', \u0060test: 开发检视输入 ${a.id}\u0060]);"},{"k":"del","t":"  await agent.call(['report', a.id, '--summary', '生成检视报告用的开发输入']);"},{"k":"del","t":""},{"k":"ctx","t":"  const reportPath = \u0060${i_itemDirectory(a)}/dev-changes.md\u0060;"},{"k":"ctx","t":"  const beforeReport = f.environment.fs.exists(reportPath);"},{"k":"ctx","t":"  await i_lane(f, 'confirming');"}]},{"start":123,"rows":[{"k":"ctx","t":"    .locator('[data-summary-tips]').click();"},{"k":"ctx","t":"  const dialog = f.page.getByRole('dialog');"},{"k":"ctx","t":"  const left = dialog.locator('.case-tips-split-left');"},{"k":"del","t":"  const button = left.getByRole('button', { name: new RegExp(file.replaceAll('.', '\\\\.')) });"},{"k":"add","t":"  const button = left.getByRole('button', { name: new RegExp(file.split('/').at(-1).replaceAll('.', '\\\\.')) });"},{"k":"ctx","t":"  await left.locator('[data-split-commit]').first().waitFor();"},{"k":"ctx","t":"  for (const toggle of await left.locator('[data-split-commit-toggle][aria-expanded=\"false\"]').all()) {"},{"k":"ctx","t":"    await toggle.click();"}]},{"start":165,"rows":[{"k":"ctx","t":"    [false, ['新增的用例'], ['保持的用例']], '只新增用例不应误算成装配变化');"},{"k":"ctx","t":"  assert.doesNotMatch(fileLine(f_CASES), /用例外代码/, '只新增用例的报告不应有用例外代码提示');"},{"k":"ctx","t":""},{"k":"del","t":"  // 预期 4：详情中两个只改辅助代码的文件都提示原因。"},{"k":"del","t":"  const detail = await f_details(f, '测试用例变更', f_SETUP_ONLY);"},{"k":"del","t":"  const outsideNote = detail.getByText('用例正文未变，用例外代码（导入 / 辅助函数 / 装配）有变更', { exact: true });"},{"k":"del","t":"  await expect(outsideNote, '同文件仅辅助代码变化时右侧详情给出完整提示').toBeVisible();"},{"k":"del","t":"  await f.page.getByRole('dialog').locator('.case-tips-split-left').getByRole('button', { name: /fixture-data\\.mjs/ }).click();"},{"k":"del","t":"  await expect(outsideNote, '独立辅助文件虽无测试用例也应保留完整提示').toBeVisible();"},{"k":"ctx","t":"});"},{"k":"ctx","t":""},{"k":"del","t":"/** 场景：检查同时有四类用例和装配改动的文件。"},{"k":"del","t":" * 输入：【文件】新增、修改、删除、未改各一例并改前后两处装配；【界面】从代码检视打开测试详情并选择 mixed.test.mjs。"},{"k":"del","t":" * 预期：两个带标题的独立区域，四类用例为普通标签，混合场景提示在用例区。单号：REQ-20261125-002。 */"},{"k":"del","t":"test('SC-01 用例明细分框并提示用例外代码变化', async function testCaseDetailsSections(t) {"},{"k":"del","t":"  // 输入：一份同时有四种用例状态和装配改动的报告。"},{"k":"add","t":"/** 场景：从检视摘要选择同时有用例和装配改动的文件。"},{"k":"add","t":" * 预期：右栏直接显示逐行差异；文件摘要在左栏，右栏省去用例名单。"},{"k":"add","t":" * 单号：BUG-20261203-001。 */"},{"k":"add","t":"test('SC-01 右栏直接显示代码差异', async function testCaseDetailsSections(t) {"},{"k":"ctx","t":"  const f = await f_review(t);"},{"k":"ctx","t":"  const detail = await f_details(f, '测试用例变更', f_MIXED);"},{"k":"del","t":"  const cases = detail.getByRole('region', { name: '用例明细' });"},{"k":"ctx","t":"  const code = detail.getByRole('region', { name: f_CODE_TITLE });"},{"k":"ctx","t":""},{"k":"del","t":"  // 预期 1：用例名单独立显示，名单只用状态标签，不使用代码行。"},{"k":"del","t":"  assert.equal(await cases.isVisible(), true, '混合改动文件应有具名的用例明细区域');"},{"k":"del","t":"  for (const label of ['新增：新增的用例', '修改：修改的用例（标题未变）', '删除：删除的用例', '未改：保持的用例']) {"},{"k":"del","t":"    await expect(cases.getByText(label, { exact: true }), \u0060用例明细应显示原名及状态 ${label}\u0060).toBeVisible();"},{"k":"del","t":"  }"},{"k":"del","t":"  await expect(cases.locator('.dv-line.add, .dv-line.del'), '用例名称不能画成绿色或红色的代码差异行').toHaveCount(0);"},{"k":"del","t":"  await expect(cases.getByText('用例外代码有变更', { exact: true }), '用例同步变化时仍应提示辅助代码变更').toBeVisible();"},{"k":"del","t":""},{"k":"del","t":"  // 预期 2：源码仅出现在差异区，且静态提示来自真实生成的报告内容。"},{"k":"del","t":"  // BUG-20261201-005：夹具只有一笔提交，相对上一笔与相对开发开始的差异相同，差异行断言不变。"},{"k":"del","t":"  await expect(code, '右栏应独立呈现这一笔相对上一笔的代码框').toContainText('const early = 11;');"},{"k":"del","t":"  await expect(cases, '用例明细框不能混入代码正文').not.toContainText('const early = 11;');"},{"k":"del","t":"  assert.match(f.report, /用例外代码有变更/, '代码检视的文本产物应同步记录用例外代码变化');"},{"k":"add","t":"  await expect(code, '右栏应呈现这一笔相对上一笔的代码差异').toContainText('const early = 11;');"},{"k":"add","t":"  await expect(f.page.getByRole('dialog').locator('.case-tips-split-left'), '左栏仍列出所选测试文件').toContainText(f_MIXED.split('/').at(-1));"},{"k":"add","t":"  assert.deepEqual({"},{"k":"add","t":"    summary: await detail.getByText(f_MIXED, { exact: false }).count(),"},{"k":"add","t":"    caseList: await detail.getByRole('region', { name: '用例明细' }).count(),"},{"k":"add","t":"  }, { summary: 0, caseList: 0 }, '右栏应移除重复的文件摘要和用例名单');"},{"k":"ctx","t":"});"},{"k":"ctx","t":""},{"k":"ctx","t":"/** 场景：检视同一测试文件中相距多行的两处替换。"}]}]}},{"path":"scripts/tests/ui/requirements/tests-row-timeline-bug-20261201-005.test.mjs","status":"M","added":[],"removed":[],"modified":["SC-BUG-05-01 聚合为空时测试用例变更行仍按逐笔显示并可打开详情","SC-BUG-05-03 左栏按提交时间线列出有文件的提交"],"unchanged":["SC-BUG-05-02 四行摘要与各自弹层同源且公开接口按文件计数"],"harness":false,"unknown":false,"lines":{"added":["  // 预期 4：第一笔下的文件带「新增」标记，点选后右栏显示这一笔的行级差异。"],"removed":["  // 预期 4：第一笔下的文件带「新增」标记，点选后右栏显示这一笔的行级差异与提交编号。","  const rightFirst = await f_text(right);","  assert.ok(rightFirst.includes(f_DEV_TEST) && rightFirst.includes(first), \u0060右栏应显示这一笔的测试文件路径与提交编号，实际：${rightFirst}\u0060);","  // 预期 4b：测试行右栏保留两个分框（人工确认，EXPECT-01-3）——用例明细按这一笔计算，代码框标题为「相对上一笔」。","  const regionsFirst = right.getByRole('region');","  assert.deepEqual(await regionsFirst.evaluateAll(els => els.map(el => el.getAttribute('aria-label'))), ['用例明细', '代码变更（相对上一笔）'], \u0060右栏应先「用例明细」后「代码变更（相对上一笔）」，实际：${rightFirst}\u0060);","  assert.match(await f_text(regionsFirst.nth(0)), /新增：开发新增用例/, '第一笔的用例明细应列出这一笔新增的用例');","  assert.doesNotMatch(await f_text(regionsFirst.nth(0)), /const |test\\(/, '用例明细框不能混入代码正文');","  assert.match(await f_text(regionsFirst.nth(1)), /test\\(\"开发新增用例\"/, '代码变更框应只放这一笔的逐行差异');","  assert.doesNotMatch(await f_text(regionsFirst.nth(1)), /新增：开发新增用例/, '代码变更框不能混入用例名单');","  const rightSecond = await f_text(right);","  assert.ok(rightSecond.includes(second), \u0060右栏应切到第二笔的提交编号，实际：${rightSecond}\u0060);","  // 预期 5b：切到第二笔后两个分框都以第二笔为准——用例明细变为这一笔删除的用例，不残留第一笔的内容。","  const regionsSecond = right.getByRole('region');","  assert.match(await f_text(regionsSecond.nth(0)), /删除：开发新增用例/, '第二笔的用例明细应列出这一笔删除的用例');","  assert.doesNotMatch(await f_text(regionsSecond.nth(0)), /新增：开发新增用例/, '切到第二笔后不应残留第一笔的用例明细');","  const rightFirst = await f_text(right);","  assert.ok(rightFirst.includes(f_DEV_TEST) && rightFirst.includes(first), \u0060右栏默认显示第一笔的测试文件与提交编号，实际：${rightFirst}\u0060);"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":155,"rows":[{"k":"ctx","t":"  assert.equal(await f_attr(commits.nth(1), 'data-open'), 'false', '第二笔默认收起');"},{"k":"ctx","t":"  assert.equal(await left.locator(\u0060[data-split-commit=\"${third}\"]\u0060).count(), 0, '读不到的提交不进左栏');"},{"k":"ctx","t":""},{"k":"del","t":"  // 预期 4：第一笔下的文件带「新增」标记，点选后右栏显示这一笔的行级差异与提交编号。"},{"k":"add","t":"  // 预期 4：第一笔下的文件带「新增」标记，点选后右栏显示这一笔的行级差异。"},{"k":"ctx","t":"  const addedFile = left.locator(\u0060[data-split-commit=\"${first}\"] [data-split-file=\"${f_DEV_TEST}\"]\u0060);"},{"k":"ctx","t":"  assert.equal(await f_attr(addedFile, 'data-split-status'), 'A', '第一笔的测试文件应标为新增');"},{"k":"ctx","t":"  assert.match(await f_text(addedFile), /新增/, '状态标记文字应为新增');"},{"k":"ctx","t":"  await f_click(addedFile);"},{"k":"ctx","t":"  assert.match(await f_attr(commits.nth(0), 'class'), /active/, '选中的提交应高亮');"},{"k":"del","t":"  const rightFirst = await f_text(right);"},{"k":"del","t":"  assert.ok(rightFirst.includes(f_DEV_TEST) && rightFirst.includes(first), \u0060右栏应显示这一笔的测试文件路径与提交编号，实际：${rightFirst}\u0060);"},{"k":"ctx","t":"  assert.match(await f_text(right.locator('.dv-line.add')), /test\\(\"开发新增用例\"/, '新增文件的行级差异应为加行');"},{"k":"ctx","t":"  assert.equal(await right.locator('.dv-line.del').count(), 0, '新增文件不应有减行');"},{"k":"ctx","t":"  assert.equal(await left.locator('[data-split-file].active').count(), 1, '同一时间只有一个文件处于选中态');"},{"k":"ctx","t":""},{"k":"del","t":"  // 预期 4b：测试行右栏保留两个分框（人工确认，EXPECT-01-3）——用例明细按这一笔计算，代码框标题为「相对上一笔」。"},{"k":"del","t":"  const regionsFirst = right.getByRole('region');"},{"k":"del","t":"  assert.deepEqual(await regionsFirst.evaluateAll(els => els.map(el => el.getAttribute('aria-label'))), ['用例明细', '代码变更（相对上一笔）'], \u0060右栏应先「用例明细」后「代码变更（相对上一笔）」，实际：${rightFirst}\u0060);"},{"k":"del","t":"  assert.match(await f_text(regionsFirst.nth(0)), /新增：开发新增用例/, '第一笔的用例明细应列出这一笔新增的用例');"},{"k":"del","t":"  assert.doesNotMatch(await f_text(regionsFirst.nth(0)), /const |test\\(/, '用例明细框不能混入代码正文');"},{"k":"del","t":"  assert.match(await f_text(regionsFirst.nth(1)), /test\\(\"开发新增用例\"/, '代码变更框应只放这一笔的逐行差异');"},{"k":"del","t":"  assert.doesNotMatch(await f_text(regionsFirst.nth(1)), /新增：开发新增用例/, '代码变更框不能混入用例名单');"},{"k":"ctx","t":""},{"k":"ctx","t":"  // 预期 5：展开第二笔，文件标为「删除」，右栏切为这一笔的差异。"},{"k":"ctx","t":"  await f_click(left.locator(\u0060[data-split-commit=\"${second}\"] [data-split-commit-toggle]\u0060));"}]},{"start":182,"rows":[{"k":"ctx","t":"  await f_click(removedFile);"},{"k":"ctx","t":"  assert.match(await f_attr(commits.nth(1), 'class'), /active/, '切换后选中的提交改为第二笔');"},{"k":"ctx","t":"  assert.doesNotMatch(await f_attr(commits.nth(0), 'class'), /active/, '第一笔不再高亮');"},{"k":"del","t":"  const rightSecond = await f_text(right);"},{"k":"del","t":"  assert.ok(rightSecond.includes(second), \u0060右栏应切到第二笔的提交编号，实际：${rightSecond}\u0060);"},{"k":"ctx","t":"  assert.match(await f_text(right.locator('.dv-line.del')), /test\\(\"开发新增用例\"/, '撤回的文件应显示被删代码行');"},{"k":"del","t":"  // 预期 5b：切到第二笔后两个分框都以第二笔为准——用例明细变为这一笔删除的用例，不残留第一笔的内容。"},{"k":"del","t":"  const regionsSecond = right.getByRole('region');"},{"k":"del","t":"  assert.match(await f_text(regionsSecond.nth(0)), /删除：开发新增用例/, '第二笔的用例明细应列出这一笔删除的用例');"},{"k":"del","t":"  assert.doesNotMatch(await f_text(regionsSecond.nth(0)), /新增：开发新增用例/, '切到第二笔后不应残留第一笔的用例明细');"},{"k":"ctx","t":"  assert.equal(await right.locator('[data-split-copy]').count(), 1, '右栏保留复制按钮');"},{"k":"ctx","t":"  await f_click(f.page.getByRole('dialog').getByRole('button', { name: '关闭' }));"},{"k":"ctx","t":"  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '关闭后弹层应移除');"}]},{"start":317,"rows":[{"k":"ctx","t":"  assert.equal(await f_attr(commits.nth(0), 'data-open'), 'true', '第一笔默认展开');"},{"k":"ctx","t":"  assert.match(await f_attr(commits.nth(0), 'class'), /active/, '第一笔默认选中');"},{"k":"ctx","t":"  assert.equal(await f_attr(commits.nth(1), 'data-open'), 'false', '第二笔默认收起');"},{"k":"del","t":"  const rightFirst = await f_text(right);"},{"k":"del","t":"  assert.ok(rightFirst.includes(f_DEV_TEST) && rightFirst.includes(first), \u0060右栏默认显示第一笔的测试文件与提交编号，实际：${rightFirst}\u0060);"},{"k":"ctx","t":""},{"k":"ctx","t":"  // 预期 3：再点第一笔的切换按钮可收起。"},{"k":"ctx","t":"  await f_click(commits.nth(0).locator('[data-split-commit-toggle]'));"}]}]}}],"api":[],"docs":[],"entryFields":[]},{"short":"53c50d7","subject":"fix: 变更明细弹层界面优化，去掉右侧的顶部用例说明和中间的用例变更标题列表 BUG-20261203-001","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261203-001/README.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":1,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
