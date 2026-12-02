import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// BUG-20261201-020：变异测试把「零真实用例」的夹具文件（如 scripts/tests/lib/mock-agent.mjs）当成用例，
// 文件级 ok 被解析成跑绿，三轮稳定跑绿后自动提 Bug。本文件验证：夹具文件不判跑绿、不提 Bug、
// 不使运行失败；真用例文件的判定不受判别影响。

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 cron-mutation-req-20261127-001 同一装配）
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

// 零用例夹具：无 test() 注册的共享助手（对应 scripts/tests/lib/mock-agent.mjs 的角色）；
// 变异进程被 mock，播种文件内容无关，只看路径与 TAP 形状
const f_FIXTURE = 'scripts/tests/lib/mock-agent-bug-20261201-020.mjs';
// 同日合入的真实用例文件（判别不得误伤）
const f_REAL = 'scripts/tests/sort-bug-20261201-020.test.mjs';
// 窗口内本单的实现提交载体（BUG-20261201-011 窗口实现核查：专属测试文件须有窗口内
// feat/fix 实现提交才进入复验；夹具装配补一笔触及 scripts/ 非测试源码的实现提交）
const f_IMPL = 'scripts/lib/bug-20261201-020-helper.mjs';

const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';

// 真实用例文件的 TAP（单条用例 ok）
const f_CASE_TAP = 'TAP version 13\nok 1 - SC-ORDER 排序遵循更新时间\n# tests 1\n# pass 1\n# fail 0\n';
// 零用例夹具文件的 TAP（node --test 对无 test() 文件输出文件级 ok，真实形状见 BUG 复现记录）
const f_FILE_LEVEL_TAP = (file) => `TAP version 13\n1..0\n# Subtest: ${file}\nok 1 - ${file}\n  ---\n  duration_ms: 74.197541\n  ...\n1..1\n# tests 1\n# pass 1\n# fail 0\n`;

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

async function f_fixture(t, options = {}) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  let baseline;
  const changes = ['?? ' + f_IMPL, '?? ' + f_FIXTURE, ...(options.withRealCase ? ['?? ' + f_REAL] : [])];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    gitChanges: changes,
    setup: async ({ git }) => {
      baseline = f_git(git, ['rev-parse', 'dev']);
      f_git(git, ['switch', '-c', 'helper']);
      f_git(git, ['add', f_IMPL]);
      f_git(git, ['commit', '-m', 'feat: 变异判定识别零用例文件 BUG-20261201-020']);
      f_git(git, ['add', f_FIXTURE]);
      if (options.withRealCase) f_git(git, ['add', f_REAL]);
      f_git(git, ['commit', '-m', 'test: 夹具与用例变更 BUG-20261201-020']);
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'helper']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write('TAP version 13\nok 1 - 全量占位\n# tests 1\n# pass 1\n# fail 0\n');
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        if (call.argv.includes(f_FIXTURE)) return { status: 0, stdout: f_FILE_LEVEL_TAP(f_FIXTURE), stderr: '' };
        if (call.argv.includes(f_REAL)) return { status: 0, stdout: f_CASE_TAP, stderr: '' };
        return { status: 0, stdout: f_CASE_TAP, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return { f, baseline };
}

async function f_run(f, count) {
  if (count === 1) {
    const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
    const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
    if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  }
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  // 运行记录在启动时即落账（running），需等到终态再断言，避免读到半程账本
  const finished = () => runs().filter(entry => entry.status !== 'running').length;
  await expect.poll(finished, { timeout: 15_000, message: '到期后应写入定时运行终态' }).toBe(count);
  return runs()[0];
}

/**
 * 场景：昨日合入的 scripts/tests/ 变更只有零用例夹具文件。
 * 输入：【Git】夹具文件合入 dev；【文件】node --test 输出仅文件级 ok、无真实用例。
 * 预期：不判稳定跑绿、不提 Bug、运行不因它失败。
 * 单号：BUG-20261201-020
 */
test('SC-MUT-B01 零用例夹具文件不判跑绿不提 Bug', async function testCaselessFixtureNotStableGreen(t) {
  const { f } = await f_fixture(t);
  const run = await f_run(f, 1);
  const results = run.mutation?.results ?? [];
  assert.notEqual(results.find(entry => entry.file === f_FIXTURE)?.status, 'stable-green', '零用例夹具不得判为稳定跑绿');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0, '零用例夹具不得自动提跑绿 Bug');
  assert.equal(run.status, 'ok', '夹具文件不应使本次运行失败');
});

/**
 * 场景：夹具与真实用例文件同日合入，真用例三轮全绿。
 * 输入：【Git】两个文件合入 dev；【文件】夹具输出文件级 ok，真用例输出用例 ok。
 * 预期：只对真用例判跑绿并提一个 Bug；夹具不提单；运行仍因真用例跑绿失败。
 * 单号：BUG-20261201-020
 */
test('SC-MUT-B02 判别不误伤真实用例的跑绿核验', async function testMixedFixtureAndRealCaseDay(t) {
  const { f } = await f_fixture(t, { withRealCase: true });
  const run = await f_run(f, 1);
  const results = run.mutation?.results ?? [];
  assert.equal(results.find(entry => entry.file === f_REAL)?.status, 'stable-green', '真用例三轮全绿仍应判稳定跑绿');
  assert.notEqual(results.find(entry => entry.file === f_FIXTURE)?.status, 'stable-green', '夹具文件不得判稳定跑绿');
  const bugs = f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugs.length, 1, '只有真用例跑绿应只提一个 Bug');
  const readme = f.environment.fs.readTextFile(`${f_BUGS}/${bugs[0]}/README.md`);
  assert.ok(readme.includes(f_REAL), 'Bug 应归属真实用例文件');
  assert.ok(!readme.includes(f_FIXTURE), 'Bug 不得关联夹具文件');
  assert.equal(run.status, 'failed', '真用例跑绿仍应使本次运行失败');
});
