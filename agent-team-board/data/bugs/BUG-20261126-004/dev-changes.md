## 概览

- 关联提交：4 条（其中分析/文档轮 2 条不计入本报告）
- 开发变更文件：4 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：13（本条目关联测试内现存用例，含开发未改）· AI 开发后变更：新增 0 · 修改 3 · 删除 0
- `scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs`（修改文件）：修改用例「SC-38 基本信息显示工作区路径，可以复制」「SC-33 查看期间工作区被合回删除，自动切回并提示」「SC-35 工作区目录无效时提示并显示路径，仍可切回」；未改 10 个；行 +25 −2

## 公开接口变更

- 本轮无

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261126-004","commits":2,"excluded":2,"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs","status":"M","added":[],"removed":[],"lines":{"added":["  // 预期：顶部已有完整路径，基本信息不重复显示（BUG-20261126-004）。","  const top = f_notice(f, 'active');","  await expect(top, '顶部提示应显示有效工作区的完整路径').toContainText(worktree.path);","  assert.equal(await f.page.locator('#drawer [data-wt-path], #drawer [data-copy-wt]').count(), 0, '顶部已展示路径时基本信息不应重复显示路径或复制入口');","  const topCopy = top.locator('[data-copy-wt-notice]');","  await expect(topCopy, '顶部复制图标应提供可访问名称').toHaveAccessibleName('复制完整路径');","  await expect(topCopy, '顶部复制图标不应显示文字标签').toHaveText('');","  // 输入：切回看板目录，查看基本信息内的唯一入口。","  // 预期：基本信息的复制按钮使用纯图标，同时保留可访问名称。","  const copy = f.page.locator('#drawer [data-copy-wt]');","  await expect(copy, '路径复制按钮应提供可访问名称').toHaveAccessibleName('复制完整路径');","  await expect(copy, '紧凑复制按钮不应显示文字标签').toHaveText('');","  // 输入：按键盘激活复制图标","  await copy.press('Enter');","  await expect(f.page.locator('#toast'), '键盘复制后应显示成功反馈').toContainText('已复制');","  // 预期：磁盘目录已删除时，基本信息隐藏路径和复制入口（BUG-20261126-004）。","  assert.equal(liteFs.existsSync(worktree.path), false, '合回后磁盘目录应已删除');","  await f.page.locator(i_drawerTab('info')).click();","  await expect(f.page.locator('#drawer [data-pane=\"info\"]'), '基本信息应已打开').toBeVisible();","  assert.equal(await f.page.locator('#drawer [data-wt-path], #drawer [data-copy-wt]').count(), 0, '待清理分支不应让基本信息显示已删除目录的路径或复制入口');","  // 预期：目录仍在但已失效时，基本信息隐藏路径和复制入口（BUG-20261126-004）。","  await expect(f.page.locator('#drawer [data-pane=\"info\"]'), '基本信息应已打开').toBeVisible();","  assert.equal(await f.page.locator('#drawer [data-wt-path], #drawer [data-copy-wt]').count(), 0, '失效目录不应提供基本信息路径或复制入口');","  await f_switchButton(f).click();",""],"removed":["  // 输入：点「复制」","  await f.page.locator('#drawer [data-copy-wt]').click();"],"addedOmitted":0,"removedOmitted":0},"modified":["SC-38 基本信息显示工作区路径，可以复制","SC-33 查看期间工作区被合回删除，自动切回并提示","SC-35 工作区目录无效时提示并显示路径，仍可切回"],"unchanged":["SC-30 有工作区时才出现切换按钮，可以切换并切回","SC-31 运行数据和操作按钮不随切换变化","SC-32 自动刷新保持所选数据源，换条目后默认显示看板目录","SC-39 英文界面显示对应的英文文案","SC-34 工作区里缺少文档时如实提示，重试后恢复","SC-36 工作区文档读取失败时提示，重试后恢复","SC-37 卡片按工作区状态标注「已停放」「合回失败」，没有工作区的条目不标注","SC-43 工作区视图的测试运行使用所选目录","SC-44 同步 dev 内容冲突可复制给 Agent","SC-48 讨论提示词包含工作区和用例文档路径"],"harness":false,"unknown":false}],"api":[],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":13,"added":0,"modified":3,"removed":0,"unknownFiles":0}}
```
