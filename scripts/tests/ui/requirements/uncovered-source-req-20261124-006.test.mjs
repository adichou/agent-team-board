// 未覆盖源码查看：真实页面与生产前后端，报告/源码播种内存卷，仅在环境响应边界注入等待。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openReqBoard, i_boardData, i_item, i_itemDirectory, i_PROJECT_ROOT, i_readState } from '../../lib/lite-board.mjs';
import { i_openItem, i_drawerTab, i_lane } from '../../lib/req-selectors.mjs';

const f_source = '// 上下文起点\nexport const first = 1;\n// 中间上下文\nexport const second = 2;\nexport const third = 3;\n// 上下文终点\n';
const f_other = '// 另一个文件\nexport const other = 9;\n';
const f_markup = '<script>globalThis.sourceExecuted = true</script>\n';

// 私有：只构造初始报告，不预置查看代码的业务输出。
function f_report(rows) {
  return '# 测试覆盖率报告\n\n## 覆盖率\n\n```text\n# file | uncovered lines\n' + rows.map(([file, lines]) => `# ${file} | ${lines}`).join('\n') + '\n```\n\n执行日期：2026-11-24\n';
}

// 私有：底层 i_openBoard 显式 t_mock，源码及报告只在初始 seed 写入，观测阶段只读。
async function f_open(t, rows, faults = []) {
  const item = i_item(1, { status: 'accepted', docs: { 'coverage-report.md': f_report(rows) } });
  const fixture = await i_openReqBoard(t, i_boardData({ items: [item], faults, seed(fs) {
    fs.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/demo.mjs`, f_source);
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/other.mjs`, f_other);
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/short.mjs`, 'export const one = 1;\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/markup.mjs`, f_markup);
    fs.writeFileSync('/mock/outside.mjs', 'PRIVATE_OUTSIDE_SOURCE');
  } }));
  await i_lane(fixture, 'accepted');
  await i_openItem(fixture, item.id);
  await fixture.page.locator(i_drawerTab('coverage')).click();
  await fixture.page.locator('[data-report-block="runs"] .coverage-report pre').waitFor({ state: 'visible' });
  return { ...fixture, item, reportPath: `${i_itemDirectory(item)}/coverage-report.md` };
}

/**
 * 场景：从条目检视报告查看未覆盖源码并切换文件。
 * 输入：【文件】demo.mjs 2、4-5 行与 other.mjs 2 行，报告日期 2026-11-24；【界面】查看代码→切文件→关闭。
 * 预期：工作区语义、行号/上下文/高亮准确，切换有效，查看无写入。
 * 单号：REQ-20261124-006
 */
test('SC-01 查看未覆盖源码并切换区间', async function testViewUncoveredSource(t) {
  // 输入：报告与当前工作区源码有相同目标位置。
  const f = await f_open(t, [['scripts/demo.mjs', '2, 4-5'], ['scripts/other.mjs', '2']]);
  const report = f.environment.fs.readTextFile(f.reportPath);
  const state = JSON.stringify(i_readState(f, f.item.id));
  const commits = f.environment.git.i_log().length;
  const writes = f.requests('POST', /.*/).length;
  // 预期 1：加载完成的检视报告应提供可见的查看入口。
  assert.equal(await f.page.getByRole('button', { name: '查看代码', exact: true }).count(), 1, '有未覆盖行时应提供查看代码入口');
  await f.page.getByRole('button', { name: '查看代码', exact: true }).click();
  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前工作区源码' });
  // 预期 2：默认位置含实际代码及上下文，报告日期保留。
  await expect(dialog, '弹层应明确当前源码而非历史快照').toBeVisible();
  await expect(dialog, '弹层应保留报告执行日期').toContainText('2026-11-24');
  await expect(dialog, '应看到未覆盖代码精确内容').toContainText('export const first = 1;');
  await expect(dialog, '应提供目标相邻上下文').toContainText('// 上下文起点');
  await expect(dialog.locator('[data-uncovered-line="2"]'), '第2行应标为未覆盖高亮').toContainText('first');
  await dialog.getByRole('button', { name: /4.*5/ }).click();
  await expect(dialog.locator('[data-uncovered-line="4"]'), '连续区间首行应高亮').toContainText('second');
  await expect(dialog.locator('[data-uncovered-line="5"]'), '连续区间末行应高亮').toContainText('third');
  await dialog.getByRole('button', { name: /scripts\/other.mjs/ }).click();
  await expect(dialog, '切换后显示所选文件精确代码').toContainText('export const other = 9;');
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  // 预期 3：关闭返回报告，独立文件与提交账本证明只读。
  await expect(f.page.locator('[data-report-block="runs"]'), '关闭后报告仍可见').toBeVisible();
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
  await dialog.getByRole('button', { name: /scripts\/other.mjs/ }).click();
  await expect(dialog, '其他文件仍能正常查看').toContainText('export const other = 9;');
});

/**
 * 场景：从报告打开越界路径及含脚本的合法源码。
 * 输入：【文件】../outside.mjs 含机密，markup.mjs 含 script 文本；【界面】查看→切合法源码。
 * 预期：越界拒绝，合法脚本仅作为文本且不执行，无写入。
 * 单号：REQ-20261124-006
 */
test('SC-03 越界路径拒绝且源码脚本不执行', async function testUnsafeSource(t) {
  // 输入：恶意报告路径与代码文本只为初始输入。
  const f = await f_open(t, [['../outside.mjs', '1'], ['scripts/markup.mjs', '1']]);
  const writes = f.requests('POST', /.*/).length;
  // 预期 1：查看入口承接异常路径并给出安全反馈。
  assert.equal(await f.page.getByRole('button', { name: '查看代码', exact: true }).count(), 1, '异常报告路径也应进入安全校验而非缺失查看功能');
  await f.page.getByRole('button', { name: '查看代码', exact: true }).click();
  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前工作区源码' });
  await expect(dialog, '项目外路径必须拒绝').toContainText(/路径.*无效|项目.*之外|越界|禁止/);
  await expect(dialog, '项目外机密不得泄露到页面').not.toContainText('PRIVATE_OUTSIDE_SOURCE');
  await dialog.getByRole('button', { name: /scripts\/markup.mjs/ }).click();
  // 预期 2：文本可见且脚本不执行，独立全局值与请求观测交叉验证。
  await expect(dialog, '脚本源码应以纯文本完整展示').toContainText(f_markup.trim());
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
  // 输入：仅控制文件读取响应，实际服务仍执行生产逻辑。
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  t.after(() => { release(); });
  const f = await f_open(t, [['scripts/demo.mjs', '2']], [{ path: '/api/fs/file', method: 'GET', wait, once: true }]);
  // 预期 1：正常报告可打开源码查看。
  assert.equal(await f.page.getByRole('button', { name: '查看代码', exact: true }).count(), 1, '存在未覆盖行时应有查看代码入口');
  await f.page.getByRole('button', { name: '查看代码', exact: true }).click();
  const dialog = f.page.getByRole('dialog').filter({ hasText: '当前工作区源码' });
  await expect(dialog, '读取挂起时应显示加载反馈').toContainText(/加载|读取中/);
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  release();
  await f.page.waitForLoadState('networkidle');
  // 预期 2：等待网络完成后再检查关闭状态，防止迟到覆盖。
  await expect(dialog, '迟到响应不得重开已关闭的查看弹层').toHaveCount(0);
  await expect(f.page.locator('[data-report-block="runs"]'), '关闭加载后原报告保持可见').toBeVisible();
});
