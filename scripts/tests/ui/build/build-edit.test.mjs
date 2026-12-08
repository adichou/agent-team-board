// 版本信息编辑（发布页版本概况表单）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：编辑回显与取消、空名称/长度边界校验、保存与刷新持久化、
// 冲突保留草稿重试、切换版本丢弃未保存草稿、合并中版本锁定。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_selectVersion, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT } from '../../lib/lite-board.mjs';

/** 场景：编辑表单回显版本信息，取消不写入（零保存请求、文件原样）。单号 REQ-20261025-001（来源 build-edit-migration.mjs#editorOpeningAndValidation、cancelAndSelectionDiscardEditorWithoutSave）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-01 版本编辑回显与取消', async function test_SC_BUILD_EDIT_01_版本编辑回显与取消(t) {
  // 输入：草稿版本 v1.0，选择版本后打开编辑表单
  const f = await i_openBuild(t);
  await i_selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  // 预期 1：名称与描述正确回显
  await expect(f.page.locator('#bldPlanNameInput'), "名称与描述正确回显：f.page.locator('#bldPlanNameInput')").toHaveValue(i_VERSION.name);
  await expect(f.page.locator('#bldPlanDescInput'), "名称与描述正确回显：f.page.locator('#bldPlanDescInput')").toHaveValue(i_VERSION.description);
  // 输入：改名称后点击取消
  await f.page.locator('#bldPlanNameInput').fill('不保存的名称');
  await f.page.locator('#bldPlanCancel').click();
  // 预期 2：表单收起，零保存请求、版本文件原样
  await expect(f.page.locator('#bldPlanNameInput'), "表单收起，零保存请求、版本文件原样：f.page.locator('#bldPlanNameInput')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '取消不能发送保存请求');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))), i_VERSION, '取消不能改写版本');
});

/** 场景：空名称与长度边界逐项校验——显示对应错误、保留输入、不发保存请求。单号 REQ-20261025-001（来源 build-edit-migration.mjs#invalidEditorInputDoesNotSave）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-02 非法版本信息保留输入且不保存', async function test_SC_BUILD_EDIT_02_非法版本信息保留输入且不保存(t) {
  // 输入：草稿 v1.0；依次输入空名称、81 字名称、4001 字描述并尝试保存
  const f = await i_openBuild(t);
  await i_selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  for (const [name, desc, error] of [[' ', 'x', '版本名称不能为空'], ['名'.repeat(81), '', '版本名称不超过 80 字'], ['v1', '述'.repeat(4001), '版本描述不超过 4000 字']]) {
    await f.page.locator('#bldPlanNameInput').fill(name);
    await f.page.locator('#bldPlanDescInput').fill(desc);
    await f.page.locator('#bldPlanSave').click();
    // 预期 1：对应错误文案、两字段输入保留
    await expect(f.page.locator('.bld-plan-err'), "对应错误文案、两字段输入保留：f.page.locator('.bld-plan-err')").toHaveText(error);
    await expect(f.page.locator('#bldPlanNameInput'), "对应错误文案、两字段输入保留：f.page.locator('#bldPlanNameInput')").toHaveValue(name);
    await expect(f.page.locator('#bldPlanDescInput'), "对应错误文案、两字段输入保留：f.page.locator('#bldPlanDescInput')").toHaveValue(desc);
  }
  // 预期 2：页面校验拦截，全程零保存请求
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '非法信息应在页面校验且不发送保存');
});

/** 场景：版本名称与描述保存落盘，刷新两次回显一致且不重复保存。单号 REQ-20261025-001（来源 build-edit-migration.mjs#editorSavesBothFieldsAndRefreshes）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-03 版本信息保存与刷新持久化', async function test_SC_BUILD_EDIT_03_版本信息保存与刷新持久化(t) {
  // 输入：草稿 v1.0；改名为 v2.0 手动修订版、描述「页面保存说明」后保存
  const f = await i_openBuild(t);
  await i_selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('v2.0 手动修订版');
  await f.page.locator('#bldPlanDescInput').fill('页面保存说明');
  await f.page.locator('#bldPlanSave').click();
  // 预期 1：表单收起、恰好一次保存、真实后端落盘
  await expect(f.page.locator('#bldPlanNameInput'), "表单收起、恰好一次保存、真实后端落盘：f.page.locator('#bldPlanNameInput')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '一次保存只写一次');
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(saved.name, 'v2.0 手动修订版', '名称应由服务端保存');
  assert.equal(saved.description, '页面保存说明', '描述应由服务端保存');
  // 输入：连续两次刷新并重开编辑表单
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#buildView'), "表单收起、恰好一次保存、真实后端落盘：f.page.locator('#buildView')").toBeVisible();
    await f.page.locator('#bldEditInfo').click();
    // 预期 2：回显与保存值一致
    await expect(f.page.locator('#bldPlanNameInput'), "回显与保存值一致：f.page.locator('#bldPlanNameInput')").toHaveValue(saved.name);
    await expect(f.page.locator('#bldPlanDescInput'), "回显与保存值一致：f.page.locator('#bldPlanDescInput')").toHaveValue(saved.description);
    await f.page.locator('#bldPlanCancel').click();
  }
  // 预期 3：重读不重复保存
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '重读不能重复保存');
});

/** 场景：保存冲突保留草稿原文件，重试真实保存（失败与重试各一次请求）。单号 REQ-20261025-001（来源 build-edit-migration.mjs#editorConflictPreservesDraftAndRetry）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-04 保存冲突保留草稿并重试', async function test_SC_BUILD_EDIT_04_保存冲突保留草稿并重试(t) {
  // 输入：草稿 v1.0；保存端点注入一次 409「版本合并中，暂不可修改」
  const f = await i_openBuild(t);
  await i_selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/save', status: 409, body: { error: '版本合并中，暂不可修改' }, once: true });
  // 输入：编辑两字段后保存
  await f.page.locator('#bldPlanNameInput').fill('失败保留');
  await f.page.locator('#bldPlanDescInput').fill('失败保留说明');
  await f.page.locator('#bldPlanSave').click();
  // 预期 1：冲突原因可见、两字段保留、原文件不变
  await expect(f.page.locator('.bld-plan-err'), "冲突原因可见、两字段保留、原文件不变：f.page.locator('.bld-plan-err')").toHaveText('版本合并中，暂不可修改');
  await expect(f.page.locator('#bldPlanNameInput'), "冲突原因可见、两字段保留、原文件不变：f.page.locator('#bldPlanNameInput')").toHaveValue('失败保留');
  await expect(f.page.locator('#bldPlanDescInput'), "冲突原因可见、两字段保留、原文件不变：f.page.locator('#bldPlanDescInput')").toHaveValue('失败保留说明');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))), i_VERSION, '失败不能改写文件');
  // 输入：再次保存
  await f.page.locator('#bldPlanSave').click();
  // 预期 2：重试真实保存保留的草稿，失败与重试各一次
  await expect(f.page.locator('#bldPlanNameInput'), "重试真实保存保留的草稿，失败与重试各一次：f.page.locator('#bldPlanNameInput')").toHaveCount(0);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).name, '失败保留', '重试应保存保留的草稿');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 2, '失败与重试各一次');
});

/** 场景：切换版本丢弃旧版本的未保存编辑，两个版本均零写入。单号 REQ-20261025-001（来源 build-edit-migration.mjs#cancelAndSelectionDiscardEditorWithoutSave）。 */
test('SC-BUILD-EDIT-05 切换版本丢弃未保存草稿', async function test_SC_BUILD_EDIT_05_切换版本丢弃未保存草稿(t) {
  // 输入：v1.0 与第二版本 v2.0；编辑首版改名后切到第二版再切回
  const second = { ...i_VERSION, id: 'BLD-20261008-002', name: 'v2.0' };
  const f = await i_openBuild(t, { versions: [i_VERSION, second] });
  await i_selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('未保存');
  await i_selectVersion(f, second.id);
  // 预期 1：切换关闭编辑器
  await expect(f.page.locator('#bldPlanNameInput'), "切换关闭编辑器：f.page.locator('#bldPlanNameInput')").toHaveCount(0);
  await i_selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  // 预期 2：重开回显原值（草稿被丢弃），零保存请求
  await expect(f.page.locator('#bldPlanNameInput'), "重开回显原值（草稿被丢弃），零保存请求：f.page.locator('#bldPlanNameInput')").toHaveValue(i_VERSION.name);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '切版本不能自动保存旧草稿');
});

/** 场景：合并中版本编辑与 AI 完善入口均锁定，不出现表单、零保存请求。单号 REQ-20261025-001（来源 build-edit-migration.mjs#mergingVersionCannotOpenEditor）。 单号 REQ-20260921-014（来源 build-plan-edit-req-20260921-014.test.mjs）。 */
test('SC-BUILD-EDIT-06 合并中版本禁止编辑', async function test_SC_BUILD_EDIT_06_合并中版本禁止编辑(t) {
  // 输入：merging 状态版本，选择版本
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, status: 'merging' }] });
  await i_selectVersion(f);
  // 预期：编辑与 AI 完善入口禁用、无编辑表单、零保存请求
  await expect(f.page.locator('#bldEditInfo'), "编辑与 AI 完善入口禁用、无编辑表单、零保存请求：f.page.locator('#bldEditInfo')").toBeDisabled();
  await expect(f.page.locator(`[data-ver-answer="${i_VERSION.id}"]`), "编辑与 AI 完善入口禁用、无编辑表单、零保存请求：f.page.locator(`[data-ver-answer=\"${t_VERSION.id}\"]`)").toBeDisabled();
  await expect(f.page.locator('#bldPlanNameInput'), "编辑与 AI 完善入口禁用、无编辑表单、零保存请求：f.page.locator('#bldPlanNameInput')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '锁定版本不发送保存');
});

/**
 * 场景：版本名称与描述的合法长度上限可由页面保存。
 * 输入：【文件】草稿版本 v1.0。【界面】输入 80 字名称和 4000 字描述后点击保存。
 * 预期：边界值不被误拒绝，真实请求与版本文件保留完整内容，保存恰一次。
 * 单号 REQ-20261031-004（来源 build-edit-migration.mjs#editorOpeningAndValidation）。
 */
test('SC-BUILD-EDIT-07 合法长度上限完整保存', async function test_SC_BUILD_EDIT_07_合法长度上限完整保存(t) {
  // 输入：【文件】草稿版本 v1.0。【界面】输入 80 字名称和 4000 字描述后点击保存。
  const f = await i_openBuild(t);
  await i_selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  const name = '名'.repeat(80), description = '述'.repeat(4000);
  await f.page.locator('#bldPlanNameInput').fill(name);
  await f.page.locator('#bldPlanDescInput').fill(description);
  await f.page.locator('#bldPlanSave').click();
  await expect(f.page.locator('#bldPlanNameInput'), "SC-BUILD-EDIT-07 合法长度上限完整保存：f.page.locator('#bldPlanNameInput')").toHaveCount(0);
  const saves = f.requests('POST', '/api/build/version/save');
  assert.equal(saves.length, 1, '合法边界应恰好保存一次');
  assert.deepEqual(JSON.parse(saves[0].body), { id: i_VERSION.id, name, description }, '请求应包含完整边界值');
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(saved.name, name, '名称不得截断');
  assert.equal(saved.description, description, '描述不得截断');
});

/**
 * 场景：版本保存等待响应时，输入和取消受保护，重复鼠标点击不再次保存。
 * 输入：【文件】草稿版本 v1.0；保存响应闸门挂起。【界面】编辑两字段、保存后再次点击保存按钮。
 * 预期：在途按钮与输入禁用，页面保留提交内容；释放闸门后退出编辑，真实落盘且全程一次请求。
 * 单号 REQ-20261031-004（来源 build-edit-migration.mjs#editorInFlightBlocksSecondSave）。
 */
test('SC-BUILD-EDIT-08 保存等待响应期间防重复', async function test_SC_BUILD_EDIT_08_保存等待响应期间防重复(t) {
  // 输入：【文件】草稿版本 v1.0；保存响应闸门挂起。【界面】编辑两字段、保存后再次点击保存按钮。
  const f = await i_openBuild(t);
  await i_selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('在途名称');
  await f.page.locator('#bldPlanDescInput').fill('在途描述');
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/save', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('#bldPlanSave').click();
    await expect.poll(() => f.requests('POST', '/api/build/version/save').length, { message: "SC-BUILD-EDIT-08 保存等待响应期间防重复：() => f.requests('POST', '/api/build/version/save').length" }).toBe(1);
    await expect(f.page.locator('#bldPlanSave'), "SC-BUILD-EDIT-08 保存等待响应期间防重复：f.page.locator('#bldPlanSave')").toBeDisabled();
    await expect(f.page.locator('#bldPlanCancel'), "SC-BUILD-EDIT-08 保存等待响应期间防重复：f.page.locator('#bldPlanCancel')").toBeDisabled();
    await expect(f.page.locator('#bldPlanNameInput'), "SC-BUILD-EDIT-08 保存等待响应期间防重复：f.page.locator('#bldPlanNameInput')").toBeDisabled();
    await expect(f.page.locator('#bldPlanDescInput'), "SC-BUILD-EDIT-08 保存等待响应期间防重复：f.page.locator('#bldPlanDescInput')").toBeDisabled();
    const box = await f.page.locator('#bldPlanSave').boundingBox();
    assert.ok(box, '保存中的按钮应仍可见');
    await f.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '禁用按钮的真实点击不得重复提交');
    await expect(f.page.locator('#bldPlanNameInput'), "SC-BUILD-EDIT-08 保存等待响应期间防重复：f.page.locator('#bldPlanNameInput')").toHaveValue('在途名称');
  } finally { gate.resolve(); remove(); }
  await expect(f.page.locator('#bldPlanNameInput'), "SC-BUILD-EDIT-08 保存等待响应期间防重复：f.page.locator('#bldPlanNameInput')").toHaveCount(0);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).description, '在途描述', '释放后应保存原提交内容');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '完成后仍应只有一次保存');
});

/**
 * 场景：后台数据刷新不丢失未保存的编辑草稿。
 * 输入：【文件】草稿 v1.0 关联已完成条目 REQ-20261001-001。【界面】打开编辑表单输入未保存草稿后，
 * 点条目行「移出」触发真实 /state 重读与整页重渲染，再保存。
 * 预期：重渲染后表单仍在且草稿逐字保留；保存提交保留的草稿，移出与保存各落盘一次。
 * 单号 REQ-20261031-004（来源 build-edit-migration.mjs#backgroundRefreshKeepsUnsavedEditor）。
 */
test('SC-BUILD-EDIT-09 后台刷新保留未保存编辑', async function test_SC_BUILD_EDIT_09_后台刷新保留未保存编辑(t) {
  const itemId = 'REQ-20261001-001';
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, items: [{ itemId }] }], seed(fs) {
    const dir = `${i_BOARD_ROOT}/data/requirements/${itemId}`;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${dir}/README.md`, `# ${itemId} 刷新保留\n\n## 描述\n\n版本关联条目正文。`);
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${itemId}.json`, JSON.stringify({ id: itemId, type: 'requirement', title: '刷新保留条目', status: 'done', parent: null, owner: null, createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z', agentCompletedAt: null, lastReport: null, history: [] }));
  } });
  await i_selectVersion(f);
  await f.page.locator('#bldEditInfo').click();
  await f.page.locator('#bldPlanNameInput').fill('v2.0 重渲染幸存版');
  await f.page.locator('#bldPlanDescInput').fill('重渲染后仍在的描述。');
  // 输入：点关联条目「移出」——itemAction 成功后触发真实 /state 重读与重渲染
  const reads0 = f.requests('GET', '/api/build/state').length;
  await f.page.locator(`[data-remove-item="${itemId}"]`).click();
  await expect(f.page.locator('#toast'), "SC-BUILD-EDIT-09 后台刷新保留未保存编辑：f.page.locator('#toast')").toContainText('已移出条目');
  // 预期 1：确实发生了后台数据刷新（/state 重读）
  assert.ok(f.requests('GET', '/api/build/state').length > reads0, '移出条目应触发后台 /state 重读');
  // 预期 2：重渲染后编辑表单仍在，未保存草稿逐字保留
  await expect(f.page.locator('#bldPlanNameInput'), "重渲染后编辑表单仍在，未保存草稿逐字保留：f.page.locator('#bldPlanNameInput')").toHaveValue('v2.0 重渲染幸存版');
  await expect(f.page.locator('#bldPlanDescInput'), "重渲染后编辑表单仍在，未保存草稿逐字保留：f.page.locator('#bldPlanDescInput')").toHaveValue('重渲染后仍在的描述。');
  // 输入：保存保留的草稿
  await f.page.locator('#bldPlanSave').click();
  // 预期 3：保存提交保留的草稿；移出与保存各自真实落盘
  await expect(f.page.locator('#bldPlanNameInput'), "保存提交保留的草稿；移出与保存各自真实落盘：f.page.locator('#bldPlanNameInput')").toHaveCount(0);
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(saved.name, 'v2.0 重渲染幸存版', '保存应提交重渲染后保留的草稿');
  assert.equal(saved.description, '重渲染后仍在的描述。', '描述草稿同样保留');
  assert.deepEqual(saved.items, [], '移出条目应同时落盘');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '全程只保存一次');
});

/** 场景：概况内容区仅顶部一行右对齐操作行（AI 完善 → 编辑 → 删除）+ 描述正文——元信息行（目标 /
 * 来源分支）与「描述」标签行删除；编辑态「编辑」键让位（表单自带保存 / 取消）、「AI 完善」「删除」
 * 保留原位；取消后三键恢复。 单号 BUG-20260921-016（来源 bug-20260921-016.test.mjs）。
 * 单号 REQ-20261207-004（删除键自版本卡片迁入概况操作行排第三位，操作行两键扩为三键）。 */
test('SC-BUILD-EDIT-10 概况布局精简与编辑让位', async function test_SC_BUILD_EDIT_10_概况布局精简与编辑让位(t) {
  // 输入：草稿版本，选择版本进概况
  const f = await i_openBuild(t);
  await i_selectVersion(f);
  // 预期 1：无元信息行（目标 / 来源分支）与「描述」标签行残留；详情头部元信息完整
  const pageText = await f.page.locator('#buildView').innerText();
  assert.ok(!pageText.includes('目标分支') && !pageText.includes('来源分支'), '概况区不含分支元信息行');
  assert.ok(!pageText.includes('描述'), '概况区无「描述」标签残留');
  assert.equal(await f.page.locator('.bld-desc-block-head, .bld-desc-block-acts').count(), 0, '描述块头部模板已移除');
  await expect(f.page.locator('#buildView'), "无元信息行（目标 / 来源分支）与「描述」标签行残留；详情头部元信息完整：f.page.locator('#buildView')").toContainText(`· 版本号 20261008-001 · 更新`);
  // 预期 2：顶部操作行仅三键、次序 AI 完善 → 编辑 → 删除，描述正文直接跟在后面
  const acts = f.page.locator('.bld-plan-acts');
  await expect(acts.locator('button'), "顶部操作行仅三键、次序 AI 完善 → 编辑 → 删除，描述正文直接跟在后面：acts.locator('button')").toHaveCount(3);
  await expect(acts.locator(`[data-ver-answer="${i_VERSION.id}"]`), "顶部操作行仅三键、次序 AI 完善 → 编辑 → 删除，描述正文直接跟在后面：acts.locator(`[data-ver-answer=\"${i_VERSION.id}\"]`)").toBeVisible();
  await expect(acts.locator(`[data-ver-answer="${i_VERSION.id}"]`), "顶部操作行仅三键、次序 AI 完善 → 编辑 → 删除，描述正文直接跟在后面：acts.locator(`[data-ver-answer=\"${i_VERSION.id}\"]`)").toHaveAttribute('aria-label', `AI 完善 ${i_VERSION.id}`);
  await expect(acts.locator(`[data-ver-delete="${i_VERSION.id}"]`), "顶部操作行仅三键、次序 AI 完善 → 编辑 → 删除，描述正文直接跟在后面：acts.locator(`[data-ver-delete=\"${i_VERSION.id}\"]`)").toBeVisible();
  await expect(acts.locator(`[data-ver-delete="${i_VERSION.id}"]`), "顶部操作行仅三键、次序 AI 完善 → 编辑 → 删除，描述正文直接跟在后面：acts.locator(`[data-ver-delete=\"${i_VERSION.id}\"]`)").toHaveAttribute('aria-label', `删除 ${i_VERSION.id}`);
  const answerBox = await acts.locator(`[data-ver-answer="${i_VERSION.id}"]`).boundingBox();
  const editBox = await acts.locator('#bldEditInfo').boundingBox();
  const deleteBox = await acts.locator(`[data-ver-delete="${i_VERSION.id}"]`).boundingBox();
  assert.ok(answerBox.x < editBox.x, 'AI 完善在编辑左边');
  assert.ok(editBox.x < deleteBox.x, '编辑在删除左边');
  await expect(f.page.locator('#buildView'), "顶部操作行仅三键、次序 AI 完善 → 编辑 → 删除，描述正文直接跟在后面：f.page.locator('#buildView')").toContainText(i_VERSION.description);
  // 输入：点「编辑」打开就地编辑表单后取消
  await f.page.locator('#bldEditInfo').click();
  // 预期 3：表单打开时「编辑」键让位、「AI 完善」「删除」保留
  await expect(f.page.locator('.bld-plan-edit'), "表单打开时「编辑」键让位、「AI 完善」「删除」保留：f.page.locator('.bld-plan-edit')").toBeVisible();
  await expect(f.page.locator('#bldEditInfo'), "表单打开时「编辑」键让位、「AI 完善」「删除」保留：f.page.locator('#bldEditInfo')").toHaveCount(0);
  await expect(f.page.locator(`[data-ver-answer="${i_VERSION.id}"]`), "表单打开时「编辑」键让位、「AI 完善」「删除」保留：f.page.locator(`[data-ver-answer=\"${i_VERSION.id}\"]`)").toBeAttached();
  await expect(f.page.locator(`[data-ver-delete="${i_VERSION.id}"]`), "表单打开时「编辑」键让位、「AI 完善」「删除」保留：f.page.locator(`[data-ver-delete=\"${i_VERSION.id}\"]`)").toBeAttached();
  await expect(f.page.locator('.bld-desc'), "表单打开时「编辑」键让位、「AI 完善」「删除」保留：f.page.locator('.bld-desc')").toHaveCount(0);
  await f.page.locator('#bldPlanCancel').click();
  // 预期 4：取消无副作用，三键恢复、描述正文恢复
  await expect(f.page.locator('.bld-plan-edit'), "取消无副作用，三键恢复、描述正文恢复：f.page.locator('.bld-plan-edit')").toHaveCount(0);
  await expect(f.page.locator('#bldEditInfo'), "取消无副作用，三键恢复、描述正文恢复：f.page.locator('#bldEditInfo')").toBeVisible();
  await expect(f.page.locator(`[data-ver-answer="${i_VERSION.id}"]`), "取消无副作用，三键恢复、描述正文恢复：f.page.locator(`[data-ver-answer=\"${i_VERSION.id}\"]`)").toBeAttached();
  await expect(f.page.locator(`[data-ver-delete="${i_VERSION.id}"]`), "取消无副作用，三键恢复、描述正文恢复：f.page.locator(`[data-ver-delete=\"${i_VERSION.id}\"]`)").toBeVisible();
  await expect(f.page.locator('#buildView'), "取消无副作用，三键恢复、描述正文恢复：f.page.locator('#buildView')").toContainText(i_VERSION.description);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '取消不保存');
});

/** 场景：操作行锁定口径——合并中两键禁用且 title 分别说明；已正式发布 AI 完善禁用、编辑仍可用。 单号 BUG-20260921-016（来源 bug-20260921-016.test.mjs）。 */
test('SC-BUILD-EDIT-11 操作行锁定口径矩阵', async function test_SC_BUILD_EDIT_11_操作行锁定口径矩阵(t) {
  // 输入：merging 与已正式发布（release.confirmedAt 落盘口径）两个版本
  const merging = { ...i_VERSION, id: 'BLD-20261008-002', name: 'm1', status: 'merging' };
  const released = { ...i_VERSION, id: 'BLD-20261008-003', name: 'p1', status: 'merged', release: { confirmedAt: '2026-10-08T04:00:00.000Z' } };
  const f = await i_openBuild(t, { versions: [i_VERSION, merging, released] });
  // 输入：选 merging 版本
  await i_selectVersion(f, merging.id);
  // 预期 1：两键禁用且 title 分别说明
  await expect(f.page.locator(`[data-ver-answer="${merging.id}"]`), "两键禁用且 title 分别说明：f.page.locator(`[data-ver-answer=\"${merging.id}\"]`)").toBeDisabled();
  await expect(f.page.locator(`[data-ver-answer="${merging.id}"]`), "两键禁用且 title 分别说明：f.page.locator(`[data-ver-answer=\"${merging.id}\"]`)").toHaveAttribute('title', '合并中，请稍候……');
  await expect(f.page.locator('#bldEditInfo'), "两键禁用且 title 分别说明：f.page.locator('#bldEditInfo')").toBeDisabled();
  await expect(f.page.locator('#bldEditInfo'), "两键禁用且 title 分别说明：f.page.locator('#bldEditInfo')").toHaveAttribute('title', '版本合并中，暂不可修改');
  // 输入：选已正式发布版本
  await i_selectVersion(f, released.id);
  // 预期 2：正式发布版本整体只读——AI 完善与编辑均禁用，title 统一为只读说明
  //（lockPublishedControls 后处理覆盖模板 title，用户可见口径以此为准）
  await expect(f.page.locator(`[data-ver-answer="${released.id}"]`), "正式发布版本整体只读——AI 完善与编辑均禁用，title 统一为只读说明：f.page.locator(`[data-ver-answer=\"${released.id}\"]`)").toBeDisabled();
  await expect(f.page.locator(`[data-ver-answer="${released.id}"]`), "正式发布版本整体只读——AI 完善与编辑均禁用，title 统一为只读说明：f.page.locator(`[data-ver-answer=\"${released.id}\"]`)").toHaveAttribute('title', '已发布，版本计划仅可查看；如需调整请新建版本');
  await expect(f.page.locator('#bldEditInfo'), "正式发布版本整体只读——AI 完善与编辑均禁用，title 统一为只读说明：f.page.locator('#bldEditInfo')").toBeDisabled();
  await expect(f.page.locator('#bldEditInfo'), "正式发布版本整体只读——AI 完善与编辑均禁用，title 统一为只读说明：f.page.locator('#bldEditInfo')").toHaveAttribute('title', '已发布，版本计划仅可查看；如需调整请新建版本');
});

/**
 * 场景：查看合并中及合并失败的版本概况。
 * 输入：【文件】合并中版本和带失败原因的版本；【界面】依次选择版本。
 * 预期：状态和失败原因在概况中可见，失败提示说明可以重试。
 * 单号：BUG-20260921-016、REQ-20261031-004。
 */
test('版本概况显示合并中和合并失败信息', async function test_版本概况显示合并中和合并失败信息(t) {
  // 输入：【文件】合并中版本和带失败原因的版本；【界面】依次选择版本。
  const merging = { ...i_VERSION, id: 'BLD-20261008-012', name: '合并中', status: 'merging' };
  const failed = { ...i_VERSION, id: 'BLD-20261008-013', name: '合并失败', status: 'failed', merge: { error: '模拟合并失败' } };
  const f = await i_openBuild(t, { versions: [merging, failed] });
  await i_selectVersion(f, merging.id);
  await expect(f.page.locator('#buildView'), "版本概况显示合并中和合并失败信息：f.page.locator('#buildView')").toContainText('合并中，请稍候');
  await i_selectVersion(f, failed.id);
  await expect(f.page.locator('#buildView'), "版本概况显示合并中和合并失败信息：f.page.locator('#buildView')").toContainText('模拟合并失败');
  await expect(f.page.locator('#buildView'), "版本概况显示合并中和合并失败信息：f.page.locator('#buildView')").toContainText('可重试');
});
