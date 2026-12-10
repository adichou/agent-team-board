## 概览

- 关联提交：4 条（其中分析/文档轮 2 条不计入本报告）
- 开发变更文件：2 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：无法准确区分 AI 开发后变更——开发中途退回已计划后重新认领。撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。下列文件数与用例标题按 Git 提交统计，不等于开发新增
- 用例总数：10（本条目关联测试内现存用例；下列文件数为 Git 提交口径，不等于开发新增）
- `scripts/tests/ui/requirements/req-detail-testcase.test.mjs`：新增用例「SC-ERR-CLOSE-01 错误弹窗使用看板关闭图标」

## 公开接口变更

- 本轮无

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261125-004","commits":2,"excluded":2,"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/requirements/req-detail-testcase.test.mjs","status":"M","added":["SC-ERR-CLOSE-01 错误弹窗使用看板关闭图标"],"removed":[],"lines":{"added":["","/**"," * 场景：从测试用例页打开运行错误弹窗并关闭。"," * 输入：【界面】运行失败用例 β，再打开错误详情；外部命令返回退出码 1。"," * 预期：可访问的关闭按钮显示叉号；关闭后保留失败入口且不重跑。"," * 单号：BUG-20261125-004"," */","test('SC-ERR-CLOSE-01 错误弹窗使用看板关闭图标', async function testErrorDialogCloseIcon(t) {","  // 输入：预置含失败用例 β 的测试用例页。","  const item = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });","  const f = await f_openReqBoard(t, f_boardData({ items: [item], seed: f_seedFixture }));","  await i_openItem(f, item.id);","  await f.page.locator(i_drawerTab('cases')).click();","  await f_awaitCasesRendered(f);","  const card = f.page.locator(f_cardOf(2));","  await card.locator('.cr-run').click();","  const details = card.locator('.tips-btn');","  await details.click();","","  // 预期 1：失败详情显示诊断，关闭按钮采用看板的叉号图标。","  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前用例运行错误' });","  await expect(dialog, '错误弹窗应展示失败用例 β 的诊断').toContainText('断言失败说明');","  const close = dialog.getByRole('button', { name: '关闭', exact: true });","  assert.equal(await close.textContent(), '✕', '错误弹窗的关闭按钮应显示与看板同类弹窗一致的叉号');","","  // 预期 2：关闭仅影响当前弹窗，失败结果仍可查看。","  await close.click();","  await expect(dialog, '点击关闭后应退出错误弹窗').toHaveCount(0);","  await expect(details, '关闭弹窗后应保留用例失败入口').toBeVisible();","  assert.equal(f.requests('POST', /\\/api\\/testing\\/case-run/).length, 1, '关闭弹窗应保留唯一一次运行请求');","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":724,"rows":[{"k":"ctx","t":"  assert.match(report, /本单新增行覆盖：1\\/3（33\\.33%）/, \u0060大文件应只计入真实新增代码行：${report}\u0060);"},{"k":"ctx","t":"  assert.match(report, new RegExp(\u0060# scripts/lib/big-fixture\\\\.mjs\\\\s*\\\\|\\\\s*${insertedLine} ${lastLine}\\\\s*\\\\n\u0060), \u0060未覆盖清单应只含两行新增代码：${report}\u0060);"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：从测试用例页打开运行错误弹窗并关闭。"},{"k":"add","t":" * 输入：【界面】运行失败用例 β，再打开错误详情；外部命令返回退出码 1。"},{"k":"add","t":" * 预期：可访问的关闭按钮显示叉号；关闭后保留失败入口且不重跑。"},{"k":"add","t":" * 单号：BUG-20261125-004"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-ERR-CLOSE-01 错误弹窗使用看板关闭图标', async function testErrorDialogCloseIcon(t) {"},{"k":"add","t":"  // 输入：预置含失败用例 β 的测试用例页。"},{"k":"add","t":"  const item = i_item(1, { docs: { 'test-cases.md': f_CASES_MD } });"},{"k":"add","t":"  const f = await f_openReqBoard(t, f_boardData({ items: [item], seed: f_seedFixture }));"},{"k":"add","t":"  await i_openItem(f, item.id);"},{"k":"add","t":"  await f.page.locator(i_drawerTab('cases')).click();"},{"k":"add","t":"  await f_awaitCasesRendered(f);"},{"k":"add","t":"  const card = f.page.locator(f_cardOf(2));"},{"k":"add","t":"  await card.locator('.cr-run').click();"},{"k":"add","t":"  const details = card.locator('.tips-btn');"},{"k":"add","t":"  await details.click();"},{"k":"add","t":""},{"k":"add","t":"  // 预期 1：失败详情显示诊断，关闭按钮采用看板的叉号图标。"},{"k":"add","t":"  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前用例运行错误' });"},{"k":"add","t":"  await expect(dialog, '错误弹窗应展示失败用例 β 的诊断').toContainText('断言失败说明');"},{"k":"add","t":"  const close = dialog.getByRole('button', { name: '关闭', exact: true });"},{"k":"add","t":"  assert.equal(await close.textContent(), '✕', '错误弹窗的关闭按钮应显示与看板同类弹窗一致的叉号');"},{"k":"add","t":""},{"k":"add","t":"  // 预期 2：关闭仅影响当前弹窗，失败结果仍可查看。"},{"k":"add","t":"  await close.click();"},{"k":"add","t":"  await expect(dialog, '点击关闭后应退出错误弹窗').toHaveCount(0);"},{"k":"add","t":"  await expect(details, '关闭弹窗后应保留用例失败入口').toBeVisible();"},{"k":"add","t":"  assert.equal(f.requests('POST', /\\/api\\/testing\\/case-run/).length, 1, '关闭弹窗应保留唯一一次运行请求');"},{"k":"add","t":"});"}]}]}}],"api":[],"entryFields":[],"testBaseline":{"state":"missing","reason":"开发中途退回已计划后重新认领","detail":"撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。"},"testCases":{"total":10,"added":null,"modified":null,"removed":null,"unknownFiles":0}}
```
