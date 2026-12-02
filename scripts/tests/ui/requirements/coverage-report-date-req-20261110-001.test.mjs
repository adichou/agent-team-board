// REQ-20261126-006 覆盖率报告的运行输出后面去掉执行日期（REQ-20261110-001 的精确反向）：真实页面
// 与生产前后端，外部 Node 命令经 t_onRun 提供原始 TAP / 覆盖率表 / 退出码；时钟边界经
// node:module register hook 向 scripts/lib/case-coverage.mjs 注入 litenvi-node/lite-timer.mjs 的
// Date 遮蔽绑定（未 mock 时透传原生，与 dispatch-world 同型装配），时区边界经 process.env.TZ
// 显式钉住东八区并在收尾恢复——两者都只控制环境，不替换报告生成、解析、留痕提交或页面逻辑。
// 时钟装配保留的原因：规格要求报告不再含任何时间信息，跨过本地零点重复生成时内容仍逐字节相同；
// 只要报告生成还读取日期，虚拟时钟就会让它在断言上暴露。
// 文件名与四个测试回调的方法名沿用 REQ-20261110-001 登记时的名称，保证该条目 test-cases.md 的
// 既有 code-ref-js 引用仍可解析；用例标题、注释与断言已按 REQ-20261126-006 的规格改写。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_openReqBoard as openBaseBoard, i_boardData as baseBoardData, i_item, i_itemDirectory as baseItemDirectory } from '../../lib/lite-board.mjs';
import { i_openItem, i_drawerTab, i_lane } from '../../lib/req-selectors.mjs';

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
// 字符串）；用例都先经 f_freezeClockAt 钉住东八区，进程级恢复在文件收尾统一完成。
const f_originalTz = process.env.TZ;
after(() => {
  if (f_originalTz === undefined) delete process.env.TZ; else process.env.TZ = f_originalTz;
});

// 私有：钉住东八区并冻结虚拟时钟到指定纪元；时区与虚拟时钟都经本用例收尾恢复（TZ 原值可能未设置，
// 恢复时删除键而不是写回字符串），不依赖文件级 after 兜底。
function f_freezeClockAt(t, now) {
  const originalTz = process.env.TZ;
  process.env.TZ = f_TZ;
  liteTimer.t_mock({ now });
  t.after(() => {
    if (originalTz === undefined) delete process.env.TZ; else process.env.TZ = originalTz;
    liteTimer.t_unmock();
  });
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

// 私有：报告结构断言共用的匹配式——「## 覆盖率」标题（其后可带一行「本单新增行覆盖」汇总）→ 代码
// 围栏 → 围栏结束后恰好一个空行 → 「## 标准错误输出」。围栏与下一节之间出现任何其他行（执行日期
// 行、占位或替代文字）都会让匹配失败。标题后的空行数量、标准错误原文的换行都属于既有排版，
// 不在约束之内。
const f_FENCE_TO_STDERR = /## 覆盖率\n+(?:- 本单新增行覆盖：[^\n]*\n+)?````text\n[\s\S]*?\n````\n\n## 标准错误输出\n/;

/** 场景：基本信息「代码检视」按钮生成覆盖率报告——运行输出（「覆盖率」节）之后不再带执行日期行
 * （REQ-20261126-006 取消 REQ-20261110-001 加的日期行）：「覆盖率」节代码围栏结束后隔一个空行，
 * 下一行直接是「## 标准错误输出」，不留日期、空白占位或替代文字；三节内容与顺序不变；「代码检视」
 * 摘要区的 Markdown 预览同样看不到这一行。
 * 输入：【文件】内存卷项目根与被引测试文件；【命令】覆盖率命令返回通过 TAP 与全绿覆盖率表；
 * 【时钟】lite-timer 冻结在 2026-11-24T17:30:00.000Z，时区钉东八区（本地 2026-11-25 01:30，与 UTC
 * 日期不同——报告不应再读取日期，任何时点生成的结果都相同）。
 * 预期：生成前没有报告；生成后报告不含「执行日期」，「覆盖率」围栏之后直接是「## 标准错误输出」；
 * 三节顺序为「用例统计 → 覆盖率 → 标准错误输出」，统计与标准错误内容照常写入；摘要区预览不含
 * 「执行日期」。
 * 单号：REQ-20261126-006（修订自 REQ-20261110-001 的同名用例，预期按新规格翻转）。 */
test('SC-01 覆盖率报告不再带执行日期', async function testCoverageReportCarriesLocalExecutionDate(t) {
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': f_casesMd() } });
  const f = await f_openBoard(t, f_boardData({ items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
  } }));
  f.commandOutputs.coverage = { status: 0, stderr: '', stdout: f_coverageStdout() };
  f_freezeClockAt(t, '2026-11-24T17:30:00.000Z'); // 东八区本地 2026-11-25 01:30（UTC 仍为 11-24）
  const reportPath = `${f_itemDirectory(a)}/coverage-report.md`;
  assert.equal(f.environment.fs.exists(reportPath), false, '生成前不应已有覆盖率报告');
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 操作：基本信息「代码检视」按钮一键生成——完成后留在基本信息（BUG-20261202-005：代码检视页签已去掉）
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  // 预期 1：报告落条目目录，运行输出之后不再有执行日期行
  assert.ok(f.environment.fs.exists(reportPath), '覆盖率报告应落条目目录');
  const report = f.environment.fs.readTextFile(reportPath);
  assert.doesNotMatch(report, /执行日期/, `报告不应再带执行日期行：\n${report}`);
  // 预期 2：覆盖率围栏之后隔一个空行直接是标准错误输出节——不留日期、占位或替代文字
  assert.match(report, f_FENCE_TO_STDERR, `覆盖率节之后应直接是标准错误输出节：\n${report}`);
  // 预期 3：三节顺序与内容不变
  const statsAt = report.indexOf('## 用例统计');
  const coverageAt = report.indexOf('## 覆盖率');
  const stderrAt = report.indexOf('## 标准错误输出');
  assert.ok(statsAt !== -1 && coverageAt > statsAt && stderrAt > coverageAt, `三节顺序应为用例统计 → 覆盖率 → 标准错误输出：\n${report}`);
  assert.match(report, /- 用例总数：1\n- 通过：1\n- 失败：0/, `用例统计应照常写入：\n${report}`);
  assert.match(report, /## 标准错误输出\n\n````text\n（无）\n````/, `无标准错误时应写入既有的「（无）」：\n${report}`);
  // 预期 4：摘要区 Markdown 预览同步不再呈现执行日期行（既有渲染管线；等预览渲染完成再核对）
  const preview = f.page.locator(`#reportSummary [data-summary-block="runs"] .coverage-report`);
  await expect(preview.locator('pre').first(), "摘要区预览应渲染报告代码块：f.page.locator(`#reportSummary [data-summary-block=\"runs\"] .coverage-report pre`)").toBeVisible();
  await expect(preview, "摘要区预览不应再呈现执行日期行：f.page.locator(`#reportSummary [data-summary-block=\"runs\"] .coverage-report`)").not.toContainText('执行日期');
});

/** 场景：覆盖率命令退出码非 0（有用例失败）时报告照常生成，同样不带执行日期行——去掉日期不以
 * 退出码为条件，「标准错误输出」节保留命令的标准错误原文。
 * 输入：【文件】内存卷项目根与被引测试文件；【命令】覆盖率命令返回真实失败形态 TAP（夹具两例
 * 一过一败）与退出码 1、标准错误；【时钟】冻结在 2026-11-24T18:00:00.000Z（东八区本地
 * 2026-11-25 02:00）。
 * 预期：报告生成且不含「执行日期」，覆盖率围栏之后直接是标准错误输出节；失败计数与标准错误原文保留。
 * 修订依据（BUG-20261126-001）：用例统计自该单起按登记口径——本例登记夹具全部两例
 * （passCase + failCase），TAP 输入改为含「not ok」行的真实失败形态，使「一过一败」在统计口径
 * 统一前后都是 2/1/1，断言在两阶段都成立。
 * 单号：REQ-20261126-006（修订自 REQ-20261110-001 的同名用例，预期按新规格翻转）。 */
test('SC-02 命令失败的报告同样不带执行日期', async function testFailedCoverageReportStillCarriesDate(t) {
  // 登记夹具全部两例：统计口径以登记为准（BUG-20261126-001），失败用例β也须登记才进统计行
  const dualCasesMd = [
    '# 测试用例', '',
    '```code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'passCase' }, null, 2), '```', '',
    '```code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'failCase' }, null, 2), '```', '',
  ].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': dualCasesMd } });
  const f = await f_openBoard(t, f_boardData({ items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
  } }));
  const failingStdout = f_coverageStdout()
    .replace('ok 1 - 通过用例α', 'ok 1 - 通过用例α\nnot ok 2 - 失败用例β')
    .replace('# tests 1', '# tests 2')
    .replace('# fail 0', '# fail 1');
  f.commandOutputs.coverage = { status: 1, stderr: '覆盖率命令的标准错误\n', stdout: failingStdout };
  f_freezeClockAt(t, '2026-11-24T18:00:00.000Z'); // 东八区本地 2026-11-25 02:00
  const reportPath = `${f_itemDirectory(a)}/coverage-report.md`;
  assert.equal(f.environment.fs.exists(reportPath), false, '生成前不应已有覆盖率报告');
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 操作：仍从基本信息「代码检视」按钮生成
  await f.page.locator(i_drawerTab('info')).click();
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  // 预期：失败运行的报告同样不带执行日期，围栏之后直接是标准错误输出节，失败计数与标准错误原文保留
  assert.ok(f.environment.fs.exists(reportPath), '失败运行也应生成覆盖率报告');
  const report = f.environment.fs.readTextFile(reportPath);
  assert.doesNotMatch(report, /执行日期/, `命令失败的报告不应带执行日期行：\n${report}`);
  assert.match(report, f_FENCE_TO_STDERR, `覆盖率节之后应直接是标准错误输出节：\n${report}`);
  assert.match(report, /- 用例总数：2\n- 通过：1\n- 失败：1/, `失败计数应照常写入用例统计（登记口径：登记两例一过一败）：\n${report}`);
  assert.match(report, /## 标准错误输出\n\n````text\n覆盖率命令的标准错误/, `失败运行的标准错误仍应保留：\n${report}`);
});

/** 场景：执行日期行取消后，报告内容不再含任何时间信息——命令输出相同的重复生成，无论同日还是
 * 跨过本地零点，报告逐字节相同，留痕提交按无差异跳过；命令输出变化时照常重新留痕。
 * 输入：【文件】内存卷项目根与被引测试文件；【命令】前三轮生成返回相同覆盖率输出（退出码 0），
 * 第四轮返回登记用例转败的输出（BUG-20261126-001 修订：统计按登记口径后，用登记用例结果变化
 * 验证「输出变化反映到报告」）；【时钟】东八区，起始于 2026-11-25T09:00:00.000Z（本地 17:00），
 * 第二轮前推进 2 小时（本地同日 19:00），第三轮前再推进 7 小时（跨本地零点至 2026-11-26 02:00）。
 * 预期：- 第一轮报告不带执行日期，产生一次覆盖率留痕提交；
 *       - 第二轮（同日）报告与第一轮逐字节一致，覆盖率留痕因无差异跳过（提交数不增）；
 *       - 第三轮（跨日）报告仍与上轮逐字节相同、不带执行日期，覆盖率留痕提交数仍不增加；
 *       - 第四轮（命令输出变化）报告内容有差异，覆盖率留痕重新提交（提交数 +1）。
 * 单号：REQ-20261126-006（修订自 REQ-20261110-001 的同名用例，跨日预期按新规格翻转）。 */
test('SC-03 跨日重复生成内容不变且不再重新留痕', async function testSameDaySkipAndCrossDayRecommit(t) {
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
    await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
    // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；修复前生成会切到该页签，这里回到基本信息再读摘要区
    if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  };
  assert.equal(f.environment.fs.exists(reportPath), false, '生成前不应已有覆盖率报告');
  assert.equal(f_coverageCommits().length, 0, '生成前不应有覆盖率留痕提交');
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 第一轮（本地 2026-11-25 17:00）：报告不带执行日期并留痕一次
  await f_generate();
  const report1 = f.environment.fs.readTextFile(reportPath);
  assert.doesNotMatch(report1, /执行日期/, `第一轮报告不应带执行日期行：\n${report1}`);
  assert.match(report1, f_FENCE_TO_STDERR, `覆盖率节之后应直接是标准错误输出节：\n${report1}`);
  assert.equal(f_coverageCommits().length, 1, '第一轮生成应产生一次覆盖率留痕提交');
  // 第二轮（本地同日 19:00）：命令输出相同——内容与上轮逐字节一致，无差异跳过留痕
  await liteTimer.t_advanceMs(2 * 60 * 60 * 1000);
  await f_generate();
  const report2 = f.environment.fs.readTextFile(reportPath);
  assert.equal(report2, report1, '同日重复生成且命令输出相同：报告应与上轮逐字节一致');
  assert.equal(f_coverageCommits().length, 1, '同日重复生成内容无差异应跳过覆盖率留痕提交（不产生空提交）');
  // 第三轮（跨本地零点至 2026-11-26 02:00）：报告不含任何时间信息——内容仍与上轮逐字节相同，不再因跨日重新留痕
  await liteTimer.t_advanceMs(7 * 60 * 60 * 1000);
  await f_generate();
  const report3 = f.environment.fs.readTextFile(reportPath);
  assert.doesNotMatch(report3, /执行日期/, `跨过本地零点生成的报告不应带执行日期行：\n${report3}`);
  assert.equal(report3, report2, '跨过本地零点再生成且命令输出相同：报告内容不含时间信息，应与上轮逐字节相同');
  assert.equal(f_coverageCommits().length, 1, '跨日重复生成内容无差异：不应再产生覆盖率留痕提交');
  // 第四轮：命令输出变化——BUG-20261126-001 修订：用例统计按登记口径后，「整份文件 # tests 变多
  // 而登记用例结果不变」不再引起报告差异；改为登记用例自身转败（not ok），验证「命令输出变化应
  // 反映到报告、照常重新留痕」的原意
  f.commandOutputs.coverage = { status: 1, stderr: '', stdout: f_coverageStdout()
    .replace('ok 1 - 通过用例α', 'not ok 1 - 通过用例α')
    .replace('# pass 1', '# pass 0')
    .replace('# fail 0', '# fail 1') };
  await f_generate();
  const report4 = f.environment.fs.readTextFile(reportPath);
  assert.match(report4, /- 用例总数：1\n- 通过：0\n- 失败：1/, `命令输出变化应反映到报告（登记用例转败，统计行同步）：\n${report4}`);
  assert.doesNotMatch(report4, /执行日期/, `命令输出变化后的报告同样不应带执行日期行：\n${report4}`);
  assert.notEqual(report4, report3, '命令输出变化后报告内容应产生差异');
  assert.equal(f_coverageCommits().length, 2, '命令输出变化时应照常重新留痕（提交数 +1）');
});

/** 场景：外部覆盖率命令输出里没有覆盖率表（如启动异常）时，页面生成的报告沿用现有做法——
 * 「覆盖率」节显示既有的占位说明，命令的标准错误原文保留；同样不带执行日期行。
 * 输入：【文件】有效用例引用，生成前没有报告；【命令】退出码 1、输出不含覆盖率表、标准错误
 * 「覆盖率执行没有产出表格」；【时钟】东八区 2026-11-25 凌晨（UTC 2026-11-24T18:00:00.000Z）；
 * 【界面】基本信息点击「代码检视」。
 * 预期：报告落盘且不含「执行日期」，覆盖率节之后直接是标准错误输出节，标准错误保持原文，
 * 摘要区预览同样不含执行日期。
 * 单号：REQ-20261126-006（修订自 REQ-20261110-001 的同名用例，预期按新规格翻转）。 */
test('SC-04 无覆盖率表的报告同样不带执行日期', async function testCoverageReportWithoutTableStillCarriesDate(t) {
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
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；修复前生成会切到该页签，这里回到基本信息再读摘要区
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  // 预期：无覆盖率表的报告同样不带执行日期，覆盖率节之后直接是标准错误输出节
  assert.ok(f.environment.fs.exists(reportPath), '无覆盖率表时也应生成覆盖率报告');
  const report = f.environment.fs.readTextFile(reportPath);
  assert.doesNotMatch(report, /执行日期/, `无覆盖率表的报告不应带执行日期行：\n${report}`);
  assert.match(report, f_FENCE_TO_STDERR, `无覆盖率表时覆盖率节之后也应直接是标准错误输出节：\n${report}`);
  assert.match(report, /````text\n（无未覆盖行[^\n]*）\n````/, `无覆盖率表时覆盖率节应沿用既有的占位说明：\n${report}`);
  assert.match(report, /## 标准错误输出[\s\S]*覆盖率执行没有产出表格/, '报告应保留原始标准错误');
  // 预期：摘要区预览同样不再呈现执行日期行（等预览渲染完成再核对）
  const preview = f.page.locator(`#reportSummary [data-summary-block="runs"] .coverage-report`);
  await expect(preview.locator('pre').first(), "摘要区预览应渲染报告代码块：f.page.locator(`#reportSummary [data-summary-block=\"runs\"] .coverage-report pre`)").toBeVisible();
  await expect(preview, "摘要区预览不应呈现无覆盖率表报告的执行日期：f.page.locator(`#reportSummary [data-summary-block=\"runs\"] .coverage-report`)").not.toContainText('执行日期');
});
