// BUG-20261205-005 AI 测试补充用例：块标量错误信息的变体与边界（lite 链：真实页面 + 生产前后端）。
// 既有用例 SC-01 只按现行 node --test 的 `error: |-` 形态锁定行为；本文件补上设计里点名的
// `|`、`|+` 变体与 `message:` 键、块后直接结束、块内空行、正文超过逐行扫描窗口、块体为空等分支。
// 装配与 SC-01 同型（npm 替身返回受控 TAP / 退出码，重跑替身截获 --test 调用，lite-timer 时钟遮蔽）。
// 真实失败（cr-mxaieyw7-dc9i，SC-SITE-I18N-01）的自动登记记录里「错误信息」只剩 `|-` 占位符：
// 现行 Node 版本 node --test 把多行失败信息写成 YAML 块标量（`error: |-` + 缩进断言内容行），
// 失败解析只捕到标记本身，断言正文（'等待中 1' !== '待接受 1'）全部丢失。本文件按真实 TAP
// 形态锁定行为：运行账本失败明细与自动 Bug 正文必须保留断言正文。界面缺陷本身归
// BUG-20261205-004（本单经人工确认为其补充证据，不在本单重复覆盖界面文案）。
// 环境边界经 litenvi-node：npm 用户命令替身返回受控 TAP / 退出码（命令边界，不替换解析、
// 归属、提 Bug 逻辑）；重跑经 node 命令替身截获 --test 调用；时钟边界经 node:module
// register hook 向 scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定（与
// cron-failure-attribution-bug-20261201-008 同型装配）；ATB_CRON_TICK_MS=100 加速到期检查。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 cron-failure-attribution-bug-20261201-008 同型装配）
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
const f_EPOCH = Date.parse('2026-12-05T14:30:30.000Z');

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


const f_failure = (run, name) => (run.failures || []).find((x) => String(x.name).includes(name));

// 起一个看板并触发一次定时全量测试，等到自动 Bug 落盘后返回 { run, readme, reruns }。
async function f_runCronWithTap(t, tap) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, {
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: tap });
      f_setupRerun(t, reruns, () => ({ status: 1, stdout: tap, stderr: '' }));
    },
  });
  assert.equal(f_bugDirs(f).length, 0, '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.equal(created.status === 200 || created.status === 201, true, `创建定时任务接口应可用：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '到期应启动运行并落账本' }).toBe(1);
  // REQ-20261208-006 调度压缩后终态晚于账本行一个事件轮：先等运行落失败终态再取快照，
  // 否则四个用例拿到的是 running 时刻的账本行（预期值不变，2026-12-10 分析续轮适配）
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '重跑仍失败应按失败落终态（轮询等待终态）' }).toBe('failed');
  const run = f_runs(f)[0];
  await expect.poll(() => f_bugDirs(f).length, { timeout: 15_000, message: '重跑仍失败应自动提 1 条 Bug' }).toBe(1);
  const readme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${f_bugDirs(f)[0]}/README.md`);
  return { run, readme, reruns };
}

// 三条失败各用一种块标量写法，分属三个测试文件：
// A：`message: |`（保留末尾换行的写法），块后直接是面结束标记 `...`，没有别的字段；
// B：`error: |+`，正文中间有空行、块末尾有一个空行才接下一个字段；
// C：`error: |-`，块后没有 `...`，直接是下一条汇总行。
const f_TAP_VARIANTS = [
  'TAP version 13',
  'ok 1 - SC-OK-01 通过用例',
  'not ok 2 - SC-VAR-A message 块后直接结束',
  '  ---',
  "  location: '/mock/project/scripts/tests/a.test.mjs:3:1'",
  '  message: |',
  '    A 第一行',
  '    A 第二行',
  '  ...',
  'not ok 3 - SC-VAR-B 空行与尾随空行',
  '  ---',
  "  location: '/mock/project/scripts/tests/b.test.mjs:5:1'",
  '  error: |+',
  '    B 第一行',
  '    ',
  '    B 第三行',
  '    ',
  "  code: 'ERR_ASSERTION'",
  '  ...',
  'not ok 4 - SC-VAR-C 块后无面结束标记',
  '  ---',
  "  location: '/mock/project/scripts/tests/c.test.mjs:7:1'",
  '  error: |-',
  '    C 第一行',
  '    C 第二行',
  '# tests 4',
  '# pass 1',
  '# fail 3',
  '',
].join('\n');

/**
 * 场景：错误信息的块标量写法不止 `error: |-` 一种（设计点名 `|`、`|+` 变体；`message:` 键同样可写成块）。
 * 输入：【命令】npm 替身退出码 1，TAP 含三条失败，分别用 `message: |`、`error: |+`、`error: |-`，
 * 块后分别是面结束标记 `...`、带尾随空行后接 `code:` 字段、直接接汇总行；重跑替身两轮返回同一形态。
 * 预期：三条失败的 message 都保留块内正文（空行保留在正文中间、尾随空行不进正文），都不剩 `|` 类标记；
 * 自动 Bug 正文三条「错误信息」行各自带正文；三个文件各重跑两轮。
 * 单号：BUG-20261205-005（EXPECT-02 第 1、2 条）。 */
test('SC-BUG-20261205-005-02 块标量变体与 message 键都保留正文', async function test_SC_BUG_20261205_005_02_块标量变体与message键都保留正文(t) {
  const { run, readme, reruns } = await f_runCronWithTap(t, f_TAP_VARIANTS);
  assert.equal(run.status, 'failed', `运行应按失败落账：${JSON.stringify(run).slice(0, 300)}`);
  const a = f_failure(run, 'SC-VAR-A');
  const b = f_failure(run, 'SC-VAR-B');
  const c = f_failure(run, 'SC-VAR-C');
  assert.ok(a && b && c, `三条失败都应登记：${JSON.stringify(run.failures || []).slice(0, 400)}`);
  assert.equal(String(a.message), 'A 第一行\nA 第二行', 'message: | 块后直接结束时正文应完整');
  assert.equal(String(b.message), 'B 第一行\n\nB 第三行', 'error: |+ 的中间空行应保留、尾随空行不进正文');
  assert.equal(String(c.message), 'C 第一行\nC 第二行', '块后无面结束标记时正文应完整');
  assert.equal(reruns.length, 6, '三个测试文件各重跑两轮');
  assert.match(readme, /错误信息：A 第一行\nA 第二行/, 'Bug 正文 A 的错误信息应带正文');
  assert.match(readme, /错误信息：B 第一行\n\nB 第三行/, 'Bug 正文 B 的错误信息应带正文');
  assert.match(readme, /错误信息：C 第一行\nC 第二行/, 'Bug 正文 C 的错误信息应带正文');
  assert.doesNotMatch(readme, /错误信息：\|/, 'Bug 正文不得出现只剩块标记的错误信息');
});

// 正文 60 行的 `error: |-` 块：对象深度比较失败的差异块常有几十行。
const f_TAP_LONG_BLOCK = [
  'TAP version 13',
  'ok 1 - SC-OK-01 通过用例',
  'not ok 2 - SC-LONG-01 长差异块',
  '  ---',
  "  location: '/mock/project/scripts/tests/long.test.mjs:9:1'",
  '  error: |-',
  ...Array.from({ length: 60 }, (_, k) => `    diff line ${String(k + 1).padStart(2, '0')}`),
  "  code: 'ERR_ASSERTION'",
  '  ...',
  '# tests 2',
  '# pass 1',
  '# fail 1',
  '',
].join('\n');

/**
 * 场景：断言正文较长（60 行差异块），超过解析时逐行查看的固定行数窗口。
 * 输入：【命令】npm 替身退出码 1，`error: |-` 块正文 60 行；重跑替身两轮返回同一形态。
 * 预期：失败明细 message 保留到最后一行 `diff line 60`，Bug 正文「错误信息」同样带最后一行——
 * 长断言的结论往往在块尾，中途截断会让读记录的人看不到真正的差异。
 * 单号：BUG-20261205-005（EXPECT-02 第 1、2 条「必须保留实际断言内容」）。 */
test('SC-BUG-20261205-005-03 长块标量正文不因扫描窗口被截断', async function test_SC_BUG_20261205_005_03_长块标量正文不因扫描窗口被截断(t) {
  const { run, readme } = await f_runCronWithTap(t, f_TAP_LONG_BLOCK);
  const long = f_failure(run, 'SC-LONG-01');
  assert.ok(long, `失败明细应登记 SC-LONG-01：${JSON.stringify(run.failures || []).slice(0, 300)}`);
  const message = String(long.message);
  assert.equal(message.split('\n').length, 60, `60 行正文应全部保留（实际 ${message.split('\n').length} 行：${JSON.stringify(message.slice(0, 120))}…）`);
  assert.match(message, /diff line 60/, '错误信息应保留到最后一行 diff line 60');
  assert.match(readme, /错误信息：[^\n]*\n(?:[^\n]*\n)*?[^\n]*diff line 60/, 'Bug 正文错误信息应带最后一行 diff line 60');
});

// 块体为空：`error: |-` 的下一行就是另一个字段，没有任何缩进内容行。
const f_TAP_EMPTY_BLOCK = [
  'TAP version 13',
  'ok 1 - SC-OK-01 通过用例',
  'not ok 2 - SC-EMPTY-01 空块体',
  '  ---',
  "  location: '/mock/project/scripts/tests/empty.test.mjs:11:1'",
  '  error: |-',
  "  code: 'ERR_ASSERTION'",
  "  name: 'AssertionError'",
  '  ...',
  '# tests 2',
  '# pass 1',
  '# fail 1',
  '',
].join('\n');

/**
 * 场景：块标量写法但块体为空（指示行之后没有任何缩进内容行）。
 * 输入：【命令】npm 替身退出码 1，`error: |-` 后直接是 `code:` 字段；重跑替身两轮返回同一形态。
 * 预期：按护栏口径不编造内容——message 为空字符串而不是标记 `|-`；自动 Bug 正文照常登记该用例，
 * 且不出现「错误信息：|-」。
 * 单号：BUG-20261205-005（EXPECT-02 第 3 条护栏）。 */
test('SC-BUG-20261205-005-04 空块体不留下标记也不编造内容', async function test_SC_BUG_20261205_005_04_空块体不留下标记也不编造内容(t) {
  const { run, readme } = await f_runCronWithTap(t, f_TAP_EMPTY_BLOCK);
  const empty = f_failure(run, 'SC-EMPTY-01');
  assert.ok(empty, `失败明细应登记 SC-EMPTY-01：${JSON.stringify(run.failures || []).slice(0, 300)}`);
  assert.equal(String(empty.message), '', `块体为空时错误信息应为空串，不留标记（实际：${JSON.stringify(empty.message)}）`);
  assert.match(readme, /SC-EMPTY-01/, 'Bug 应照常记录失败用例名');
  assert.doesNotMatch(readme, /\|-/, 'Bug 正文不得出现块标记 |-');
});

// 块内各行缩进不一致：正文首行自带额外缩进（比后续行多缩 2 格），后一行回到块的基础缩进。
// node 按固定基础缩进原样输出错误文本，错误文本首行带前导空格时就是这个形态。
const f_TAP_UNEVEN_BLOCK = [
  'TAP version 13',
  'ok 1 - SC-OK-01 通过用例',
  'not ok 2 - SC-UNEVEN-01 首行多缩进',
  '  ---',
  "  location: '/mock/project/scripts/tests/uneven.test.mjs:13:1'",
  '  error: |-',
  '      UNEVEN 首行',
  '    UNEVEN 次行',
  "  code: 'ERR_ASSERTION'",
  '  ...',
  '# tests 2',
  '# pass 1',
  '# fail 1',
  '',
].join('\n');

/**
 * 场景：块内正文各行缩进不一致——首行比后续行多缩进（错误文本首行自带前导空格）。
 * 输入：【命令】npm 替身退出码 1，`error: |-` 块首行缩进 6 格、次行缩进 4 格；重跑替身两轮返回同一形态。
 * 预期：块内每一行都进入 message（首行的额外缩进按原样保留，次行不得因缩进少于首行而被吞掉）；
 * Bug 正文「错误信息」同样带首行与次行。
 * 单号：BUG-20261205-005（EXPECT-02 第 1、2 条；块标量内容是任意外部文本，原样写入）。 */
test('SC-BUG-20261205-005-05 块内首行多缩进时后续行不丢失', async function test_SC_BUG_20261205_005_05_块内首行多缩进时后续行不丢失(t) {
  const { run, readme } = await f_runCronWithTap(t, f_TAP_UNEVEN_BLOCK);
  const uneven = f_failure(run, 'SC-UNEVEN-01');
  assert.ok(uneven, `失败明细应登记 SC-UNEVEN-01：${JSON.stringify(run.failures || []).slice(0, 300)}`);
  const message = String(uneven.message);
  assert.equal(message.split('\n').length, 2, `两行正文都应保留（实际：${JSON.stringify(message)}）`);
  assert.match(message, /^ *UNEVEN 首行$/m, '错误信息应带首行（额外缩进原样保留）');
  assert.match(message, /\n *UNEVEN 次行$/, '错误信息应带次行，不得因缩进少于首行被吞掉');
  assert.match(readme, /错误信息：[^\n]*UNEVEN 首行\n *UNEVEN 次行/, 'Bug 正文错误信息应带首行与次行');
});
