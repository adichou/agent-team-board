// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard } from '../utils.mjs';
import { row, lane, readState, readItems, itemDirectory, openItem } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-EDIT-01
 * 场景：编辑初始值与取消。
 * 输入：待接受条目从卡片打开编辑，修改后取消。
 * 预期：正确回填标题描述，取消不保存，详情不会被卡片按钮误打开。
 * 单号：REQ-20261021-001
 * 方法：items.editItem/loadEditContent、app.openEditPanel。
 */
test('SC-REQ-EDIT-01 编辑初始值与取消', { timeout: 30_000 }, async t => {
  const a = item(1);
  const f = await openBoard(t, boardData({ items: [a] }));
  await row(f, a.id).getByRole('button', { name: `编辑 ${a.id} 标题与描述`, exact: true }).click();
  await expect(f.page.locator('#eTitle')).toHaveValue(a.title);
  await expect(f.page.locator('#eDesc')).toHaveValue(a.description);
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
  await f.page.locator('#eTitle').fill('取消的修改');
  await f.page.locator('#editCancel').click();
  await expect(f.page.locator('#editModalWrap')).toBeHidden();
  assert.equal(readState(f, a.id).title, a.title);
  assert.equal(f.requests('POST', `/api/item/${a.id}/content`).length, 0);
});

/**
 * 编号：SC-REQ-EDIT-02
 * 场景：编辑无变化与空标题校验。
 * 输入：原值直接保存，再清空标题保存。
 * 预期：显示无变化或标题不能为空，均不发送保存请求。
 * 单号：REQ-20261021-001
 * 方法：items.submitEditPanel。
 */
test('SC-REQ-EDIT-02 编辑无变化与空标题校验', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await row(f, a.id).locator('[data-rename-id]').click();
  await expect(f.page.locator('#eTitle')).toHaveValue(a.title);
  await f.page.locator('#editSave').click();
  await expect(f.page.locator('#editMsg')).toHaveText('标题与描述均无变化');
  await f.page.locator('#eTitle').fill('   ');
  await f.page.locator('#editSave').click();
  await expect(f.page.locator('#editMsg')).toHaveText('标题不能为空');
  await expect(f.page.locator('#eTitle')).toBeFocused();
  assert.equal(f.requests('POST', `/api/item/${a.id}/content`).length, 0);
});

/**
 * 编号：SC-REQ-EDIT-03
 * 场景：编辑标题描述并刷新详情。
 * 输入：详情中打开编辑，修改标题及多行描述并保存。
 * 预期：元数据与 README 同步更新，详情保持打开并刷新，无额外条目。
 * 单号：REQ-20261021-001
 * 方法：items.submitEditPanel、core.editItem、items.refreshDrawer。
 */
test('SC-REQ-EDIT-03 编辑标题描述并刷新详情', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-rename-id]').click();
  await expect(f.page.locator('#eTitle')).toHaveValue(a.title);
  await f.page.locator('#eTitle').fill('  更新后的标题  ');
  await f.page.locator('#eDesc').fill('第一行改动\n第二行改动');
  await f.page.locator('#editSave').click();
  await expect(f.page.locator('#editModalWrap')).toBeHidden();
  await expect(f.page.locator('#drawer h2')).toHaveText('更新后的标题');
  await expect(row(f, a.id)).toContainText('更新后的标题');
  assert.equal(readState(f, a.id).title, '更新后的标题');
  const readme = f.environment.fs.readTextFile(`${itemDirectory(a)}/README.md`);
  assert.match(readme, /第一行改动\n第二行改动/);
  assert.match(readme, /## 验收标准/);
  assert.equal(readItems(f).length, 1);
});

/**
 * 编号：SC-REQ-EDIT-04
 * 场景：编辑读取失败重试。
 * 输入：说明文档 GET 一次 503，随后恢复。
 * 预期：显示读取失败，表单隐藏，重试回填原值。
 * 单号：REQ-20261021-001
 * 方法：items.loadEditContent、app.js setEditView。
 */
test('SC-REQ-EDIT-04 编辑读取失败重试', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, status: 503, body: { error: '说明暂不可读' }, once: true });
  await row(f, a.id).locator('[data-rename-id]').click();
  await expect(f.page.locator('#editErrorText')).toContainText('说明暂不可读');
  await expect(f.page.locator('#editForm')).toBeHidden();
  await f.page.locator('#editRetry').click();
  await expect(f.page.locator('#eTitle')).toHaveValue(a.title);
  await expect(f.page.locator('#eDesc')).toHaveValue(a.description);
});

/**
 * 编号：SC-REQ-EDIT-05
 * 场景：README 缺描述节拒绝伪空表单。
 * 输入：README 只有标题且缺少描述节。
 * 预期：明确缺节错误，保存表单不可见，原始文件不被覆盖。
 * 单号：REQ-20261021-001
 * 方法：items.extractDocSection/loadEditContent。
 */
test('SC-REQ-EDIT-05 README 缺描述节拒绝伪空表单', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'README.md': '# 缺少描述节\n' } });
  const f = await openBoard(t, boardData({ items: [a] }));
  await row(f, a.id).locator('[data-rename-id]').click();
  await expect(f.page.locator('#editErrorText')).toContainText('缺少');
  await expect(f.page.locator('#editForm')).toBeHidden();
  assert.equal(f.environment.fs.readTextFile(`${itemDirectory(a)}/README.md`), '# 缺少描述节\n');
});

/**
 * 编号：SC-REQ-EDIT-06
 * 场景：保存失败保留编辑草稿。
 * 输入：保存 content 一次 503，随后重试。
 * 预期：失败保留草稿、可重新保存，文件只在成功后改变。
 * 单号：REQ-20261021-001
 * 方法：items.submitEditPanel。
 */
test('SC-REQ-EDIT-06 保存失败保留编辑草稿', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/content`, status: 503, body: { error: '编辑暂不可保存' }, once: true });
  await row(f, a.id).locator('[data-rename-id]').click();
  await expect(f.page.locator('#eTitle')).toHaveValue(a.title);
  await f.page.locator('#eTitle').fill('保留我的草稿');
  await f.page.locator('#editSave').click();
  await expect(f.page.locator('#editMsg')).toContainText('编辑暂不可保存');
  await expect(f.page.locator('#eTitle')).toHaveValue('保留我的草稿');
  assert.equal(readState(f, a.id).title, a.title);
  await f.page.locator('#editSave').click();
  await expect(f.page.locator('#editModalWrap')).toBeHidden();
  assert.equal(readState(f, a.id).title, '保留我的草稿');
});

/**
 * 编号：SC-REQ-EDIT-07
 * 场景：编辑保存中禁止关闭与重复写入。
 * 输入：保存请求挂起，按 Esc 并再次提交表单。
 * 预期：面板保持打开，写入请求只有一次，释放后保存成功。
 * 单号：REQ-20261021-001
 * 方法：items.submitEditPanel、app.requestClosePanel。
 */
test('SC-REQ-EDIT-07 编辑保存中禁止关闭与重复写入', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await row(f, a.id).locator('[data-rename-id]').click();
  await expect(f.page.locator('#eTitle')).toHaveValue(a.title);
  await f.page.locator('#eTitle').fill('保存中的标题');
  const gate = Promise.withResolvers();
  f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/content`, wait: gate.promise, once: true });
  try {
    await f.page.locator('#editSave').click();
    await expect(f.page.locator('#editSave')).toBeDisabled();
    await f.page.keyboard.press('Escape');
    await expect(f.page.locator('#editModalWrap')).toBeVisible();
    await f.page.locator('#editForm').dispatchEvent('submit');
    assert.equal(f.requests('POST', `/api/item/${a.id}/content`).length, 1);
  } finally { gate.resolve(); }
  await expect(f.page.locator('#editModalWrap')).toBeHidden();
  assert.equal(readState(f, a.id).title, '保存中的标题');
});

/**
 * 编号：SC-REQ-EDIT-08
 * 场景：删除取消与确认删除。
 * 输入：详情打开后点击删除，先取消再确认。
 * 预期：取消零写入，确认后状态和整个目录移除，生成 Git 留痕，详情关闭。
 * 单号：REQ-20261021-001
 * 方法：items.deleteItem、core.deleteItem、gitFlow.commitItemDeletion。
 */
test('SC-REQ-EDIT-08 删除取消与确认删除', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator('#drawer [data-delete-id]').click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '取消', exact: true }).click();
  assert.equal(readItems(f).length, 1);
  assert.equal(f.requests('DELETE', `/api/item/${a.id}`).length, 0);
  await f.page.locator('#drawer [data-delete-id]').click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
  await expect(row(f, a.id)).toHaveCount(0);
  assert.equal(readItems(f).length, 0);
  assert.equal(f.environment.fs.exists(itemDirectory(a)), false);
  await expect(f.page.locator('#drawer h2')).toHaveCount(0);
  assert.ok(f.environment.git.log().some(entry => entry.subject.includes(a.id)));
});

/**
 * 编号：SC-REQ-EDIT-09
 * 场景：删除失败保留原条目。
 * 输入：DELETE 一次返回 503。
 * 预期：错误可见，条目和文件均保留，重试可以删除。
 * 单号：REQ-20261021-001
 * 方法：items.deleteItem、items.deleteItemFlow。
 */
test('SC-REQ-EDIT-09 删除失败保留原条目', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  f.environment.http.injectFault({ method: 'DELETE', path: `/api/item/${a.id}`, status: 503, body: { error: '删除暂不可用' }, once: true });
  await row(f, a.id).locator('[data-delete-id]').click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
  await expect(f.page.locator('#toast')).toContainText('删除暂不可用');
  assert.ok(f.environment.fs.exists(itemDirectory(a)));
  await row(f, a.id).locator('[data-delete-id]').click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
  await expect(row(f, a.id)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-EDIT-10
 * 场景：非待接受条目没有编辑删除入口。
 * 输入：已接受、已计划、开发中、已完成条目。
 * 预期：列表与详情都不提供编辑删除入口。
 * 单号：REQ-20261021-001
 * 方法：items.itemPresentation、app.js reqRowEl/drawerActionsButtonHtml。
 */
test('SC-REQ-EDIT-10 非待接受条目没有编辑删除入口', { timeout: 30_000 }, async t => {
  const items = [item(1, { status: 'accepted' }), item(2, { status: 'planned' }), item(3, { status: 'in-progress' }), item(4, { status: 'done' })];
  const f = await openBoard(t, boardData({ items }));
  for (const [key, it] of [['accepted', items[0]], ['planned', items[1]], ['developing', items[2]], ['done', items[3]]]) {
    await lane(f, key);
    await expect(row(f, it.id).locator('[data-rename-id], [data-delete-id]')).toHaveCount(0);
    await openItem(f, it.id);
    await expect(f.page.locator('#drawer [data-rename-id], #drawer [data-delete-id]')).toHaveCount(0);
  }
});

