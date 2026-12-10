// BUG-20261201-008 定时测试失败登记的黑盒用例（lite 链：真实页面 + 生产前后端）。
// 现行真实失败（cr-mx4qk02t-deex）暴露两个登记机制缺口，本文件按真实 TAP 形态锁定行为：
// 1) 失败解析只认旧版 `at:` 字段——当前 Node 版本 node --test 输出的是 `location:` / `stack:`，
//    文件名归属（SPEC-06 第一路）失效，预期红灯排除 0 条、误报 Bug；
// 2) 全量输出超 120000 字符被截断后，失败解析用的是截断文本——截断点之后的失败用例漏登记漏提单。
// 环境边界经 litenvi-node：npm 用户命令替身返回受控 TAP / 退出码（命令边界，不替换解析、归属、
// 提 Bug 逻辑）；时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs 注入
// lite-timer 遮蔽绑定（与 cron-run-failure 同型装配）；ATB_CRON_TICK_MS=100 加速到期检查。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 cron-run-failure-req-20261030-001 同型装配）
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_BUGS_DIR = `${i_BOARD_ROOT}/data/bugs`;
const f_EPOCH = Date.parse('2026-12-01T10:00:30.000Z');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS_DIR).filter((n) => n.startsWith('BUG-')).sort();

// npm 用户命令替身：返回受控输出与退出码（命令边界替身，与既有 cron 用例同构）
function f_setupNpm(options) {
  let seq = 0;
    options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') { // REQ-20261209-001 两段编排：lint 段缺省即时通过
        const lint = options.lint ?? { exitCode: 0 };
        if (lint.stdout) proc.stdout.write(lint.stdout);
        proc.emit('exit', lint.exitCode ?? 0, null);
        proc.emit('close', lint.exitCode ?? 0, null);
        return;
      }
      seq += 1;
      options.calls?.push([...argv]);
      const code = typeof options.exitCode === 'function' ? options.exitCode(seq) : options.exitCode;
      const text = typeof options.stdout === 'function' ? options.stdout(seq) : options.stdout;
      if (text) proc.stdout.write(text);
      proc.emit('exit', code, null);
      proc.emit('close', code, null);
    },
  });
}

// 重跑只截获 Node 测试进程；服务启动与 ATB CLI 继续真实执行。
function f_setupRerun(t, calls, response) {
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (!call.argv.includes('--test')) return undefined;
    calls.push([...call.argv]);
    return response(calls.length);
  });
  t.after(() => node.t_onRun(null));
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_createTask = (f, body = { name: '夜间全量测试', cron: '* * * * *', enabled: true }) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, body);

// 新版 node --test 失败块的真实 YAML 形态：没有 `at:` 字段，用 `location:`（单行）与 `stack: |-`
//（多行，首帧 file:// URL）标定位。文件名含种子条目 REQ-20261201-101 的单号（归属第一路命中）。
const f_TAP_LOCATION_FORMAT = [
  'TAP version 13',
  'ok 1 - SC-FIX-00 通过用例',
  'not ok 2 - SC-FIX-01 归属样本失败用例',
  '  ---',
  '  duration_ms: 12.3',
  "  location: '/mock/project/scripts/tests/req-20261201-101.test.mjs:9:1'",
  "  failureType: 'testCodeFailure'",
  "  error: '提交主题应完整保留长标题和单号'",
  "  code: 'ERR_ASSERTION'",
  "  name: 'AssertionError'",
  '  expected: true',
  '  actual: false',
  "  operator: '=='",
  '  stack: |-',
  '    TestContext.test_SC_FIX_01 (file:///mock/project/scripts/tests/req-20261201-101.test.mjs:357:10)',
  '    async Test.run (node:internal/test_runner/test:935:9)',
  '  ...',
  '# tests 2',
  '# pass 1',
  '# fail 1',
  '',
].join('\n');

// 拼一条超过 120000 字符保存上限的 TAP：海量通过用例在前、失败块与汇总在截断点之后——
// 失败必须仍被登记（解析基于完整输出），截断只允许用于存储与展示。
const f_buildTruncatedTap = () => {
  const lines = ['TAP version 13'];
  let size = lines[0].length + 1;
  let index = 0;
  while (size < 120_500) {
    const line = `ok ${index + 1} - SC-OK-${String(index).padStart(4, '0')} 通过用例填充保持输出超限`;
    lines.push(line);
    size += line.length + 1;
    index += 1;
  }
  lines.push('not ok 9001 - SC-TR-01 截断点后失败用例');
  lines.push('  ---');
  lines.push('  duration_ms: 8.8');
  lines.push("  location: '/mock/project/scripts/tests/orphan-truncated.test.mjs:4:1'");
  lines.push("  failureType: 'testCodeFailure'");
  lines.push("  code: 'ERR_ASSERTION'");
  lines.push('  stack: |-');
  lines.push('    TestContext.test_SC_TR_01 (file:///mock/project/scripts/tests/orphan-truncated.test.mjs:4:10)');
  lines.push('  ...');
  lines.push(`# tests ${index + 1}`);
  lines.push(`# pass ${index}`);
  lines.push('# fail 1');
  lines.push('');
  return lines.join('\n');
};

/**
 * 场景：失败块用当前 Node 真实输出的 `location:` / `stack:` 字段标注定位，文件名含「已计划」条目单号。
 * 输入：【文件】种子已计划条目 REQ-20261201-101；【命令】npm 替身退出码 1、新版字段 TAP。
 * 预期：文件名归属生效——失败被标记预期红灯排除（excluded=true、itemId/itemStatus 与文件路径如实登记、
 * excludedCount=1），不重跑、不自动提 Bug；全部失败均为预期红灯时运行终态为通过（沿用
 * REQ-20261030-001 SC-CR-12 已确认口径「失败用例全是预期红灯时算通过」，2026-12-03 分析裁决）。
 * 单号：BUG-20261201-008（EXPECT-04 正常流程；对照 REQ-20261030-001 SPEC-06 / SC-CR-12）。
 * 当前红灯原因：f_parseTapFailures 只认旧版 `at:` 字段，location:/stack: 输出取不到文件路径，
 * 归属失效、预期红灯被保留并误提 Bug。 */
test('SC-B8-10 新版TAP字段归属排除预期红灯', async function test_SC_B8_10_新版TAP字段归属排除预期红灯(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { id: 'REQ-20261201-101', title: '新版字段归属样本', status: 'planned' })],
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_LOCATION_FORMAT });
      f_setupRerun(t, reruns, () => ({ status: 1, stdout: f_TAP_LOCATION_FORMAT, stderr: '' }));
    },
  }));
  assert.equal(f_bugDirs(f).length, 0, '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.equal(created.status === 200 || created.status === 201, true, `创建定时任务接口应可用：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '到期应启动运行并落账本' }).toBe(1);
  // REQ-20261208-006 调度压缩后终态晚于账本行一个事件轮：改为对状态本身轮询等待（预期值不变，下同）
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '全是预期红灯应按已确认口径记通过（轮询等待终态）' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.status, 'ok', `全是预期红灯应按已确认口径记通过：${JSON.stringify(run).slice(0, 300)}`);
  assert.equal(run.failures.length, 1, '失败明细应逐条登记（含被排除的）');
  const only = run.failures[0];
  assert.ok(only, `失败明细应有内容：${JSON.stringify(run.failures).slice(0, 200)}`);
  assert.equal(only.excluded, true, '文件名归属命中的计划内条目失败应被排除为预期红灯');
  assert.ok(String(only.file || '').includes('req-20261201-101.test.mjs'), `新版字段应解析出失败文件路径（实际：${only.file}）`);
  assert.equal(only.itemId, 'REQ-20261201-101', '排除项应登记归属条目');
  assert.equal(only.itemStatus, 'planned', '排除项应登记条目状态');
  assert.equal(run.excludedCount, 1, '排除计数汇总');
  assert.equal(reruns.length, 0, '全是预期红灯时不启动重跑');
  assert.equal(f_bugDirs(f).length, 0, `全是预期红灯时不得自动提 Bug：${f_bugDirs(f).join(',')}`);
});

/**
 * 场景：全量输出超过 120000 字符保存上限，唯一失败块与汇总行都落在截断点之后。
 * 输入：【命令】npm 替身退出码 1、超限 TAP（约 121KB）；重跑替身两轮仍失败。
 * 预期：失败解析基于完整输出——截断点之后的失败用例进入失败明细与自动 Bug（文件/错误如实登记），
 * 「保留 N 条失败用例」计数与明细一致；存储输出仍按上限截断，不因完整解析改变保存口径。
 * 单号：BUG-20261201-008（EXPECT-04 异常流程；对照 BUG-20261201-003 截断口径）。
 * 当前红灯原因：失败解析在截断后的文本上进行，截断点之后的失败用例漏登记、漏提单（明细 16 条、
 * 实际 18 条的真实事故形态）。 */
test('SC-B8-11 截断点后失败用例仍登记提单', async function test_SC_B8_11_截断点后失败用例仍登记提单(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, {
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_buildTruncatedTap() });
      f_setupRerun(t, reruns, () => ({
        status: 1,
        stdout: 'TAP version 13\nnot ok 1 - SC-TR-01 截断点后失败用例\n  ---\n  code: \'ERR_ASSERTION\'\n  ...\n# tests 1\n# pass 0\n# fail 1\n',
        stderr: '',
      }));
    },
  });
  assert.equal(f_bugDirs(f).length, 0, '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.equal(created.status === 200 || created.status === 201, true, `创建定时任务接口应可用：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '到期应启动运行并落账本' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '截断点后的失败应让运行按失败落账（轮询等待终态）' }).toBe('failed');
  const run = f_runs(f)[0];
  assert.equal(run.status, 'failed', `截断点后的失败应让运行按失败落账：${JSON.stringify(run).slice(0, 300)}`);
  const registered = run.failures.find((x) => x.name.includes('SC-TR-01'));
  assert.ok(registered, `截断点之后的失败用例应进入失败明细：${JSON.stringify(run.failures).slice(0, 300)}`);
  assert.equal(registered.excluded, false, '无法归属的失败不得被排除');
  assert.match(String(run.summary || ''), /保留 1 条失败用例/, '保留计数与明细一致');
  assert.equal(reruns.length, 2, '保留的失败应重跑两轮');
  const bugs = f_bugDirs(f);
  assert.equal(bugs.length, 1, `截断点后的失败应自动提 1 条 Bug：${bugs.join(',')}`);
  const readme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${bugs[0]}/README.md`);
  assert.match(readme, /SC-TR-01/, 'Bug 应记录截断点后失败用例名');
  assert.match(readme, /orphan-truncated\.test\.mjs/, 'Bug 应记录所在测试文件');
  assert.ok(String(run.test?.output || '').length <= 120_000, '存储输出仍按保存上限截断');
});
