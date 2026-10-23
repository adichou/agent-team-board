// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../utils.mjs';
import { readItems, itemDirectory, row, lane } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="red"/></svg>';
const image = { name: 'example.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SVG) };

/**
 * 编号：SC-REQ-CREATE-01
 * 场景：新建面板打开取消与重开。
 * 输入：空项目打开新建，填写后取消并重新打开。
 * 预期：目标项目明确、焦点进入标题；取消零写入且重开清空表单。
 * 单号：REQ-20261021-001
 * 方法：app.beginNewForm、app.js openModal/closeModal。
 */
test('SC-REQ-CREATE-01 新建面板打开取消与重开', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnNew').click();
  await expect(f.page.locator('#modalWrap')).toBeVisible();
  await expect(f.page.locator('#newProjBanner')).toContainText('project');
  await expect(f.page.locator('#fTitle')).toBeFocused();
  await f.page.locator('#fTitle').fill('未提交草稿');
  await f.page.locator('#modalCancel').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  await expect(f.page.locator('#btnNew')).toBeFocused();
  assert.equal(readItems(f).length, 0);
  await f.page.locator('#btnNew').click();
  await expect(f.page.locator('#fTitle')).toHaveValue('');
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator('#modalWrap')).toBeHidden();
});

/**
 * 编号：SC-REQ-CREATE-02
 * 场景：空白标题在前端拒绝。
 * 输入：标题仅为空格，点击创建并接受。
 * 预期：显示标题不能为空，不产生新建请求和条目。
 * 单号：REQ-20261021-001
 * 方法：items.createNewFormActions.submit。
 */
test('SC-REQ-CREATE-02 空白标题在前端拒绝', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill('   ');
  await f.page.locator('#fSubmitAccept').click();
  await expect(f.page.locator('#toast')).toContainText('标题不能为空');
  assert.equal(f.requests('POST', '/api/new').length, 0);
  assert.equal(readItems(f).length, 0);
});

/**
 * 编号：SC-REQ-CREATE-03
 * 场景：创建需求并持久化说明。
 * 输入：带空白标题和多行描述，普通创建。
 * 预期：归一输入，状态待接受，README 保留描述，产生内存 Git 留痕。
 * 单号：REQ-20261021-001
 * 方法：app.submitNew、items.submitNewItem、core.createItem。
 */
test('SC-REQ-CREATE-03 创建需求并持久化说明', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill('  新增需求  ');
  await f.page.locator('#fDesc').fill('  第一行\n第二行  ');
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  await expect(f.page.locator('#reqList')).toContainText('新增需求');
  const [created] = readItems(f);
  assert.equal(created.title, '新增需求');
  assert.equal(created.status, 'submitted');
  const readme = f.environment.fs.readTextFile(`${itemDirectory(created)}/README.md`);
  assert.match(readme, /第一行\n第二行/);
  assert.equal(f.requests('POST', '/api/new').length, 1);
  assert.ok(f.environment.git.log().some(entry => entry.subject.includes(created.id)));
});

/**
 * 编号：SC-REQ-CREATE-04
 * 场景：创建需求并接受。
 * 输入：完整需求标题，点击创建并接受。
 * 预期：一次请求直接 accepted，已接受档可找到，无额外状态请求。
 * 单号：REQ-20261021-001
 * 方法：items.createNewFormActions.submit、core.createItem。
 */
test('SC-REQ-CREATE-04 创建需求并接受', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill('一步接受需求');
  await f.page.locator('#fSubmitAccept').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  const [created] = readItems(f);
  assert.equal(created.status, 'accepted');
  assert.equal(f.requests('POST', `/api/item/${created.id}/status`).length, 0);
  await lane(f, 'accepted');
  await expect(row(f, created.id)).toContainText('一步接受需求');
});

/**
 * 编号：SC-REQ-CREATE-05
 * 场景：切换类型创建独立 Bug。
 * 输入：类型改为 Bug，填写现象并提交。
 * 预期：共用描述字段，生成独立 BUG 编号与 bugs 目录。
 * 单号：REQ-20261021-001
 * 方法：app.newFormPresentation、items.submitNewItem、core.createItem。
 */
test('SC-REQ-CREATE-05 切换类型创建独立 Bug', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fType').selectOption('bug');
  await expect(f.page.locator('#fDescLabel')).toHaveText('描述');
  await f.page.locator('#fTitle').fill('修复需求列表故障');
  await f.page.locator('#fDesc').fill('打开列表后发生故障。');
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  const [created] = readItems(f);
  assert.equal(created.type, 'bug');
  assert.match(created.id, /^BUG-/);
  assert.equal(created.parent, null);
  assert.match(f.environment.fs.readTextFile(`${itemDirectory(created)}/README.md`), /## 现象/);
});

/**
 * 编号：SC-REQ-CREATE-06
 * 场景：创建失败保留草稿并可重试。
 * 输入：首次 POST new 返回 503，第二次恢复。
 * 预期：显示错误、输入保留、按钮恢复，重试仅新增一条。
 * 单号：REQ-20261021-001
 * 方法：items.createNewFormActions.submit。
 */
test('SC-REQ-CREATE-06 创建失败保留草稿并可重试', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  f.environment.http.injectFault({ method: 'POST', path: '/api/new', status: 503, body: { error: '创建服务暂不可用' }, once: true });
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill('失败后重试');
  await f.page.locator('#fDesc').fill('必须保留描述');
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#toast')).toContainText('创建服务暂不可用');
  await expect(f.page.locator('#fTitle')).toHaveValue('失败后重试');
  await expect(f.page.locator('#fDesc')).toHaveValue('必须保留描述');
  assert.equal(readItems(f).length, 0);
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  assert.equal(readItems(f).length, 1);
  assert.equal(f.requests('POST', '/api/new').length, 2);
});

/**
 * 编号：SC-REQ-CREATE-07
 * 场景：创建在途禁用重复提交。
 * 输入：内存请求等待手动释放，重复触发表单提交。
 * 预期：按钮显示忙态，两次页面提交只产生一次写入。
 * 单号：REQ-20261021-001
 * 方法：items.createNewFormActions.submit 单飞。
 */
test('SC-REQ-CREATE-07 创建在途禁用重复提交', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  const gate = Promise.withResolvers();
  f.environment.http.injectFault({ method: 'POST', path: '/api/new', wait: gate.promise, once: true });
  try {
    await f.page.locator('#btnNew').click();
    await f.page.locator('#fTitle').fill('只创建一次');
    await f.page.locator('#fSubmit').click();
    await expect(f.page.locator('#fSubmit')).toBeDisabled();
    await expect(f.page.locator('#fSubmitAccept')).toBeDisabled();
    await f.page.locator('#newForm').dispatchEvent('submit');
    assert.equal(f.requests('POST', '/api/new').length, 1);
  } finally { gate.resolve(); }
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  assert.equal(readItems(f).length, 1);
});

/**
 * 编号：SC-REQ-CREATE-08
 * 场景：上传截图移除与预览。
 * 输入：上传一张 SVG、打开大图、Esc 关闭并移除。
 * 预期：预览可见，关闭仅影响预览；移除计数归零且无提交。
 * 单号：REQ-20261021-001
 * 方法：app.addShot/removeShot、app.js shotPreviewShow/Close。
 */
test('SC-REQ-CREATE-08 上传截图移除与预览', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fShotFile').setInputFiles(image);
  await expect(f.page.locator('#fShotCount')).toHaveText('1 / 9');
  await f.page.locator('[data-shot-view="0"]').click();
  await expect(f.page.locator('#shotPreview')).toBeVisible();
  await expect(f.page.locator('#shotPreviewName')).toHaveText('example.svg');
  await expect(f.page.locator('#shotPreviewBody img')).toBeVisible();
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator('#shotPreview')).toBeHidden();
  await expect(f.page.locator('#modalWrap')).toBeVisible();
  await f.page.getByRole('button', { name: '移除 example.svg', exact: true }).click();
  await expect(f.page.locator('#fShotCount')).toHaveText('0 / 9');
  assert.equal(f.requests('POST', '/api/new').length, 0);
});

/**
 * 编号：SC-REQ-CREATE-09
 * 场景：截图数量与类型大小校验。
 * 输入：依次选择 PDF、超过 8MB 的图片、10 张合法图片。
 * 预期：非法输入有错误且不加入，合法图片最多九张。
 * 单号：REQ-20261021-001
 * 方法：items.shotValidate、app.prepareShot。
 */
test('SC-REQ-CREATE-09 截图数量与类型大小校验', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fShotFile').setInputFiles({ name: 'document.pdf', mimeType: 'application/pdf', buffer: Buffer.from('pdf') });
  await expect(f.page.locator('#fShotError')).toContainText('仅支持');
  await expect(f.page.locator('#fShotCount')).toHaveText('0 / 9');
  await f.page.locator('#fShotFile').setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(8 * 1024 * 1024 + 1) });
  await expect(f.page.locator('#fShotError')).toContainText('超过 8MB');
  await f.page.locator('#fShotFile').setInputFiles(Array.from({ length: 10 }, (_, n) => ({ ...image, name: `shot-${n}.svg` })));
  await expect(f.page.locator('#fShotCount')).toHaveText('9 / 9');
  await expect(f.page.locator('#fShotError')).toContainText('最多 9 张');
});

/**
 * 编号：SC-REQ-CREATE-10
 * 场景：带截图创建并归档附件。
 * 输入：上传 SVG 并创建需求。
 * 预期：附件文件字节正确，README 有相对引用，描述页可显示真实附件。
 * 单号：REQ-20261021-001
 * 方法：items.itemAttachmentSupport、core.createItem、doc-view.linkupDocImages。
 */
test('SC-REQ-CREATE-10 带截图创建并归档附件', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill('带截图需求');
  await f.page.locator('#fShotFile').setInputFiles(image);
  await expect(f.page.locator('#fShotCount')).toHaveText('1 / 9');
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  const [created] = readItems(f);
  const directory = itemDirectory(created);
  const [attachment] = f.environment.fs.listDir(`${directory}/attachments`);
  assert.equal(f.environment.fs.readTextFile(`${directory}/attachments/${attachment}`), SVG);
  assert.match(f.environment.fs.readTextFile(`${directory}/README.md`), /attachments\//);
  await row(f, created.id).click();
  await f.page.locator('#drawer [data-tab="README.md"]').click();
  await expect(f.page.locator('#docView img')).toBeVisible();
});

/**
 * 编号：SC-REQ-CREATE-11
 * 场景：截图能力预检失败保留草稿。
 * 输入：附件探针返回未知接口，随后恢复再提交。
 * 预期：指引重启旧服务，不丢截图、不发创建；重试成功。
 * 单号：REQ-20261021-001
 * 方法：items.itemAttachmentSupport、items.createNewFormActions.submit。
 */
test('SC-REQ-CREATE-11 截图能力预检失败保留草稿', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  f.environment.http.injectFault({ method: 'GET', path: /\/api\/item\/[^/]+\/attachment\//, status: 404, body: { error: '未知接口：GET attachment' }, once: true });
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill('截图能力检测');
  await f.page.locator('#fShotFile').setInputFiles(image);
  await expect(f.page.locator('#fShotCount')).toHaveText('1 / 9');
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#toast')).toContainText('服务版本过旧');
  assert.equal(f.requests('POST', '/api/new').length, 0);
  await expect(f.page.locator('#fShotCount')).toHaveText('1 / 9');
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  assert.equal(readItems(f).length, 1);
});

/**
 * 编号：SC-REQ-CREATE-12
 * 场景：标题中的 HTML 按文字展示。
 * 输入：创建含标签样式文字的需求。
 * 预期：标题原样显示，不执行标签或发出标签内的请求。
 * 单号：REQ-20261021-001
 * 方法：app.js esc/reqRowEl、core.createItem。
 */
test('SC-REQ-CREATE-12 标题中的 HTML 按文字展示', { timeout: 30_000 }, async t => {
  const title = '<img src="https://unexpected.invalid/x">';
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill(title);
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  await expect(f.page.locator('#reqList .card-title')).toHaveText(title);
  await expect(f.page.locator('#reqList .card-title img')).toHaveCount(0);
  assert.equal(readItems(f)[0].title, title);
});

