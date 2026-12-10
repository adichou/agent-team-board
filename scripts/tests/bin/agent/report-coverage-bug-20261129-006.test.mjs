// 上报测试报告不再要求 Agent 自报覆盖率（BUG-20261129-006）lite 进程内用例：atb report / show /
// --help 经 lite-child_process 执行真实 atb 命令，报告、状态文件与命令输出在内存卷直接核对。
// 承接 dev-closeout.test.mjs 的 report 装配口径（无工作区的 in-progress 条目直接上报）。
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';
import { i_seedLedgerItem } from '../../lib/dispatch-world.mjs';

const f_ID = 'BUG-20261129-006';
const f_itemDir = `${i_BOARD_ROOT}/data/bugs/${f_ID}`;
const f_STATUS = `${i_BOARD_ROOT}/runtime/status/${f_ID}.json`;

// 私有：执行一条真实 atb 命令，返回退出码与合并后的输出。
const f_runAtb = async (args) => {
  const child = liteChildProcess.spawn('atb', [...args], { cwd: i_PROJECT_ROOT, env: i_installedAtbEnv(process.env) });
  let stdout = '', stderr = '';
  child.stdout.on('data', (c) => { stdout += c; });
  child.stderr.on('data', (c) => { stderr += c; });
  const closed = await liteChildProcess.waitForClose(child);
  return { status: closed.code, stdout, stderr, out: `${stdout}${stderr}` };
};
// 私有：读取条目的状态文件（runtime/status/<ID>.json）。
const f_readStatus = (f) => JSON.parse(f.environment.fs.readTextFile(f_STATUS));

/** 场景：不测量覆盖率时，Agent 不带 --coverage 直接上报。
 * 输入：【文件】in-progress 的 Bug 条目；【命令】atb report <ID> --summary "未测量覆盖率"。
 * 预期：上报成功（护栏：当前实现已满足，BUG-20261129-006 不登记为红灯用例）；test-report.md 不出现任何自报覆盖率百分比；lastReport.coverage 不是数字；
 * 最近一条历史记录不含「覆盖率 N%」；其余上报信息（时间、摘要）照常落账。
 * 单号：BUG-20261129-006。 */
test('护栏：不带覆盖率上报成功且报告与账本没有覆盖率数字', async function testReportWithoutCoverageWritesNoNumber(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      i_seedLedgerItem('/mock/project', { id: f_ID, type: 'bug', title: '未测量覆盖率的上报', status: 'in-progress', owner: 'fixture-dev' });
    },
  });
  // 输入：不带 --coverage 上报
  const report = await f_runAtb(['report', f_ID, '--summary', '未测量覆盖率', '--by', 'fixture-dev']);
  // 预期 1：上报成功
  assert.equal(report.status, 0, `report 应成功：${report.out}`);
  // 预期 2：报告文件不含自报覆盖率百分比
  const md = f.environment.fs.readTextFile(`${f_itemDir}/test-report.md`);
  assert.doesNotMatch(md, /覆盖率\s*[:：]\s*\d+(\.\d+)?%/, `报告不应出现自报覆盖率百分比：\n${md}`);
  assert.match(md, /总结[\s\S]*未测量覆盖率/, '上报摘要应写入报告');
  // 预期 3：状态文件 lastReport 没有覆盖率数字，历史记录不带覆盖率
  const st = f_readStatus(f);
  assert.equal(st.status, 'in-progress', '上报后条目应处于待人工确认');
  assert.ok(st.lastReport, '应记录最近报告');
  assert.equal(typeof st.lastReport.coverage === 'number', false, `lastReport.coverage 不得是数字：${JSON.stringify(st.lastReport)}`);
  assert.equal(st.lastReport.summary, '未测量覆盖率', '摘要应照常记录');
  const last = st.history.at(-1);
  assert.match(last.note, /上报测试报告/, '历史应记录上报');
  assert.doesNotMatch(last.note, /覆盖率/, `历史记录不应带覆盖率：${last.note}`);
});

/** 场景：旧版本 atb（或照旧习惯填数的 Agent）仍带 --coverage 0 上报。
 * 输入：【文件】in-progress 的 Bug 条目；【命令】atb report <ID> --coverage 0 --summary "未测量覆盖率"。
 * 预期：上报不报错；0 不写进 lastReport、历史记录、报告文件和命令回显——未测量不再被记成 0%。
 * 单号：BUG-20261129-006。 */
test('SC-01 带 --coverage 0 上报被忽略且不报错', async function testLegacyCoverageFlagIsIgnored(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      i_seedLedgerItem('/mock/project', { id: f_ID, type: 'bug', title: '旧版本带覆盖率上报', status: 'in-progress', owner: 'fixture-dev' });
    },
  });
  // 输入：带 --coverage 0 上报
  const report = await f_runAtb(['report', f_ID, '--coverage', '0', '--summary', '未测量覆盖率', '--by', 'fixture-dev']);
  // 预期 1：不报错
  assert.equal(report.status, 0, `带 --coverage 的上报不应报错：${report.out}`);
  // 预期 2：命令回显不带覆盖率百分比
  assert.doesNotMatch(report.out, /覆盖率\s*0%/, `回显不应出现覆盖率 0%：${report.out}`);
  // 预期 3：状态与报告均不含覆盖率数字
  const st = f_readStatus(f);
  assert.equal(typeof st.lastReport.coverage === 'number', false, `lastReport.coverage 不得是数字：${JSON.stringify(st.lastReport)}`);
  assert.doesNotMatch(st.history.at(-1).note, /覆盖率/, `历史记录不应带覆盖率：${st.history.at(-1).note}`);
  const md = f.environment.fs.readTextFile(`${f_itemDir}/test-report.md`);
  assert.doesNotMatch(md, /覆盖率\s*[:：]\s*0%/, `报告不应把未测量记成 0%：\n${md}`);
  // 预期 4：show 的文字输出同样不输出覆盖率（与 SC-02 同口径）
  const show = await f_runAtb(['show', f_ID]);
  assert.equal(show.status, 0, `show 应成功：${show.out}`);
  const reportLine = show.stdout.split('\n').find(text => text.includes('最近报告：'));
  assert.ok(reportLine, `show 应输出最近报告行：${show.stdout}`);
  // 只核对「最近报告」行：标题、摘要等用户文字不在本单预期内（夹具标题与摘要本身含「覆盖率」）
  assert.doesNotMatch(reportLine, /覆盖率\s*0%|\d+(\.\d+)?%/, `最近报告行不应输出自报覆盖率百分比：${reportLine}`);
});

/** 场景：存量条目的状态文件里已经存有旧的 lastReport.coverage（历史缺陷留下的 0）。
 * 输入：【文件】in-progress 条目，lastReport.coverage = 0；【命令】atb show <ID>。
 * 预期：show 的「最近报告」行只输出时间和框架名，不输出 0%。
 * 单号：BUG-20261129-006。 */
test('SC-02 存量旧覆盖率数据不再输出', async function testLegacyStoredCoverageIsNotShown(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      i_seedLedgerItem('/mock/project', { id: f_ID, type: 'bug', title: '存量旧覆盖率', status: 'in-progress', owner: 'old-dev', createdAt: '2026-11-01T00:00:00.000Z' });
      const file = `${i_BOARD_ROOT}/runtime/status/${f_ID}.json`;
      const st = JSON.parse(fs.readTextFile(file));
      st.agentCompletedAt = '2026-11-01T02:00:00.000Z';
      st.lastReport = { at: '2026-11-01T02:00:00.000Z', coverage: 0, framework: 'node:test', summary: '未测量覆盖率', runId: null };
      st.history.push({ at: '2026-11-01T02:00:00.000Z', from: 'in-progress', to: 'in-progress', by: 'old-dev', note: '上报测试报告（覆盖率 0%），待人工确认完成' });
      fs.writeFileSync(file, JSON.stringify(st));
    },
  });
  // 输入：查看条目详情
  const show = await f_runAtb(['show', f_ID]);
  // 预期 1：最近报告行保留时间与框架名，不出现覆盖率
  assert.equal(show.status, 0, `show 应成功：${show.out}`);
  const line = show.stdout.split('\n').find(text => text.includes('最近报告：'));
  assert.ok(line, `应输出最近报告行：${show.stdout}`);
  assert.match(line, /2026-11-01T02:00:00/, '应保留上报时间');
  assert.match(line, /node:test/, '应保留框架名');
  assert.doesNotMatch(line, /覆盖率|0%/, `存量旧覆盖率不得再输出：${line}`);
});

/** 场景：Agent 查看 atb 的帮助与 report 的用法说明。
 * 输入：【命令】atb --help；atb report（缺条目编号，触发用法提示）。
 * 预期：两处都不再列出 --coverage；report 的用法仍列出 --framework、--summary 等其余选项。
 * 单号：BUG-20261129-006。 */
test('SC-03 帮助与用法说明不再列出 --coverage', async function testHelpAndUsageOmitCoverageFlag(t) {
  const f = await i_openBoard(t, {
    seed(fs) {
      i_seedLedgerItem('/mock/project', { id: f_ID, type: 'bug', title: '帮助文本', status: 'planned' });
    },
  });
  // 输入：查看总帮助
  const help = await f_runAtb(['--help']);
  // 预期 1：总帮助列出 report 且不带 --coverage
  assert.equal(help.status, 0, `help 应成功：${help.out}`);
  const reportLine = help.stdout.split('\n').find(text => /atb report <ID>/.test(text));
  assert.ok(reportLine, `帮助应列出 report 命令：${help.stdout}`);
  assert.doesNotMatch(help.out, /--coverage/, `帮助文本不应再出现 --coverage：${reportLine}`);
  assert.match(reportLine, /--framework/, 'report 用法应保留 --framework');
  assert.match(reportLine, /--summary/, 'report 用法应保留 --summary');
  // 输入：缺编号执行 report，触发用法提示
  const usage = await f_runAtb(['report']);
  // 预期 2：用法提示以失败退出且不带 --coverage
  assert.notEqual(usage.status, 0, '缺条目编号应给出用法提示并非零退出');
  assert.match(usage.out, /atb report <ID>/, '应输出 report 用法');
  assert.doesNotMatch(usage.out, /--coverage/, `用法提示不应再出现 --coverage：${usage.out}`);
});
