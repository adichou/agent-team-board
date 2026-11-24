// REQ-20261110-001 覆盖率报告执行日期：真实页面与生产前后端，外部 Node 命令经 t_onRun 提供
// 原始 TAP / 覆盖率表 / 退出码；报告日期的时钟边界经 node:module register hook 向
// scripts/lib/case-coverage.mjs 注入 litenvi-node/lite-timer.mjs 的 Date 遮蔽绑定（未 mock 时
// 透传原生，与 dispatch-world 同型装配），时区边界经 process.env.TZ 显式钉住东八区并在收尾
// 恢复——两者都只控制环境，不替换报告生成、解析、留痕提交或页面逻辑。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_openReqBoard as openBaseBoard, i_boardData as baseBoardData, i_item, i_itemDirectory as baseItemDirectory } from '../../lib/lite-board.mjs';
import { i_openItem, i_SEL, i_drawerTab, i_lane } from '../../lib/req-selectors.mjs';

// 时钟遮蔽注入：仅 case-coverage.mjs 的 Date 绑定落在 lite-timer 门面（进程级幂等注册，
// 须先于服务端动态导入链执行——模块体即执行）。不注入定时器绑定：覆盖率运行的真实
// setTimeout 超时保护不受虚拟时钟影响。
const f_COVERAGE_MODULE = new URL('../../../lib/case-coverage.mjs', import.meta.url).href;
const f_timerModule = import.meta.resolve('litenvi-node/lite-timer.mjs');
const f_timerPrepend = `import { Date } from ${JSON.stringify(f_timerModule)};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_COVERAGE_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_PROJECT_ROOT = '/mock/coverage-date-project';
const f_DEMO_TEST_FILE = 'scripts/tests/demo.test.mjs';
const f_TZ = 'Asia/Shanghai'; // UTC+8 无夏令时：本地日期与 UTC 日期的差值可预期
// 只读取测试展示所需的源码文本；源码解析仍由 ATB 服务端真实执行。
const f_DEMO_SOURCE = liteFs.readFileSync(fileURLToPath(new URL('../../lib/fixtures/case-execution.fixture.mjs', import.meta.url)), 'utf8');

// 私有：项目与源码均留在内存卷，不向原生模块加载器提供真实临时目录。
const f_boardData = provided => baseBoardData({ ...provided, projectRoot: f_PROJECT_ROOT });
const f_itemDirectory = entry => baseItemDirectory(entry, f_PROJECT_ROOT);

// 私有：装配外部覆盖率命令输出；不替换 ATB 路由、解析、报告生成或页面逻辑。
async function f_openBoard(t, provided) {
  const fixture = await openBaseBoard(t, provided);
  const outputs = { coverage: null };
  const entry = mgr.command('node');
  entry.t_onRun(async call => {
    if (call.argv[0] !== '--test' || call.options.cwd !== f_PROJECT_ROOT) return undefined;
    if (call.argv.includes('--experimental-test-coverage')) {
      if (!outputs.coverage) throw new Error('未配置本次覆盖率命令的原始输出');
      return outputs.coverage;
    }
    return undefined;
  });
  t.after(() => { entry.t_onRun(null); });
  return { ...fixture, commandOutputs: outputs };
}

// 时区边界：模块级保存原值并在 after 钩子恢复（原值可能未设置，恢复时删除键而不是写回
// 字符串）；三条用例都先经 f_freezeClockAt 钉住东八区，进程级恢复在文件收尾统一完成。
const f_originalTz = process.env.TZ;
after(() => {
  if (f_originalTz === undefined) delete process.env.TZ; else process.env.TZ = f_originalTz;
});

// 私有：钉住东八区并冻结虚拟时钟到指定纪元；虚拟时钟经用例收尾 t_unmock 恢复真实时间。
function f_freezeClockAt(t, now) {
  process.env.TZ = f_TZ;
  liteTimer.t_mock({ now });
  t.after(() => { liteTimer.t_unmock(); });
}

// 私有：最小 test-cases.md——单个 code-ref-js 引用（覆盖率运行范围解析的真实输入）。
const f_casesMd = () => [
  '# 测试用例',
  '',
  '```code-ref-js',
  JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'passCase' }, null, 2),
  '```',
  '',
].join('\n');

// 私有：覆盖率命令原始输出——TAP 汇总 + 原生覆盖率表（无未覆盖行，报告生成真实解析）。
const f_coverageStdout = () => [
  'TAP version 13', 'ok 1 - 通过用例α', '# tests 1', '# pass 1', '# fail 0',
  '# start of coverage report',
  '# file                     | line % | branch % | funcs % | uncovered lines',
  '# -------------------------|--------|----------|---------|----------------',
  '# all files                | 100.00 | 100.00   | 100.00  |',
  '# end of coverage report', '',
].join('\n');

/** 场景：基本信息「测试」按钮生成覆盖率报告，报告在运行输出（「覆盖率」节）之后带执行日期，
 * 日期取生成进程的本地时间而非 UTC——在 UTC 与本地日期不同的时点（东八区 2026-11-25 01:30，
 * 即 UTC 2026-11-24 17:30）生成，执行日期必须是本地日期 2026-11-25；页签 Markdown 预览同步
 * 可见该行。
 * 输入：【文件】内存卷项目根与被引测试文件；【命令】覆盖率命令返回通过 TAP 与全绿覆盖率表；
 * 【时钟】lite-timer 冻结在 2026-11-24T17:30:00.000Z，时区钉东八区。
 * 预期：报告含且仅含一行「执行日期：2026-11-25」，位于「## 覆盖率」之后、「## 标准错误输出」
 * 之前；不得出现 UTC 日期「执行日期：2026-11-24」；页签预览渲染出该行。
 * 单号：REQ-20261110-001。 */
test('SC-01 覆盖率报告带本地执行日期（UTC 跨日时点取本地值）', async function testCoverageReportCarriesLocalExecutionDate(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': f_casesMd() } });
  const f = await f_openBoard(t, f_boardData({ items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
  } }));
  f.commandOutputs.coverage = { status: 0, stderr: '', stdout: f_coverageStdout() };
  f_freezeClockAt(t, '2026-11-24T17:30:00.000Z'); // 东八区本地 2026-11-25 01:30（UTC 仍为 11-24）
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 操作：基本信息「测试」按钮一键生成——完成后自动切到测试报告页签
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator('#drawer [data-report-gen]').click();
  await expect(f.page.locator(i_drawerTab('coverage')), "生成完成后自动切到测试报告页签：f.page.locator(i_drawerTab('coverage'))").toHaveClass(/active/, { timeout: 30000 });
  // 预期 1：报告落条目目录，运行输出后带本地执行日期（不是 UTC 日期）
  const reportPath = `${f_itemDirectory(a)}/coverage-report.md`;
  assert.ok(f.environment.fs.exists(reportPath), '覆盖率报告应落条目目录');
  const report = f.environment.fs.readTextFile(reportPath);
  const dateIndex = report.indexOf('执行日期：2026-11-25');
  assert.ok(dateIndex !== -1, `报告应含本地执行日期 2026-11-25：\n${report}`);
  assert.equal(report.indexOf('执行日期：', dateIndex + 1), -1, '报告执行日期应只出现一次');
  assert.ok(dateIndex > report.indexOf('## 覆盖率'), '执行日期应在覆盖率节之后');
  assert.ok(dateIndex < report.indexOf('## 标准错误输出'), '执行日期应在标准错误输出节之前');
  assert.match(report, /^执行日期：\d{4}-\d{2}-\d{2}$/m, '执行日期应为YYYY-MM-DD独立行');
  assert.doesNotMatch(report, /执行日期：2026-11-24/, `不得写成 UTC 日期（本地已跨到 11-25）：\n${report}`);
  // 预期 2：页签 Markdown 预览同步呈现执行日期行（既有渲染管线，正文段落）
  await expect(f.page.locator(`${i_SEL.docView} [data-report-block="runs"] .coverage-report`), "页签 Markdown 预览呈现执行日期行：f.page.locator(`${i_SEL.docView} [data-report-block=\"runs\"] .coverage-report`)").toContainText('执行日期：2026-11-25');
});

/** 场景：覆盖率命令退出码非 0（有用例失败）时报告照常生成，执行日期行同样追加——日期标记
 * 本次执行，不以退出码拦截。
 * 输入：【文件】内存卷项目根与被引测试文件；【命令】覆盖率命令返回失败 TAP（# fail 1）、
 * 退出码 1 与标准错误；【时钟】冻结在 2026-11-24T18:00:00.000Z（东八区本地 2026-11-25 02:00）。
 * 预期：报告生成且带「执行日期：2026-11-25」，「标准错误输出」节保留命令标准错误。
 * 单号：REQ-20261110-001。 */
test('SC-02 命令失败的报告同样带执行日期', async function testFailedCoverageReportStillCarriesDate(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': f_casesMd() } });
  const f = await f_openBoard(t, f_boardData({ items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
  } }));
  f.commandOutputs.coverage = { status: 1, stderr: '覆盖率命令的标准错误\n', stdout: f_coverageStdout().replace('# fail 0', '# fail 1') };
  f_freezeClockAt(t, '2026-11-24T18:00:00.000Z'); // 东八区本地 2026-11-25 02:00
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator('#drawer [data-report-gen]').click();
  await expect(f.page.locator(i_drawerTab('coverage')), "失败运行的报告生成后同样切到测试报告页签：f.page.locator(i_drawerTab('coverage'))").toHaveClass(/active/, { timeout: 30000 });
  const report = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/coverage-report.md`);
  const dateIndex = report.indexOf('执行日期：2026-11-25');
  assert.ok(dateIndex !== -1, `报告应含本地执行日期 2026-11-25：\n${report}`);
  assert.equal(report.indexOf('执行日期：', dateIndex + 1), -1, '报告执行日期应只出现一次');
  assert.ok(dateIndex > report.indexOf('## 覆盖率'), '执行日期应在覆盖率节之后');
  assert.ok(dateIndex < report.indexOf('## 标准错误输出'), '执行日期应在标准错误输出节之前');
  assert.match(report, /^执行日期：\d{4}-\d{2}-\d{2}$/m, '执行日期应为YYYY-MM-DD独立行');
  assert.match(report, /## 标准错误输出\n[\s\S]*覆盖率命令的标准错误/, `失败运行的标准错误仍应保留：\n${report}`);
});

/** 场景：执行日期与留痕提交的联动——同一本地日期内重复生成，报告内容（含执行日期）与上轮
 * 完全相同，覆盖率留痕按无差异跳过；推进虚拟时钟跨过本地零点再生成，执行日期更新、报告
 * 产生差异并重新留痕提交。
 * 输入：【文件】内存卷项目根与被引测试文件；【命令】三轮生成返回相同覆盖率输出（退出码 0）；
 * 【时钟】东八区，起始于 2026-11-25T09:00:00.000Z（本地 17:00），第二轮前推进 2 小时（本地
 * 同日 19:00），第三轮前再推进 7 小时（跨本地零点至 2026-11-26 02:00）。
 * 预期：- 第一轮报告「执行日期：2026-11-25」，产生一次覆盖率留痕提交；
 *       - 第二轮（同日）报告与第一轮逐字节一致，覆盖率留痕因无差异跳过（提交数不增）；
 *       - 第三轮（跨日）报告「执行日期：2026-11-26」，覆盖率留痕重新提交（提交数 +1）。
 * 单号：REQ-20261110-001。 */
test('SC-03 同日重复生成跳过留痕与跨日重新留痕', async function testSameDaySkipAndCrossDayRecommit(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': f_casesMd() } });
  const f = await f_openBoard(t, f_boardData({ items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
  } }));
  f.commandOutputs.coverage = { status: 0, stderr: '', stdout: f_coverageStdout() };
  f_freezeClockAt(t, '2026-11-25T09:00:00.000Z'); // 东八区本地 2026-11-25 17:00
  const reportPath = `${f_itemDirectory(a)}/coverage-report.md`;
  const f_coverageCommits = () => f.environment.git.i_log().filter(c => /^doc: 测试覆盖率报告/.test(c.subject));
  const f_generate = async () => {
    await f.page.locator(i_drawerTab('info')).click();
    await f.page.locator('#drawer [data-report-gen]').click();
    await f.page.locator(`${i_drawerTab('coverage')}.active`).waitFor({ state: 'visible', timeout: 30000 });
  };
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 第一轮（本地 2026-11-25 17:00）：报告带当日执行日期并留痕一次
  await f_generate();
  const report1 = f.environment.fs.readTextFile(reportPath);
  const firstDateIndex = report1.indexOf('执行日期：2026-11-25');
  assert.ok(firstDateIndex !== -1, `报告应含本地执行日期 2026-11-25：\n${report1}`);
  assert.equal(report1.indexOf('执行日期：', firstDateIndex + 1), -1, '报告执行日期应只出现一次');
  assert.ok(firstDateIndex > report1.indexOf('## 覆盖率'), '执行日期应在覆盖率节之后');
  assert.ok(firstDateIndex < report1.indexOf('## 标准错误输出'), '执行日期应在标准错误输出节之前');
  assert.match(report1, /^执行日期：\d{4}-\d{2}-\d{2}$/m, '执行日期应为YYYY-MM-DD独立行');
  assert.equal(f_coverageCommits().length, 1, '第一轮生成应产生一次覆盖率留痕提交');
  // 第二轮（本地同日 19:00）：内容（含执行日期）与上轮完全一致——无差异跳过留痕
  await liteTimer.t_advanceMs(2 * 60 * 60 * 1000);
  await f_generate();
  const report2 = f.environment.fs.readTextFile(reportPath);
  assert.equal(report2, report1, '同一本地日期内重复生成，报告内容（含执行日期）应与上轮完全一致');
  assert.equal(f_coverageCommits().length, 1, '同日重复生成内容无差异应跳过覆盖率留痕提交（不产生空提交）');
  // 第三轮（跨本地零点至 2026-11-26 02:00）：执行日期更新、内容有差异、重新留痕
  await liteTimer.t_advanceMs(7 * 60 * 60 * 1000);
  await f_generate();
  const report3 = f.environment.fs.readTextFile(reportPath);
  const thirdDateIndex = report3.indexOf('执行日期：2026-11-26');
  assert.ok(thirdDateIndex !== -1, `报告应含本地执行日期 2026-11-26：\n${report3}`);
  assert.equal(report3.indexOf('执行日期：', thirdDateIndex + 1), -1, '报告执行日期应只出现一次');
  assert.ok(thirdDateIndex > report3.indexOf('## 覆盖率'), '执行日期应在覆盖率节之后');
  assert.ok(thirdDateIndex < report3.indexOf('## 标准错误输出'), '执行日期应在标准错误输出节之前');
  assert.match(report3, /^执行日期：\d{4}-\d{2}-\d{2}$/m, '执行日期应为YYYY-MM-DD独立行');
  assert.notEqual(report3, report2, '跨本地零点再生成，执行日期变化应使报告内容产生差异');
  assert.equal(f_coverageCommits().length, 2, '跨日生成的覆盖率报告应重新留痕提交');
});

/** 场景：外部覆盖率命令没有覆盖率表时，页面生成的报告仍包含本地执行日期。
 * 输入：【文件】有效用例引用；【命令】退出1、无覆盖率表、标准错误含启动信息；
 * 【时钟】东八区2026-11-25凌晨；【界面】基本信息点击测试。
 * 预期：报告落盘且日期出现一次，标准错误保持原文，页面预览包含日期。
 * 单号：REQ-20261110-001。 */
test('SC-04 无覆盖率表的报告仍带本地执行日期', async function testCoverageReportWithoutTableStillCarriesDate(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': f_casesMd() } });
  const f = await f_openBoard(t, f_boardData({ items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
  } }));
  f.commandOutputs.coverage = { status: 1, stdout: 'TAP version 13\n# tests 0\n# fail 0\n', stderr: '覆盖率执行没有产出表格\n' };
  f_freezeClockAt(t, '2026-11-24T18:00:00.000Z');
  const reportPath = `${f_itemDirectory(a)}/coverage-report.md`;
  assert.equal(f.environment.fs.exists(reportPath), false, '生成前不应已有覆盖率报告');
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator('#drawer [data-report-gen]').click();
  await f.page.locator(`${i_drawerTab('coverage')}.active`).waitFor({ state: 'visible', timeout: 30000 });
  const report = f.environment.fs.readTextFile(reportPath);
  assert.match(report, /^执行日期：2026-11-25$/m, '无覆盖率表的报告仍应含本地日期');
  assert.equal(report.match(/执行日期：/g)?.length, 1, '无覆盖率表时日期也只出现一次');
  assert.match(report, /## 标准错误输出[\s\S]*覆盖率执行没有产出表格/, '报告应保留原始标准错误');
  assert.match(await f.page.locator(`${i_SEL.docView} [data-report-block="runs"] .coverage-report`).innerText(), /执行日期：2026-11-25/, '页签应呈现无覆盖率表报告的执行日期');
});
