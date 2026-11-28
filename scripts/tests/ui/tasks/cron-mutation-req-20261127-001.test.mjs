import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；模块尚未创建时钩子静默不生效，红灯不受影响）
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


const f_FILE = 'scripts/tests/sort-req-20261101-003.test.mjs';
const f_TODAY = 'scripts/tests/today-req-20261101-003.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_TAP = 'TAP version 13\nok 1 - SC-ORDER 排序遵循更新时间\n# tests 1\n# pass 1\n# fail 0\n';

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
  let published;
  let history;
  const attempts = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    gitChanges: ['?? ' + f_FILE, '?? ' + f_TODAY],
    setup: async ({ git }) => {
      baseline = f_git(git, ['rev-parse', 'dev']);
      if (options.integrate) {
        f_git(git, ['switch', '-c', 'layout']);
        f_git(git, ['add', f_FILE]);
        f_git(git, ['commit', '-m', 'test: 排序行为 REQ-20261101-003']);
        published = f_git(git, ['rev-parse', 'HEAD']);
        await liteTimer.t_advanceMs(120_000);
        f_git(git, ['switch', 'dev']);
        f_git(git, ['merge', '--ff-only', 'layout']);
      }
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      if (options.includeToday) {
        f_git(git, ['add', f_TODAY]);
        f_git(git, ['commit', '-m', 'test: 今日边界外的提交 REQ-20261101-003']);
      }
      history = f_git(git, ['reflog', 'show', '--date=unix', '--format=%H|%gD', 'refs/heads/dev']);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write(f_TAP);
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        attempts.push(call.cwd);
        if (options.loadingFailure) return {
          status: 1, stdout: 'not ok 1 - sort fixture\n  ---\n  code: ERR_TEST_FAILURE\n  ...\n', stderr: 'Cannot load the test file',
        };
        if (options.mixed && attempts.length > 1) return {
          status: 1, stdout: "not ok 1 - SC-ORDER 排序遵循更新时间\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n", stderr: '',
        };
        return { status: 0, stdout: f_TAP, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
      if (options.failWorktree) {
        const unhook = mgr.command('git').t_inject({ subcommand: 'worktree', exit: 1, stderr: '工作区不可创建' });
        t.after(unhook);
      }
    },
  }));
  return { f, baseline, published, history, attempts };
}

async function f_run(f, count) {
  if (count === 1) {
    const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
    const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
    if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  }
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  await expect.poll(() => runs().length, { timeout: 15_000, message: '到期后应写入定时运行结果' }).toBe(count);
  return runs()[0];
}

/**
 * 场景：以分支推进时间和任务时区选择昨日合入范围。
 * 输入：【Git】基线和功能提交在上海午夜前，次日午夜后快进 dev；【文件】新增排序用例。
 * 预期：变异账本基线为旧 dev 头，昨日候选包含快进的用例。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-01 按分支推进时间选出昨日基线和用例', async function testIntegrationWindow(t) {
  const { f, baseline, published, history } = await f_fixture(t, { integrate: true, includeToday: true });
  assert.ok(history.includes(published + '|refs/heads/dev@{'), '内存仓库应已实际推进 dev 引用');
  const run = await f_run(f, 1);
  assert.equal(run.mutation?.baseline, baseline, '变异基线应是昨日零点前的 dev 提交');
  assert.ok(run.mutation.results.some(entry => entry.file === f_FILE), '昨日快进合入的排序用例应进入变异核验');
  assert.equal(run.mutation.results.some(entry => entry.file === f_TODAY), false, '今日合入的文件不得纳入昨日核验');
});

/**
 * 场景：昨日没有合入时保留全量结果。
 * 输入：【Git】dev 只有初始基线；【文件】全量报告通过一项。
 * 预期：全量通过，变异阶段跳过。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-02 昨日无合入只跳过变异', async function testSkipMutation(t) {
  const { f } = await f_fixture(t);
  const run = await f_run(f, 1);
  assert.equal(run.test.pass, 1, '没有合入不影响全量结果');
  assert.equal(run.mutation?.status, 'skipped', '昨日无合入应明确记录变异阶段跳过');
});

/**
 * 场景：变异用例三次通过时提 Bug，后续运行复用。
 * 输入：【Git】排序测试昨日合入；【文件】同一用例 TAP 三次确认通过。
 * 预期：标为失败，仅创建一条 Bug，两轮均关联该 Bug。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-03 稳定跑绿需要三次并复用 Bug', async function testStableGreen(t) {
  const { f, attempts } = await f_fixture(t, { integrate: true });
  const bugDirs = () => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs().length, 0, '运行前应没有 Bug');
  const first = await f_run(f, 1);
  assert.equal(first.status, 'failed', '变异稳定跑绿应将本轮标为失败');
  assert.equal(attempts.length, 3, '首轮与两次复跑都应真正启动');
  const bugs = bugDirs();
  assert.equal(bugs.length, 1, '稳定跑绿应自动提一个 Bug');
  const second = await f_run(f, 2);
  assert.equal(second.status, 'failed', '再次稳定跑绿也应将本轮标为失败');
  assert.deepEqual(bugDirs(), bugs, '同一未完成 Bug 应在下一轮复用');
});

/**
 * 场景：工作区创建失败时保留未核验结果。
 * 输入：【Git】昨日合入排序测试，注入创建工作区失败。
 * 预期：运行失败，变异未核验，未新增用例 Bug。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-04 工作区失败记未核验', async function testUnavailableBaseline(t) {
  const { f } = await f_fixture(t, { integrate: true, failWorktree: true });
  const run = await f_run(f, 1);
  assert.equal(run.mutation?.status, 'unverified', '无法创建工作区应记录为未核验');
  assert.equal(run.status, 'failed', '基线复验未执行时本轮应失败');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0, '未核验不应自动创建用例 Bug');
});

/**
 * 场景：首次跑绿后复跑出现断言失败。
 * 输入：【Git】排序测试在昨日合入；【文件】首轮 TAP 绿，复跑为断言失败。
 * 预期：变异结果记不稳定，不登记稳定跑绿 Bug。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-05 红绿混合不算稳定跑绿', async function testMixedMutation(t) {
  const { f, attempts } = await f_fixture(t, { integrate: true, mixed: true });
  const run = await f_run(f, 1);
  assert.ok(run.mutation?.results.some(entry => entry.status === 'unstable'), '红绿混合应记录为不稳定');
  assert.ok(attempts.length >= 2, '用例通过后应至少实际复跑一次');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0, '不稳定不应自动创建用例 Bug');
});

/**
 * 场景：变异用例加载失败。
 * 输入：【Git】排序测试在昨日合入；【文件】Node 报测试文件加载失败。
 * 预期：运行失败，加载错误归未核验，不创建用例 Bug。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-06 加载失败记未核验', async function testLoadingFailure(t) {
  const { f } = await f_fixture(t, { integrate: true, loadingFailure: true });
  const run = await f_run(f, 1);
  assert.ok(run.mutation?.results.some(entry => entry.status === 'unverified'), '加载失败不得记为断言失败');
  assert.equal(run.status, 'failed', '用例未核验时运行应失败');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0, '加载失败不得自动登记用例 Bug');
});
