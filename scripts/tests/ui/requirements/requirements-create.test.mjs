// 需求页新建创建（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：新建面板打开/取消/重开、空白标题前端拦截、创建归一
// 持久化与创建并接受、切类型创建独立 Bug、创建失败保留草稿重试、在途禁用重复提交、截图上传
// 预览与移除、数量/类型/大小校验、带截图归档附件、截图能力预检失败保草稿、标题 HTML 文字展示。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_REGISTRY_FILE } from '../../lib/lite-board.mjs';
import { i_row, i_rowAcceptOf, i_lane, i_openItem, i_SEL, i_drawerTab } from '../../lib/req-selectors.mjs';
import { i_openReqBoard, i_readItems, i_readState, i_itemDirectory, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_boardData, i_item } from '../../lib/lite-board.mjs';
const f_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="red"/></svg>';
const f_image = { name: 'example.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(f_SVG) };

/** 场景：新建面板打开聚焦，目标项目横幅全程常驻（短名 + 完整路径 + 「将创建到项目」），取消零写入、重开清空表单、Esc 可关闭。
 * 输入：【界面】已初始化看板点「新建」打开面板，填标题后点取消，再点「新建」重开，按 Esc。
 * 预期：面板打开焦点进标题框、目标项目横幅常驻（短名 + 完整路径 + 「将创建到项目」）；取消零
 * 写入、焦点回新建按钮；重开表单清空；Esc 可关闭。
 * 单号：REQ-20261021-001；REQ-20260930-006（来源 req-20260930-006.test.mjs）。 */
test('SC-REQ-CREATE-01 新建面板打开取消与重开', async function test_SC_REQ_CREATE_01_新建面板打开取消与重开(t) {
  // 输入：已初始化看板（无条目）
  const f = await i_openReqBoard(t, i_boardData());
  // 输入：① 点「新建」
  await f.page.locator(i_SEL.newButton).click();
  // 预期 1：面板可见、目标项目横幅明确（短名与完整路径同显、提交可用）、焦点进标题框
  await expect(f.page.locator(i_SEL.newModal), "面板可见、目标项目横幅明确（短名与完整路径同显、提交可用）、焦点进标题框：f.page.locator(t_SEL.newModal)").toBeVisible();
  await expect(f.page.locator(i_SEL.newProjectBanner), "面板可见、目标项目横幅明确（短名与完整路径同显、提交可用）、焦点进标题框：f.page.locator(t_SEL.newProjectBanner)").toContainText(i_PROJECT_ROOT);
  await expect(f.page.locator('#newProjBanner .proj-banner-cap'), "面板可见、目标项目横幅明确（短名与完整路径同显、提交可用）、焦点进标题框：f.page.locator('#newProjBanner .proj-banner-cap')").toHaveText('将创建到项目');
  await expect(f.page.locator('#newProjBanner .proj-banner-name'), "面板可见、目标项目横幅明确（短名与完整路径同显、提交可用）、焦点进标题框：f.page.locator('#newProjBanner .proj-banner-name')").toBeVisible();
  await expect(f.page.locator('#newProjBanner .proj-banner-path'), "面板可见、目标项目横幅明确（短名与完整路径同显、提交可用）、焦点进标题框：f.page.locator('#newProjBanner .proj-banner-path')").toHaveText(i_PROJECT_ROOT);
  await expect(f.page.locator(i_SEL.newSubmitButton), "面板可见、目标项目横幅明确（短名与完整路径同显、提交可用）、焦点进标题框：f.page.locator(t_SEL.newSubmitButton)").toBeEnabled();
  await expect(f.page.locator(i_SEL.newTitleInput), "面板可见、目标项目横幅明确（短名与完整路径同显、提交可用）、焦点进标题框：f.page.locator(t_SEL.newTitleInput)").toBeFocused();
  // 输入：② 填标题「未提交草稿」后点取消
  await f.page.locator(i_SEL.newTitleInput).fill('未提交草稿');
  await f.page.locator(i_SEL.newCancelButton).click();
  // 预期 2：取消后面板关闭、焦点回新建按钮、零写入
  await expect(f.page.locator(i_SEL.newModal), "取消后面板关闭、焦点回新建按钮、零写入：f.page.locator(t_SEL.newModal)").toBeHidden();
  await expect(f.page.locator(i_SEL.newButton), "取消后面板关闭、焦点回新建按钮、零写入：f.page.locator(t_SEL.newButton)").toBeFocused();
  assert.equal(i_readItems(f).length, 0, '新建面板打开取消与重开');
  // 输入：③ 再点「新建」看表单
  await f.page.locator(i_SEL.newButton).click();
  // 预期 3：重开表单清空
  await expect(f.page.locator(i_SEL.newTitleInput), "重开表单清空：f.page.locator(t_SEL.newTitleInput)").toHaveValue('');
  // 输入：④ 按 Esc
  await f.page.keyboard.press('Escape');
  // 预期 4：Esc 可关闭面板
  await expect(f.page.locator(i_SEL.newModal), "Esc 可关闭面板：f.page.locator(t_SEL.newModal)").toBeHidden();
});

/** 场景：空白标题由前端拦截提示，不发出新建请求也不落盘。
 * 输入：【界面】打开新建面板，标题只填空白字符，点「创建并接受」。
 * 预期：toast「标题不能为空」；无新建 POST、无条目落盘（前端拦截，不依赖后端校验）。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-CREATE-02 空白标题在前端拒绝', async function test_SC_REQ_CREATE_02_空白标题在前端拒绝(t) {
  // 输入：已初始化看板（无条目）；① 打开新建；② 标题只填空白字符；③ 点「创建并接受」
  const f = await i_openReqBoard(t, i_boardData());
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('   ');
  await f.page.locator(i_SEL.newSubmitAcceptButton).click();
  // 预期 1：toast「标题不能为空」
  await expect(f.page.locator(i_SEL.toast), "toast「标题不能为空」：f.page.locator(t_SEL.toast)").toContainText('标题不能为空');
  // 预期 2：无新建 POST、无条目落盘（前端拦截，不依赖后端校验）
  assert.equal(f.requests('POST', '/api/new').length, 0, '无新建 POST、无条目落盘（前端拦截，不依赖后端校验）');
  assert.equal(i_readItems(f).length, 0, '空白标题在前端拒绝');
});

/** 场景：创建需求时标题与描述归一持久化，恰一次 POST 并生成含单号的创建留痕提交。
 * 输入：【界面】打开新建，标题填「  新增需求  」、描述填带空格与换行的两行文本，点「创建」。
 * 预期：面板关闭、列表可见新条目；标题/描述归一（去首尾空白、保留内部换行）、状态待接受；
 * README 描述节含两行改动；恰一次 POST 且生成含单号的创建留痕提交。
 * 单号：REQ-20261021-001；REQ-20260908-017（来源 new-item-nav.test.mjs）。 */
test('SC-REQ-CREATE-03 创建需求并持久化说明', async function test_SC_REQ_CREATE_03_创建需求并持久化说明(t) {
  // 输入：已初始化看板（无条目）；① 打开新建；② 标题填「  新增需求  」、描述填「  第一行\n第二行  」
  //（均带空格与换行）；③ 点「创建」
  const f = await i_openReqBoard(t, i_boardData());
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('  新增需求  ');
  await f.page.locator(i_SEL.newDescInput).fill('  第一行\n第二行  ');
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 1：面板关闭、列表可见新条目，标题/描述归一（去首尾空白、保留内部换行）、状态待接受
  await expect(f.page.locator(i_SEL.newModal), "面板关闭、列表可见新条目，标题/描述归一（去首尾空白、保留内部换行）、状态待接受：f.page.locator(t_SEL.newModal)").toBeHidden();
  await expect(f.page.locator(i_SEL.reqList), "面板关闭、列表可见新条目，标题/描述归一（去首尾空白、保留内部换行）、状态待接受：f.page.locator(t_SEL.reqList)").toContainText('新增需求');
  const [created] = i_readItems(f);
  assert.equal(created.title, '新增需求', '创建需求并持久化说明');
  assert.equal(created.status, 'submitted', '创建需求并持久化说明');
  // 预期 2：README 描述节含两行改动
  const readme = f.environment.fs.readTextFile(`${i_itemDirectory(created)}/README.md`);
  assert.match(readme, /第一行\n第二行/, '创建需求并持久化说明');
  // 预期 3：恰一次 POST，内存 Git 生成含单号的创建留痕提交
  assert.equal(f.requests('POST', '/api/new').length, 1, '恰一次 POST，内存 Git 生成含单号的创建留痕提交');
  assert.ok(f.environment.git.i_log().some(entry => entry.subject.includes(created.id)), '创建需求并持久化说明');
});

/** 场景：「创建并接受」单次请求直接落盘 accepted，无需额外状态 POST。
 * 输入：【界面】打开新建填标题「一步接受需求」，点「创建并接受」。
 * 预期：单次请求直接落盘 accepted（无额外状态 POST）；已接受档列表可见该条目。
 * 单号：REQ-20261021-001；REQ-20260910-015（来源 create-accept-ui-20260910-015.test.mjs）。 */
test('SC-REQ-CREATE-04 创建需求并接受', async function test_SC_REQ_CREATE_04_创建需求并接受(t) {
  // 输入：已初始化看板（无条目）；① 打开新建；② 填标题「一步接受需求」；③ 点「创建并接受」
  const f = await i_openReqBoard(t, i_boardData());
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('一步接受需求');
  await f.page.locator(i_SEL.newSubmitAcceptButton).click();
  // 预期 1：单次请求直接落盘 accepted（无额外状态 POST）
  await expect(f.page.locator(i_SEL.newModal), "单次请求直接落盘 accepted（无额外状态 POST）：f.page.locator(t_SEL.newModal)").toBeHidden();
  const [created] = i_readItems(f);
  assert.equal(created.status, 'accepted', '创建需求并接受');
  assert.equal(f.requests('POST', `/api/item/${created.id}/status`).length, 0, '创建需求并接受');
  // 输入：切「已接受」档看列表
  await i_lane(f, 'accepted');
  // 预期 2：已接受档列表可见该条目
  await expect(i_row(f, created.id), "已接受档列表可见该条目：t_row(f, created.id)").toContainText('一步接受需求');
});

/** 场景：切类型创建独立 Bug——BUG- 编号、parent 为空、目录在 bugs/、README 用「## 现象」。
 * 输入：【界面】打开新建把类型切「Bug」（描述标签变「描述」、无归属需求下拉），填标题与现象
 * 描述点「创建」；另开 moveBug 归属的存量 Bug（parent 非空）核对读取。
 * 预期：生成独立 BUG- 编号（parent=null）、提交不夹带归属需求；条目目录落 bugs/、README 用
 * 「## 现象」节；存量归属 Bug 仍可正常读取整理。
 * 单号：REQ-20261021-001；REQ-20260908-009（来源 bug-standalone-origin.test.mjs）。 */
test('SC-REQ-CREATE-05 切换类型创建独立 Bug', async function test_SC_REQ_CREATE_05_切换类型创建独立_Bug(t) {
  // 输入：已初始化看板（无条目）；① 打开新建；② 类型切「Bug」；③ 填标题与现象描述，点「创建」
  const f = await i_openReqBoard(t, i_boardData());
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTypeSelect).selectOption('bug');
  // 预期 1：类型切换后描述标签变为「描述」
  await expect(f.page.locator(i_SEL.newDescLabel), "类型切换后描述标签变为「描述」：f.page.locator(t_SEL.newDescLabel)").toHaveText('描述');
  // 预期 1b：新建表单无「归属需求」下拉（Bug 一律独立创建，不提交 parent）
  await expect(f.page.locator('#fParent, [name="fParent"]'), "新建表单无「归属需求」下拉（Bug 一律独立创建，不提交 parent）：f.page.locator('#fParent, [name=\"fParent\"]')").toHaveCount(0);
  await f.page.locator(i_SEL.newTitleInput).fill('修复需求列表故障');
  await f.page.locator(i_SEL.newDescInput).fill('打开列表后发生故障。');
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 2：生成独立 BUG- 编号（非从属、parent=null）
  await expect(f.page.locator(i_SEL.newModal), "生成独立 BUG- 编号（非从属、parent=null）：f.page.locator(t_SEL.newModal)").toBeHidden();
  const [created] = i_readItems(f);
  assert.equal(created.type, 'bug', '切换类型创建独立 Bug');
  assert.match(created.id, /^BUG-/, '切换类型创建独立 Bug');
  assert.equal(created.parent, null, '切换类型创建独立 Bug');
  const creates = f.requests('POST', '/api/new');
  assert.equal(creates.length, 1, '页面创建独立 Bug 只提交一次');
  assert.equal(Object.hasOwn(JSON.parse(creates[0].body), 'parent'), false, '页面提交不得夹带归属需求');
  // 预期 3：条目目录落在 bugs/ 下，README 用「## 现象」节
  assert.match(f.environment.fs.readTextFile(`${i_itemDirectory(created)}/README.md`), /## 现象/, '条目目录落在 bugs/ 下，README 用「## 现象」节');
  // 预期 4：moveBug 归属的存量 Bug（parent 非空）仍可正常读取整理
  const legacy = i_item(2, { id: 'BUG-20260901-001', type: 'bug', parent: 'REQ-20260901-002', title: '存量归属 Bug' });
  const f2 = await i_openReqBoard(t, i_boardData({ items: [legacy] }));
  await expect(i_row(f2, legacy.id), "moveBug 归属的存量 Bug（parent 非空）仍可正常读取整理：t_row(f2, legacy.id)").toBeVisible();
  await i_openItem(f2, legacy.id);
  await expect(f2.page.locator(i_SEL.drawerInfoPane), "moveBug 归属的存量 Bug（parent 非空）仍可正常读取整理：f2.page.locator(t_SEL.drawerInfoPane)").toContainText('REQ-20260901-002');
});

/** 场景：创建失败 toast 报错并保留标题描述草稿，重试成功恰一条落盘。
 * 输入：【接口】POST /api/new 首次注入 503 故障；【界面】填标题「失败后重试」、描述「必须保留
 * 描述」点创建，失败后再点创建重试。
 * 预期：失败 toast 可见、标题描述草稿保留、零条目；重试后恰一条落盘、共 2 次 POST。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-CREATE-06 创建失败保留草稿并可重试', async function test_SC_REQ_CREATE_06_创建失败保留草稿并可重试(t) {
  // 输入：已初始化看板（无条目）；① 注入一次性故障（POST /api/new 返回 503「创建服务暂不可用」）
  const f = await i_openReqBoard(t, i_boardData());
  await f.environment.http.injectFault({ method: 'POST', path: '/api/new', status: 503, body: { error: '创建服务暂不可用' }, once: true });
  // 输入：② 打开新建，填标题「失败后重试」、描述「必须保留描述」，点创建（失败）
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('失败后重试');
  await f.page.locator(i_SEL.newDescInput).fill('必须保留描述');
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 1：失败 toast 可见、标题描述草稿保留、零条目
  await expect(f.page.locator(i_SEL.toast), "失败 toast 可见、标题描述草稿保留、零条目：f.page.locator(t_SEL.toast)").toContainText('创建服务暂不可用');
  await expect(f.page.locator(i_SEL.newTitleInput), "失败 toast 可见、标题描述草稿保留、零条目：f.page.locator(t_SEL.newTitleInput)").toHaveValue('失败后重试');
  await expect(f.page.locator(i_SEL.newDescInput), "失败 toast 可见、标题描述草稿保留、零条目：f.page.locator(t_SEL.newDescInput)").toHaveValue('必须保留描述');
  assert.equal(i_readItems(f).length, 0, '创建失败保留草稿并可重试');
  // 输入：③ 再点创建（重试）
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 2：重试后面板关闭、恰一条落盘、共 2 次 POST
  await expect(f.page.locator(i_SEL.newModal), "重试后面板关闭、恰一条落盘、共 2 次 POST：f.page.locator(t_SEL.newModal)").toBeHidden();
  assert.equal(i_readItems(f).length, 1, '创建失败保留草稿并可重试');
  assert.equal(f.requests('POST', '/api/new').length, 2, '创建失败保留草稿并可重试');
});

/** 场景：创建在途时两个提交按钮均禁用，强制提交不产生第二个请求，放行后正常创建。
 * 输入：【接口】POST /api/new 被闸门挂起；【界面】填带首尾空白的标题点创建，忙态下强制再提交
 * 表单，放行闸门。
 * 预期：两个提交按钮均禁用；强制提交不产生第二个 POST；放行后正常创建且标题归一去空白；请求
 * 绑定发起时的目标项目（project 参数不漂移）。
 * 单号：REQ-20261021-001；REQ-20260910-015（来源 create-accept-ui-20260910-015.test.mjs）；
 * REQ-20261031-004（来源 application-composition.mjs#creationUsesOneFactoryAndFreezesRequestProject）。 */
test('SC-REQ-CREATE-07 创建在途禁用重复提交', async function test_SC_REQ_CREATE_07_创建在途禁用重复提交(t) {
  // 输入：已初始化看板（无条目）；POST /api/new 被闸门挂起（在途不返回）
  const f = await i_openReqBoard(t, i_boardData());
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/new', wait: gate.promise, once: true });
  try {
    // 输入：① 打开新建填标题「  只创建一次  」（带首尾空白）点创建
    await f.page.locator(i_SEL.newButton).click();
    await f.page.locator(i_SEL.newTitleInput).fill('  只创建一次  ');
    await f.page.locator(i_SEL.newSubmitButton).click();
    // 预期 1：两个提交按钮均禁用
    await expect(f.page.locator(i_SEL.newSubmitButton), "两个提交按钮均禁用：f.page.locator(t_SEL.newSubmitButton)").toBeDisabled();
    await expect(f.page.locator(i_SEL.newSubmitAcceptButton), "两个提交按钮均禁用：f.page.locator(t_SEL.newSubmitAcceptButton)").toBeDisabled();
    // 输入：② 按钮忙态下 dispatchEvent 强制再提交
    await f.page.locator(i_SEL.newForm).dispatchEvent('submit');
    // 预期 2：强制提交不产生第二个 POST
    await expect.poll(() => f.requests('POST', '/api/new').length, { message: "强制提交不产生第二个 POST：() => f.requests('POST', '/api/new').length" }).toBe(1);
    // 输入：③ 释放闸门放行请求
  } finally { gate.resolve(); }
  // 预期 3：放行后正常创建一条，标题归一去空白
  await expect(f.page.locator(i_SEL.newModal), "放行后正常创建一条，标题归一去空白：f.page.locator(t_SEL.newModal)").toBeHidden();
  const [created] = i_readItems(f);
  assert.equal(created.title, '只创建一次', '创建在途禁用重复提交');
  // 预期 4：请求绑定发起时的目标项目（公共 project 查询参数为当前项目根，不因迟到漂移）
  const calls = f.requests('POST', '/api/new');
  assert.equal(calls.length, 1, '创建在途禁用重复提交');
  assert.equal(new URLSearchParams(calls[0].query).get('project'), i_PROJECT_ROOT, '创建在途禁用重复提交');
});

/** 场景：截图上传计数、缩略图大图预览开关（单击与双击两路）与移除，全程不发出创建请求。
 * 输入：【界面】打开新建上传一张 SVG，双击缩略图 / 点「查看大图」分别打开预览，Esc 关闭后点
 * 「移除 example.svg」。
 * 预期：上传计数 1/9；预览显示文件名与图像；关闭预览只影响预览层（新建面板仍在）；移除后计数
 * 0/9；全程无创建 POST。
 * 单号：REQ-20261021-001；REQ-20260909-009（来源 item-shot-ui.test.mjs）；REQ-20260910-017
 * （来源 new-shot-preview-20260910-017.test.mjs）。 */
test('SC-REQ-CREATE-08 上传截图移除与预览', async function test_SC_REQ_CREATE_08_上传截图移除与预览(t) {
  // 输入：已初始化看板（无条目）；用例内构造 40×40 红色 SVG 图片一张
  const f = await i_openReqBoard(t, i_boardData());
  // 输入：① 打开新建上传该 SVG
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.shotFileInput).setInputFiles(f_image);
  // 预期 1：上传计数 1/9
  await expect(f.page.locator(i_SEL.shotCount), "上传计数 1/9：f.page.locator(t_SEL.shotCount)").toHaveText('1 / 9');
  // 输入：② 双击缩略图打开大图预览（双击放大预览）
  await f.page.locator('.shot-item').first().dblclick();
  // 预期 2：预览显示文件名与图像
  await expect(f.page.locator(i_SEL.shotPreview), "预览显示文件名与图像：f.page.locator(t_SEL.shotPreview)").toBeVisible();
  await expect(f.page.locator(i_SEL.shotPreviewName), "预览显示文件名与图像：f.page.locator(t_SEL.shotPreviewName)").toHaveText('example.svg');
  await expect(f.page.locator(i_SEL.shotPreviewImage), "预览显示文件名与图像：f.page.locator(t_SEL.shotPreviewImage)").toBeVisible();
  // 输入：③ Esc 关闭预览；④ 点「查看大图」按钮同样打开预览（键盘路径）
  await f.page.keyboard.press('Escape');
  await expect(f.page.locator(i_SEL.shotPreview), "预览显示文件名与图像：f.page.locator(t_SEL.shotPreview)").toBeHidden();
  await f.page.locator('[data-shot-view="0"]').click();
  await expect(f.page.locator(i_SEL.shotPreview), "预览显示文件名与图像：f.page.locator(t_SEL.shotPreview)").toBeVisible();
  // 输入：⑤ Esc 关闭预览
  await f.page.keyboard.press('Escape');
  // 预期 3：关闭预览只影响预览层（新建面板仍在）
  await expect(f.page.locator(i_SEL.shotPreview), "关闭预览只影响预览层（新建面板仍在）：f.page.locator(t_SEL.shotPreview)").toBeHidden();
  await expect(f.page.locator(i_SEL.newModal), "关闭预览只影响预览层（新建面板仍在）：f.page.locator(t_SEL.newModal)").toBeVisible();
  // 输入：⑥ 点「移除 example.svg」
  await f.page.getByRole('button', { name: '移除 example.svg', exact: true }).click();
  // 预期 4：移除后计数 0/9，全程无创建 POST
  await expect(f.page.locator(i_SEL.shotCount), "移除后计数 0/9，全程无创建 POST：f.page.locator(t_SEL.shotCount)").toHaveText('0 / 9');
  assert.equal(f.requests('POST', '/api/new').length, 0, '上传截图移除与预览');
});

/** 场景：截图类型、大小与数量校验——PDF、超 8MB、第 10 张均被拒且不加入。
 * 输入：【界面】打开新建依次选择三组文件：PDF 文件、超 8MB 的 PNG、10 张合法 SVG。
 * 预期：PDF 被拒（仅支持图片）且计数不变；超 8MB 被拒；第 10 张被拒（最多 9 张）、仅 9 张加入。
 * 单号：REQ-20261021-001；REQ-20260909-009（来源 item-attachment-serve.test.mjs）。 */
test('SC-REQ-CREATE-09 截图数量与类型大小校验', async function test_SC_REQ_CREATE_09_截图数量与类型大小校验(t) {
  // 输入：已初始化看板（无条目）；用例内构造三种输入：PDF 文件、超 8MB 的 PNG、10 张合法 SVG
  const f = await i_openReqBoard(t, i_boardData());
  // 输入：打开新建后依次选择三组文件观察错误与计数——第一组 PDF 文件
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.shotFileInput).setInputFiles({ name: 'document.pdf', mimeType: 'application/pdf', buffer: Buffer.from('pdf') });
  // 预期 1：PDF 被拒（仅支持图片），计数不变
  await expect(f.page.locator(i_SEL.shotError), "PDF 被拒（仅支持图片），计数不变：f.page.locator(t_SEL.shotError)").toContainText('仅支持');
  await expect(f.page.locator(i_SEL.shotCount), "PDF 被拒（仅支持图片），计数不变：f.page.locator(t_SEL.shotCount)").toHaveText('0 / 9');
  // 输入：第二组超 8MB 的 PNG
  await f.page.locator(i_SEL.shotFileInput).setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(8 * 1024 * 1024 + 1) });
  // 预期 2：超 8MB 被拒
  await expect(f.page.locator(i_SEL.shotError), "超 8MB 被拒：f.page.locator(t_SEL.shotError)").toContainText('超过 8MB');
  // 输入：第三组 10 张合法 SVG
  await f.page.locator(i_SEL.shotFileInput).setInputFiles(Array.from({ length: 10 }, (_, n) => ({ ...f_image, name: `shot-${n}.svg` })));
  // 预期 3：第 10 张被拒（最多 9 张），仅 9 张加入
  await expect(f.page.locator(i_SEL.shotCount), "第 10 张被拒（最多 9 张），仅 9 张加入：f.page.locator(t_SEL.shotCount)").toHaveText('9 / 9');
  await expect(f.page.locator(i_SEL.shotError), "第 10 张被拒（最多 9 张），仅 9 张加入：f.page.locator(t_SEL.shotError)").toContainText('最多 9 张');
});

/** 场景：带截图创建后附件按字节归档到 attachments/，README 引用并在文档页真实渲染。
 * 输入：【界面】打开新建填标题、上传一张 SVG 后点创建，打开新条目详情切 README 页签。
 * 预期：附件按字节原样归档到条目 attachments/；README 写入 attachments/ 相对引用并在文档页
 * 真实渲染出图片。
 * 单号：REQ-20261021-001；REQ-20260909-009（来源 item-attachment-serve.test.mjs；
 * item-attachment-store.test.mjs）。 */
test('SC-REQ-CREATE-10 带截图创建并归档附件', async function test_SC_REQ_CREATE_10_带截图创建并归档附件(t) {
  // 输入：已初始化看板（无条目）；用例内构造 40×40 红色 SVG 一张
  const f = await i_openReqBoard(t, i_boardData());
  // 输入：① 打开新建填标题「带截图需求」；② 上传 SVG（1/9）；③ 点创建
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('带截图需求');
  await f.page.locator(i_SEL.shotFileInput).setInputFiles(f_image);
  await expect(f.page.locator(i_SEL.shotCount), "SC-REQ-CREATE-10 带截图创建并归档附件：f.page.locator(t_SEL.shotCount)").toHaveText('1 / 9');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "SC-REQ-CREATE-10 带截图创建并归档附件：f.page.locator(t_SEL.newModal)").toBeHidden();
  // 预期 1：附件按字节原样归档到条目 attachments/
  const [created] = i_readItems(f);
  const directory = i_itemDirectory(created);
  const [attachment] = f.environment.fs.listDir(`${directory}/attachments`);
  assert.equal(f.environment.fs.readTextFile(`${directory}/attachments/${attachment}`), f_SVG, '带截图创建并归档附件');
  // 预期 2：README 写入 attachments/ 相对引用
  assert.match(f.environment.fs.readTextFile(`${directory}/README.md`), /attachments\//, 'README 写入 attachments/ 相对引用');
  // 输入：④ 打开新条目详情切 README 页签
  await i_row(f, created.id).click();
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 3：文档页真实渲染出图片
  await expect(f.page.locator(i_SEL.docImage), "文档页真实渲染出图片：f.page.locator(t_SEL.docImage)").toBeVisible();
});

/** 场景：截图能力预检失败提示服务版本过旧并保留草稿截图，故障消失后重试创建成功。
 * 输入：【接口】附件能力探针 GET 首次注入 404（模拟旧版服务无截图能力）；【界面】打开新建填
 * 标题、上传 SVG 点创建（预检失败），故障消失后再点创建。
 * 预期：失败提示「服务版本过旧」需重启、零创建 POST、草稿与截图保留；重试创建成功。
 * 单号：REQ-20261021-001；REQ-20260909-009（来源 item-shot-ui.test.mjs）。 */
test('SC-REQ-CREATE-11 截图能力预检失败保留草稿', async function test_SC_REQ_CREATE_11_截图能力预检失败保留草稿(t) {
  // 输入：已初始化看板（无条目）；① 注入一次性故障——附件能力探针 GET 返回 404「未知接口」
  //（模拟旧版服务无截图能力）
  const f = await i_openReqBoard(t, i_boardData());
  await f.environment.http.injectFault({ method: 'GET', path: /\/api\/item\/[^/]+\/attachment\//, status: 404, body: { error: '未知接口：GET attachment' }, once: true });
  // 输入：② 打开新建填标题「截图能力检测」、上传 SVG（1/9）
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('截图能力检测');
  await f.page.locator(i_SEL.shotFileInput).setInputFiles(f_image);
  await expect(f.page.locator(i_SEL.shotCount), "SC-REQ-CREATE-11 截图能力预检失败保留草稿：f.page.locator(t_SEL.shotCount)").toHaveText('1 / 9');
  // 输入：③ 点创建（预检失败）
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 1：失败提示指引「服务版本过旧」需重启，零创建 POST，草稿与截图保留
  await expect(f.page.locator(i_SEL.toast), "失败提示指引「服务版本过旧」需重启，零创建 POST，草稿与截图保留：f.page.locator(t_SEL.toast)").toContainText('服务版本过旧');
  assert.equal(f.requests('POST', '/api/new').length, 0, '截图能力预检失败保留草稿');
  await expect(f.page.locator(i_SEL.shotCount), "失败提示指引「服务版本过旧」需重启，零创建 POST，草稿与截图保留：f.page.locator(t_SEL.shotCount)").toHaveText('1 / 9');
  // 输入：④ 故障消失后再点创建
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 2：重试创建成功
  await expect(f.page.locator(i_SEL.newModal), "重试创建成功：f.page.locator(t_SEL.newModal)").toBeHidden();
  assert.equal(i_readItems(f).length, 1, '截图能力预检失败保留草稿');
});

/** 场景：标题中的 HTML 按纯文字原样展示，不渲染元素也不发出标签内资源请求。
 * 输入：【界面】新建标题填 HTML 字面量（img 标签指向不可达外域资源）后创建。
 * 预期：列表标题按纯文字原样显示（含尖括号）；不渲染 img 元素、不发出标签内资源请求；落盘
 * 标题原样。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-CREATE-12 标题中的 HTML 按文字展示', async function test_SC_REQ_CREATE_12_标题中的_HTML_按文字展示(t) {
  // 输入：已初始化看板（无条目）；标题取 HTML 字面量（img 标签指向不可达外域资源）
  const title = '<img src="https://unexpected.invalid/x">';
  const f = await i_openReqBoard(t, i_boardData());
  // 输入：① 打开新建；② 标题填该 HTML 并创建
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill(title);
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 1：列表标题按纯文字原样显示（含尖括号）
  await expect(f.page.locator(i_SEL.newModal), "列表标题按纯文字原样显示（含尖括号）：f.page.locator(t_SEL.newModal)").toBeHidden();
  await expect(f.page.locator(i_SEL.cardTitle), "列表标题按纯文字原样显示（含尖括号）：f.page.locator(t_SEL.cardTitle)").toHaveText(title);
  // 预期 2：不渲染 img 元素、不发出标签内资源请求，落盘标题原样
  await expect(f.page.locator(i_SEL.cardTitleImage), "不渲染 img 元素、不发出标签内资源请求，落盘标题原样：f.page.locator(t_SEL.cardTitleImage)").toHaveCount(0);
  assert.equal(i_readItems(f)[0].title, title, '标题中的 HTML 按文字展示');
});


/**
 * 场景：剪贴板粘贴分流——粘贴事件中的图片文件进入截图草稿（仅图片、非图片被拒），
 * 正文输入不受影响。
 * 输入：【界面】打开新建面板，焦点在描述框；构造含 PNG 与 PDF 文件项的粘贴事件派发到页面，
 * 随后正常输入描述文本。
 * 预期：截图计数只加 PNG（1/9）、PDF 不加入；描述文本正常保留。
 * 单号：REQ-20261031-004（来源 app-presentation-completion.mjs#imageClipboardFilteringRetainsTextPaste）。
 */
test('SC-REQ-CREATE-13 粘贴分流图片入截图', async function test_SC_REQ_CREATE_13_粘贴分流图片入截图(t) {
  const f = await i_openReqBoard(t, i_boardData());
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newDescInput).click();
  // 输入：派发含 PNG 与 PDF 的粘贴事件
  await f.page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([1, 2, 3])], 'pasted.png', { type: 'image/png' }));
    dt.items.add(new File([new Uint8Array([1])], 'doc.pdf', { type: 'application/pdf' }));
    const ev = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'clipboardData', { value: dt });
    document.dispatchEvent(ev);
  });
  // 预期 1：只有 PNG 进入截图草稿
  await expect(f.page.locator(i_SEL.shotCount), "只有 PNG 进入截图草稿：f.page.locator(t_SEL.shotCount)").toHaveText('1 / 9');
  // 输入：正常输入描述文本
  await f.page.locator(i_SEL.newDescInput).fill('粘贴截图后的描述');
  // 预期 2：描述文本保留，PDF 未加入截图
  await expect(f.page.locator(i_SEL.newDescInput), "描述文本保留，PDF 未加入截图：f.page.locator(t_SEL.newDescInput)").toHaveValue('粘贴截图后的描述');
  await expect(f.page.locator(i_SEL.shotCount), "描述文本保留，PDF 未加入截图：f.page.locator(t_SEL.shotCount)").toHaveText('1 / 9');
});

/**
 * 场景：附件能力探针网络失败不丢弃图片，创建并接受独立Bug携带两张附件原字节。
 * 输入：【文件】空看板；【浏览器网络】仅屏蔽附件探针URL；【界面】选Bug、填标题描述、上传PNG/JPG并创建且接受。
 * 预期：探针确实在浏览器失败，仍仅一次创建；载荷映射dataBase64、accept=true、绑定项目；两个附件按字节落盘，Bug为accepted。
 * 单号：REQ-20261031-004；来源form-search-migration.mjs#attachmentProbeNetworkFailureDoesNotDiscardInput、newItemPayloadAndAcceptedMarker。
 */
test('SC-REQ-CREATE-14 探针网络失败仍创建接受并保留附件', async function test_SC_REQ_CREATE_14_探针网络失败仍创建接受并保留附件(t) {
  // 输入：【文件】空看板；【浏览器网络】仅屏蔽附件探针URL；【界面】选Bug、填标题描述、上传PNG/JPG并创建且接受。
  const f = await i_openReqBoard(t, i_boardData());
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGd0AAAAASUVORK5CYII=', 'base64');
  const protocol = await f.context.newCDPSession(f.page), blocked = [];
  await protocol.send('Network.enable');
  await protocol.send('Network.setBlockedURLs', { urls: ['*/api/item/REQ-20990101-999/attachment/probe.png*'] });
  protocol.on('Network.loadingFailed', event => { if (event.blockedReason) blocked.push(event); });
  try {
    await f.page.locator(i_SEL.newButton).click(); await f.page.locator(i_SEL.newTypeSelect).selectOption('bug');
    await f.page.locator(i_SEL.newTitleInput).fill('  双图Bug  '); await f.page.locator(i_SEL.newDescInput).fill('  带两张截图  ');
    await f.page.locator(i_SEL.shotFileInput).setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: png }, { name: 'b.jpg', mimeType: 'image/jpeg', buffer: png }]);
    await expect(f.page.locator(i_SEL.shotCount), "SC-REQ-CREATE-14 探针网络失败仍创建接受并保留附件：f.page.locator(t_SEL.shotCount)").toHaveText('2 / 9');
    await f.page.locator(i_SEL.newSubmitAcceptButton).click(); await expect(f.page.locator(i_SEL.newModal), "SC-REQ-CREATE-14 探针网络失败仍创建接受并保留附件：f.page.locator(t_SEL.newModal)").toBeHidden();
    assert.ok(blocked.length > 0, '浏览器探针应真实发生网络阻断');
    const calls = f.requests('POST', '/api/new'); assert.equal(calls.length, 1, '网络探针失败仍只创建一次');
    assert.deepEqual(JSON.parse(calls[0].body), { type: 'bug', title: '双图Bug', description: '带两张截图', accept: true, attachments: [{ name: 'a.png', dataBase64: png.toString('base64') }, { name: 'b.jpg', dataBase64: png.toString('base64') }] }, '附件和接受标记应由真实页面映射');
    assert.equal(new URLSearchParams(calls[0].query).get('project'), i_PROJECT_ROOT, '创建应绑定当前项目');
    const [created] = i_readItems(f); assert.equal(created.type, 'bug', '应创建独立Bug'); assert.equal(created.status, 'accepted', '一步接受应真实落盘');
    for (const name of ['a.png', 'b.jpg']) assert.equal(liteFs.readFileSync(`${i_itemDirectory(created)}/attachments/${name}`).toString('base64'), png.toString('base64'), '附件应按原字节归档');
    assert.equal(f.requests('POST', `/api/item/${created.id}/status`).length, 0, '一步接受不拆成额外流转请求');
  } finally { await protocol.send('Network.setBlockedURLs', { urls: [] }); await protocol.detach(); }
});

/**
 * 场景：创建响应迟到仍只写发起项目，不关闭或覆盖新项目表单。
 * 输入：【文件】两个注册项目；【界面】主项目创建响应在途时切到第二项目并填写新草稿，放行后再次创建。
 * 预期：旧条目只在主项目落盘，迟到不关闭新表单；新草稿可提交且只落第二项目，两次创建各绑定自己的项目。
 * 单号：REQ-20261031-004；来源form-search-migration.mjs#newFormIsSingleFlightAndProjectBound、view-boundary-migration.mjs#newFormProjectIsolation。
 */
test('SC-REQ-CREATE-15 创建迟到隔离新项目草稿', async function test_SC_REQ_CREATE_15_创建迟到隔离新项目草稿(t) {
  // 输入：【文件】两个注册项目；【界面】主项目创建响应在途时切到第二项目并填写新草稿，放行后再次创建。
  const other = '/mock/create-second';
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) fs.mkdirSync(`${other}/agent-team-board/${dir}`);
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, other] }));
  } }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/new', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator(i_SEL.newButton).click(); await f.page.locator(i_SEL.newTitleInput).fill('主项目迟到创建');
    await f.page.locator(i_SEL.newSubmitButton).click(); await expect(f.page.locator(i_SEL.newSubmitButton), "SC-REQ-CREATE-15 创建迟到隔离新项目草稿：f.page.locator(t_SEL.newSubmitButton)").toBeDisabled();
    await f.page.locator('#projectSel').selectOption(other);
    await expect(f.page.locator(i_SEL.newProjectBanner), "SC-REQ-CREATE-15 创建迟到隔离新项目草稿：f.page.locator(t_SEL.newProjectBanner)").toContainText(other);
    await f.page.locator(i_SEL.newTitleInput).fill('第二项目新草稿');
    gate.resolve(); await expect.poll(() => f.requests('POST', '/api/new').filter(r => !!r.response).length, { message: "SC-REQ-CREATE-15 创建迟到隔离新项目草稿：() => f.requests('POST', '/api/new').filter(r => !!r.response).length" }).toBe(1);
    await expect(f.page.locator(i_SEL.newModal), "SC-REQ-CREATE-15 创建迟到隔离新项目草稿：f.page.locator(t_SEL.newModal)").toBeVisible(); await expect(f.page.locator(i_SEL.newTitleInput), "SC-REQ-CREATE-15 创建迟到隔离新项目草稿：f.page.locator(t_SEL.newTitleInput)").toHaveValue('第二项目新草稿');
    await expect(f.page.locator(i_SEL.newSubmitButton), "SC-REQ-CREATE-15 创建迟到隔离新项目草稿：f.page.locator(t_SEL.newSubmitButton)").toBeEnabled(); await f.page.locator(i_SEL.newSubmitButton).click();
    await expect(f.page.locator(i_SEL.newModal), "SC-REQ-CREATE-15 创建迟到隔离新项目草稿：f.page.locator(t_SEL.newModal)").toBeHidden(); await expect(f.page.locator(i_SEL.reqList), "SC-REQ-CREATE-15 创建迟到隔离新项目草稿：f.page.locator(t_SEL.reqList)").toContainText('第二项目新草稿');
    const calls = f.requests('POST', '/api/new');
    assert.deepEqual(calls.map(r => new URLSearchParams(r.query).get('project')), [i_PROJECT_ROOT, other], '创建请求应绑定各自发起项目');
    assert.equal(i_readItems(f)[0].title, '主项目迟到创建', '旧项目应仅保存旧标题');
    assert.equal(f.environment.fs.listDir(`${other}/agent-team-board/runtime/status`).length, 1, '新项目只创建自己的条目');
    await f.page.reload(); await expect(f.page.locator(i_SEL.reqList), "SC-REQ-CREATE-15 创建迟到隔离新项目草稿：f.page.locator(t_SEL.reqList)").toContainText('第二项目新草稿');
    assert.equal(f.requests('POST', '/api/new').length, 2, '重读不能重复创建');
  } finally { gate.resolve(); }
});

/** 场景：创建编号携带登记当日本地日期（本地时区戳，非固定日期），且捕获的真实编号可继续
 * 后续状态操作——夹具/调用方只能消费创建返回的真实编号，不能假设编号落在某个固定日期。
 * 输入：【数据】已初始化看板，本地日期戳与被测服务同进程同时区；【界面】新建需求创建（不直接
 * 接受），用捕获的真实编号继续行内接受操作。
 * 预期：编号匹配 REQ-<当日本地日期>-NNN 且页面按真实编号展示；接受操作成功落账（捕获的编号
 * 可继续操作）。
 * 单号：BUG-20260921-001（来源 bug-20260921-001.test.mjs R1 浏览器等价段）。 */
test('SC-REQ-CREATE-16 编号携带当日日期且可继续操作', async function test_SC_REQ_CREATE_16_编号携带当日日期且可继续操作(t) {
  // 输入：已初始化看板（无条目）；本地日期戳与被测服务同进程同时区
  const f = await i_openReqBoard(t, i_boardData());
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  // 输入：① 新建需求「当日编号条目」；② 创建（不直接接受）
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('当日编号条目');
  await f.page.locator(i_SEL.newSubmitButton).click();
  await expect(f.page.locator(i_SEL.newModal), "SC-REQ-CREATE-16 编号携带当日日期且可继续操作：f.page.locator(t_SEL.newModal)").toBeHidden();
  // 预期 1：编号匹配 REQ-<当日本地日期>-NNN，页面列表按真实编号展示
  const [created] = i_readItems(f);
  assert.match(created.id, new RegExp(`^REQ-${stamp}-\\d{3}$`), `编号应携带当日本地日期（实际：${created.id}）`);
  await expect(f.page.locator(`#reqList`), "编号匹配 REQ-<当日本地日期>-NNN，页面列表按真实编号展示：f.page.locator(`#reqList`)").toContainText(created.id);
  // 输入：③ 用捕获的真实编号继续状态操作（行内接受）
  await f.page.locator(i_rowAcceptOf(created.id)).click();
  // 预期 2：接受成功落账（捕获的编号与运行日期无关，可继续操作）
  await expect.poll(() => i_readState(f, created.id).status, { message: "接受成功落账（捕获的编号与运行日期无关，可继续操作）：() => t_readState(f, created.id).status" }).toBe('accepted');
});
