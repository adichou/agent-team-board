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

const f_ITEM = 'REQ-20261101-003';
// 非用例骨架：不匹配 *.test.mjs、自身不注册任何具名用例（对应真实仓库的 scripts/tests/lib/lite-board.mjs）
const f_HELPER = 'scripts/tests/lib/order-skeleton-bug-20261202-016.mjs';
// 零用例的 .test.mjs 壳文件：命名像用例文件，但同样不注册任何具名用例
//（用来验证「是不是用例」按实际输出判定，而不是只看文件名）
const f_SHELL = 'scripts/tests/shell-empty-req-20261101-003.test.mjs';
// 真实用例文件：专属命名（单号可从文件名解析），复验输出具名用例通过
const f_CASE_FILE = 'scripts/tests/sort-req-20261101-003.test.mjs';
// 该单号的实现文件：混合窗口用例在窗口内补一笔 feat: 实现提交（BUG-20261201-011 窗口实现核查要求）
const f_IMPL_FILE = 'scripts/lib/sort-req-20261101-003.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_CASE_NAME = 'SC-ORDER 排序遵循更新时间';
// 真实用例文件的复验输出：具名用例通过
const f_CASE_TAP = `TAP version 13\n# Subtest: ${f_CASE_NAME}\nok 1 - ${f_CASE_NAME}\n  ---\n  duration_ms: 1\n  ...\n1..1\n# tests 1\n# pass 1\n# fail 0\n`;
// node --test 对「没有注册任何用例的文件」的真实 TAP 行为（node v22 实测）：整文件成为一条
// 以文件路径命名的通过用例——这正是本 Bug 的误报机理，不是自造返回。
const f_helperTap = (file) => `TAP version 13\n# Subtest: ${file}\nok 1 - ${file}\n  ---\n  duration_ms: 1\n  ...\n1..1\n# tests 1\n# pass 1\n# fail 0\n`;

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// node --test 打桩：零用例文件（骨架、壳文件）返回整文件通过行，其余返回具名用例通过
function f_nodeStub(t, caselessFiles) {
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (!call.argv.includes('--test')) return undefined;
    const file = call.argv[call.argv.indexOf('--test') + 1] || '';
    const name = caselessFiles.find(candidate => file === candidate || file.endsWith('/' + candidate));
    return { status: 0, stdout: name ? f_helperTap(name) : f_CASE_TAP, stderr: '' };
  });
  t.after(() => node.t_onRun(null));
}

async function f_fixture(t, options = {}) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: f_ITEM, title: '排序校验', status: 'done' })],
    gitChanges: ['?? ' + f_CASE_FILE, '?? ' + f_HELPER, '?? ' + f_SHELL, '?? ' + f_IMPL_FILE],
    setup: async ({ git }) => {
      f_git(git, ['switch', '-c', 'layout']);
      f_git(git, ['add', f_HELPER]);
      f_git(git, ['commit', '-m', 'test: 骨架收尾调整 ' + f_ITEM]);
      if (options.mixed) {
        // BUG-20261201-011：专属测试文件要在窗口内有该单号的实现提交才进入跑绿核验；
        // 没有这笔提交时真实用例会被按「无窗口实现」跳过，验证不到「真实用例照常提单」
        f_git(git, ['add', f_IMPL_FILE]);
        f_git(git, ['commit', '-m', 'feat: 排序行为实现 ' + f_ITEM]);
        f_git(git, ['add', f_CASE_FILE, f_SHELL]);
        f_git(git, ['commit', '-m', 'test: 排序行为 ' + f_ITEM]);
      }
      await liteTimer.t_advanceMs(120_000); // 跨过上海午夜，提交进入「昨日」合入窗口
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write(f_CASE_TAP);
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      f_nodeStub(t, options.mixed ? [f_HELPER, f_SHELL] : [f_HELPER]);
    },
  }));
  return { f };
}

// 触发一轮定时运行，等它到达终态（ok/failed）再返回：变异阶段在终态落账时才写完 mutation
// 与 bugId，读到 running 中间态会让断言空跑
async function f_run(f) {
  const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
  const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  await expect.poll(
    () => (['ok', 'failed'].includes(runs()[0]?.status) ? runs()[0].status : ''),
    { timeout: 30_000, message: '运行应到达终态（ok/failed）后再判定' },
  ).toBeTruthy();
  return runs()[0];
}

const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
const f_entry = (run, file) => (run.mutation?.results || []).find(entry => entry.file === file);

/**
 * 场景：昨日窗口内只有非用例骨架文件变更（对应 lite-board.mjs 的真实情形）。
 * 输入：【Git】骨架文件在昨日窗口合入 dev；【文件】node --test 对无用例文件返回整文件通过行。
 * 预期：骨架文件不是用例，账本只留「非用例」痕迹、不判跑绿、不提 Bug，运行照常通过。
 * 单号：BUG-20261202-016
 */
test('SC-MUTH-01 非用例骨架文件不判跑绿不提单', async function testHelperNotACase(t) {
  const { f } = await f_fixture(t);
  assert.deepEqual(f_bugDirs(f), [], '运行前应没有 Bug');
  const run = await f_run(f);
  assert.equal(run.status, 'ok', '窗口内只有骨架变更时运行不得因骨架文件被标失败');
  assert.equal(run.mutation?.status, 'done', '骨架文件仍会被实际执行一次，变异阶段照常完成而不是报未核验');
  const helper = f_entry(run, f_HELPER);
  assert.equal(helper?.status, 'non-case', '骨架文件应按「非用例」留痕，不得判稳定跑绿或未核验');
  assert.equal(helper?.bugId ?? null, null, '骨架文件不得关联任何跑绿 Bug');
  assert.deepEqual(helper?.cases, [], '骨架文件没有具名用例，不得留下文件路径冒充的用例名');
  assert.ok(
    (run.mutation?.results || []).every(entry => !['stable-green', 'unverified', 'unstable'].includes(entry.status)),
    '只有非用例文件的窗口不得出现任何核验判定结果',
  );
  assert.deepEqual(f_bugDirs(f), [], '骨架文件不得自动登记变异跑绿 Bug');
});

/**
 * 场景：昨日窗口内同时有骨架文件、零用例壳文件和真实用例文件变更。
 * 输入：【Git】先合入骨架，再合入该单号的 feat: 实现提交与用例/壳文件；
 *       【文件】真实用例复验输出具名用例通过，骨架与壳文件输出整文件通过行。
 * 预期：真实用例仍照常核验并按现有口径提单（运行因此失败），骨架与壳文件只留非用例痕迹、不提单。
 * 单号：BUG-20261202-016
 */
test('SC-MUTH-02 混合窗口只对真实用例提单', async function testMixedWindowOnlyRealCase(t) {
  const { f } = await f_fixture(t, { mixed: true });
  assert.deepEqual(f_bugDirs(f), [], '运行前应没有 Bug');
  const run = await f_run(f);
  const real = f_entry(run, f_CASE_FILE);
  assert.equal(real?.status, 'stable-green', '真实用例文件的核验与跑绿判定不受非用例文件影响');
  assert.deepEqual(real?.cases, [f_CASE_NAME], '稳定跑绿记录的用例名必须是具名用例，不得是被测文件路径');
  assert.equal(run.status, 'failed', '真实用例稳定跑绿时运行仍按既有口径标为失败');
  for (const file of [f_HELPER, f_SHELL]) {
    const entry = f_entry(run, file);
    assert.equal(entry?.status, 'non-case', `${file} 没有具名用例，应按非用例留痕`);
    assert.equal(entry?.bugId ?? null, null, `${file} 不得关联任何跑绿 Bug`);
    assert.deepEqual(entry?.cases, [], `${file} 不得留下文件路径冒充的用例名`);
  }
  const bugs = f_bugDirs(f);
  assert.equal(bugs.length, 1, '只有真实用例文件应登记一条变异跑绿 Bug');
  const bugText = f.environment.fs.readTextFile(f_BUGS + '/' + bugs[0] + '/README.md');
  assert.ok(bugText.includes(f_CASE_FILE), 'Bug 应记录真实用例文件路径');
  assert.ok(bugText.includes(f_CASE_NAME), 'Bug 应记录具名用例名');
  assert.ok(!bugText.includes(f_HELPER), '不得以骨架文件路径冒充用例名提单');
  assert.ok(!bugText.includes(f_SHELL), '不得以壳文件路径冒充用例名提单');
});
