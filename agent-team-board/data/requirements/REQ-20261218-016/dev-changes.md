## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：5 个
- 变更行数：新增 17 行 · 修改 2 行 · 删除 2 行

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：2（test-cases.md 登记引用解析到的现存用例）
- 76f8a99 test: 版本计划页面布局优化 REQ-20261218-016
  - `scripts/tests/ui/build/release-header-req-20261218-016.test.mjs`（新增文件）：行 +50 −0
    - + import assert from 'node:assert/strict';
    - + import { test } from 'node:test';
    - + import { expect } from '@playwright/test';
    - + import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';
    - + 
    - + /** 场景：宽屏版本详情的页签与版本名同排。
    - +  * 输入：打开版本计划并在顶部切换到需求和 Bug。
    - +  * 预期：页签在版本名右侧，切换后显示关联条目面板。
    - +  * 单号：REQ-20261218-016
    - +  */
    - + test('SC-01 在版本名右侧切换页签', async function testTabsBesideVersionTitle(t) {
    - +   // 输入：打开宽屏版本计划。
    - +   const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2' }] });
    - +   await fixture.page.setViewportSize({ width: 1440, height: 900 });
    - +   const header = fixture.page.locator('#buildView .rel-detail-head');
    - +   const tabs = header.getByRole('tablist', { name: '版本计划页签' });
    - +   // 预期 1：四个页签在标题右侧且与标题垂直重叠。
    - +   await expect(fixture.page.getByRole('tab', { name: '基本信息' }), '版本详情应完成加载').toBeVisible();
    - +   assert.equal(await tabs.getByRole('tab').count(), 4, '版本详情标题栏中应有四个页签');
    - +   const titleBox = await header.getByRole('heading').boundingBox();
    - +   const tabBox = await tabs.boundingBox();
    - +   assert.ok(titleBox && tabBox && titleBox.x + titleBox.width <= tabBox.x, '宽屏页签应位于标题右侧');
    - +   assert.ok(titleBox.y < tabBox.y + tabBox.height && tabBox.y < titleBox.y + titleBox.height, '宽屏页签应与标题处于同一行');
    - +   // 输入：选择需求和 Bug。
    - +   await tabs.getByRole('tab', { name: '需求和 Bug' }).click();
    - +   // 预期 2：该页签被选中且显示空条目反馈。
    - +   await expect(tabs.getByRole('tab', { name: '需求和 Bug' }), '点击后的页签应处于选中状态').toHaveAttribute('aria-selected', 'true');
    - +   await expect(fixture.page.getByText('暂无关联条目', { exact: false }), '版本无关联条目时应显示空态').toBeVisible();
    - + });
    - + 
    - + /** 场景：基本信息显示版本更新时间和关联单数量。
    - +  * 输入：打开一条有更新时间且无关联单的版本计划，切换其他页签。
    - +  * 预期：只有基本信息正文展示两个字段，零条显示为 0。
    - +  * 单号：REQ-20261218-016
    - +  */
    - + test('SC-02 基本信息展示更新时间和零关联单', async function testMetadataInInfoPane(t) {
    - +   // 输入：打开没有关联条目的版本计划。
    - +   const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, updatedAt: '2026-12-18T09:31:06.900Z' }] });
    - +   const info = fixture.page.locator('#buildView .bld-info-pane');
    - +   const header = fixture.page.locator('#buildView .rel-detail-head');
    - +   // 预期 1：基本信息显示新字段，标题栏不再重复。
    - +   await expect(info, '基本信息面板应完成加载').toBeVisible();
    - +   assert.equal(await info.getByText('更新时间', { exact: true }).isVisible(), true, '更新时间应展示在基本信息正文');
    - +   await expect(info.getByText('关联单数量', { exact: true }).locator('..'), '零关联单应显示为 0').toContainText('0');
    - +   await expect(header, '标题栏不应继续显示更新时间或关联单统计').not.toContainText(/更新|个关联单/);
    - +   // 输入：切换到清单对比。
    - +   await fixture.page.getByRole('tab', { name: '清单对比' }).click();
    - +   // 预期 2：基本信息的元数据随面板隐藏。
    - +   await expect(info, '清单对比页签不应显示基本信息面板').toBeHidden();
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 2587b63 doc: 版本计划页面布局优化 REQ-20261218-016
  - `agent-team-board/data/requirements/REQ-20261218-016/README.md`（修改文件）：行 +18 −6
    - + ## 背景
    - + 在发布模块打开版本计划后，可在基本信息、清单对比、发布和需求和 Bug 四个页签之间切换。
    - + ## 痛点
    - + 当前四个页签另占一行，更新时间和关联单数量留在标题下方。用户希望把切换入口收进标题栏，把两项版本信息集中到基本信息正文。
    - + ![当前布局](attachments/paste-1797586203740.png)
    - + 
    - + ## 规格
    - + 
    - + - **SPEC-01 页签布局**：有足够宽度时，四个页签在版本名称右侧同排显示，保留当前顺序和选中反馈；点击页签打开对应内容。窄屏可以换行，页签保持可见可操作。
    - + - **SPEC-02 元数据位置**：更新时间和关联单数量移入基本信息正文，并从标题栏移除。显示当前版本的更新时间和关联总数，无关联时显示 0；其他页签不显示基本信息字段。
    - + 
    - + 无版本计划时保留现有空态；数据加载中及读取失败时继续使用既有反馈，不显示上一条计划的字段。
    - + 
    - + ### 界面展示
    - + 
    - + 宽屏标题左侧为版本名称，右侧为四个页签。基本信息正文按字段展示更新时间和关联单数量；切换页签时高亮当前选择。演示可查看正常、无版本、加载和失败状态。
    - + 
    - + [打开交互演示](./ui-demo.html)
    - − ## 描述
    - − 1、基本信息、清单对比、发布、需求和 bug 页签统一上移到版本名的右侧。
    - − 2、更新时间，关联单数量统一移到基本信息区域显示
    - − ![截图](attachments/paste-1797586203740.png)
    - − ## 验收标准
    - − - [ ] （待补充）
## 产品文档变更

- 本轮无

## 本次合回的文件

- `scripts/web/build.js`
- `scripts/web/i18n.js`
- `scripts/web/style.css`
- `scripts/tests/ui/build/release-header-req-20261218-016.test.mjs`
- `agent-team-board/data/requirements/REQ-20261218-016/README.md`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261218-016","commits":3,"excluded":0,"unreadable":[],"lineStats":{"added":17,"modified":2,"deleted":2},"timeline":[{"short":"2587b63","subject":"doc: 版本计划页面布局优化 REQ-20261218-016","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261218-016/README.md","status":"M","lines":{"added":["## 背景","在发布模块打开版本计划后，可在基本信息、清单对比、发布和需求和 Bug 四个页签之间切换。","## 痛点","当前四个页签另占一行，更新时间和关联单数量留在标题下方。用户希望把切换入口收进标题栏，把两项版本信息集中到基本信息正文。","![当前布局](attachments/paste-1797586203740.png)","","## 规格","","- **SPEC-01 页签布局**：有足够宽度时，四个页签在版本名称右侧同排显示，保留当前顺序和选中反馈；点击页签打开对应内容。窄屏可以换行，页签保持可见可操作。","- **SPEC-02 元数据位置**：更新时间和关联单数量移入基本信息正文，并从标题栏移除。显示当前版本的更新时间和关联总数，无关联时显示 0；其他页签不显示基本信息字段。","","无版本计划时保留现有空态；数据加载中及读取失败时继续使用既有反馈，不显示上一条计划的字段。","","### 界面展示","","宽屏标题左侧为版本名称，右侧为四个页签。基本信息正文按字段展示更新时间和关联单数量；切换页签时高亮当前选择。演示可查看正常、无版本、加载和失败状态。","","[打开交互演示](./ui-demo.html)"],"removed":["## 描述","1、基本信息、清单对比、发布、需求和 bug 页签统一上移到版本名的右侧。","2、更新时间，关联单数量统一移到基本信息区域显示","![截图](attachments/paste-1797586203740.png)","## 验收标准","- [ ] （待补充）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":3,"rows":[{"k":"ctx","t":"- 状态：submitted（待人工接受）"},{"k":"ctx","t":"- 创建：2026-12-18T09:31:06.900Z"},{"k":"ctx","t":""},{"k":"del","t":"## 描述"},{"k":"add","t":"## 背景"},{"k":"ctx","t":""},{"k":"del","t":"1、基本信息、清单对比、发布、需求和 bug 页签统一上移到版本名的右侧。"},{"k":"del","t":"2、更新时间，关联单数量统一移到基本信息区域显示"},{"k":"add","t":"在发布模块打开版本计划后，可在基本信息、清单对比、发布和需求和 Bug 四个页签之间切换。"},{"k":"ctx","t":""},{"k":"del","t":"![截图](attachments/paste-1797586203740.png)"},{"k":"add","t":"## 痛点"},{"k":"ctx","t":""},{"k":"del","t":"## 验收标准"},{"k":"add","t":"当前四个页签另占一行，更新时间和关联单数量留在标题下方。用户希望把切换入口收进标题栏，把两项版本信息集中到基本信息正文。"},{"k":"ctx","t":""},{"k":"del","t":"- [ ] （待补充）"},{"k":"add","t":"![当前布局](attachments/paste-1797586203740.png)"},{"k":"add","t":""},{"k":"add","t":"## 规格"},{"k":"add","t":""},{"k":"add","t":"- **SPEC-01 页签布局**：有足够宽度时，四个页签在版本名称右侧同排显示，保留当前顺序和选中反馈；点击页签打开对应内容。窄屏可以换行，页签保持可见可操作。"},{"k":"add","t":"- **SPEC-02 元数据位置**：更新时间和关联单数量移入基本信息正文，并从标题栏移除。显示当前版本的更新时间和关联总数，无关联时显示 0；其他页签不显示基本信息字段。"},{"k":"add","t":""},{"k":"add","t":"无版本计划时保留现有空态；数据加载中及读取失败时继续使用既有反馈，不显示上一条计划的字段。"},{"k":"add","t":""},{"k":"add","t":"### 界面展示"},{"k":"add","t":""},{"k":"add","t":"宽屏标题左侧为版本名称，右侧为四个页签。基本信息正文按字段展示更新时间和关联单数量；切换页签时高亮当前选择。演示可查看正常、无版本、加载和失败状态。"},{"k":"add","t":""},{"k":"add","t":"[打开交互演示](./ui-demo.html)"}]}]}}],"productDocs":[],"entryFields":[]},{"short":"76f8a99","subject":"test: 版本计划页面布局优化 REQ-20261218-016","config":[],"tests":[{"path":"scripts/tests/ui/build/release-header-req-20261218-016.test.mjs","status":"A","added":["SC-01 在版本名右侧切换页签","SC-02 基本信息展示更新时间和零关联单"],"removed":[],"modified":[],"unchanged":[],"harness":false,"unknown":false,"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';","","/** 场景：宽屏版本详情的页签与版本名同排。"," * 输入：打开版本计划并在顶部切换到需求和 Bug。"," * 预期：页签在版本名右侧，切换后显示关联条目面板。"," * 单号：REQ-20261218-016"," */","test('SC-01 在版本名右侧切换页签', async function testTabsBesideVersionTitle(t) {","  // 输入：打开宽屏版本计划。","  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2' }] });","  await fixture.page.setViewportSize({ width: 1440, height: 900 });","  const header = fixture.page.locator('#buildView .rel-detail-head');","  const tabs = header.getByRole('tablist', { name: '版本计划页签' });","  // 预期 1：四个页签在标题右侧且与标题垂直重叠。","  await expect(fixture.page.getByRole('tab', { name: '基本信息' }), '版本详情应完成加载').toBeVisible();","  assert.equal(await tabs.getByRole('tab').count(), 4, '版本详情标题栏中应有四个页签');","  const titleBox = await header.getByRole('heading').boundingBox();","  const tabBox = await tabs.boundingBox();","  assert.ok(titleBox && tabBox && titleBox.x + titleBox.width <= tabBox.x, '宽屏页签应位于标题右侧');","  assert.ok(titleBox.y < tabBox.y + tabBox.height && tabBox.y < titleBox.y + titleBox.height, '宽屏页签应与标题处于同一行');","  // 输入：选择需求和 Bug。","  await tabs.getByRole('tab', { name: '需求和 Bug' }).click();","  // 预期 2：该页签被选中且显示空条目反馈。","  await expect(tabs.getByRole('tab', { name: '需求和 Bug' }), '点击后的页签应处于选中状态').toHaveAttribute('aria-selected', 'true');","  await expect(fixture.page.getByText('暂无关联条目', { exact: false }), '版本无关联条目时应显示空态').toBeVisible();","});","","/** 场景：基本信息显示版本更新时间和关联单数量。"," * 输入：打开一条有更新时间且无关联单的版本计划，切换其他页签。"," * 预期：只有基本信息正文展示两个字段，零条显示为 0。"," * 单号：REQ-20261218-016"," */","test('SC-02 基本信息展示更新时间和零关联单', async function testMetadataInInfoPane(t) {","  // 输入：打开没有关联条目的版本计划。","  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, updatedAt: '2026-12-18T09:31:06.900Z' }] });","  const info = fixture.page.locator('#buildView .bld-info-pane');","  const header = fixture.page.locator('#buildView .rel-detail-head');","  // 预期 1：基本信息显示新字段，标题栏不再重复。","  await expect(info, '基本信息面板应完成加载').toBeVisible();","  assert.equal(await info.getByText('更新时间', { exact: true }).isVisible(), true, '更新时间应展示在基本信息正文');","  await expect(info.getByText('关联单数量', { exact: true }).locator('..'), '零关联单应显示为 0').toContainText('0');","  await expect(header, '标题栏不应继续显示更新时间或关联单统计').not.toContainText(/更新|个关联单/);","  // 输入：切换到清单对比。","  await fixture.page.getByRole('tab', { name: '清单对比' }).click();","  // 预期 2：基本信息的元数据随面板隐藏。","  await expect(info, '清单对比页签不应显示基本信息面板').toBeHidden();","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';"},{"k":"add","t":""},{"k":"add","t":"/** 场景：宽屏版本详情的页签与版本名同排。"},{"k":"add","t":" * 输入：打开版本计划并在顶部切换到需求和 Bug。"},{"k":"add","t":" * 预期：页签在版本名右侧，切换后显示关联条目面板。"},{"k":"add","t":" * 单号：REQ-20261218-016"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 在版本名右侧切换页签', async function testTabsBesideVersionTitle(t) {"},{"k":"add","t":"  // 输入：打开宽屏版本计划。"},{"k":"add","t":"  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2' }] });"},{"k":"add","t":"  await fixture.page.setViewportSize({ width: 1440, height: 900 });"},{"k":"add","t":"  const header = fixture.page.locator('#buildView .rel-detail-head');"},{"k":"add","t":"  const tabs = header.getByRole('tablist', { name: '版本计划页签' });"},{"k":"add","t":"  // 预期 1：四个页签在标题右侧且与标题垂直重叠。"},{"k":"add","t":"  await expect(fixture.page.getByRole('tab', { name: '基本信息' }), '版本详情应完成加载').toBeVisible();"},{"k":"add","t":"  assert.equal(await tabs.getByRole('tab').count(), 4, '版本详情标题栏中应有四个页签');"},{"k":"add","t":"  const titleBox = await header.getByRole('heading').boundingBox();"},{"k":"add","t":"  const tabBox = await tabs.boundingBox();"},{"k":"add","t":"  assert.ok(titleBox && tabBox && titleBox.x + titleBox.width <= tabBox.x, '宽屏页签应位于标题右侧');"},{"k":"add","t":"  assert.ok(titleBox.y < tabBox.y + tabBox.height && tabBox.y < titleBox.y + titleBox.height, '宽屏页签应与标题处于同一行');"},{"k":"add","t":"  // 输入：选择需求和 Bug。"},{"k":"add","t":"  await tabs.getByRole('tab', { name: '需求和 Bug' }).click();"},{"k":"add","t":"  // 预期 2：该页签被选中且显示空条目反馈。"},{"k":"add","t":"  await expect(tabs.getByRole('tab', { name: '需求和 Bug' }), '点击后的页签应处于选中状态').toHaveAttribute('aria-selected', 'true');"},{"k":"add","t":"  await expect(fixture.page.getByText('暂无关联条目', { exact: false }), '版本无关联条目时应显示空态').toBeVisible();"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/** 场景：基本信息显示版本更新时间和关联单数量。"},{"k":"add","t":" * 输入：打开一条有更新时间且无关联单的版本计划，切换其他页签。"},{"k":"add","t":" * 预期：只有基本信息正文展示两个字段，零条显示为 0。"},{"k":"add","t":" * 单号：REQ-20261218-016"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-02 基本信息展示更新时间和零关联单', async function testMetadataInInfoPane(t) {"},{"k":"add","t":"  // 输入：打开没有关联条目的版本计划。"},{"k":"add","t":"  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, updatedAt: '2026-12-18T09:31:06.900Z' }] });"},{"k":"add","t":"  const info = fixture.page.locator('#buildView .bld-info-pane');"},{"k":"add","t":"  const header = fixture.page.locator('#buildView .rel-detail-head');"},{"k":"add","t":"  // 预期 1：基本信息显示新字段，标题栏不再重复。"},{"k":"add","t":"  await expect(info, '基本信息面板应完成加载').toBeVisible();"},{"k":"add","t":"  assert.equal(await info.getByText('更新时间', { exact: true }).isVisible(), true, '更新时间应展示在基本信息正文');"},{"k":"add","t":"  await expect(info.getByText('关联单数量', { exact: true }).locator('..'), '零关联单应显示为 0').toContainText('0');"},{"k":"add","t":"  await expect(header, '标题栏不应继续显示更新时间或关联单统计').not.toContainText(/更新|个关联单/);"},{"k":"add","t":"  // 输入：切换到清单对比。"},{"k":"add","t":"  await fixture.page.getByRole('tab', { name: '清单对比' }).click();"},{"k":"add","t":"  // 预期 2：基本信息的元数据随面板隐藏。"},{"k":"add","t":"  await expect(info, '清单对比页签不应显示基本信息面板').toBeHidden();"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"productDocs":[],"entryFields":[]},{"short":"485bf55","subject":"feat: 版本计划页面布局优化 REQ-20261218-016","config":[],"tests":[],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[{"path":"scripts/tests/ui/build/release-header-req-20261218-016.test.mjs","status":"A","added":["SC-01 在版本名右侧切换页签","SC-02 基本信息展示更新时间和零关联单"],"removed":[],"lines":{"added":["import assert from 'node:assert/strict';","import { test } from 'node:test';","import { expect } from '@playwright/test';","import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';","","/** 场景：宽屏版本详情的页签与版本名同排。"," * 输入：打开版本计划并在顶部切换到需求和 Bug。"," * 预期：页签在版本名右侧，切换后显示关联条目面板。"," * 单号：REQ-20261218-016"," */","test('SC-01 在版本名右侧切换页签', async function testTabsBesideVersionTitle(t) {","  // 输入：打开宽屏版本计划。","  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2' }] });","  await fixture.page.setViewportSize({ width: 1440, height: 900 });","  const header = fixture.page.locator('#buildView .rel-detail-head');","  const tabs = header.getByRole('tablist', { name: '版本计划页签' });","  // 预期 1：四个页签在标题右侧且与标题垂直重叠。","  await expect(fixture.page.getByRole('tab', { name: '基本信息' }), '版本详情应完成加载').toBeVisible();","  assert.equal(await tabs.getByRole('tab').count(), 4, '版本详情标题栏中应有四个页签');","  const titleBox = await header.getByRole('heading').boundingBox();","  const tabBox = await tabs.boundingBox();","  assert.ok(titleBox && tabBox && titleBox.x + titleBox.width <= tabBox.x, '宽屏页签应位于标题右侧');","  assert.ok(titleBox.y < tabBox.y + tabBox.height && tabBox.y < titleBox.y + titleBox.height, '宽屏页签应与标题处于同一行');","  // 输入：选择需求和 Bug。","  await tabs.getByRole('tab', { name: '需求和 Bug' }).click();","  // 预期 2：该页签被选中且显示空条目反馈。","  await expect(tabs.getByRole('tab', { name: '需求和 Bug' }), '点击后的页签应处于选中状态').toHaveAttribute('aria-selected', 'true');","  await expect(fixture.page.getByText('暂无关联条目', { exact: false }), '版本无关联条目时应显示空态').toBeVisible();","});","","/** 场景：基本信息显示版本更新时间和关联单数量。"," * 输入：打开一条有更新时间且无关联单的版本计划，切换其他页签。"," * 预期：只有基本信息正文展示两个字段，零条显示为 0。"," * 单号：REQ-20261218-016"," */","test('SC-02 基本信息展示更新时间和零关联单', async function testMetadataInInfoPane(t) {","  // 输入：打开没有关联条目的版本计划。","  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, updatedAt: '2026-12-18T09:31:06.900Z' }] });","  const info = fixture.page.locator('#buildView .bld-info-pane');","  const header = fixture.page.locator('#buildView .rel-detail-head');","  // 预期 1：基本信息显示新字段，标题栏不再重复。","  await expect(info, '基本信息面板应完成加载').toBeVisible();","  assert.equal(await info.getByText('更新时间', { exact: true }).isVisible(), true, '更新时间应展示在基本信息正文');","  await expect(info.getByText('关联单数量', { exact: true }).locator('..'), '零关联单应显示为 0').toContainText('0');","  await expect(header, '标题栏不应继续显示更新时间或关联单统计').not.toContainText(/更新|个关联单/);","  // 输入：切换到清单对比。","  await fixture.page.getByRole('tab', { name: '清单对比' }).click();","  // 预期 2：基本信息的元数据随面板隐藏。","  await expect(info, '清单对比页签不应显示基本信息面板').toBeHidden();","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"import assert from 'node:assert/strict';"},{"k":"add","t":"import { test } from 'node:test';"},{"k":"add","t":"import { expect } from '@playwright/test';"},{"k":"add","t":"import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';"},{"k":"add","t":""},{"k":"add","t":"/** 场景：宽屏版本详情的页签与版本名同排。"},{"k":"add","t":" * 输入：打开版本计划并在顶部切换到需求和 Bug。"},{"k":"add","t":" * 预期：页签在版本名右侧，切换后显示关联条目面板。"},{"k":"add","t":" * 单号：REQ-20261218-016"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-01 在版本名右侧切换页签', async function testTabsBesideVersionTitle(t) {"},{"k":"add","t":"  // 输入：打开宽屏版本计划。"},{"k":"add","t":"  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, version: '2.0.2' }] });"},{"k":"add","t":"  await fixture.page.setViewportSize({ width: 1440, height: 900 });"},{"k":"add","t":"  const header = fixture.page.locator('#buildView .rel-detail-head');"},{"k":"add","t":"  const tabs = header.getByRole('tablist', { name: '版本计划页签' });"},{"k":"add","t":"  // 预期 1：四个页签在标题右侧且与标题垂直重叠。"},{"k":"add","t":"  await expect(fixture.page.getByRole('tab', { name: '基本信息' }), '版本详情应完成加载').toBeVisible();"},{"k":"add","t":"  assert.equal(await tabs.getByRole('tab').count(), 4, '版本详情标题栏中应有四个页签');"},{"k":"add","t":"  const titleBox = await header.getByRole('heading').boundingBox();"},{"k":"add","t":"  const tabBox = await tabs.boundingBox();"},{"k":"add","t":"  assert.ok(titleBox && tabBox && titleBox.x + titleBox.width <= tabBox.x, '宽屏页签应位于标题右侧');"},{"k":"add","t":"  assert.ok(titleBox.y < tabBox.y + tabBox.height && tabBox.y < titleBox.y + titleBox.height, '宽屏页签应与标题处于同一行');"},{"k":"add","t":"  // 输入：选择需求和 Bug。"},{"k":"add","t":"  await tabs.getByRole('tab', { name: '需求和 Bug' }).click();"},{"k":"add","t":"  // 预期 2：该页签被选中且显示空条目反馈。"},{"k":"add","t":"  await expect(tabs.getByRole('tab', { name: '需求和 Bug' }), '点击后的页签应处于选中状态').toHaveAttribute('aria-selected', 'true');"},{"k":"add","t":"  await expect(fixture.page.getByText('暂无关联条目', { exact: false }), '版本无关联条目时应显示空态').toBeVisible();"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/** 场景：基本信息显示版本更新时间和关联单数量。"},{"k":"add","t":" * 输入：打开一条有更新时间且无关联单的版本计划，切换其他页签。"},{"k":"add","t":" * 预期：只有基本信息正文展示两个字段，零条显示为 0。"},{"k":"add","t":" * 单号：REQ-20261218-016"},{"k":"add","t":" */"},{"k":"add","t":"test('SC-02 基本信息展示更新时间和零关联单', async function testMetadataInInfoPane(t) {"},{"k":"add","t":"  // 输入：打开没有关联条目的版本计划。"},{"k":"add","t":"  const fixture = await i_openBuild(t, { versions: [{ ...i_VERSION, updatedAt: '2026-12-18T09:31:06.900Z' }] });"},{"k":"add","t":"  const info = fixture.page.locator('#buildView .bld-info-pane');"},{"k":"add","t":"  const header = fixture.page.locator('#buildView .rel-detail-head');"},{"k":"add","t":"  // 预期 1：基本信息显示新字段，标题栏不再重复。"},{"k":"add","t":"  await expect(info, '基本信息面板应完成加载').toBeVisible();"},{"k":"add","t":"  assert.equal(await info.getByText('更新时间', { exact: true }).isVisible(), true, '更新时间应展示在基本信息正文');"},{"k":"add","t":"  await expect(info.getByText('关联单数量', { exact: true }).locator('..'), '零关联单应显示为 0').toContainText('0');"},{"k":"add","t":"  await expect(header, '标题栏不应继续显示更新时间或关联单统计').not.toContainText(/更新|个关联单/);"},{"k":"add","t":"  // 输入：切换到清单对比。"},{"k":"add","t":"  await fixture.page.getByRole('tab', { name: '清单对比' }).click();"},{"k":"add","t":"  // 预期 2：基本信息的元数据随面板隐藏。"},{"k":"add","t":"  await expect(info, '清单对比页签不应显示基本信息面板').toBeHidden();"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261218-016/README.md","status":"M"}],"productDocs":[],"entryFields":[],"testCases":{"total":2,"invalidRefs":[]}}
```
