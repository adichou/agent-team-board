// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { row, lane, openItem, SEL } from './req-selectors.mjs';
import { openReqBoard, readState, readItems, itemDirectory } from '../lite-board.mjs';
import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-REQ-EDIT-01
 * 场景：编辑初始值与取消。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001（默认标题与描述）。
 * 【界面】① 点卡片「编辑」按钮（回填表单）；② 改标题为「取消的修改」；③ 点「取消」。
 * 预期：表单正确回填种子标题/描述；编辑入口不误开详情抽屉；取消后面板关闭、状态与
 *   content POST 均无变化。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-01 编辑初始值与取消', { timeout: 30_000 }, async t => {
  const a = item(1);
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await row(f, a.id).getByRole('button', { name: `编辑 ${a.id} 标题与描述`, exact: true }).click();
  await expect(f.page.locator(SEL.editTitleInput)).toHaveValue(a.title);
  await expect(f.page.locator(SEL.editDescInput)).toHaveValue(a.description);
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  await f.page.locator(SEL.editTitleInput).fill('取消的修改');
  await f.page.locator(SEL.editCancelButton).click();
  await expect(f.page.locator(SEL.editModal)).toBeHidden();
  assert.equal(readState(f, a.id).title, a.title);
  assert.equal(f.requests('POST', `/api/item/${a.id}/content`).length, 0);
});

/**
 * 编号：SC-REQ-EDIT-02
 * 场景：编辑无变化与空标题校验。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001。
 * 【界面】① 打开编辑表单（值未动）直接保存；② 清空标题（仅空白）再保存。
 * 预期：两种提交均被前端拦截——分别提示「标题与描述均无变化」「标题不能为空」（焦点回
 *   标题框），不发出 content POST。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-02 编辑无变化与空标题校验', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await row(f, a.id).locator(SEL.renameButton).click();
  await expect(f.page.locator(SEL.editTitleInput)).toHaveValue(a.title);
  await f.page.locator(SEL.editSaveButton).click();
  await expect(f.page.locator(SEL.editMessage)).toHaveText('标题与描述均无变化');
  await f.page.locator(SEL.editTitleInput).fill('   ');
  await f.page.locator(SEL.editSaveButton).click();
  await expect(f.page.locator(SEL.editMessage)).toHaveText('标题不能为空');
  await expect(f.page.locator(SEL.editTitleInput)).toBeFocused();
  assert.equal(f.requests('POST', `/api/item/${a.id}/content`).length, 0);
});

/**
 * 编号：SC-REQ-EDIT-03
 * 场景：编辑标题描述并刷新详情。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001，详情抽屉已打开。
 * 【界面】① 从详情打开编辑；② 标题填「  更新后的标题  」、描述填两行改动，保存。
 * 预期：标题去空格落盘；README 描述节整体替换为两行改动且验收标准节保留；详情抽屉保持
 *   打开并刷新标题；条目数量不变。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-03 编辑标题描述并刷新详情', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(SEL.drawerRenameButton).click();
  await expect(f.page.locator(SEL.editTitleInput)).toHaveValue(a.title);
  await f.page.locator(SEL.editTitleInput).fill('  更新后的标题  ');
  await f.page.locator(SEL.editDescInput).fill('第一行改动\n第二行改动');
  await f.page.locator(SEL.editSaveButton).click();
  await expect(f.page.locator(SEL.editModal)).toBeHidden();
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText('更新后的标题');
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
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；注入一次性故障（README GET 返回 503「说明暂不可读」）。
 * 【界面】① 点卡片「编辑」（读取失败）；② 点重试。
 * 预期：失败时错误可见、表单隐藏；重试后正确回填种子标题与描述。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-04 编辑读取失败重试', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, status: 503, body: { error: '说明暂不可读' }, once: true });
  await row(f, a.id).locator(SEL.renameButton).click();
  await expect(f.page.locator(SEL.editError)).toContainText('说明暂不可读');
  await expect(f.page.locator(SEL.editForm)).toBeHidden();
  await f.page.locator(SEL.editRetryButton).click();
  await expect(f.page.locator(SEL.editTitleInput)).toHaveValue(a.title);
  await expect(f.page.locator(SEL.editDescInput)).toHaveValue(a.description);
});

/**
 * 编号：SC-REQ-EDIT-05
 * 场景：README 缺描述节拒绝伪空表单。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001，其 README 被手工替换为只有一行标题
 *   「# 缺少描述节」（无描述节，防伪空表单场景）。
 * 【界面】点卡片「编辑」尝试打开编辑面板。
 * 预期：明确提示缺少描述节；保存表单不可见；原始 README 逐字保留不被覆盖。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-05 README 缺描述节拒绝伪空表单', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'README.md': '# 缺少描述节\n' } });
  const f = await openReqBoard(t, boardData({ items: [a] }));
  await row(f, a.id).locator(SEL.renameButton).click();
  await expect(f.page.locator(SEL.editError)).toContainText('缺少');
  await expect(f.page.locator(SEL.editForm)).toBeHidden();
  assert.equal(f.environment.fs.readTextFile(`${itemDirectory(a)}/README.md`), '# 缺少描述节\n');
});

/**
 * 编号：SC-REQ-EDIT-06
 * 场景：保存失败保留编辑草稿。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；注入一次性故障（content POST 返回 503
 *   「编辑暂不可保存」）。
 * 【界面】① 打开编辑，标题改「保留我的草稿」保存（失败）；② 再次保存重试。
 * 预期：失败时错误可见、草稿保留、状态文件不变；重试后面板关闭、标题落盘。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-06 保存失败保留编辑草稿', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/content`, status: 503, body: { error: '编辑暂不可保存' }, once: true });
  await row(f, a.id).locator(SEL.renameButton).click();
  await expect(f.page.locator(SEL.editTitleInput)).toHaveValue(a.title);
  await f.page.locator(SEL.editTitleInput).fill('保留我的草稿');
  await f.page.locator(SEL.editSaveButton).click();
  await expect(f.page.locator(SEL.editMessage)).toContainText('编辑暂不可保存');
  await expect(f.page.locator(SEL.editTitleInput)).toHaveValue('保留我的草稿');
  assert.equal(readState(f, a.id).title, a.title);
  await f.page.locator(SEL.editSaveButton).click();
  await expect(f.page.locator(SEL.editModal)).toBeHidden();
  assert.equal(readState(f, a.id).title, '保留我的草稿');
});

/**
 * 编号：SC-REQ-EDIT-07
 * 场景：编辑保存中禁止关闭与重复写入。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；标题改「保存中的标题」后，content POST 被
 *   闸门挂起。
 * 【界面】① 点保存（进入保存中，按钮禁用）；② 按 Escape 尝试关闭；③ dispatchEvent
 *   强制再提交一次表单；④ 释放闸门。
 * 预期：保存中面板不可关闭（保持可见）；重复提交不产生第二个 POST；放行后保存成功落盘。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-07 编辑保存中禁止关闭与重复写入', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await row(f, a.id).locator(SEL.renameButton).click();
  await expect(f.page.locator(SEL.editTitleInput)).toHaveValue(a.title);
  await f.page.locator(SEL.editTitleInput).fill('保存中的标题');
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/item/${a.id}/content`, wait: gate.promise, once: true });
  try {
    await f.page.locator(SEL.editSaveButton).click();
    await expect(f.page.locator(SEL.editSaveButton)).toBeDisabled();
    await f.page.keyboard.press('Escape');
    await expect(f.page.locator(SEL.editModal)).toBeVisible();
    await f.page.locator(SEL.editForm).dispatchEvent('submit');
    await expect.poll(() => f.requests('POST', `/api/item/${a.id}/content`).length).toBe(1);
  } finally { gate.resolve(); }
  await expect(f.page.locator(SEL.editModal)).toBeHidden();
  assert.equal(readState(f, a.id).title, '保存中的标题');
});

/**
 * 编号：SC-REQ-EDIT-08
 * 场景：删除取消与确认删除。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001，详情抽屉已打开。
 * 【界面】① 点详情「删除」→ 确认框点「取消」；② 再点「删除」→ 确认框点「删除」。
 * 预期：取消路径零 DELETE 请求、条目保留；确认路径状态与整个条目目录移除、详情关闭，
 *   内存 Git 生成含单号的删除留痕提交。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-08 删除取消与确认删除', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(SEL.drawerDeleteButton).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '取消', exact: true }).click();
  assert.equal(readItems(f).length, 1);
  assert.equal(f.requests('DELETE', `/api/item/${a.id}`).length, 0);
  await f.page.locator(SEL.drawerDeleteButton).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
  await expect(row(f, a.id)).toHaveCount(0);
  await expect.poll(() => readItems(f).length).toBe(0);
  await expect.poll(() => f.environment.fs.exists(itemDirectory(a))).toBe(false);
  await expect(f.page.locator(SEL.drawerTitle)).toHaveCount(0);
  await expect.poll(() => f.environment.git.log().some(entry => entry.subject.includes(a.id))).toBe(true);
});

/**
 * 编号：SC-REQ-EDIT-09
 * 场景：删除失败保留原条目。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；注入一次性故障（DELETE 返回 503「删除暂不可用」）。
 * 【界面】① 点删除并确认（失败）；② 再点删除并确认重试。
 * 预期：失败时 toast 可见、条目目录保留；重试后列表行消失（删除成功）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-09 删除失败保留原条目', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await f.environment.http.injectFault({ method: 'DELETE', path: `/api/item/${a.id}`, status: 503, body: { error: '删除暂不可用' }, once: true });
  await row(f, a.id).locator(SEL.deleteButton).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
  await expect(f.page.locator(SEL.toast)).toContainText('删除暂不可用');
  assert.ok(f.environment.fs.exists(itemDirectory(a)));
  await row(f, a.id).locator(SEL.deleteButton).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '删除', exact: true }).click();
  await expect(row(f, a.id)).toHaveCount(0);
});

/**
 * 编号：SC-REQ-EDIT-10
 * 场景：非待接受条目没有编辑删除入口。
 * 输入：
 * 【文件】四个条目分属四档：已接受、已计划、开发中、已完成（编辑/删除仅限待接受）。
 * 【界面】① 逐档切档看列表行；② 每档打开条目详情看操作区。
 * 预期：列表行与详情抽屉均无编辑/删除入口（编辑删除能力不对非待接受状态开放）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-EDIT-10 非待接受条目没有编辑删除入口', { timeout: 30_000 }, async t => {
  const items = [item(1, { status: 'accepted' }), item(2, { status: 'planned' }), item(3, { status: 'in-progress' }), item(4, { status: 'done' })];
  const f = await openReqBoard(t, boardData({ items }));
  for (const [key, it] of [['accepted', items[0]], ['planned', items[1]], ['developing', items[2]], ['done', items[3]]]) {
    await lane(f, key);
    await expect(row(f, it.id).locator('[data-rename-id], [data-delete-id]')).toHaveCount(0);
    await openItem(f, it.id);
    await expect(f.page.locator('#drawer [data-rename-id], #drawer [data-delete-id]')).toHaveCount(0);
  }
});

