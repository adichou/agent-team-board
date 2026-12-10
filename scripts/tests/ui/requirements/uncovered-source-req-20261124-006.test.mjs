// 未覆盖源码查看：真实页面与生产前后端，报告/源码播种内存卷，仅在环境响应边界注入等待。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openReqBoard, i_boardData, i_item, i_itemDirectory, i_PROJECT_ROOT, i_readState } from '../../lib/lite-board.mjs';
import { i_openItem, i_lane, i_SEL } from '../../lib/req-selectors.mjs';

const f_source = '// 上下文起点\nexport const first = 1;\n// 中间上下文\nexport const second = 2;\nexport const third = 3;\n// 上下文终点\n';
const f_other = '// 另一个文件\nexport const other = 9;\n';
const f_markup = '<script>globalThis.sourceExecuted = true</script>\n';

// 私有：只构造初始报告，不预置查看代码的业务输出。报告正文沿用 REQ-20261110-001 的格式
//（「覆盖率」节后带一行执行日期）——REQ-20261126-006 取消该行后，这相当于仍带日期行的旧报告；
// 弹层打开这类报告时也不再显示报告执行日期（已提交的旧报告不会批量改写，这是真实会出现的输入）。
function f_report(rows) {
  const lines = rows.length
    ? ['# file | uncovered lines', ...rows.map(([file, ranges]) => `# ${file} | ${ranges}`)]
    : ['（无未覆盖行——本单新增行均已覆盖或无本单新增行）'];
  return ['# 测试覆盖率报告', '', '## 用例统计', '', '- 用例总数：2', '- 通过：2', '- 失败：0',
    '', '## 覆盖率', '', '\`\`\`text', ...lines, '\`\`\`', '', '执行日期：2026-11-24', ''].join('\n');
}

// 私有：底层 i_openBoard 显式 t_mock，源码及报告只在初始 seed 写入，观测阶段只读。
async function f_open(t, rows, faults = []) {
  const item = i_item(1, { status: 'accepted', docs: { 'coverage-report.md': f_report(rows) } });
  const empty = i_item(2, { status: 'accepted', docs: { 'coverage-report.md': f_report([]) } });
  const fixture = await i_openReqBoard(t, i_boardData({ items: [item, empty], faults, seed(fs) {
    fs.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/demo.mjs`, f_source);
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/other.mjs`, f_other);
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/short.mjs`, 'export const one = 1;\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/markup.mjs`, f_markup);
    fs.writeFileSync('/mock/outside.mjs', 'PRIVATE_OUTSIDE_SOURCE');
    liteFs.symlinkSync('/mock/outside.mjs', `${i_PROJECT_ROOT}/scripts/outside-link.mjs`);
  } }));
  await i_lane(fixture, 'accepted');
  await i_openItem(fixture, item.id);
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示，下面的等待即就绪信号。
  await fixture.page.locator('#reportSummary [data-summary-block="runs"] .coverage-report pre').waitFor({ state: 'visible' });
  return { ...fixture, item, empty, reportPath: `${i_itemDirectory(item)}/coverage-report.md` };
}

/**
 * 场景：从条目检视报告查看未覆盖源码并切换文件。
 * 输入：【文件】demo.mjs 2、4-5 行与 other.mjs 2 行，报告是仍带「执行日期：2026-11-24」行的旧报告；
 * 【界面】查看代码→切文件→关闭。
 * 预期：工作区语义、行号/上下文/高亮准确，切换有效，查看无写入；弹层不再显示报告执行日期
 *（REQ-20261126-006 人工裁定：报告取消执行日期行，弹层随之不显示——旧报告带日期行也不显示）。
 * 单号：REQ-20261124-006；弹层日期预期修订自 REQ-20261126-006
 */
test('SC-01 查看未覆盖源码并切换区间', async function testViewUncoveredSource(t) {
  // 输入：报告与当前工作区源码有相同目标位置。
  const f = await f_open(t, [['scripts/demo.mjs', '2, 4-5'], ['scripts/other.mjs', '2']]);
  const report = f.environment.fs.readTextFile(f.reportPath);
  const state = JSON.stringify(i_readState(f, f.item.id));
  const commits = f.environment.git.i_log().length;
  const writes = f.requests('POST', /.*/).length;
  assert.match(report, /^执行日期：2026-11-24$/m, '基线：输入报告应是仍带执行日期行的旧报告');
  // 预期 1：加载完成的检视报告应提供可见的查看入口。
  assert.equal(await f.page.getByRole('button', { name: '查看代码', exact: true }).count(), 1, '有未覆盖行时应提供查看代码入口');
  await f.page.getByRole('button', { name: '查看代码', exact: true }).click();
  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前工作区源码' });
  // 预期 2：默认位置含实际代码及上下文；来源说明保留，报告执行日期不再显示。
  await expect(dialog, '弹层应明确当前源码而非历史快照').toBeVisible();
  await expect(dialog, '弹层应保留当前工作区来源说明').toContainText('当前工作区源码，可能与报告生成时不同');
  await expect(dialog, '应看到未覆盖代码精确内容').toContainText('export const first = 1;');
  // 弹层头部与源码都已渲染完成，再整体读取弹层可见文本，核对其中的日期标注与日期值
  const dialogText = await dialog.innerText();
  assert.ok(!dialogText.includes('报告执行日期'), `弹层不应再显示报告执行日期标注，实际可见文本：${dialogText}`);
  assert.ok(!dialogText.includes('2026-11-24'), `旧报告里的执行日期值不应出现在弹层，实际可见文本：${dialogText}`);
  await expect(dialog, '应提供目标相邻上下文').toContainText('// 上下文起点');
  await expect(dialog.locator('[data-uncovered-line="2"]'), '第 2 行应标为未覆盖高亮').toContainText('first');
  await expect(dialog.locator('[data-uncovered-line="3"]'), '第 3 行是上下文，不能标为未覆盖').toHaveCount(0);
  await dialog.getByRole('button', { name: /4.*5/ }).click();
  await expect(dialog.locator('[data-uncovered-line="4"]'), '连续区间首行应高亮').toContainText('second');
  await expect(dialog.locator('[data-uncovered-line="5"]'), '连续区间末行应高亮').toContainText('third');
  await dialog.getByRole('button', { name: /scripts\/other.mjs/ }).click();
  await expect(dialog, '切换后显示所选文件精确代码').toContainText('export const other = 9;');
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  // 预期 3：关闭返回报告，独立文件与提交账本证明只读。
  await expect(f.page.locator('#reportSummary [data-summary-block="runs"]'), '关闭后报告仍可见').toBeVisible();
  assert.equal(f.environment.fs.readTextFile(f.reportPath), report, '查看不能改覆盖率报告');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/scripts/demo.mjs`), f_source, '查看不能改源码');
  assert.equal(JSON.stringify(i_readState(f, f.item.id)), state, '查看不能修改条目状态');
  assert.equal(f.environment.fs.readTextFile(f.reportPath), report, '再次独立读取报告仍应保持原文');
  assert.equal(f.environment.git.i_log().length, commits, '查看不能新增提交');
  assert.equal(f.requests('POST', /.*/).length, writes, '查看不能发业务写请求');
});

/**
 * 场景：查看报告中的已删除文件、失效行号，再切回可用文件。
 * 输入：【文件】missing.mjs 不存在、short.mjs 仅1行但报告99行；【界面】查看→选失效→选可用。
 * 预期：明确反馈不可用，其他文件仍可访问，不伪造定位。
 * 单号：REQ-20261124-006
 */
test('SC-02 缺失文件与失效行号仍可切换', async function testUnavailableSource(t) {
  // 输入：报告生成后源码发生变化。
  const f = await f_open(t, [['scripts/missing.mjs', '2'], ['scripts/short.mjs', '99'], ['scripts/other.mjs', '2']]);
  // 预期 1：异常条目同样有查看入口，不能静默丢失。
  assert.equal(await f.page.getByRole('button', { name: '查看代码', exact: true }).count(), 1, '文件可能删除时仍应允许打开查看并解释原因');
  await f.page.getByRole('button', { name: '查看代码', exact: true }).click();
  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前工作区源码' });
  await expect(dialog, '默认缺失文件应明确提示').toContainText(/文件不存在|文件已删除|无法读取/);
  await dialog.getByRole('button', { name: /scripts\/short.mjs/ }).click();
  // 预期 2：越出当前文件不能把第1行冒充第99行。
  await expect(dialog, '失效行号应明确无法定位').toContainText(/行号.*超出|无法定位/);
  await expect(dialog.locator('[data-uncovered-line="99"]'), '失效位置不能标出并不存在的第 99 行').toHaveCount(0);
  await dialog.getByRole('button', { name: /scripts\/other.mjs/ }).click();
  await expect(dialog, '其他文件仍能正常查看').toContainText('export const other = 9;');
});

/**
 * 场景：从报告打开越界路径及含脚本的合法源码。
 * 输入：【文件】../outside.mjs 及项目内链接指向带标记的外部文件，markup.mjs 含 script 文本；【界面】查看→选链接→切合法源码。
 * 预期：越界拒绝，合法脚本仅作为文本且不执行，无写入。
 * 单号：REQ-20261124-006
 */
test('SC-03 越界路径拒绝且源码脚本不执行', async function testUnsafeSource(t) {
  // 输入：恶意报告路径与代码文本只为初始输入。
  const f = await f_open(t, [['../outside.mjs', '1'], ['scripts/outside-link.mjs', '1'], ['scripts/markup.mjs', '1']]);
  const writes = f.requests('POST', /.*/).length;
  // 预期 1：查看入口承接异常路径并给出安全反馈。
  assert.equal(await f.page.getByRole('button', { name: '查看代码', exact: true }).count(), 1, '异常报告路径也应进入安全校验而非缺失查看功能');
  await f.page.getByRole('button', { name: '查看代码', exact: true }).click();
  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前工作区源码' });
  await expect(dialog, '项目外路径必须拒绝').toContainText(/路径.*无效|项目.*之外|越界|禁止|受限/);
  await expect(dialog, '项目外机密不得泄露到页面').not.toContainText('PRIVATE_OUTSIDE_SOURCE');
  await dialog.getByRole('button', { name: /scripts\/outside-link.mjs/ }).click();
  await expect(dialog, '符号链接指向项目外也必须拒绝').toContainText(/路径.*无效|项目.*之外|越界|禁止|受限|越出/);
  await expect(dialog, '项目内链接不得泄露外部测试标记').not.toContainText('PRIVATE_OUTSIDE_SOURCE');
  await dialog.getByRole('button', { name: /scripts\/markup.mjs/ }).click();
  // 预期 2：文本可见且脚本不执行，独立全局值与请求观测交叉验证。
  await expect(dialog, '脚本源码应以纯文本完整展示').toContainText(f_markup.trim());
  await expect(dialog.locator('script'), '示例代码不能生成实际脚本节点').toHaveCount(0);
  assert.equal(await f.page.evaluate(() => globalThis.sourceExecuted), undefined, '源码中的script不得执行');
  assert.equal(f.requests('POST', /.*/).length, writes, '读取不产生业务写请求');
});

/**
 * 场景：源码响应挂起时关闭查看，随后释放迟到响应。
 * 输入：【文件】demo.mjs 第2行；【网络】文件读取闸门；【界面】查看→加载→关闭。
 * 预期：可关闭加载，响应迟到不重开弹层。
 * 单号：REQ-20261124-006
 */
test('SC-04 加载期间关闭不迟到重开', async function testSourceLoadingAndClose(t) {
  // 输入：只挂起首次文件读取响应，实际服务仍执行生产逻辑。
  const gate = Promise.withResolvers();
  const sourcePath = 'scripts/demo.mjs';
  const f = await f_open(t, [[sourcePath, '2']], [{
    path: '/api/fs/file', method: 'GET', query: { path: sourcePath }, phase: 'response', wait: gate.promise, once: true,
  }]);
  const report = f.environment.fs.readTextFile(f.reportPath);
  const state = i_readState(f, f.item.id);
  try {
    // 预期 1：报告可打开源码查看，读取挂起期间显示加载反馈。
    const open = f.page.getByRole('button', { name: '查看代码', exact: true });
    assert.equal(await open.count(), 1, '存在未覆盖行时应有查看代码入口');
    await open.click();
    const dialog = f.page.getByRole('dialog').filter({ hasText: '当前工作区源码' });
    await expect.poll(() => f.requests('GET', '/api/fs/file').length, { message: '初始文件读取应已到服务端' }).toBe(1);
    await expect(dialog, '读取挂起时应显示加载反馈').toContainText(/加载|读取中/);
    await dialog.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(dialog, '关闭后弹层立即退出').toBeHidden();
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/fs/file')[0]?.finished, {
      message: '旧文件响应应已送达或因取消而结束',
    }).toBe(true);
    // 等浏览器处理请求结束并完成一次绘制，再核对弹层。
    await f.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    // 预期 2：对应请求结束后检查关闭状态，原报告和状态仍保持原样。
    await expect(dialog, '已结束的源码请求不得重新打开弹层').toBeHidden();
    await expect(f.page.locator('#reportSummary [data-summary-block="runs"]'), '关闭后原报告保持可见').toBeVisible();
    assert.equal(f.environment.fs.readTextFile(f.reportPath), report, '关闭读取不能改报告');
    assert.deepEqual(i_readState(f, f.item.id), state, '关闭读取不能改条目状态');
    assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${sourcePath}`), f_source, '关闭读取不能改源码');
  } finally {
    gate.resolve();
  }
});

/**
 * 场景：真实页面查看时服务返回一次 504，点击重试恢复同一位置。
 * 输入：【文件】demo.mjs 第 2 行；【网络】首个文件响应替换为 504；【界面】查看→重试。
 * 预期：显示可恢复错误；重试获取第 2 行，发出恰好两次读请求且无写入。
 * 单号：REQ-20261124-006
 */
test('SC-05 源码读取超时后重试同一位置', async function testSourceTimeoutAndRetry(t) {
  // 输入：初次响应一次性超时，重试由真实服务读取。
  const sourcePath = 'scripts/demo.mjs';
  const f = await f_open(t, [[sourcePath, '2']], [{
    path: '/api/fs/file', method: 'GET', query: { path: sourcePath }, phase: 'response', status: 504,
    body: { error: '读取源码超时' }, once: true,
  }]);
  const report = f.environment.fs.readTextFile(f.reportPath);
  const writes = f.requests('POST', /.*/).length;
  assert.equal(f.requests('GET', '/api/fs/file').length, 0, '打开报告本身不读取源码');

  // 预期 1：打开查看后，超时显示清楚的错误与可用的重试控件。
  const open = f.page.getByRole('button', { name: '查看代码', exact: true });
  assert.equal(await open.count(), 1, '报告有未覆盖行时应提供源码查看入口');
  await open.click();
  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前工作区源码' });
  await expect(dialog, '超时后显示文件不可读取的说明').toContainText(/超时|读取失败|无法读取/);
  const retry = dialog.getByRole('button', { name: '重试', exact: true });
  await expect(retry, '读取超时后可以重试同一位置').toBeEnabled();
  await retry.click();

  // 预期 2：真实重试恢复同一行，报告与写请求没有变化。
  await expect(dialog.locator('[data-uncovered-line="2"]'), '重试后应显示报告第 2 行源码').toContainText('export const first = 1;');
  assert.deepEqual(f.requests('GET', '/api/fs/file').map(r => r.response?.status), [504, 200], '应第一次超时、第二次真实读取成功且无重复请求');
  assert.equal(f.environment.fs.readTextFile(f.reportPath), report, '失败与重试不能改原报告');
  assert.equal(f.requests('POST', /.*/).length, writes, '失败与重试不产生业务写请求');
});

/**
 * 场景：默认文件读取响应被延迟时，用户切到另一个文件。
 * 输入：【文件】demo.mjs、other.mjs 均有第 2 行；【网络】放行旧响应；【界面】打开→切另一个文件。
 * 预期：最新文件先显示，旧请求结束也不会覆盖它，不产生写入。
 * 单号：REQ-20261124-006
 */
test('SC-06 旧文件迟到不覆盖最新选择', async function testLatestSourceSelectionWins(t) {
  // 输入：默认文件读响应挂起，但真实处理第二个文件。
  const gate = Promise.withResolvers();
  const first = 'scripts/demo.mjs';
  const f = await f_open(t, [[first, '2'], ['scripts/other.mjs', '2']], [{
    path: '/api/fs/file', method: 'GET', query: { path: first }, phase: 'response', wait: gate.promise, once: true,
  }]);
  const writes = f.requests('POST', /.*/).length;
  try {
    // 预期 1：旧读挂起时可以切换到另一文件。
    const open = f.page.getByRole('button', { name: '查看代码', exact: true });
    assert.equal(await open.count(), 1, '应能打开含两个文件的查看弹层');
    await open.click();
    await expect.poll(() => f.requests('GET', '/api/fs/file').length, { message: '切换前，旧文件请求应已到服务端' }).toBe(1);
    const dialog = f.page.getByRole('dialog').filter({ hasText: '当前工作区源码' });
    await dialog.getByRole('button', { name: /scripts\/other.mjs/ }).click();
    await expect(dialog.locator('[data-uncovered-line="2"]'), '最新选择应先展示 other.mjs 第 2 行').toContainText('export const other = 9;');

    // 预期 2：旧响应投递或取消后，最新选择的结果仍保留。
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/fs/file')[0]?.finished, {
      message: '旧文件响应应已送达或因取消而结束',
    }).toBe(true);
    // 等浏览器处理请求结束并完成一次绘制，再核对弹层。
    await f.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(dialog.locator('[data-uncovered-line="2"]'), '旧请求结束后最新选择仍显示').toContainText('export const other = 9;');
    await expect(dialog, '旧源码不得覆盖当前文件').not.toContainText('export const first = 1;');
    assert.equal(f.requests('POST', /.*/).length, writes, '切换与旧请求结束不产生写入');
  } finally {
    gate.resolve();
  }
});

/**
 * 场景：英文界面先看有未覆盖行的报告，再看另一条空报告。
 * 输入：【文件】报告含 demo.mjs 第 2 行（仍是带「执行日期」行的旧报告），另一报告无未覆盖行；
 * 【界面】切英文→查看→关闭→打开空报告。
 * 预期：入口、当前源码提示和关闭控件可用英文操作；英文弹层同样不显示报告执行日期
 *（REQ-20261126-006：中英文案一并清理）；空报告保留说明且不读取文件。
 * 单号：REQ-20261124-006；弹层英文日期预期修订自 REQ-20261126-006
 */
test('SC-07 英文查看源码并返回空报告', async function testUncoveredSourceLocaleAndEmptyReport(t) {
  // 输入：两条已接受需求，一条含未覆盖位置，一条为空报告。
  const f = await f_open(t, [['scripts/demo.mjs', '2']]);
  const pane = f.page.locator('#reportSummary [data-summary-block="runs"]');
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后页面语言应为英文').toHaveAttribute('lang', 'en');
  await pane.locator('.coverage-report pre').waitFor({ state: 'visible' });

  // 预期 1：英文查看入口与弹层提示可操作，源码原文可见；弹层不显示报告执行日期。
  const open = pane.getByRole('button', { name: /^(View (?:source|code)|View uncovered (?:source|code))$/i });
  assert.equal(await open.count(), 1, '英文页签应显示英文查看源码入口');
  await open.click();
  const dialog = f.page.getByRole('dialog');
  await expect(dialog, '英文界面应明确当前工作区来源').toContainText(/current workspace/i);
  await expect(dialog, '切换英文不改变源码文本').toContainText('export const first = 1;');
  // 弹层头部与源码都已渲染完成，再整体读取英文弹层可见文本，核对其中的日期标注与日期值
  const dialogText = await dialog.innerText();
  assert.ok(!/Report execution date/i.test(dialogText), `英文弹层不应显示报告执行日期，实际可见文本：${dialogText}`);
  assert.ok(!dialogText.includes('2026-11-24'), `旧报告里的执行日期值不应出现在英文弹层，实际可见文本：${dialogText}`);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  const reads = f.requests('GET', '/api/fs/file').length;

  // 预期 2：空报告加载结束后仍有说明，不显示无效入口也不再读取源码。
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_openItem(f, f.empty.id);
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示，下面的等待即就绪信号。
  await pane.locator('.coverage-report pre').waitFor({ state: 'visible' });
  await expect(pane, '空报告应明确没有未覆盖行').toContainText(/无未覆盖行|no uncovered lines/i);
  assert.equal(await open.count(), 0, '空报告不提供查看源码入口');
  assert.equal(f.requests('GET', '/api/fs/file').length, reads, '浏览空报告不产生新的源码读取');
});
