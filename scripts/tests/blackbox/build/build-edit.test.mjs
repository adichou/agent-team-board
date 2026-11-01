// 版本信息编辑（发布页版本概况表单）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：编辑回显与取消、空名称/长度边界校验、保存与刷新持久化、
// 冲突保留草稿重试、切换版本丢弃未保存草稿、合并中版本锁定。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBuild, selectVersion, VERSION, versionFile } from './lite-build-util.mjs';

/** 场景：编辑表单回显版本信息，取消不写入（零保存请求、文件原样）。单号 REQ-20261025-001（来源 build-edit-migration.mjs#editorOpeningAndValidation、cancelAndSelectionDiscardEditorWithoutSave）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-01 版本编辑回显与取消', async t => {
  // 输入：草稿版本 v1.0，选择版本后打开编辑表单
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  // 预期 1：名称与描述正确回显
  await expect(f.page.locator('#bldPlanNameInput')).toHaveValue(VERSION.name);
  await expect(f.page.locator('#bldPlanDescInput')).toHaveValue(VERSION.description);
  // 输入：改名称后点击取消
  await f.page.locator('#bldPlanNameInput').fill('不保存的名称');
  await f.page.locator('#bldPlanCancel').click();
  // 预期 2：表单收起，零保存请求、版本文件原样
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '取消不能发送保存请求');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))), VERSION, '取消不能改写版本');
});

/** 场景：空名称与长度边界逐项校验——显示对应错误、保留输入、不发保存请求。单号 REQ-20261025-001（来源 build-edit-migration.mjs#invalidEditorInputDoesNotSave）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-02 非法版本信息保留输入且不保存', async t => {
  // 输入：草稿 v1.0；依次输入空名称、81 字名称、4001 字描述并尝试保存
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  for (const [name, desc, error] of [[' ', 'x', '版本名称不能为空'], ['名'.repeat(81), '', '版本名称不超过 80 字'], ['v1', '述'.repeat(4001), '版本描述不超过 4000 字']]) {
    await f.page.locator('#bldPlanNameInput').fill(name);
    await f.page.locator('#bldPlanDescInput').fill(desc);
    await f.page.locator('#bldPlanSave').click();
    // 预期：对应错误文案、两字段输入保留
    await expect(f.page.locator('.bld-plan-err')).toHaveText(error);
    await expect(f.page.locator('#bldPlanNameInput')).toHaveValue(name);
    await expect(f.page.locator('#bldPlanDescInput')).toHaveValue(desc);
  }
  // 预期：页面校验拦截，全程零保存请求
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '非法信息应在页面校验且不发送保存');
});

/** 场景：版本名称与描述保存落盘，刷新两次回显一致且不重复保存。单号 REQ-20261025-001（来源 build-edit-migration.mjs#editorSavesBothFieldsAndRefreshes）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-03 版本信息保存与刷新持久化', async t => {
  // 输入：草稿 v1.0；改名为 v2.0 手动修订版、描述「页面保存说明」后保存
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('v2.0 手动修订版');
  await f.page.locator('#bldPlanDescInput').fill('页面保存说明');
  await f.page.locator('#bldPlanSave').click();
  // 预期 1：表单收起、恰好一次保存、真实后端落盘
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '一次保存只写一次');
  const saved = JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id)));
  assert.equal(saved.name, 'v2.0 手动修订版', '名称应由服务端保存');
  assert.equal(saved.description, '页面保存说明', '描述应由服务端保存');
  // 输入：连续两次刷新并重开编辑表单
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#buildView')).toBeVisible();
    await f.page.locator('#bldEditInfo').click();
    // 预期 2：回显与保存值一致
    await expect(f.page.locator('#bldPlanNameInput')).toHaveValue(saved.name);
    await expect(f.page.locator('#bldPlanDescInput')).toHaveValue(saved.description);
    await f.page.locator('#bldPlanCancel').click();
  }
  // 预期 3：重读不重复保存
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '重读不能重复保存');
});

/** 场景：保存冲突保留草稿原文件，重试真实保存（失败与重试各一次请求）。单号 REQ-20261025-001（来源 build-edit-migration.mjs#editorConflictPreservesDraftAndRetry）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-04 保存冲突保留草稿并重试', async t => {
  // 输入：草稿 v1.0；保存端点注入一次 409「版本合并中，暂不可修改」
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/save', status: 409, body: { error: '版本合并中，暂不可修改' }, once: true });
  // 输入：编辑两字段后保存
  await f.page.locator('#bldPlanNameInput').fill('失败保留');
  await f.page.locator('#bldPlanDescInput').fill('失败保留说明');
  await f.page.locator('#bldPlanSave').click();
  // 预期 1：冲突原因可见、两字段保留、原文件不变
  await expect(f.page.locator('.bld-plan-err')).toHaveText('版本合并中，暂不可修改');
  await expect(f.page.locator('#bldPlanNameInput')).toHaveValue('失败保留');
  await expect(f.page.locator('#bldPlanDescInput')).toHaveValue('失败保留说明');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))), VERSION, '失败不能改写文件');
  // 输入：再次保存
  await f.page.locator('#bldPlanSave').click();
  // 预期 2：重试真实保存保留的草稿，失败与重试各一次
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).name, '失败保留', '重试应保存保留的草稿');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 2, '失败与重试各一次');
});

/** 场景：切换版本丢弃旧版本的未保存编辑，两个版本均零写入。单号 REQ-20261025-001（来源 build-edit-migration.mjs#cancelAndSelectionDiscardEditorWithoutSave）。 */
test('SC-BUILD-EDIT-05 切换版本丢弃未保存草稿', async t => {
  // 输入：v1.0 与第二版本 v2.0；编辑首版改名后切到第二版再切回
  const second = { ...VERSION, id: 'BLD-20261008-002', name: 'v2.0' };
  const f = await openBuild(t, { versions: [VERSION, second] });
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('未保存');
  await selectVersion(f, second.id);
  // 预期 1：切换关闭编辑器
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  // 预期 2：重开回显原值（草稿被丢弃），零保存请求
  await expect(f.page.locator('#bldPlanNameInput')).toHaveValue(VERSION.name);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '切版本不能自动保存旧草稿');
});

/** 场景：合并中版本编辑与 AI 完善入口均锁定，不出现表单、零保存请求。单号 REQ-20261025-001（来源 build-edit-migration.mjs#mergingVersionCannotOpenEditor）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-06 合并中版本禁止编辑', async t => {
  // 输入：merging 状态版本，选择版本
  const f = await openBuild(t, { versions: [{ ...VERSION, status: 'merging' }] });
  await selectVersion(f);
  // 预期：编辑与 AI 完善入口禁用、无编辑表单、零保存请求
  await expect(f.page.locator('#bldEditInfo')).toBeDisabled();
  await expect(f.page.locator(`[data-ver-answer="${VERSION.id}"]`)).toBeDisabled();
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '锁定版本不发送保存');
});

/**
 * 场景：版本名称与描述的合法长度上限可由页面保存。
 * 输入：【文件】草稿版本 v1.0。【界面】输入 80 字名称和 4000 字描述后点击保存。
 * 预期：边界值不被误拒绝，真实请求与版本文件保留完整内容，保存恰一次。
 * 单号 REQ-20261031-004（来源 build-edit-migration.mjs#editorOpeningAndValidation）。
 */
test('SC-BUILD-EDIT-07 合法长度上限完整保存', async t => {
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  const name = '名'.repeat(80), description = '述'.repeat(4000);
  await f.page.locator('#bldPlanNameInput').fill(name);
  await f.page.locator('#bldPlanDescInput').fill(description);
  await f.page.locator('#bldPlanSave').click();
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  const saves = f.requests('POST', '/api/build/version/save');
  assert.equal(saves.length, 1, '合法边界应恰好保存一次');
  assert.deepEqual(JSON.parse(saves[0].body), { id: VERSION.id, name, description }, '请求应包含完整边界值');
  const saved = JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id)));
  assert.equal(saved.name, name, '名称不得截断');
  assert.equal(saved.description, description, '描述不得截断');
});

/**
 * 场景：版本保存等待响应时，输入和取消受保护，重复鼠标点击不再次保存。
 * 输入：【文件】草稿版本 v1.0；保存响应闸门挂起。【界面】编辑两字段、保存后再次点击保存按钮。
 * 预期：在途按钮与输入禁用，页面保留提交内容；释放闸门后退出编辑，真实落盘且全程一次请求。
 * 单号 REQ-20261031-004（来源 build-edit-migration.mjs#editorInFlightBlocksSecondSave）。
 */
test('SC-BUILD-EDIT-08 保存等待响应期间防重复', async t => {
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('在途名称');
  await f.page.locator('#bldPlanDescInput').fill('在途描述');
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/save', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('#bldPlanSave').click();
    await expect.poll(() => f.requests('POST', '/api/build/version/save').length).toBe(1);
    await expect(f.page.locator('#bldPlanSave')).toBeDisabled();
    await expect(f.page.locator('#bldPlanCancel')).toBeDisabled();
    await expect(f.page.locator('#bldPlanNameInput')).toBeDisabled();
    await expect(f.page.locator('#bldPlanDescInput')).toBeDisabled();
    const box = await f.page.locator('#bldPlanSave').boundingBox();
    assert.ok(box, '保存中的按钮应仍可见');
    await f.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '禁用按钮的真实点击不得重复提交');
    await expect(f.page.locator('#bldPlanNameInput')).toHaveValue('在途名称');
  } finally { gate.resolve(); remove(); }
  await expect(f.page.locator('#bldPlanNameInput')).toHaveCount(0);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).description, '在途描述', '释放后应保存原提交内容');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '完成后仍应只有一次保存');
});
