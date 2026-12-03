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

// 本单场景（BUG-20261202-027）：scripts/tests/ 下不含任何用例的共享夹具文件被当成核验候选，
// node --test 对它输出「ok 1 - <文件路径>」，三轮全绿被判稳定跑绿并自动提 Bug（用例名=文件路径）。
// 预期：无用例文件不属于核验对象——不判跑绿、不提 Bug、不使运行失败，账本记 non-case 留痕。
// 窗口内另有一笔本单号的 feat 实现提交（触及 scripts/ 非测试源码）：让文件走到「实际复验」一步，
// 而不是被「窗口无实现提交」的豁免（BUG-20261201-011，SC-FP-01）挡在复验之前——否则本单缺陷
//（文件级 ok 行冒充用例）根本不会被触发，用例看似通过却没有验证到修复（BUG-20261201-020）。
const f_HELPER = 'scripts/tests/lib/fixture-world-bug-20261202-027.mjs';
const f_CASE = 'scripts/tests/sort-bug-20261202-027.test.mjs';
const f_IMPL = 'scripts/lib/sort-impl-bug-20261202-027.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_FULL_TAP = 'TAP version 13\nok 1 - SC-SORT 全量排序用例\n# tests 1\n# pass 1\n# fail 0\n';
const f_CASE_FAIL_TAP = 'TAP version 13\nnot ok 1 - SC-SORT 排序遵循更新时间\n  ---\n  code: \'ERR_ASSERTION\'\n  ...\n1..1\n# tests 1\n# pass 0\n# fail 1\n';

// 无用例文件的真实 node --test 输出形态：文件本体即唯一的 ok「用例」，名字是命令行传入的路径
const f_helperTap = (file) => `TAP version 13\nok 1 - ${file}\n  ---\n  duration_ms: 40\n  ...\n1..1\n# tests 1\n# pass 1\n# fail 0\n`;

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

async function f_fixture(t, options = {}) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const files = options.withRealCase ? [f_HELPER, f_CASE] : [f_HELPER];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    gitChanges: files.map((file) => '?? ' + file),
    setup: async ({ git, fs }) => {
      f_git(git, ['switch', '-c', 'layout']);
      f_git(git, ['add', '--', ...files]);
      f_git(git, ['commit', '-m', 'test: 昨日合入的夹具与用例 BUG-20261202-027']);
      await liteTimer.t_advanceMs(60_000);
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_IMPL, 'export const sortKey = "updatedAt";\n');
      f_git(git, ['add', '--', f_IMPL]);
      f_git(git, ['commit', '-m', 'feat: 排序实现 BUG-20261202-027']);
      await liteTimer.t_advanceMs(60_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write(f_FULL_TAP);
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        const file = String(call.argv[call.argv.indexOf('--test') + 1] || '');
        if (options.withRealCase && file === f_CASE) return { status: 1, stdout: f_CASE_FAIL_TAP, stderr: '' };
        return { status: 0, stdout: f_helperTap(file), stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return { f };
}

async function f_run(f) {
  const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
  const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  // 轮询到终态再断言：running 只是账本占位，变异链路完成前运行状态与结果明细都未定
  await expect.poll(() => {
    const list = runs();
    return list.length === 1 && list[0] && list[0].status !== 'running';
  }, { timeout: 15_000, message: '到期后应完成一次定时运行并落终态' }).toBe(true);
  return runs()[0];
}

/**
 * 场景：昨日合入的 scripts/tests/ 变更只有不含任何用例的共享夹具文件，变异复验三轮全绿。
 * 输入：【Git】夹具文件与本单号的一笔 feat 实现提交昨日先后快进合入 dev；
 *       【命令】node --test 返回「ok 1 - 文件路径」三轮一致，npm 全量通过。
 * 预期：夹具文件实际复验后被识别为零真实用例——账本记 non-case 留痕，不判稳定跑绿、不自动提 Bug，
 *       全量通过时运行整体通过。
 * 单号：BUG-20261202-027
 */
test('SC-FG-01 无用例夹具文件不得判稳定跑绿提 Bug', async function testFixtureOnlyNoGreenBug(t) {
  const { f } = await f_fixture(t, { integrate: true });
  const run = await f_run(f);
  const results = (run.mutation && Array.isArray(run.mutation.results)) ? run.mutation.results : [];
  assert.equal(results.some(entry => entry.file === f_HELPER && entry.status === 'stable-green'), false,
    '不含任何用例的夹具文件不得记为稳定跑绿（断言成功）');
  const helperEntry = results.find(entry => entry.file === f_HELPER);
  assert.ok(helperEntry, '夹具文件应实际进入复验并在结果明细留痕（不得被静默丢弃）');
  assert.equal(helperEntry.status, 'non-case', '零真实用例文件的留痕状态应为 non-case');
  assert.equal(helperEntry.bugId, null, 'non-case 留痕不得关联自动提的 Bug');
  assert.equal(results.filter(entry => entry.status === 'non-case').length, 1, '仅夹具一个文件应记 non-case');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0,
    '无用例夹具文件不得自动提跑绿 Bug');
  assert.equal(run.status, 'ok', '仅夹具文件合入且全量通过时，运行不得因夹具文件判失败');
});

/**
 * 场景：昨日同一批合入夹具文件与真实用例文件，真实用例在基线上断言失败。
 * 输入：【Git】夹具、排序用例与本单号的一笔 feat 实现提交昨日先后快进合入 dev；【命令】node --test 对真实用例返回断言失败、对夹具返回三轮绿，npm 全量通过。
 * 预期：真实用例仍实际复验并按断言失败核验（没问题），夹具文件记 non-case、不判跑绿、不提 Bug，运行整体通过。
 * 单号：BUG-20261202-027
 */
test('SC-FG-02 夹具文件不影响同窗口真实用例核验', async function testFixtureWithRealCase(t) {
  const { f } = await f_fixture(t, { integrate: true, withRealCase: true });
  const run = await f_run(f);
  const results = (run.mutation && Array.isArray(run.mutation.results)) ? run.mutation.results : [];
  assert.ok(results.some(entry => entry.file === f_CASE && entry.status === 'failed'),
    '同窗口的真实用例仍应被核验并按断言失败记没问题');
  assert.equal(results.some(entry => entry.file === f_HELPER && entry.status === 'stable-green'), false,
    '不含任何用例的夹具文件不得记为稳定跑绿（断言成功）');
  const helperEntry = results.find(entry => entry.file === f_HELPER);
  assert.ok(helperEntry, '同窗口的夹具文件应实际进入复验并在结果明细留痕');
  assert.equal(helperEntry.status, 'non-case', '零真实用例文件的留痕状态应为 non-case（不被豁免口径顶替）');
  assert.equal(helperEntry.bugId, null, 'non-case 留痕不得关联自动提的 Bug');
  assert.equal(results.filter(entry => entry.status === 'non-case').length, 1, '仅夹具一个文件应记 non-case，真实用例不得被误判');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0,
    '无用例夹具文件不得自动提跑绿 Bug');
  assert.equal(run.status, 'ok', '真实用例断言失败（没问题）且夹具不核验时，运行应通过');
});
