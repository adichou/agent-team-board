import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBuild, selectVersion, VERSION, versionFile } from './lite-build-util.mjs';

/**
 * 编号：SC-BUILD-EDIT-01
 * 场景：从版本概况打开编辑表单，取消不写入。
 * 输入：【文件】草稿版本 v1.0，描述「原始版本说明」。【界面】选择版本、编辑、修改名称、取消。
 * 预期：表单正确回显；取消保留原文件，保存请求为零。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#editorOpeningAndValidation、cancelAndSelectionDiscardEditorWithoutSave
 */
test('SC-BUILD-EDIT-01 版本编辑回显与取消', { timeout: 30_000 }, async t => {
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await expect(f.page.locator('#bldPlanNameInput')).toHaveValue(VERSION.name);
  await expect(f.page.locator('#bldPlanDescInput')).toHaveValue(VERSION.description);
  await f.page.locator('#bldPlanNameInput').fill('不保存的名称');
  await f.page.locator('#bldPlanCancel').click();
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '取消不能发送保存请求');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))), VERSION, '取消不能改写版本');
});

/**
 * 编号：SC-BUILD-EDIT-02
 * 场景：版本编辑验证空名称与长度边界。
 * 输入：【文件】草稿 v1.0。【界面】分别输入空名称、81 字名称和 4001 字描述并保存。
 * 预期：显示对应错误、保留输入、不发保存请求。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#invalidEditorInputDoesNotSave
 */
test('SC-BUILD-EDIT-02 非法版本信息保留输入且不保存', { timeout: 30_000 }, async t => {
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  for (const [name, desc, error] of [[' ', 'x', '版本名称不能为空'], ['名'.repeat(81), '', '版本名称不超过 80 字'], ['v1', '述'.repeat(4001), '版本描述不超过 4000 字']]) {
    await f.page.locator('#bldPlanNameInput').fill(name);
    await f.page.locator('#bldPlanDescInput').fill(desc);
    await f.page.locator('#bldPlanSave').click();
    await expect(f.page.locator('.bld-plan-err')).toHaveText(error);
    await expect(f.page.locator('#bldPlanNameInput')).toHaveValue(name);
    await expect(f.page.locator('#bldPlanDescInput')).toHaveValue(desc);
  }
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '非法信息应在页面校验且不发送保存');
});

/**
 * 编号：SC-BUILD-EDIT-03
 * 场景：保存版本名称和描述并刷新页面重读。
 * 输入：【文件】草稿 v1.0。【界面】改名为 v2.0 手动修订版、描述为「页面保存说明」，保存后刷新两次。
 * 预期：恰好一次保存、真实后端落盘，两次刷新回显一致。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#editorSavesBothFieldsAndRefreshes
 */
test('SC-BUILD-EDIT-03 版本信息保存与刷新持久化', { timeout: 30_000 }, async t => {
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('v2.0 手动修订版');
  await f.page.locator('#bldPlanDescInput').fill('页面保存说明');
  await f.page.locator('#bldPlanSave').click();
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '一次保存只写一次');
  const saved = JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id)));
  assert.equal(saved.name, 'v2.0 手动修订版', '名称应由服务端保存');
  assert.equal(saved.description, '页面保存说明', '描述应由服务端保存');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#buildView')).toBeVisible();
    await f.page.locator('#bldEditInfo').click();
    await expect(f.page.locator('#bldPlanNameInput')).toHaveValue(saved.name);
    await expect(f.page.locator('#bldPlanDescInput')).toHaveValue(saved.description);
    await f.page.locator('#bldPlanCancel').click();
  }
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '重读不能重复保存');
});

/**
 * 编号：SC-BUILD-EDIT-04
 * 场景：版本保存冲突保留草稿并允许重试。
 * 输入：【文件】草稿 v1.0；保存端点注入一次 409「版本合并中，暂不可修改」。【界面】编辑、保存失败、再次保存。
 * 预期：失败显示原因、保留两字段、原文件不变；重试真实保存成功。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#editorConflictPreservesDraftAndRetry
 */
test('SC-BUILD-EDIT-04 保存冲突保留草稿并重试', { timeout: 30_000 }, async t => {
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/save', status: 409, body: { error: '版本合并中，暂不可修改' }, once: true });
  await f.page.locator('#bldPlanNameInput').fill('失败保留');
  await f.page.locator('#bldPlanDescInput').fill('失败保留说明');
  await f.page.locator('#bldPlanSave').click();
  await expect(f.page.locator('.bld-plan-err')).toHaveText('版本合并中，暂不可修改');
  await expect(f.page.locator('#bldPlanNameInput')).toHaveValue('失败保留');
  await expect(f.page.locator('#bldPlanDescInput')).toHaveValue('失败保留说明');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))), VERSION, '失败不能改写文件');
  await f.page.locator('#bldPlanSave').click();
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).name, '失败保留', '重试应保存保留的草稿');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 2, '失败与重试各一次');
});

/**
 * 编号：SC-BUILD-EDIT-05
 * 场景：切换版本丢弃旧版本未保存编辑。
 * 输入：【文件】v1.0 和第二版本 v2.0。【界面】编辑首版、改草稿、选择第二版，再返回首版。
 * 预期：编辑器关闭，重开回显原值，两个版本均未写入。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#cancelAndSelectionDiscardEditorWithoutSave
 */
test('SC-BUILD-EDIT-05 切换版本丢弃未保存草稿', { timeout: 30_000 }, async t => {
  const second = { ...VERSION, id: 'BLD-20261008-002', name: 'v2.0' };
  const f = await openBuild(t, { versions: [VERSION, second] });
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('未保存');
  await selectVersion(f, second.id);
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await expect(f.page.locator('#bldPlanNameInput')).toHaveValue(VERSION.name);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '切版本不能自动保存旧草稿');
});

/**
 * 编号：SC-BUILD-EDIT-06
 * 场景：合并中版本不可编辑或 AI 完善。
 * 输入：【文件】merging 状态版本。【界面】选版本，检查编辑与 AI 完善入口。
 * 预期：两入口禁用，不出现编辑表单，不发送保存。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#mergingVersionCannotOpenEditor
 */
test('SC-BUILD-EDIT-06 合并中版本禁止编辑', { timeout: 30_000 }, async t => {
  const f = await openBuild(t, { versions: [{ ...VERSION, status: 'merging' }] });
  await selectVersion(f);
  await expect(f.page.locator('#bldEditInfo')).toBeDisabled();
  await expect(f.page.locator(`[data-ver-answer="${VERSION.id}"]`)).toBeDisabled();
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '锁定版本不发送保存');
});
