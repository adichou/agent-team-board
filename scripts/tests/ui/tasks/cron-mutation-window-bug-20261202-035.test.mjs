// BUG-20261202-035：BUG-20261201-011 的窗口实现核查按「文件名单号 === 实现提交单号」比对，
// 别的单修订过的用例文件（文件名单号对不上窗口实现提交单号）被整份跳过，改坏的行为抓不到；
// 且实现只改 scripts/ 之外（hooks/、package.json）时不计为实现提交，同样被跳过。本文件验证：
// 窗口内任何一笔 feat/fix 提交（触及该测试文件）即让该文件进入复验，不看单号是否一致、
// 不限变更路径在 scripts/ 之内；只有改到它的全是 test:/doc: 提交时才按文件名单号查实现提交。

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 cron-mutation-bug-20261201-020 同一装配）
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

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

// 被点名的专属用例文件（归属 REQ-20261031-001）；窗口内的实现提交是别的单（REQ-20261101-003）
const f_CASE = 'scripts/tests/sort-req-20261031-001.test.mjs';
// 实现提交载体：SC-W01 触及 scripts/lib 源码；SC-W03 只触及 hooks/（scripts/ 之外）
const f_IMPL_SRC = 'scripts/lib/req-20261101-003-helper.mjs';
const f_IMPL_HOOK = 'hooks/req-20261101-003-hook.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_CASE_TAP = 'TAP version 13\nok 1 - SC-ORDER 排序遵循更新时间\n# tests 1\n# pass 1\n# fail 0\n';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

/** 装配：基线后一个分支里先合入被点名用例文件（test: 提交），再以别的单号（REQ-20261101-003）
 * 的 feat 提交合入实现载体（options.hookOnly 时载体在 hooks/ 下），ff 合回 dev 后推进 24 小时
 * 触发「昨日集成核验」。node --test 对被点名文件稳定返回 ok TAP。 */
async function f_fixture(t, { hookOnly = false } = {}) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const implPath = hookOnly ? f_IMPL_HOOK : f_IMPL_SRC;
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    gitChanges: ['?? ' + implPath, '?? ' + f_CASE],
    setup: async ({ git }) => {
      f_git(git, ['switch', '-c', 'helper']);
      f_git(git, ['add', f_CASE]);
      f_git(git, ['commit', '-m', 'test: 修订排序用例 REQ-20261031-001']);
      f_git(git, ['add', implPath]);
      f_git(git, ['commit', '-m', 'feat: 排序实现调整 REQ-20261101-003']);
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
        return { status: 0, stdout: f_CASE_TAP, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return f;
}

async function f_run(f, count) {
  const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
  const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  const finished = () => runs().filter(entry => entry.status !== 'running').length;
  await expect.poll(finished, { timeout: 30_000, message: '到期后应写入定时运行终态' }).toBe(count);
  return runs()[0];
}

/** 场景：窗口内实现提交是别的单（REQ-20261101-003，feat 触及 scripts/lib 源码），但它同时修订了
 * REQ-20261031-001 的专属用例文件。输入：【Git】test: 提交合入用例文件，随后 feat 提交（不同单号）
 * 合入 scripts/lib 源码。
 * 预期：被点名文件不因单号对不上被跳过（无 skippedNoImpl 留痕），进入逐文件复验；实现改坏行为时
 * 变异测试能抓到（此处复验跑绿即视为进入复验的证据，不提 Bug）。
 * 单号：BUG-20261202-035。 */
test('SC-W01 窗口内其它单的实现提交修订本单用例文件时仍复验', async function testCrossItemImplCommitStillVerifies(t) {
  const f = await f_fixture(t);
  const run = await f_run(f, 1);
  assert.equal(run.mutation?.skippedNoImpl, undefined, `单号对不上时不得整份跳过，实际留痕：${JSON.stringify(run.mutation?.skippedNoImpl)}`);
  const result = (run.mutation?.results ?? []).find(entry => entry.file === f_CASE);
  assert.ok(result, `被点名文件应进入逐文件复验，实际结果：${JSON.stringify(run.mutation?.results)}`);
  assert.notEqual(run.mutation?.status, 'skipped', `变异阶段不得整体跳过，实际：${run.mutation?.status} ${run.mutation?.reason || ''}`);
});

/** 场景：窗口内实现提交只改 scripts/ 之外（hooks/ 下的钩子源码），同样是别的单号。
 * 输入：【Git】test: 提交合入用例文件，feat 提交只改 hooks/ 文件。
 * 预期：hooks/ 源码实现也算窗口实现提交，被点名文件进入复验，不被跳过。
 * 单号：BUG-20261202-035。 */
test('SC-W02 实现只改 scripts 之外时也计入窗口实现提交', async function testOutsideScriptsImplStillCounts(t) {
  const f = await f_fixture(t, { hookOnly: true });
  const run = await f_run(f, 1);
  assert.equal(run.mutation?.skippedNoImpl, undefined, `hooks/ 实现不得被无视，实际留痕：${JSON.stringify(run.mutation?.skippedNoImpl)}`);
  const result = (run.mutation?.results ?? []).find(entry => entry.file === f_CASE);
  assert.ok(result, `被点名文件应进入逐文件复验，实际结果：${JSON.stringify(run.mutation?.results)}`);
  assert.notEqual(run.mutation?.status, 'skipped', `变异阶段不得整体跳过，实际：${run.mutation?.status} ${run.mutation?.reason || ''}`);
});

/** 场景：窗口内只有 test: 提交改到被点名用例文件、没有任何 feat/fix 提交触及它，文件名单号
 * 在窗口内也没有实现提交（护栏：既有跳过行为保留）。
 * 输入：【Git】仅 test: 提交合入用例文件。
 * 预期：变异阶段整体跳过并留 skippedNoImpl，不判稳定跑绿、不提 Bug、运行不失败。
 * 单号：BUG-20261202-035（回归护栏，既有行为）。 */
test('SC-W03 窗口内只有 test 提交时仍按单号核查跳过', async function testTestOnlyCommitsStillSkip(t) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    gitChanges: ['?? ' + f_CASE],
    setup: async ({ git }) => {
      f_git(git, ['switch', '-c', 'helper']);
      f_git(git, ['add', f_CASE]);
      f_git(git, ['commit', '-m', 'test: 修订排序用例 REQ-20261031-001']);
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
      node.t_onRun(() => ({ status: 0, stdout: f_CASE_TAP, stderr: '' }));
      t.after(() => node.t_onRun(null));
    },
  }));
  const run = await f_run(f, 1);
  assert.equal(run.mutation?.status, 'skipped', `无窗口实现时变异阶段应整体跳过，实际：${run.mutation?.status}`);
  assert.ok(String(run.mutation?.reason || '').includes('REQ-20261031-001'), `跳过原因应点名归属单号，实际 mutation：${JSON.stringify(run.mutation)}`);
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0, '跳过路径不得自动提跑绿 Bug');
  assert.equal(run.status, 'ok', '跳过不应使本次运行失败');
});
