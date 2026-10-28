// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { BOARD_ROOT  } from '../lite-board.mjs';
import { row, lane, SEL, drawerTab } from './req-selectors.mjs';
import { openReqBoard, readItems, itemDirectory, PROJECT_ROOT } from '../lite-board.mjs';
import { boardData, item } from '../lite-board.mjs';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="red"/></svg>';
const image = { name: 'example.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(SVG) };

/**
 * 编号：SC-REQ-CREATE-01
 * 场景：新建面板打开取消与重开。
 * 输入：
 * 【文件】已初始化看板（无条目）。
 * 【界面】① 点「新建」；② 填标题「未提交草稿」后点取消；③ 再点「新建」看表单；④ 按 Esc。
 * 预期：目标项目横幅明确、焦点进标题框；取消零写入；重开表单清空；Esc 可关闭。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-01 新建面板打开取消与重开', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.newButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeVisible();
  await expect(f.page.locator(SEL.newProjectBanner)).toContainText(PROJECT_ROOT);
  await expect(f.page.locator(SEL.newTitleInput)).toBeFocused();
  await f.page.locator(SEL.newTitleInput).fill('未提交草稿');
  await f.page.locator(SEL.newCancelButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  await expect(f.page.locator(SEL.newButton)).toBeFocused();
  assert.equal(readItems(f).length, 0);
  await f.page.locator(SEL.newButton).click();
  await expect(f.page.locator(SEL.newTitleInput)).toHaveValue('');
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
});

/**
 * 编号：SC-REQ-CREATE-02
 * 场景：空白标题在前端拒绝。
 * 输入：
 * 【文件】已初始化看板（无条目）。
 * 【界面】① 打开新建；② 标题只填空白字符；③ 点「创建并接受」。
 * 预期：toast「标题不能为空」；无新建 POST、无条目落盘（前端拦截，不依赖后端校验）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-02 空白标题在前端拒绝', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('   ');
  await f.page.locator(SEL.newSubmitAcceptButton).click();
  await expect(f.page.locator(SEL.toast)).toContainText('标题不能为空');
  assert.equal(f.requests('POST', '/api/new').length, 0);
  assert.equal(readItems(f).length, 0);
});

/**
 * 编号：SC-REQ-CREATE-03
 * 场景：创建需求并持久化说明。
 * 输入：
 * 【文件】已初始化看板（无条目）。
 * 【界面】① 打开新建；② 标题填「  新增需求  」、描述填「  第一行\n第二行  」（均带空格与
 *   换行）；③ 点「创建」。
 * 预期：标题/描述归一（去首尾空白、保留内部换行）；条目状态待接受；README 描述节含两行
 *   改动；恰一次 POST；内存 Git 生成含单号的创建留痕提交。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-03 创建需求并持久化说明', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('  新增需求  ');
  await f.page.locator(SEL.newDescInput).fill('  第一行\n第二行  ');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  await expect(f.page.locator(SEL.reqList)).toContainText('新增需求');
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
 * 输入：
 * 【文件】已初始化看板（无条目）。
 * 【界面】① 打开新建；② 填标题「一步接受需求」；③ 点「创建并接受」。
 * 预期：单次请求直接落盘 accepted（无额外状态 POST）；已接受档列表可见该条目。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-04 创建需求并接受', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('一步接受需求');
  await f.page.locator(SEL.newSubmitAcceptButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  const [created] = readItems(f);
  assert.equal(created.status, 'accepted');
  assert.equal(f.requests('POST', `/api/item/${created.id}/status`).length, 0);
  await lane(f, 'accepted');
  await expect(row(f, created.id)).toContainText('一步接受需求');
});

/**
 * 编号：SC-REQ-CREATE-05
 * 场景：切换类型创建独立 Bug。
 * 输入：
 * 【文件】已初始化看板（无条目）。
 * 【界面】① 打开新建；② 类型切「Bug」（描述标签变为「描述」）；③ 填标题与现象描述，
 *   点「创建」。
 * 预期：生成独立 BUG- 编号（非从属、parent=null）；条目目录落在 bugs/ 下，README 用
 *   「## 现象」节。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-05 切换类型创建独立 Bug', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTypeSelect).selectOption('bug');
  await expect(f.page.locator(SEL.newDescLabel)).toHaveText('描述');
  await f.page.locator(SEL.newTitleInput).fill('修复需求列表故障');
  await f.page.locator(SEL.newDescInput).fill('打开列表后发生故障。');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  const [created] = readItems(f);
  assert.equal(created.type, 'bug');
  assert.match(created.id, /^BUG-/);
  assert.equal(created.parent, null);
  assert.match(f.environment.fs.readTextFile(`${itemDirectory(created)}/README.md`), /## 现象/);
});

/**
 * 编号：SC-REQ-CREATE-06
 * 场景：创建失败保留草稿并可重试。
 * 输入：
 * 【文件】已初始化看板（无条目）；注入一次性故障（POST /api/new 返回 503「创建服务暂不可用」）。
 * 【界面】① 打开新建，填标题「失败后重试」、描述「必须保留描述」，点创建（失败）；② 再点创建。
 * 预期：失败 toast 可见、标题描述草稿保留、零条目；重试后面板关闭、恰一条落盘、共 2 次 POST。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-06 创建失败保留草稿并可重试', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.environment.http.injectFault({ method: 'POST', path: '/api/new', status: 503, body: { error: '创建服务暂不可用' }, once: true });
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('失败后重试');
  await f.page.locator(SEL.newDescInput).fill('必须保留描述');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.toast)).toContainText('创建服务暂不可用');
  await expect(f.page.locator(SEL.newTitleInput)).toHaveValue('失败后重试');
  await expect(f.page.locator(SEL.newDescInput)).toHaveValue('必须保留描述');
  assert.equal(readItems(f).length, 0);
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  assert.equal(readItems(f).length, 1);
  assert.equal(f.requests('POST', '/api/new').length, 2);
});

/**
 * 编号：SC-REQ-CREATE-07
 * 场景：创建在途禁用重复提交。
 * 输入：
 * 【文件】已初始化看板（无条目）；POST /api/new 被闸门挂起（在途不返回）。
 * 【界面】① 打开新建填标题「只创建一次」点创建；② 按钮忙态下 dispatchEvent 强制再提交。
 * 预期：两个提交按钮均禁用；强制提交不产生第二个 POST；放行后正常创建一条。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-07 创建在途禁用重复提交', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/new', wait: gate.promise, once: true });
  try {
    await f.page.locator(SEL.newButton).click();
    await f.page.locator(SEL.newTitleInput).fill('只创建一次');
    await f.page.locator(SEL.newSubmitButton).click();
    await expect(f.page.locator(SEL.newSubmitButton)).toBeDisabled();
    await expect(f.page.locator(SEL.newSubmitAcceptButton)).toBeDisabled();
    await f.page.locator(SEL.newForm).dispatchEvent('submit');
    await expect.poll(() => f.requests('POST', '/api/new').length).toBe(1);
  } finally { gate.resolve(); }
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  assert.equal(readItems(f).length, 1);
});

/**
 * 编号：SC-REQ-CREATE-08
 * 场景：上传截图移除与预览。
 * 输入：
 * 【文件】已初始化看板（无条目）；用例内构造 40×40 红色 SVG 图片一张。
 * 【界面】① 打开新建上传该 SVG（计数 1/9）；② 点缩略图打开大图预览；③ Esc 关闭预览；
 *   ④ 点「移除 example.svg」。
 * 预期：预览显示文件名与图像；关闭预览只影响预览层（新建面板仍在）；移除后计数 0/9、
 *   全程无创建 POST。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-08 上传截图移除与预览', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.shotFileInput).setInputFiles(image);
  await expect(f.page.locator(SEL.shotCount)).toHaveText('1 / 9');
  await f.page.locator('[data-shot-view="0"]').click();
  await expect(f.page.locator(SEL.shotPreview)).toBeVisible();
  await expect(f.page.locator(SEL.shotPreviewName)).toHaveText('example.svg');
  await expect(f.page.locator(SEL.shotPreviewImage)).toBeVisible();
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator(SEL.shotPreview)).toBeHidden();
  await expect(f.page.locator(SEL.newModal)).toBeVisible();
  await f.page.getByRole('button', { name: '移除 example.svg', exact: true }).click();
  await expect(f.page.locator(SEL.shotCount)).toHaveText('0 / 9');
  assert.equal(f.requests('POST', '/api/new').length, 0);
});

/**
 * 编号：SC-REQ-CREATE-09
 * 场景：截图数量与类型大小校验。
 * 输入：
 * 【文件】已初始化看板（无条目）；用例内构造三种输入：PDF 文件、超 8MB 的 PNG、
 *   10 张合法 SVG。
 * 【界面】打开新建后依次选择三组文件，观察错误与计数。
 * 预期：PDF 被拒（仅支持图片）；超 8MB 被拒；第 10 张被拒（最多 9 张）——非法输入均不加入。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-09 截图数量与类型大小校验', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.shotFileInput).setInputFiles({ name: 'document.pdf', mimeType: 'application/pdf', buffer: Buffer.from('pdf') });
  await expect(f.page.locator(SEL.shotError)).toContainText('仅支持');
  await expect(f.page.locator(SEL.shotCount)).toHaveText('0 / 9');
  await f.page.locator(SEL.shotFileInput).setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(8 * 1024 * 1024 + 1) });
  await expect(f.page.locator(SEL.shotError)).toContainText('超过 8MB');
  await f.page.locator(SEL.shotFileInput).setInputFiles(Array.from({ length: 10 }, (_, n) => ({ ...image, name: `shot-${n}.svg` })));
  await expect(f.page.locator(SEL.shotCount)).toHaveText('9 / 9');
  await expect(f.page.locator(SEL.shotError)).toContainText('最多 9 张');
});

/**
 * 编号：SC-REQ-CREATE-10
 * 场景：带截图创建并归档附件。
 * 输入：
 * 【文件】已初始化看板（无条目）；用例内构造 40×40 红色 SVG 一张。
 * 【界面】① 打开新建填标题「带截图需求」；② 上传 SVG（1/9）；③ 点创建；④ 打开新条目详情
 *   切 README 页签。
 * 预期：附件按字节原样归档到条目 attachments/；README 写入 attachments/ 相对引用；
 *   文档页真实渲染出图片。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-10 带截图创建并归档附件', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('带截图需求');
  await f.page.locator(SEL.shotFileInput).setInputFiles(image);
  await expect(f.page.locator(SEL.shotCount)).toHaveText('1 / 9');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  const [created] = readItems(f);
  const directory = itemDirectory(created);
  const [attachment] = f.environment.fs.listDir(`${directory}/attachments`);
  assert.equal(f.environment.fs.readTextFile(`${directory}/attachments/${attachment}`), SVG);
  assert.match(f.environment.fs.readTextFile(`${directory}/README.md`), /attachments\//);
  await row(f, created.id).click();
  await f.page.locator(drawerTab('README.md')).click();
  await expect(f.page.locator(SEL.docImage)).toBeVisible();
});

/**
 * 编号：SC-REQ-CREATE-11
 * 场景：截图能力预检失败保留草稿。
 * 输入：
 * 【文件】已初始化看板（无条目）；注入一次性故障——附件能力探针 GET 返回 404「未知接口」
 *   （模拟旧版服务无截图能力）。
 * 【界面】① 打开新建填标题「截图能力检测」、上传 SVG（1/9）；② 点创建（预检失败）；
 *   ③ 故障消失后再点创建。
 * 预期：失败提示指引「服务版本过旧」需重启；草稿与截图保留、零创建 POST；重试创建成功。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-11 截图能力预检失败保留草稿', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.environment.http.injectFault({ method: 'GET', path: /\/api\/item\/[^/]+\/attachment\//, status: 404, body: { error: '未知接口：GET attachment' }, once: true });
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('截图能力检测');
  await f.page.locator(SEL.shotFileInput).setInputFiles(image);
  await expect(f.page.locator(SEL.shotCount)).toHaveText('1 / 9');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.toast)).toContainText('服务版本过旧');
  assert.equal(f.requests('POST', '/api/new').length, 0);
  await expect(f.page.locator(SEL.shotCount)).toHaveText('1 / 9');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  assert.equal(readItems(f).length, 1);
});

/**
 * 编号：SC-REQ-CREATE-12
 * 场景：标题中的 HTML 按文字展示。
 * 输入：
 * 【文件】已初始化看板（无条目）。
 * 【界面】① 打开新建；② 标题填 <img src="https://unexpected.invalid/x"> 并创建。
 * 预期：列表标题按纯文字原样显示（含尖括号）；不渲染 img 元素、不发出标签内资源请求。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-CREATE-12 标题中的 HTML 按文字展示', { timeout: 30_000 }, async t => {
  const title = '<img src="https://unexpected.invalid/x">';
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill(title);
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  await expect(f.page.locator(SEL.cardTitle)).toHaveText(title);
  await expect(f.page.locator(SEL.cardTitleImage)).toHaveCount(0);
  assert.equal(readItems(f)[0].title, title);
});

