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

// 与 BUG-20261202-026 现场同形态：scripts/tests/ 下不含任何 test() 注册的共享辅助模块
const f_FILE = 'scripts/tests/lib/publish-remote.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
// 全量阶段：npm test 通过（# pass 1）
const f_GREEN_TAP = 'TAP version 13\nok 1 - SC-ORDER 排序遵循更新时间\n# tests 1\n# pass 1\n# fail 0\n';
// 复验阶段：Node v22.12.0 对「没有注册任何用例的文件」的真实回包——文件级 ok 行，无真实用例
const f_HELPER_TAP = 'TAP version 13\n# Subtest: ' + f_FILE + '\nok 1 - ' + f_FILE + '\n  ---\n  duration_ms: 76.876333\n  ...\n1..1\n# tests 1\n# pass 1\n# fail 0\n';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

async function f_fixture(t) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    gitChanges: ['?? ' + f_FILE],
    setup: async ({ git }) => {
      f_git(git, ['switch', '-c', 'layout']);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 发布用例共享辅助模块入仓 BUG-20261202-026']);
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write(f_GREEN_TAP);
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun((call) => {
        if (!call.argv.includes('--test')) return undefined;
        // 忠实复刻零用例文件在 node --test 下的真实回包（BUG-20261202-026 现场实测）
        return { status: 0, stdout: f_HELPER_TAP, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return f;
}

// 触发一轮定时运行并等它全部到终态再返回（账本条数达到 count 且没有 running 记录）：
// 变异阶段在终态落账时才写入 mutation 与 status，只等条数会读到 running 中间态（与同目录
// cron-mutation-req-20261127-001 的 f_run 同一写法）。
async function f_run(f, count) {
  if (count === 1) {
    const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
    const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
    if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  }
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  await expect.poll(() => runs().filter(run => run.status !== 'running').length, { timeout: 15_000, message: '到期后应写入定时运行结果' }).toBe(count);
  return runs();
}

function f_bugDirs(f) {
  return f.environment.fs.listDir(f_BUGS).filter((name) => name.startsWith('BUG-'));
}

/**
 * 场景：昨日窗口内合入的 scripts/tests/ 变更是不含任何用例的共享辅助模块。
 * 输入：【Git】无用例辅助模块（publish-remote.mjs 同形态）昨日合入 dev；【命令】node --test 按真实行为回文件级 ok 行。
 * 预期：变异结果不得出现该文件的稳定跑绿记录（该文件如实记 non-case），不得自动登记变异跑绿 Bug（单号：BUG-20261202-026，EXPECT-01）。
 */
test('SC-MUTH-01 无用例辅助模块不判稳定跑绿不提单', async function testHelperFileNotGreen(t) {
  const f = await f_fixture(t);
  assert.equal(f_bugDirs(f).length, 0, '运行前应没有 Bug');
  const runs = await f_run(f, 1);
  const run = runs[0];
  const green = (run.mutation?.results || []).filter((entry) => entry.file === f_FILE && entry.status === 'stable-green');
  assert.deepEqual(green, [], '无用例的辅助模块不得被记录为稳定跑绿');
  assert.equal(run.mutation?.results.find(entry => entry.file === f_FILE)?.status, 'non-case', '无用例的辅助模块应如实留痕为非用例文件（non-case），且不关联条目与 Bug');
  assert.equal(f_bugDirs(f).length, 0, '无用例的辅助模块不得自动登记变异跑绿 Bug');
});

/**
 * 场景：与 SC-MUTH-01 同场景，核对运行判定与后续调度。
 * 输入：【Git】仅合入无用例辅助模块；【命令】全量通过，复验回文件级 ok。
 * 预期：本轮与下一轮运行都判定为通过，变异阶段不产生「断言成功（有问题）」计数（单号：BUG-20261202-026，EXPECT-02，关联 EXPECT-01）。
 */
test('SC-MUTH-02 辅助模块合入不影响运行成败与后续调度', async function testHelperRunStillOk(t) {
  const f = await f_fixture(t);
  const first = (await f_run(f, 1))[0];
  assert.equal(first.status, 'ok', '全量通过且无可核验用例时本轮运行应判定为通过');
  const greenCount = (first.mutation?.results || []).filter((entry) => entry.status === 'stable-green').length;
  assert.equal(greenCount, 0, '变异结果不得出现任何稳定跑绿计数');
  const second = (await f_run(f, 2))[1];
  assert.equal(second.status, 'ok', '下一调度周期应照常触发并通过');
  assert.equal(f_bugDirs(f).length, 0, '两轮运行都不得自动登记变异跑绿 Bug');
});
