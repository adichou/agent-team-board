import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_boardData, i_itemDirectory, i_openReqBoard, i_readItems } from '../../lib/lite-board.mjs';
import { i_SEL, i_row } from '../../lib/req-selectors.mjs';

// 上限旋钮（REQ-20261208-006）：本文件进程级把上限调到 2000 字节（模块加载期、装配服务前写入，
// 收尾恢复原值）——三条用例的小体积输入即可覆盖「未超限受理 / 总量超限拒绝 / 描述超限拒绝」
// 的同一代码路径，不再传递多 MiB 大文件；默认 12 MiB 口径由 body-limit-default-req-20261208-006
// 边界用例守护（不设该变量时 12 MiB+1 被拒、12 MiB−1 受理）。
const f_originalLimit = process.env.ATB_BODY_LIMIT_BYTES;
after(() => {
  if (f_originalLimit === undefined) delete process.env.ATB_BODY_LIMIT_BYTES; else process.env.ATB_BODY_LIMIT_BYTES = f_originalLimit;
});
process.env.ATB_BODY_LIMIT_BYTES = '2000';

const f_svgFile = (name, size) => {
  const head = '<svg xmlns="http://www.w3.org/2000/svg"><!--';
  const tail = '--></svg>';
  return { name, mimeType: 'image/svg+xml', buffer: Buffer.from(head + 'x'.repeat(size - head.length - tail.length) + tail) };
};

/**
 * 场景：页面新建需求并提交未超上限的合法截图。
 * 输入：【文件】空看板；【界面】上传 600 字节 SVG 截图并创建需求。
 * 预期：需求创建成功，截图按原字节归档并可在页面重读。
 * 单号：BUG-20260907-004；REQ-20261031-004；REQ-20261208-006 迁移输入口径——上限旋钮
 *       （ATB_BODY_LIMIT_BYTES=2000，模块加载期写入）使小体积截图即可走同一创建路径，
 *       断言不变（ REQ-20261208-006 既有用例影响表）。
 */
test('页面可创建携带大截图的需求', { timeout: 120000 }, async function test_页面可创建携带大截图的需求(t) {
  // 输入：【文件】空看板；【界面】上传 600 字节 SVG 截图并创建需求（内嵌后远低于 2000 字节旋钮）。
  const f = await i_openReqBoard(t, i_boardData());
  const image = f_svgFile('large.svg', 600);
  assert.equal(i_readItems(f).length, 0, '初始看板应为空');
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('大截图需求');
  await f.page.locator(i_SEL.shotFileInput).setInputFiles(image);
  await expect(f.page.locator(i_SEL.shotCount), "页面可创建携带大截图的需求：f.page.locator(t_SEL.shotCount)").toHaveText('1 / 9', { timeout: 30000 });
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "页面可创建携带大截图的需求：f.page.locator(t_SEL.newModal)").toBeHidden({ timeout: 60000 });
  const items = i_readItems(f);
  assert.equal(items.length, 1, '应创建一条需求');
  const attachmentDir = `${i_itemDirectory(items[0])}/attachments`;
  const [name] = f.environment.fs.listDir(attachmentDir);
  assert.deepEqual(liteFs.readFileSync(`${attachmentDir}/${name}`), image.buffer, '截图应按原字节归档');
  await f.page.reload();
  await expect(i_row(f, items[0].id), "页面可创建携带大截图的需求：t_row(f, items[0].id)").toContainText('大截图需求');
  assert.equal(i_readItems(f).length, 1, '重读不能重复创建需求');
});

/**
 * 场景：页面提交两张各自合法但请求体总量超限的截图，移除一张后重试。
 * 输入：【文件】空看板；【界面】上传两张各 1100 字节 SVG（内嵌后总量超过 2000 字节旋钮、
 *       单张低于旋钮），提交失败后移除第二张并重试。
 * 预期：页面显示请求体过大并保留草稿，未创建条目；重试成功且只归档保留的截图。
 * 单号：BUG-20260907-004；REQ-20261031-004；REQ-20261208-006 迁移输入口径——上限旋钮
 *       使小体积截图即可覆盖总量超限路径，断言不变（REQ-20261208-006 既有用例影响表）。
 */
test('页面截图总量超限后可修改草稿重试', { timeout: 180000 }, async function test_页面截图总量超限后可修改草稿重试(t) {
  // 输入：【文件】空看板；【界面】上传两张各 1100 字节 SVG，提交失败后移除第二张并重试。
  const f = await i_openReqBoard(t, i_boardData());
  const first = f_svgFile('first.svg', 1100);
  const second = f_svgFile('second.svg', 1100);
  assert.equal(i_readItems(f).length, 0, '初始看板应为空');
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('截图超限重试');
  await f.page.locator(i_SEL.shotFileInput).setInputFiles([first, second]);
  await expect(f.page.locator(i_SEL.shotCount), "页面截图总量超限后可修改草稿重试：f.page.locator(t_SEL.shotCount)").toHaveText('2 / 9', { timeout: 60000 });
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.toast), "页面截图总量超限后可修改草稿重试：f.page.locator(t_SEL.toast)").toContainText('请求体过大', { timeout: 60000 });
  await expect(f.page.locator(i_SEL.newModal), "页面截图总量超限后可修改草稿重试：f.page.locator(t_SEL.newModal)").toBeVisible();
  await expect(f.page.locator(i_SEL.newTitleInput), "页面截图总量超限后可修改草稿重试：f.page.locator(t_SEL.newTitleInput)").toHaveValue('截图超限重试');
  await expect(f.page.locator(i_SEL.shotCount), "页面截图总量超限后可修改草稿重试：f.page.locator(t_SEL.shotCount)").toHaveText('2 / 9');
  assert.equal(i_readItems(f).length, 0, '超限不能创建需求');
  await f.page.getByRole('button', { name: '移除 second.svg', exact: true }).click();
  await expect(f.page.locator(i_SEL.shotCount), "页面截图总量超限后可修改草稿重试：f.page.locator(t_SEL.shotCount)").toHaveText('1 / 9');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "页面截图总量超限后可修改草稿重试：f.page.locator(t_SEL.newModal)").toBeHidden({ timeout: 60000 });
  const items = i_readItems(f);
  assert.equal(items.length, 1, '重试应恰好创建一条需求');
  const attachmentDir = `${i_itemDirectory(items[0])}/attachments`;
  const names = f.environment.fs.listDir(attachmentDir);
  assert.equal(names.length, 1, '只应归档保留的截图');
  assert.deepEqual(liteFs.readFileSync(`${attachmentDir}/${names[0]}`), first.buffer, '保留的截图应按原字节归档');
  await f.page.reload();
  await expect(i_row(f, items[0].id), "页面截图总量超限后可修改草稿重试：t_row(f, items[0].id)").toContainText('截图超限重试');
  assert.equal(i_readItems(f).length, 1, '重读不能重复创建需求');
});

/**
 * 场景：页面提交超过请求体上限的需求描述，缩短描述后重新提交。
 * 输入：【文件】空看板；【界面】输入 UTF-8 编码超过 2000 字节旋钮的描述并提交，失败后改为
 *       短描述重试。
 * 预期：页面显示请求体过大、保留草稿且无条目；重试成功并持久化短描述。
 * 单号：BUG-20260907-004；REQ-20261031-004；REQ-20261208-006 迁移输入口径——上限旋钮
 *       使小体积描述即可覆盖描述超限路径，断言不变（REQ-20261208-006 既有用例影响表）。
 */
test('页面描述超限后可修改草稿重试', { timeout: 180000 }, async function test_页面描述超限后可修改草稿重试(t) {
  // 输入：【文件】空看板；【界面】输入 UTF-8 编码超过 2000 字节旋钮的描述并提交，失败后改为短描述重试。
  const f = await i_openReqBoard(t, i_boardData());
  const count = 600;
  assert.equal(i_readItems(f).length, 0, '初始看板应为空');
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('长描述重试');
  await f.page.locator(i_SEL.newDescInput).evaluate((el, count) => {
    el.value = '😀'.repeat(count);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, count);
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.toast), "页面描述超限后可修改草稿重试：f.page.locator(t_SEL.toast)").toContainText('请求体过大', { timeout: 60000 });
  await expect(f.page.locator(i_SEL.newModal), "页面描述超限后可修改草稿重试：f.page.locator(t_SEL.newModal)").toBeVisible();
  assert.equal(await f.page.locator(i_SEL.newDescInput).evaluate(el => el.value.length), count * 2, '超限应保留描述草稿');
  assert.equal(i_readItems(f).length, 0, '超限不能创建需求');
  await f.page.locator(i_SEL.newDescInput).fill('缩短后的描述');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "页面描述超限后可修改草稿重试：f.page.locator(t_SEL.newModal)").toBeHidden({ timeout: 60000 });
  const items = i_readItems(f);
  assert.equal(items.length, 1, '重试应恰好创建一条需求');
  assert.match(f.environment.fs.readTextFile(`${i_itemDirectory(items[0])}/README.md`), /缩短后的描述/, '应持久化修改后的描述');
  await f.page.reload();
  await expect(i_row(f, items[0].id), "页面描述超限后可修改草稿重试：t_row(f, items[0].id)").toContainText('长描述重试');
  assert.equal(i_readItems(f).length, 1, '重读不能重复创建需求');
});
