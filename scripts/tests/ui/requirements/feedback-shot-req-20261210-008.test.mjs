// REQ-20261210-008 反馈面板截图功能浏览器黑盒用例：真实页面与生产前后端（经 atb serve 启动、
// 浏览器进入首页后操作），环境边界使用 litenvi-node（lite 链）。断言看页面回显与内存卷里
// agent-team-board 项目的条目目录 / 状态文件 / 附件文件，不读产品源码、不替换业务函数。
// 反馈渠道本体（入口显隐、目标条、提交落单、日志附带、标题必填）由 REQ-20261126-002 已实现
// 并有既有用例覆盖；本文件只登记 REQ-20261210-008 新行为（反馈面板截图添加区、入列校验、
// 随单落盘、大图预览、服务过旧预检、失败保留与重试、中英文案），全部为本轮新登记的预期红灯
// 用例——红灯点统一为「反馈面板截图添加区 #fbShotRow 缺失」（立即取值断言快速失败，不拖默认
// 超时）。界面元素 id 契约见条目 README「界面设计」节（fbShot* 前缀对齐新建表单 fShot*）。
// 能力预检契约：带截图提交前探测 GET /api/feedback/capability，命中「未知接口」404 = 服务进程
// 早于本功能上线（旧服务模拟经 environment.http.injectFault 注入，任意环境确定性复现）。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_REGISTRY_FILE, i_boardData, i_itemDirectory, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

// 反馈渠道既有元素（REQ-20261126-002 已实现，本文件用作操作入口）。
const f_FB = {
  button: '#btnFeedback',
  panel: '#feedbackPanelWrap',
  type: '#fbType',
  title: '#fbTitle',
  desc: '#fbDesc',
  logNote: '#fbLogNote',
  error: '#fbErrorText',
  close: '#fbClose',
  submit: '#fbSubmit',
};

// 反馈截图区契约选择器（REQ-20261210-008 新行为）：开发实现按这些元素 id / 类名提供界面
// （README「界面设计」节的载体），类名沿用新建表单截图区 .shot-item / .shot-view / .shot-x。
const f_FB_SHOT = {
  row: '#fbShotRow',
  count: '#fbShotCount',
  pick: '#fbShotPick',
  file: '#fbShotFile',
  list: '#fbShotList',
  empty: '#fbShotEmpty',
  error: '#fbShotError',
};

// 40×40 SVG 图片夹具：文本内容可直接逐字比对附件字节保真。
const f_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#e11d48"/></svg>';

// agent-team-board 项目（反馈目标）在测试世界里的项目根：满足 README 识别标准——
// 根下同时有 scripts/atb.mjs、name 为 agent-team-board 的 package.json、已初始化的 agent-team-board/data。
const f_ATB_ROOT = '/mock/atb-repo';

// 私有：当日本地日期戳（单号日期段），测试侧独立推导，不导入生产实现。
function f_today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

// 私有：播种一个满足识别标准的 agent-team-board 项目（反馈目标），看板骨架与计数器可承接落单。
function f_seedAtbRepo(filesystem) {
  filesystem.writeFileSync(`${f_ATB_ROOT}/package.json`, JSON.stringify({ name: 'agent-team-board' }));
  filesystem.writeFileSync(`${f_ATB_ROOT}/scripts/atb.mjs`, '// agent-team-board CLI 入口（测试夹具）\n');
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) filesystem.mkdirSync(`${f_ATB_ROOT}/agent-team-board/${dir}`);
  filesystem.writeFileSync(`${f_ATB_ROOT}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
}

// 私有：播种注册表（lite 口径 REGISTRY_FILE，与生产解析同源）。
function f_seedRegistry(filesystem, projects) {
  filesystem.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects }));
}

// 私有：读 ATB 项目某条目的状态文件（独立观测面，不经看板 API）。
function f_readAtbState(f, id) {
  return JSON.parse(f.environment.fs.readTextFile(`${f_ATB_ROOT}/agent-team-board/runtime/status/${id}.json`));
}

// 私有：装配看板并点开反馈面板（只做装配与操作；面板可见与红灯点断言在各用例体内）。
async function f_openFeedbackPanel(t, provided = {}) {
  const f = await i_openReqBoard(t, i_boardData(provided));
  await f.page.locator(f_FB.button).click();
  return f;
}

/**
 * 场景：SC-01 默认模式非 ATB 项目看板打开反馈面板，描述字段下方有截图添加区（计数 0 / 9、
 * 上传图片按钮、空态提示、隐藏多选图片文件入口），类型切换不影响截图区，重开面板复位为空。
 * 输入：【文件】注册表登记 /mock/project 与 /mock/atb-repo（满足识别标准）；【界面】点「反馈」
 *       打开面板 → 类型切 Bug 再切回 → ✕ 关闭 → 再次点「反馈」打开。
 * 预期：1 截图添加区存在（红灯点）；2 计数 0 / 9、上传按钮与空态提示可见、文件入口存在；
 *       3 Bug 类型下截图区保持可见；4 再次打开后计数复位 0 / 9。
 * 单号：REQ-20261210-008（SC-01）。
 */
test('SC-01 反馈面板提供截图添加区且随打开复位', async function test_SC_01_反馈面板提供截图添加区且随打开复位(t) {
  const f = await f_openFeedbackPanel(t, { seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } });
  await expect(f.page.locator(f_FB.panel), '点反馈按钮应打开反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  // 预期 2：初始计数 0 / 9，上传按钮与空态提示可见，隐藏多选文件入口存在
  await expect(f.page.locator(f_FB_SHOT.count), '预期 2：截图计数应显示 0 / 9').toHaveText('0 / 9', { timeout: 2000 });
  await expect(f.page.locator(f_FB_SHOT.pick), '预期 2：「上传图片」按钮应可见').toBeVisible({ timeout: 2000 });
  await expect(f.page.locator(f_FB_SHOT.empty), '预期 2：截图空态提示应可见').toBeVisible({ timeout: 2000 });
  assert.equal(await f.page.locator(f_FB_SHOT.file).count(), 1, '预期 2：反馈面板应有隐藏的多选图片文件入口 #fbShotFile');
  // 输入：类型切「Bug」再切回
  await f.page.locator(f_FB.type).selectOption('bug');
  // 预期 3：Bug 类型下截图添加区保持可见
  await expect(f.page.locator(f_FB_SHOT.row), '预期 3：Bug 类型下截图添加区应保持可见').toBeVisible({ timeout: 2000 });
  await f.page.locator(f_FB.type).selectOption('requirement');
  // 输入：✕ 关闭面板后再次打开
  await f.page.locator(f_FB.close).click();
  await expect(f.page.locator(f_FB.panel), '关闭后反馈面板应隐藏').toBeHidden({ timeout: 2000 });
  await f.page.locator(f_FB.button).click();
  await expect(f.page.locator(f_FB.panel), '再次打开后反馈面板应可见').toBeVisible({ timeout: 2000 });
  // 预期 4：再次打开截图计数复位为 0 / 9（草稿不残留）
  await expect(f.page.locator(f_FB_SHOT.count), '预期 4：再次打开面板截图计数应复位为 0 / 9').toHaveText('0 / 9', { timeout: 2000 });
});

/**
 * 场景：SC-02 经「上传图片」选择两张白名单图片，按添加顺序入列显示缩略图（文件名可见）、
 * 计数更新、空态提示隐藏，每项提供查看大图与移除控件，移除后计数回落，全程零创建请求。
 * 输入：【文件】注册表登记两个项目；【界面】打开面板 → 文件入口选择 a.png、b.svg → 点第一条 ✕。
 * 预期：1 截图添加区存在（红灯点）；2 计数 2 / 9、两条缩略图按序显示文件名、空态提示隐藏；
 *       3 查看大图与移除控件各两条；4 移除后计数 1 / 9 且剩余为 b.svg；5 全程零 POST 请求。
 * 单号：REQ-20261210-008（SC-02）。
 */
test('SC-02 选择图片按序入列显示缩略图并支持移除', async function test_SC_02_选择图片按序入列显示缩略图并支持移除(t) {
  const f = await f_openFeedbackPanel(t, { seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } });
  await expect(f.page.locator(f_FB.panel), '点反馈按钮应打开反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  const postsBefore = f.requests('POST').length;
  // 输入：经文件入口一次选择 a.png、b.svg 两张白名单图片
  await f.page.locator(f_FB_SHOT.file).setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(f_SVG, 'utf8') },
    { name: 'b.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(f_SVG, 'utf8') },
  ]);
  // 预期 2：计数 2 / 9，两条缩略图按添加顺序显示文件名，空态提示隐藏
  await expect(f.page.locator(f_FB_SHOT.count), '预期 2：加两张图后计数应为 2 / 9').toHaveText('2 / 9', { timeout: 2000 });
  await expect(f.page.locator(`${f_FB_SHOT.list} .shot-item`), '预期 2：应出现两条缩略图').toHaveCount(2, { timeout: 2000 });
  await expect(f.page.locator(`${f_FB_SHOT.list} .shot-item`).first(), '预期 2：第一条缩略图应显示 a.png').toContainText('a.png', { timeout: 2000 });
  await expect(f.page.locator(`${f_FB_SHOT.list} .shot-item`).nth(1), '预期 2：第二条缩略图应显示 b.svg').toContainText('b.svg', { timeout: 2000 });
  await expect(f.page.locator(f_FB_SHOT.empty), '预期 2：有图后空态提示应隐藏').toBeHidden({ timeout: 2000 });
  // 预期 3：每条缩略图提供「查看大图」与移除控件
  assert.equal(await f.page.locator(`${f_FB_SHOT.list} .shot-view`).count(), 2, '预期 3：两条缩略图应各有一个「查看大图」控件 .shot-view');
  assert.equal(await f.page.locator(`${f_FB_SHOT.list} .shot-x`).count(), 2, '预期 3：两条缩略图应各有一个移除控件 .shot-x');
  // 输入：点第一条的移除控件
  await f.page.locator(`${f_FB_SHOT.list} .shot-x`).first().click();
  // 预期 4：移除后计数回落 1 / 9，剩余缩略图为 b.svg
  await expect(f.page.locator(f_FB_SHOT.count), '预期 4：移除一条后计数应回落为 1 / 9').toHaveText('1 / 9', { timeout: 2000 });
  await expect(f.page.locator(`${f_FB_SHOT.list} .shot-item`).first(), '预期 4：剩余缩略图应为 b.svg').toContainText('b.svg', { timeout: 2000 });
  // 预期 5：加图与移除全程不发任何创建请求
  assert.equal(f.requests('POST').length, postsBefore, '预期 5：选择与移除截图不应发出任何 POST 请求');
});

/**
 * 场景：SC-03 复制图片后在反馈面板内粘贴，图片按 paste-<时间戳>.<扩展名> 自动命名入列，
 * 与选择入口同校验同上限，全程零创建请求。
 * 输入：【文件】注册表登记两个项目；【界面】打开面板 → 页面派发含 PNG 图片文件的 paste 事件。
 * 预期：1 截图添加区存在（红灯点）；2 粘贴后计数 1 / 9、缩略图按 paste-*.png 自动命名；
 *       3 全程零 POST 请求。
 * 单号：REQ-20261210-008（SC-03）。
 */
test('SC-03 粘贴图片自动命名入列', async function test_SC_03_粘贴图片自动命名入列(t) {
  const f = await f_openFeedbackPanel(t, { seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } });
  await expect(f.page.locator(f_FB.panel), '点反馈按钮应打开反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  const postsBefore = f.requests('POST').length;
  // 输入：页面派发含一张 PNG 图片的粘贴事件（真实 paste 事件与 DataTransfer）
  await f.page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'ignored.png', { type: 'image/png' }));
    const ev = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'clipboardData', { value: dt });
    document.dispatchEvent(ev);
  });
  // 预期 2：粘贴后计数 1 / 9，缩略图按 paste-<时间戳>.png 自动命名
  await expect(f.page.locator(f_FB_SHOT.count), '预期 2：粘贴图片后计数应为 1 / 9').toHaveText('1 / 9', { timeout: 2000 });
  await expect(f.page.locator(`${f_FB_SHOT.list} .shot-item`).first(), '预期 2：粘贴图片应按 paste-<时间戳>.png 自动命名').toContainText('paste-', { timeout: 2000 });
  const meta = await f.page.locator(`${f_FB_SHOT.list} .shot-item`).first().textContent();
  assert.match(String(meta), /paste-\d+\.png/, `预期 2：粘贴图片命名应为 paste-<时间戳>.png 形态，实际：${meta}`);
  // 预期 3：粘贴全程不发任何创建请求
  assert.equal(f.requests('POST').length, postsBefore, '预期 3：粘贴图片不应发出任何 POST 请求');
});

/**
 * 场景：SC-04 带截图的需求反馈提交成功：截图按字节原样落盘 ATB 项目条目 attachments/、
 * README 描述节末尾按添加顺序追加引用行、成功提示含单号、面板关闭、重开面板截图区为空、
 * 当前项目零落单、恰好一次提交请求。
 * 输入：【文件】注册表登记两个项目；【界面】打开面板 → 填标题与描述 → 选择 a.png、b.svg →
 *       点「提交反馈」→ 成功后重开面板。
 * 预期：1 截图添加区存在（红灯点）；2 成功提示含 REQ-<今天>-001；3 面板关闭；4 attachments/
 *       有 a.png、b.svg 且字节与所选图片逐字一致；5 README 含两条按序引用行与描述原文；
 *       6 ATB 项目状态文件 requirement / submitted；7 当前项目零落单；8 重开面板计数 0 / 9；
 *       9 POST /api/feedback 恰好一次。
 * 单号：REQ-20261210-008（SC-04）。
 */
test('SC-04 带截图反馈附件按字节落盘并写入引用行', async function test_SC_04_带截图反馈附件按字节落盘并写入引用行(t) {
  const stamp = f_today();
  const reqId = `REQ-${stamp}-001`;
  const f = await f_openFeedbackPanel(t, { seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } });
  await expect(f.page.locator(f_FB.panel), '点反馈按钮应打开反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  const postsBefore = f.requests('POST', '/api/feedback').length;
  // 输入：填标题与描述，按顺序选择 a.png、b.svg，点「提交反馈」
  await f.page.locator(f_FB.title).fill('希望看板支持批量导出');
  await f.page.locator(f_FB.desc).fill('在批量流转时希望能一键导出当前筛选结果。');
  await f.page.locator(f_FB_SHOT.file).setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(f_SVG, 'utf8') },
    { name: 'b.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(f_SVG, 'utf8') },
  ]);
  await f.page.locator(f_FB.submit).click();
  // 预期 2：成功提示含新单号
  await expect(f.page.locator(i_SEL.toast), `预期 2：应显示含新单号 ${reqId} 的成功提示`).toContainText(reqId, { timeout: 4000 });
  // 预期 3：提交成功后反馈面板关闭
  await expect(f.page.locator(f_FB.panel), '预期 3：提交成功后反馈面板应关闭').toBeHidden({ timeout: 2000 });
  // 预期 4：截图按字节原样落盘 attachments/，文件名与添加一致
  const itemDir = i_itemDirectory({ id: reqId, type: 'requirement' }, f_ATB_ROOT);
  const attDir = `${itemDir}/attachments`;
  const files = f.environment.fs.listDir(attDir);
  assert.equal(files.length, 2, `预期 4：${reqId} 的 attachments/ 应恰有两份截图（实际：${JSON.stringify(files)}）`);
  assert.ok(files.includes('a.png') && files.includes('b.svg'), `预期 4：附件文件名应与添加一致（a.png、b.svg），实际：${JSON.stringify(files)}`);
  assert.equal(f.environment.fs.readTextFile(`${attDir}/a.png`), f_SVG, '预期 4：a.png 应与所选图片字节逐字一致');
  assert.equal(f.environment.fs.readTextFile(`${attDir}/b.svg`), f_SVG, '预期 4：b.svg 应与所选图片字节逐字一致');
  // 预期 5：README 描述节含描述原文，末尾按添加顺序追加两条引用行
  const readme = f.environment.fs.readTextFile(`${itemDir}/README.md`);
  assert.ok(readme.includes('在批量流转时希望能一键导出当前筛选结果。'), '预期 5：README 描述节应写入表单描述原文');
  assert.ok(readme.includes('![截图](attachments/a.png)'), `预期 5：README 应含 a.png 引用行，实际：${readme}`);
  assert.ok(readme.includes('![截图](attachments/b.svg)'), '预期 5：README 应含 b.svg 引用行');
  assert.ok(readme.indexOf('![截图](attachments/a.png)') < readme.indexOf('![截图](attachments/b.svg)'), '预期 5：README 引用行应按添加顺序排列（a.png 在 b.svg 之前）');
  // 预期 6：ATB 项目状态文件独立观测——requirement、标题一致、状态待接受
  const atbState = f_readAtbState(f, reqId);
  assert.deepEqual([atbState.type, atbState.title, atbState.status], ['requirement', '希望看板支持批量导出', 'submitted'],
    `预期 6：${reqId} 应落盘在 ATB 项目（type/title/status = requirement/原文/submitted）`);
  // 预期 7：当前项目零落单
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/requirements`), [], '预期 7：当前项目 requirements 目录不应产生任何条目');
  // 输入：重开反馈面板
  await f.page.locator(f_FB.button).click();
  await expect(f.page.locator(f_FB.panel), '重开后反馈面板应可见').toBeVisible({ timeout: 2000 });
  // 预期 8：重开面板截图计数复位 0 / 9（提交成功后草稿不残留）
  await expect(f.page.locator(f_FB_SHOT.count), '预期 8：重开面板截图计数应为 0 / 9').toHaveText('0 / 9', { timeout: 2000 });
  // 预期 9：反馈提交恰好一次 POST 请求
  assert.equal(f.requests('POST', '/api/feedback').length, postsBefore + 1, '预期 9：反馈提交应恰好发出一次 POST /api/feedback 请求');
});

/**
 * 场景：SC-05 Bug 类型带截图反馈提交成功：attachments/ 有截图、logs/ 有自动日志附件，
 * README 现象节同时含截图引用行与日志附件引用，两者互不影响。
 * 输入：【文件】注册表登记两个项目；【界面】打开面板 → 类型切 Bug → 填标题 → 选择 c.png →
 *       点「提交反馈」。
 * 预期：1 截图添加区存在（红灯点）；2 成功提示含 BUG-<今天>-001；3 attachments/ 有 c.png 且
 *       字节一致；4 logs/ 恰有一个日志附件；5 README 现象节同时含截图引用行与日志附件引用；
 *       6 当前项目零落单；7 POST /api/feedback 恰好一次。
 * 单号：REQ-20261210-008（SC-05）。
 */
test('SC-05 Bug 反馈截图与自动日志共存', async function test_SC_05_Bug_反馈截图与自动日志共存(t) {
  const stamp = f_today();
  const bugId = `BUG-${stamp}-001`;
  const f = await f_openFeedbackPanel(t, { seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } });
  await expect(f.page.locator(f_FB.panel), '点反馈按钮应打开反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  const postsBefore = f.requests('POST', '/api/feedback').length;
  // 输入：类型切 Bug，填标题，选择 c.png，点「提交反馈」
  await f.page.locator(f_FB.type).selectOption('bug');
  await expect(f.page.locator(f_FB.logNote), 'Bug 类型应显示自动附带日志说明行').toBeVisible({ timeout: 2000 });
  await f.page.locator(f_FB.title).fill('看板在批量流转时偶发报错');
  await f.page.locator(f_FB_SHOT.file).setInputFiles({ name: 'c.png', mimeType: 'image/png', buffer: Buffer.from(f_SVG, 'utf8') });
  await f.page.locator(f_FB.submit).click();
  // 预期 2：成功提示含新单号
  await expect(f.page.locator(i_SEL.toast), `预期 2：应显示含新单号 ${bugId} 的成功提示`).toContainText(bugId, { timeout: 4000 });
  // 预期 3：attachments/ 有 c.png 且字节一致
  const itemDir = i_itemDirectory({ id: bugId, type: 'bug' }, f_ATB_ROOT);
  const attDir = `${itemDir}/attachments`;
  const files = f.environment.fs.listDir(attDir);
  assert.equal(files.length, 1, `预期 3：${bugId} 的 attachments/ 应恰有一份截图（实际：${JSON.stringify(files)}）`);
  assert.equal(files[0], 'c.png', `预期 3：附件文件名应为 c.png（实际：${files[0]}）`);
  assert.equal(f.environment.fs.readTextFile(`${attDir}/c.png`), f_SVG, '预期 3：c.png 应与所选图片字节逐字一致');
  // 预期 4：logs/ 恰有一个日志附件（自动附带口径不受截图影响）
  const logsDir = `${itemDir}/logs`;
  const logFiles = f.environment.fs.listDir(logsDir).filter((name) => name.endsWith('.log'));
  assert.equal(logFiles.length, 1, `预期 4：${bugId} 的 logs/ 下应有恰好一个日志附件（实际：${JSON.stringify(logFiles)}）`);
  // 预期 5：README 现象节同时含截图引用行与日志附件引用，互不影响
  const readme = f.environment.fs.readTextFile(`${itemDir}/README.md`);
  assert.ok(readme.includes('![截图](attachments/c.png)'), `预期 5：README 现象节应含截图引用行，实际：${readme}`);
  assert.ok(readme.includes('日志附件：logs/'), '预期 5：README 现象节应含日志附件引用');
  // 预期 6：当前项目零落单
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`), [], '预期 6：当前项目 bugs 目录不应产生任何条目');
  // 预期 7：反馈提交恰好一次 POST 请求
  assert.equal(f.requests('POST', '/api/feedback').length, postsBefore + 1, '预期 7：反馈提交应恰好发出一次 POST /api/feedback 请求');
});

/**
 * 场景：SC-06 双击缩略图或点「查看大图」打开大图预览层（文件名与图片可见），✕ / Esc 关闭，
 * 预览只读——截图列表、计数与表单内容不变，零创建请求。
 * 输入：【文件】注册表登记两个项目；【界面】打开面板 → 选择 d.svg（image/svg+xml，真实可解码
 *       组合，与新建表单预览用例同口径）→ 双击缩略图 → ✕ 关闭 → 点「查看大图」→ 按 Esc；
 *       全程不提交。
 * 预期：1 截图添加区存在（红灯点）；2 双击后预览层可见且显示文件名与图片；3 ✕ 关闭预览；
 *       4 「查看大图」再次打开；5 Esc 关闭；6 预览开关后计数保持 1 / 9；7 零 POST 请求。
 * 单号：REQ-20261210-008（SC-06）。
 */
test('SC-06 反馈截图大图预览开关', async function test_SC_06_反馈截图大图预览开关(t) {
  const f = await f_openFeedbackPanel(t, { seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } });
  await expect(f.page.locator(f_FB.panel), '点反馈按钮应打开反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  const postsBefore = f.requests('POST').length;
  // 输入：选择 d.svg（image/svg+xml，可解码组合）并双击缩略图
  await f.page.locator(f_FB_SHOT.file).setInputFiles({ name: 'd.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(f_SVG, 'utf8') });
  await expect(f.page.locator(f_FB_SHOT.count), '加图后计数应为 1 / 9').toHaveText('1 / 9', { timeout: 2000 });
  await f.page.locator(`${f_FB_SHOT.list} .shot-item`).first().dblclick();
  // 预期 2：预览层打开，显示文件名与图片
  await expect(f.page.locator('#shotPreview'), '预期 2：双击缩略图应打开大图预览层').toBeVisible({ timeout: 2000 });
  await expect(f.page.locator('#shotPreviewName'), '预期 2：预览头部应显示文件名 d.svg').toContainText('d.svg', { timeout: 2000 });
  await expect(f.page.locator('#shotPreviewBody img'), '预期 2：预览内容区应渲染大图').toBeVisible({ timeout: 2000 });
  // 输入：点预览层 ✕ 关闭
  await f.page.locator('#shotPreviewClose').click();
  // 预期 3：预览层关闭
  await expect(f.page.locator('#shotPreview'), '预期 3：点 ✕ 后预览层应关闭').toBeHidden({ timeout: 2000 });
  // 输入：点「查看大图」再次打开
  await f.page.locator(`${f_FB_SHOT.list} .shot-view`).first().click();
  await expect(f.page.locator('#shotPreview'), '预期 4：点「查看大图」应再次打开预览层').toBeVisible({ timeout: 2000 });
  // 输入：按 Esc 关闭
  await f.page.keyboard.press('Escape');
  // 预期 5：Esc 后预览层关闭
  await expect(f.page.locator('#shotPreview'), '预期 5：按 Esc 后预览层应关闭').toBeHidden({ timeout: 2000 });
  // 预期 6：预览开关只读——截图计数不变、面板标题未动
  await expect(f.page.locator(f_FB_SHOT.count), '预期 6：预览开关后截图计数应保持 1 / 9').toHaveText('1 / 9', { timeout: 2000 });
  // 预期 7：预览全程零创建请求
  assert.equal(f.requests('POST').length, postsBefore, '预期 7：预览开关不应发出任何 POST 请求');
});

/**
 * 场景：SC-07 截图格式、大小与张数校验——PDF、超 8MB 图片、第 10 张均被拒，错误行就地提示
 * （文案与新建表单同口径），被拒项不入列、既有截图与计数不受影响，全程零创建请求。
 * 输入：【文件】注册表登记两个项目；【界面】打开面板 → 依次尝试 PDF、8MB+1 图片、9 张 svg
 *       通过后再加第 10 张。
 * 预期：1 截图添加区存在（红灯点）；2 PDF 被拒提示「仅支持」且不入列；3 超大图片被拒提示
 *       「8MB 上限」且不入列；4 第 10 张被拒提示「已达上限」且既有 9 张不变；5 零 POST 请求。
 * 单号：REQ-20261210-008（SC-07）。
 */
test('SC-07 截图格式大小张数校验', async function test_SC_07_截图格式大小张数校验(t) {
  const f = await f_openFeedbackPanel(t, { seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } });
  await expect(f.page.locator(f_FB.panel), '点反馈按钮应打开反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  const postsBefore = f.requests('POST').length;
  // 输入：尝试加入 PDF 文件
  await f.page.locator(f_FB_SHOT.file).setInputFiles({ name: 'document.pdf', mimeType: 'application/pdf', buffer: Buffer.from('pdf') });
  // 预期 2：错误行就地提示「仅支持」，且不入列
  await expect(f.page.locator(f_FB_SHOT.error), '预期 2：非图片类型应被拒且错误行应可见').toBeVisible({ timeout: 2000 });
  await expect(f.page.locator(f_FB_SHOT.error), '预期 2：非图片类型的错误提示应含「仅支持」与白名单').toContainText('仅支持', { timeout: 2000 });
  await expect(f.page.locator(f_FB_SHOT.count), '预期 2：被拒项不应改变计数').toHaveText('0 / 9', { timeout: 2000 });
  await expect(f.page.locator(`${f_FB_SHOT.list} .shot-item`), '预期 2：被拒项不应进入缩略图列表').toHaveCount(0, { timeout: 2000 });
  // 输入：尝试加入超过 8MB 的图片
  await f.page.locator(f_FB_SHOT.file).setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(8 * 1024 * 1024 + 1) });
  // 预期 3：错误行提示「8MB 上限」，且不入列
  await expect(f.page.locator(f_FB_SHOT.error), '预期 3：超 8MB 图片应被拒且错误行应提示上限').toContainText('8MB 上限', { timeout: 2000 });
  await expect(f.page.locator(f_FB_SHOT.count), '预期 3：超大图片不应改变计数').toHaveText('0 / 9', { timeout: 2000 });
  // 输入：加入 9 张白名单图片（全部通过）
  await f.page.locator(f_FB_SHOT.file).setInputFiles(Array.from({ length: 9 }, (_, n) => ({ name: `shot-${n}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from(f_SVG, 'utf8') })));
  await expect(f.page.locator(f_FB_SHOT.count), '9 张白名单图片应全部入列').toHaveText('9 / 9', { timeout: 2000 });
  // 输入：再尝试加入第 10 张
  await f.page.locator(f_FB_SHOT.file).setInputFiles({ name: 'extra.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(f_SVG, 'utf8') });
  // 预期 4：错误行提示「已达上限」，既有 9 张与计数不变
  await expect(f.page.locator(f_FB_SHOT.error), '预期 4：第 10 张应被拒且错误行应提示已达上限').toContainText('已达上限', { timeout: 2000 });
  await expect(f.page.locator(f_FB_SHOT.count), '预期 4：第 10 张被拒后计数应保持 9 / 9').toHaveText('9 / 9', { timeout: 2000 });
  await expect(f.page.locator(`${f_FB_SHOT.list} .shot-item`), '预期 4：既有 9 条缩略图应不受影响').toHaveCount(9, { timeout: 2000 });
  // 预期 5：校验全程零创建请求
  assert.equal(f.requests('POST').length, postsBefore, '预期 5：校验被拒全程不应发出任何 POST 请求');
});

/**
 * 场景：SC-08 服务进程早于本功能上线（能力探测 GET /api/feedback/capability 命中「未知接口」
 * 404）时，带截图提交被拦截：零创建请求、错误行给 atb serve 自愈指引、输入与截图全部保留；
 * 移除截图后同一环境提交照常成功（预检只针对带截图提交）。
 * 输入：【文件】注册表登记两个项目；注入 GET /api/feedback/capability → 404 未知接口；
 *       【界面】打开面板 → 加截图 → 填标题 → 提交（被拦截）→ 移除截图 → 再提交（成功）。
 * 预期：1 截图添加区存在（红灯点）；2 拦截后错误行含「版本过旧」与「atb serve」指引；
 *       3 拦截时零 POST /api/feedback；4 标题、描述与截图（1 / 9）全部保留；5 无截图重试
 *       成功且落单（无 attachments 目录）；6 重试恰好新增一次 POST。
 * 单号：REQ-20261210-008（SC-08）。
 */
test('SC-08 服务过旧拦截带截图提交并给自愈指引', async function test_SC_08_服务过旧拦截带截图提交并给自愈指引(t) {
  const stamp = f_today();
  const reqId = `REQ-${stamp}-001`;
  const f = await f_openFeedbackPanel(t, { seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } });
  await expect(f.page.locator(f_FB.panel), '点反馈按钮应打开反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  // 输入：加截图、填标题，注入旧服务口径（能力探测 404 未知接口）后提交
  await f.page.locator(f_FB_SHOT.file).setInputFiles({ name: 'old.png', mimeType: 'image/png', buffer: Buffer.from(f_SVG, 'utf8') });
  await f.page.locator(f_FB.title).fill('旧服务上的带截图反馈');
  await f.environment.http.injectFault({ method: 'GET', path: /\/api\/feedback\/capability/, status: 404, body: { error: '未知接口：GET /api/feedback/capability' }, once: true });
  const postsBefore = f.requests('POST', '/api/feedback').length;
  await f.page.locator(f_FB.submit).click();
  // 预期 2：错误行展示自愈指引（含「版本过旧」与「atb serve」重启指引）
  await expect(f.page.locator(f_FB.error), '预期 2：带截图提交应被拦截且错误行应可见').toBeVisible({ timeout: 4000 });
  await expect(f.page.locator(f_FB.error), '预期 2：错误提示应说明服务版本过旧').toContainText('版本过旧', { timeout: 2000 });
  await expect(f.page.locator(f_FB.error), '预期 2：错误提示应给出 atb serve 重启指引').toContainText('atb serve', { timeout: 2000 });
  // 预期 3：拦截时零创建请求
  assert.equal(f.requests('POST', '/api/feedback').length, postsBefore, '预期 3：服务过旧拦截不应发出任何 POST /api/feedback 请求');
  // 预期 4：标题、描述与截图全部保留
  assert.equal(await f.page.locator(f_FB.title).inputValue(), '旧服务上的带截图反馈', '预期 4：拦截后标题应保留');
  await expect(f.page.locator(f_FB_SHOT.count), '预期 4：拦截后截图应保留（1 / 9）').toHaveText('1 / 9', { timeout: 2000 });
  // 输入：移除截图后再次提交（无截图不做预检）
  await f.page.locator(`${f_FB_SHOT.list} .shot-x`).first().click();
  await expect(f.page.locator(f_FB_SHOT.count), '移除后计数应为 0 / 9').toHaveText('0 / 9', { timeout: 2000 });
  await f.page.locator(f_FB.submit).click();
  // 预期 5：无截图提交照常成功落单，且不产生 attachments 目录
  await expect(f.page.locator(i_SEL.toast), `预期 5：无截图重试应成功且提示含 ${reqId}`).toContainText(reqId, { timeout: 4000 });
  const itemDir = i_itemDirectory({ id: reqId, type: 'requirement' }, f_ATB_ROOT);
  assert.ok(!f.environment.fs.listDir(itemDir).includes('attachments'), '预期 5：无截图提交不应产生 attachments 目录');
  // 预期 6：重试恰好新增一次 POST 请求
  assert.equal(f.requests('POST', '/api/feedback').length, postsBefore + 1, '预期 6：无截图重试应恰好发出一次 POST /api/feedback 请求');
});

/**
 * 场景：SC-09 提交被服务端拒绝时错误行展示服务端文案，标题、描述与截图全部保留；修正后
 * 重试成功，条目恰好创建一条、附件恰好一份（重试不重复落单）。
 * 输入：【文件】注册表登记两个项目；先注入 POST /api/feedback → 500（once）；【界面】打开
 *       面板 → 加截图 → 填标题描述 → 提交（失败）→ 再点提交（重试成功）。
 * 预期：1 截图添加区存在（红灯点）；2 错误行展示服务端文案；3 标题、描述与截图保留；
 *       4 失败未落单且恰好一次 POST；5 重试成功提示含单号；6 ATB 项目恰一条、附件恰一份
 *       且字节一致；7 两次提交共两次 POST。
 * 单号：REQ-20261210-008（SC-09）。
 */
test('SC-09 提交失败保留截图与输入重试不重复落单', async function test_SC_09_提交失败保留截图与输入重试不重复落单(t) {
  const stamp = f_today();
  const reqId = `REQ-${stamp}-001`;
  const f = await f_openFeedbackPanel(t, { seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } });
  await expect(f.page.locator(f_FB.panel), '点反馈按钮应打开反馈面板').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  const postsBefore = f.requests('POST', '/api/feedback').length;
  // 输入：加截图、填标题与描述，首次提交被注入的服务端错误拒绝（once）
  await f.page.locator(f_FB_SHOT.file).setInputFiles({ name: 'retry.png', mimeType: 'image/png', buffer: Buffer.from(f_SVG, 'utf8') });
  await f.page.locator(f_FB.title).fill('提交失败后带截图重试');
  await f.page.locator(f_FB.desc).fill('第一次提交失败，截图与输入应保留。');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/feedback', status: 500, body: { error: '模拟服务端拒绝（测试注入）' }, once: true });
  await f.page.locator(f_FB.submit).click();
  // 预期 2：错误行展示服务端文案
  await expect(f.page.locator(f_FB.error), '预期 2：提交失败后错误行应展示服务端文案').toContainText('模拟服务端拒绝', { timeout: 4000 });
  // 预期 3：标题、描述与截图全部保留
  assert.equal(await f.page.locator(f_FB.title).inputValue(), '提交失败后带截图重试', '预期 3：失败后标题应保留');
  assert.equal(await f.page.locator(f_FB.desc).inputValue(), '第一次提交失败，截图与输入应保留。', '预期 3：失败后描述应保留');
  await expect(f.page.locator(f_FB_SHOT.count), '预期 3：失败后截图应保留（1 / 9）').toHaveText('1 / 9', { timeout: 2000 });
  // 预期 4：失败未在任何项目落单，且恰好发出一次 POST
  assert.equal(f.requests('POST', '/api/feedback').length, postsBefore + 1, '预期 4：失败提交应恰好发出一次 POST /api/feedback 请求');
  assert.deepEqual(f.environment.fs.listDir(`${i_BOARD_ROOT}/data/requirements`), [], '预期 4：失败后当前项目 requirements 目录不应产生条目');
  assert.deepEqual(f.environment.fs.listDir(`${f_ATB_ROOT}/agent-team-board/data/requirements`), [], '预期 4：失败后 ATB 项目不应产生条目');
  // 输入：再次点「提交反馈」（重试）
  await f.page.locator(f_FB.submit).click();
  // 预期 5：重试成功提示含新单号、面板关闭
  await expect(f.page.locator(i_SEL.toast), `预期 5：重试成功应提示含 ${reqId}`).toContainText(reqId, { timeout: 4000 });
  await expect(f.page.locator(f_FB.panel), '预期 5：重试成功后反馈面板应关闭').toBeHidden({ timeout: 2000 });
  // 预期 6：ATB 项目恰好一条，附件恰好一份且字节一致（重试不重复落单）
  const reqDirs = f.environment.fs.listDir(`${f_ATB_ROOT}/agent-team-board/data/requirements`);
  assert.deepEqual(reqDirs, [reqId], `预期 6：ATB 项目应恰好创建 ${reqId} 一条（实际：${JSON.stringify(reqDirs)}）`);
  const attDir = `${i_itemDirectory({ id: reqId, type: 'requirement' }, f_ATB_ROOT)}/attachments`;
  const files = f.environment.fs.listDir(attDir);
  assert.deepEqual(files, ['retry.png'], `预期 6：附件应恰好一份 retry.png（实际：${JSON.stringify(files)}）`);
  assert.equal(f.environment.fs.readTextFile(`${attDir}/retry.png`), f_SVG, '预期 6：retry.png 应与所选图片字节逐字一致');
  // 预期 7：两次提交共两次 POST 请求
  assert.equal(f.requests('POST', '/api/feedback').length, postsBefore + 2, '预期 7：失败加重试共应发出两次 POST /api/feedback 请求');
});

/**
 * 场景：SC-10 看板切换英文后，截图空态提示显示英文完整文案、「上传图片」显示 Upload images、
 * 「查看大图」显示 View image、格式校验错误提示显示英文（Supports only）。
 * 输入：【文件】注册表登记两个项目；【界面】点顶栏语言切换按钮切英文 → 打开面板核对文案 →
 *       加一张白名单图 → 注入 PDF 拒绝。
 * 预期：1 截图添加区存在（红灯点）；2 空态提示为英文完整文案；3 上传按钮 Upload images；
 *       4 查看大图控件 View image；5 校验错误提示 Supports only。
 * 单号：REQ-20261210-008（SC-10）。
 */
test('SC-10 英文界面截图文案同步', async function test_SC_10_英文界面截图文案同步(t) {
  const f = await i_openReqBoard(t, i_boardData({ seed(fs) {
    f_seedAtbRepo(fs);
    f_seedRegistry(fs, [i_PROJECT_ROOT, f_ATB_ROOT]);
  } }));
  // 输入：点顶栏语言切换按钮（中文 ⇄ English，初始中文 → 切英文）
  await f.page.locator('#btnLang').click();
  await f.page.locator(f_FB.button).click();
  await expect(f.page.locator(f_FB.panel), '打开反馈面板应可见').toBeVisible({ timeout: 2000 });
  // 预期 1（红灯点）：截图添加区存在（立即取值断言）
  assert.equal(await f.page.locator(f_FB_SHOT.row).count(), 1, '预期 1：反馈面板应有截图添加区 #fbShotRow（REQ-20261210-008 未实现，预期红灯）');
  // 预期 2：空态提示为英文完整文案（与 README 界面设计节约定的英文词条一致）
  await expect(f.page.locator(f_FB_SHOT.empty), '预期 2：英文空态提示应为完整英文文案').toHaveText(
    'Paste or choose images; they are submitted with the feedback (png / jpg / webp etc., ≤ 8MB each)',
    { timeout: 2000 },
  );
  // 预期 3：「上传图片」按钮显示 Upload images
  assert.equal((await f.page.locator(f_FB_SHOT.pick).textContent())?.trim(), 'Upload images', '预期 3：英文界面「上传图片」按钮应显示 Upload images');
  // 输入：加一张白名单图片，核对「查看大图」控件文案
  await f.page.locator(f_FB_SHOT.file).setInputFiles({ name: 'en.png', mimeType: 'image/png', buffer: Buffer.from(f_SVG, 'utf8') });
  // 预期 4：「查看大图」控件显示 View image
  await expect(f.page.locator(`${f_FB_SHOT.list} .shot-view`).first(), '预期 4：英文界面「查看大图」控件应显示 View image').toHaveText('View image', { timeout: 2000 });
  // 输入：注入非法类型触发校验错误
  await f.page.locator(f_FB_SHOT.file).setInputFiles({ name: 'document.pdf', mimeType: 'application/pdf', buffer: Buffer.from('pdf') });
  // 预期 5：格式校验错误提示显示英文（Supports only）
  await expect(f.page.locator(f_FB_SHOT.error), '预期 5：英文界面格式校验错误应显示 Supports only').toContainText('Supports only', { timeout: 2000 });
});
