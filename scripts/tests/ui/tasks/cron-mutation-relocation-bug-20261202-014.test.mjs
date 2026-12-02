// 定时任务变异测试的用例级候选与提单归属（BUG-20261202-014）：纯搬迁（用例名与断言都
// 不变）的存量用例不是 REQ-20261127-001 的变异候选（规格：新增用例 + 断言有变更的用例），
// 不得因三轮跑绿被判稳定跑绿、提 Bug 或把本轮判失败；确属候选的用例稳定跑绿提单时，
// 引入来源要归属到带来这条用例的条目（窗口提交信息可定位），不得写「未定位」。
// 驱动方式与 cron-mutation-req-20261127-001.test.mjs 相同：内存 Git 装配昨日基线与窗口
// 合入，npm/node 命令打桩回放 TAP，经看板页面创建定时任务并等待运行落账。
import assert from 'node:assert/strict';
import path from 'node:path';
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

// SC-MUT-R1 的搬迁对：同名文件从 scripts/tests/ 根搬到 config/ 子目录，内容逐字节不变
// （复刻 BUG-20261202-014 被点名用例的真实情形：hooks.test.mjs 由 bin/agent/ 搬到 config/）。
const f_OLD = 'scripts/tests/hooks-guard-legacy.test.mjs';
const f_NEW = 'scripts/tests/config/hooks-guard-legacy.test.mjs';
// SC-MUT-R2 的新增用例：文件名与方法名都不含条目编号，条目编号只出现在窗口提交信息里。
const f_FILE2 = 'scripts/tests/guard-entry-config.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_TAP_FULL = 'TAP version 13\nok 1 - SC-HOOK hook 配置声明真实的 process 守卫入口\n# tests 1\n# pass 1\n# fail 0\n';
const f_TAP_MOVE = 'TAP version 13\nok 1 - SC-HOOK hook 配置声明真实的 process 守卫入口\n# tests 1\n# pass 1\n# fail 0\n';
const f_TAP_NEW = 'TAP version 13\nok 1 - SC-GUARD-01 守卫入口配置断言\n# tests 1\n# pass 1\n# fail 0\n';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// SC-MUT-R1 装配：昨日 0 点前提交原位置用例（进入基线），窗口内纯搬迁到新路径，次日触发。
// 各提交时刻错开 mocked 秒：内存 reflog 同秒条目按「最新在前」稳定排序，同秒会让
// f_parseReflog 升序排序后基线错位，夹具必须给出严格递增的引用更新时间。
function f_stubPassCommands(t, attempts, tap) {
  mgr.t_defineUserCommand('npm', {
    i_run(_argv, _ctx, proc) {
      proc.stdout.write(f_TAP_FULL);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (!call.argv.includes('--test')) return undefined;
    attempts.push(call.cwd);
    return { status: 0, stdout: tap, stderr: '' };
  });
  t.after(() => node.t_onRun(null));
}

async function f_fixtureRelocation(t) {
  const baselineTime = Date.parse('2026-11-24T15:58:30Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  let baseline;
  const attempts = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '定时测试核验', status: 'done' })],
    gitChanges: ['?? ' + f_OLD],
    setup: async ({ fs, git }) => {
      // 昨日 0 点前：提交原位置存量用例（内容与其后搬迁目标逐字节一致）
      await liteTimer.t_advanceMs(1_000);
      f_git(git, ['add', f_OLD]);
      f_git(git, ['commit', '-m', 'test: 原位置守卫配置用例']);
      baseline = f_git(git, ['rev-parse', 'HEAD']);
      // 昨日窗口内：纯搬迁——用例名与断言不变，仅路径移动
      await liteTimer.t_advanceMs(90_000);
      fs.writeTextFile(path.join(i_PROJECT_ROOT, f_NEW), 'fixture untracked\n');
      f_git(git, ['add', f_NEW]);
      f_git(git, ['rm', f_OLD]);
      f_git(git, ['commit', '-m', 'test: 搬迁守卫配置用例到 config 分区']);
      // 推进到次日触发：搬迁提交落在任务时区的昨日窗口内
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      f_stubPassCommands(t, attempts, f_TAP_MOVE);
    },
  }));
  return { f, baseline, attempts };
}

// SC-MUT-R2 装配：沿用既有 SC-MUT 模式——分支提交在窗口前、窗口内 ff 合入带条目编号的提交。
async function f_fixtureNewCase(t) {
  const baselineTime = Date.parse('2026-11-24T15:58:30Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const attempts = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '定时测试核验', status: 'done' })],
    gitChanges: ['?? ' + f_FILE2],
    setup: async ({ git }) => {
      await liteTimer.t_advanceMs(1_000);
      f_git(git, ['switch', '-c', 'feature']);
      f_git(git, ['add', f_FILE2]);
      f_git(git, ['commit', '-m', 'test: 守卫入口配置断言 REQ-20261101-003']);
      await liteTimer.t_advanceMs(90_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'feature']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      f_stubPassCommands(t, attempts, f_TAP_NEW);
    },
  }));
  return { f, attempts };
}

async function f_run(f, count) {
  if (count === 1) {
    const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
    const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
    if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  }
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  // 只等已落终态的运行：running 记录在启动瞬间就落账，不能当结果读
  const finished = () => runs().filter(run => run.status !== 'running');
  await expect.poll(() => finished().length, { timeout: 15_000, message: '到期后应有完成落账的定时运行' }).toBe(count);
  return runs()[0];
}

const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));

/**
 * 场景：昨日窗口内只有一次测试用例纯搬迁（用例名与断言都不变）。
 * 输入：【Git】原位置用例在昨日 0 点前提交进基线，窗口内提交搬到 config/ 子目录；
 *       【命令】全量与基线复验的 TAP 全绿。
 * 预期：搬迁后的用例不属于变异候选（规格只认新增用例与断言有变更的用例），
 *       不得记稳定跑绿、不得自动提 Bug，本轮不因它判失败。
 * 单号：BUG-20261202-014
 */
test('SC-MUT-R1 纯搬迁的存量用例不判稳定跑绿也不提单', async function test_relocated_unchanged_case_not_flagged(t) {
  const { f, baseline } = await f_fixtureRelocation(t);
  const run = await f_run(f, 1);
  assert.ok(run.mutation, '运行应产出变异结果');
  assert.equal(run.mutation?.baseline, baseline, '变异基线应是昨日零点前包含原位置用例的提交');
  assert.equal(run.mutation.results.some(entry => entry.file === f_NEW && entry.status === 'stable-green'),
    false, '纯搬迁且断言未变的用例不得判稳定跑绿');
  assert.equal(f_bugDirs(f).length, 0, '纯搬迁用例跑绿不得自动提 Bug');
  assert.equal(run.status, 'ok', '仅有存量用例搬迁时本轮不应判失败');
});

/**
 * 场景：昨日窗口内合入一条真正新增的用例，文件名与方法名都不含条目编号，
 * 但带来它的提交信息带条目编号；该用例在基线上三轮全绿。
 * 输入：【Git】窗口内 ff 合入 "test: 守卫入口配置断言 REQ-20261101-003"；【命令】TAP 全绿。
 * 预期：按规格记稳定跑绿并提一条 Bug，Bug 的引入来源归属到 REQ-20261101-003，不写「未定位」。
 * 单号：BUG-20261202-014
 */
test('SC-MUT-R2 稳定跑绿提单归属到带来用例的条目', async function test_stable_green_bug_attributed_to_source_item(t) {
  const { f } = await f_fixtureNewCase(t);
  const run = await f_run(f, 1);
  assert.equal(run.status, 'failed', '稳定跑绿应将本轮标为失败');
  assert.equal(f_bugDirs(f).length, 1, '新增用例稳定跑绿应提一条 Bug');
  const readme = f.environment.fs.readTextFile(path.join(f_BUGS, f_bugDirs(f)[0], 'README.md'));
  assert.ok(readme.includes('引入来源：REQ-20261101-003'), '稳定跑绿提单应归属到带来用例的条目（窗口提交信息可定位）');
  assert.equal(readme.includes('未定位'), false, '引入来源可定位时不得写「未定位」');
});
