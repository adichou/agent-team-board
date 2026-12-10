// BUG-20261205-005 定时测试失败记录保留原始断言信息的黑盒用例（lite 链：真实页面 + 生产前后端）。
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

// 现行 node --test 多行失败信息的真实 TAP 形态：`error: |-` 块标量 + 缩进断言内容行
//（本地 node --test 跑 assert.equal 失败用例实取；断言正文写成本单复现的差异）。
const f_TAP_BLOCK_SCALAR = [
  'TAP version 13',
  'ok 1 - SC-OK-01 通过用例',
  'not ok 2 - SC-SITE-I18N-01 顶栏切换往返',
  '  ---',
  '  duration_ms: 4020.231',
  "  location: '/mock/project/scripts/tests/ui/site/site-i18n.test.mjs:15:1'",
  "  failureType: 'testCodeFailure'",
  '  error: |-',
  '    Expected values to be strictly equal:',
  '    ',
  "    '等待中 1' !== '待接受 1'",
  '    ',
  "  code: 'ERR_ASSERTION'",
  "  name: 'AssertionError'",
  "  expected: '待接受 1'",
  "  actual: '等待中 1'",
  "  operator: 'strictEqual'",
  '  stack: |-',
  '    TestContext.test_SC_SITE_I18N_01 (file:///mock/project/scripts/tests/ui/site/site-i18n.test.mjs:16:10)',
  '    async Test.run (node:internal/test_runner/test:935:9)',
  '  ...',
  '# tests 2',
  '# pass 1',
  '# fail 1',
  '',
].join('\n');

/**
 * 场景：失败块错误信息按现行 node --test 真实形态写成多行块标量（`error: |-` + 缩进断言行）。
 * 输入：【命令】npm 替身退出码 1、块标量形态 TAP；重跑替身两轮返回同一形态。
 * 预期：运行按失败落账；失败明细的 message 包含断言说明行与差异行
 * `'等待中 1' !== '待接受 1'`，不得只剩 `|-` 标记；重跑两轮仍失败后自动提 1 条 Bug，
 * README「错误信息」行同样含断言正文。
 * 单号：BUG-20261205-005（EXPECT-02 正常流程；对照 REQ-20261030-001 SPEC-06、
 * BUG-20261201-008 装配）。
 * 当前红灯原因：i_parseTapFailures 的 message:/error: 正则把块标量指示符 `|-` 当成整条信息，
 * 后续缩进断言行被丢弃——登记的错误信息只剩 `|-`，与本单真实登记（cr-mxaieyw7-dc9i）一致。 */
test('SC-BUG-20261205-005-01 失败记录保留原始断言信息', async function test_SC_BUG_20261205_005_01_失败记录保留原始断言信息(t) {
  await f_mockClock(t);
  const reruns = [];
  const f = await i_openBoard(t, {
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_BLOCK_SCALAR });
      f_setupRerun(t, reruns, () => ({ status: 1, stdout: f_TAP_BLOCK_SCALAR, stderr: '' }));
    },
  });
  assert.equal(f_bugDirs(f).length, 0, '触发前无任何 Bug');
  const created = await f_createTask(f);
  assert.equal(created.status === 200 || created.status === 201, true, `创建定时任务接口应可用：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '到期应启动运行并落账本' }).toBe(1);
  // REQ-20261208-006 调度压缩后终态晚于账本行一个事件轮：改为对状态本身轮询等待（预期值不变，下同）
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '未被排除的失败应按失败落账（轮询等待终态）' }).toBe('failed');
  const run = f_runs(f)[0];
  assert.equal(run.status, 'failed', `未被排除的失败应按失败落账：${JSON.stringify(run).slice(0, 300)}`);
  const only = (run.failures || []).find((x) => String(x.name).includes('SC-SITE-I18N-01'));
  assert.ok(only, `失败明细应登记 SC-SITE-I18N-01：${JSON.stringify(run.failures || []).slice(0, 300)}`);
  // 核心断言（当前实现在此红灯）：错误信息保留断言正文，而不是块标量占位符
  assert.notEqual(String(only.message), '|-', `错误信息不得只剩块标量占位符 |-（实际：${JSON.stringify(only.message)}）`);
  assert.match(String(only.message), /Expected values to be strictly equal:/, `错误信息应包含断言说明行（实际：${JSON.stringify(only.message)}）`);
  assert.match(String(only.message), /'等待中 1' !== '待接受 1'/, `错误信息应包含断言差异行（实际：${JSON.stringify(only.message)}）`);
  assert.equal(reruns.length, 2, '保留的失败应重跑两轮');
  await expect.poll(() => f_bugDirs(f).length, { timeout: 15_000, message: '重跑仍失败应自动提 1 条 Bug' }).toBe(1);
  const readme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${f_bugDirs(f)[0]}/README.md`);
  assert.match(readme, /SC-SITE-I18N-01/, 'Bug 应记录失败用例名');
  assert.match(readme, /'等待中 1' !== '待接受 1'/, 'Bug 正文错误信息应包含断言差异行');
  assert.doesNotMatch(readme, /错误信息：\|-/, 'Bug 正文不得出现只留 |- 占位符的错误信息');
});
