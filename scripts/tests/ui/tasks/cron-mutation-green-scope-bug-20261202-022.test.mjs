import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与既有 REQ-20261127-001 装配同口径，红灯不受影响）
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

// 本单要验证的形态：窗口内一次合入同时改动同一文件里的两条核验对象用例
// （一条改了断言的存量用例 + 一条新增用例），文件里还留着窗口外存量用例；TAP 把两条
// 变更用例排在 ok 清单前两条。注意用例甲的窗口变更必须是真实的断言变更：只把用例体改成
// async/await 而断言逐字不变属于装配迁移，按已人工确认的 BUG-20261202-012 不进核验对象，
// 不能用它来要求「甲进入跑绿清单」。
const f_FILE = 'scripts/tests/assoc-mutation-scope.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_CASE_BASE = "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\ntest('SC-DEMO-02 变更关联用例甲', () => { assert.equal(1 + 1, 2); });\ntest('SC-DEMO-01 存量关联用例', () => { assert.ok(true); });\n";
const f_CASE_MERGED = "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\ntest('SC-DEMO-02 变更关联用例甲', () => { assert.equal(2 + 2, 4); });\ntest('SC-DEMO-03 变更关联用例乙', () => { assert.equal(1, 1); });\ntest('SC-DEMO-01 存量关联用例', () => { assert.ok(true); });\n";
const f_TAP_FULL = 'TAP version 13\nok 1 - SC-DEMO 基线用例\n# tests 1\n# pass 1\n# fail 0\n';
const f_TAP_GREEN = 'TAP version 13\nok 1 - SC-DEMO-02 变更关联用例甲\nok 2 - SC-DEMO-03 变更关联用例乙\nok 3 - SC-DEMO-01 存量关联用例\n# tests 3\n# pass 3\n# fail 0\n';
const f_CASE_A = 'SC-DEMO-02 变更关联用例甲';
const f_CASE_B = 'SC-DEMO-03 变更关联用例乙';
const f_CASE_KEEP = 'SC-DEMO-01 存量关联用例';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 装配：昨日 0 点前 dev 提交含「用例甲（旧断言 assert.equal(1 + 1, 2)）+ 存量用例」的测试文件；
// 昨日窗口内功能分支对同文件把甲的断言改为 assert.equal(2 + 2, 4)（真实断言变更）、插入用例乙、
// 存量用例逐字不动后快进合入；变异复验 TAP 三条全绿。
async function f_fixture(t) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  let committed = null;
  const attempts = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '关联用例断言变更', status: 'done' })],
    gitChanges: ['?? ' + f_FILE],
    setup: async ({ fs, git }) => {
      await liteTimer.t_advanceMs(30_000); // 与种子的 dev 切换错开秒级时间戳，基线提交才会在引用历史里独立成条
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_CASE_BASE);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'chore: 基线含旧体用例与存量用例']);
      committed = f_git(git, ['rev-parse', 'dev']);
      await liteTimer.t_advanceMs(120_000); // 越过昨日 0 点，进入变异窗口
      f_git(git, ['switch', '-c', 'layout']);
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_CASE_MERGED);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 关联用例断言变更 REQ-20261101-003']);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000); // 进入次日触发窗口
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
        return { status: 0, stdout: f_TAP_GREEN, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return { f, committed, attempts };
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
  // 变异阶段（git 工作区 + 复验进程）是异步链：轮询到运行落定终态再读结果，不读 running 期的首写账本
  await expect.poll(() => Boolean(runs()[0] && runs()[0].status !== 'running'), { timeout: 30_000, message: '运行应落定终态（含变异阶段）' }).toBe(true);
  return runs()[0];
}

function f_bugReadmes(f) {
  return f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'))
    .map(name => f.environment.fs.readTextFile(`${f_BUGS}/${name}/README.md`));
}

function f_mutationEntry(run) {
  const entry = run.mutation?.results?.find(result => result.file === f_FILE);
  assert.ok(entry, '昨日合入的测试文件应进入变异核验');
  return entry;
}

/**
 * 场景：跑绿记录按用例粒度，不把同文件窗口外存量用例记为跑绿问题用例。
 * 输入：【Git】窗口前 dev 提交含用例甲（旧体）与存量用例；昨日快进合入改甲、插乙、存量不动；
 * 【文件】变异复验 TAP 三条用例三轮全绿，变更用例排在 ok 清单前两条。
 * 预期：账本跑绿清单只列当日合入（新增或断言变更）的用例甲、乙；存量用例不进跑绿清单
 * （甲只做装配迁移、断言不变时不应进清单，见 BUG-20261202-012，本例不断言该分支）。
 * 单号：BUG-20261202-022
 */
test('SC-BUG22-01 跑绿清单只记当日合入用例不混入窗口外存量用例', async function test_SC_BUG22_跑绿清单只记当日合入用例不混入窗口外存量用例(t) {
  const { f, committed } = await f_fixture(t);
  const run = await f_run(f, 1);
  assert.equal(run.mutation?.baseline, committed, '变异基线应是窗口前最后一个 dev 提交');
  const entry = f_mutationEntry(run);
  assert.equal(entry.status, 'stable-green', '当日合入用例基线复验三轮全绿应记稳定跑绿');
  assert.equal(entry.runs, 3, '跑绿用例应首轮加两次复跑共实跑三轮');
  assert.deepEqual(entry.cases, [f_CASE_A, f_CASE_B], '跑绿清单应只列当日合入（新增或断言变更）的用例，不得把同文件窗口外存量用例记为跑绿问题用例');
});

/**
 * 场景：提单逐条覆盖当日合入且跑绿的每条用例。
 * 输入：同 SC-BUG22-01 的合入与三轮全绿复验。
 * 预期：用例甲、乙各自都有以其真实用例名登记的跑绿 Bug（甲、乙都得提，不得只取文件首条
 * ok 用例）；窗口外存量用例不得出现在任何提单的用例名行。
 * 单号：BUG-20261202-022
 */
test('SC-BUG22-02 提单逐条覆盖当日合入且跑绿的用例', async function test_SC_BUG22_提单逐条覆盖当日合入且跑绿的用例(t) {
  const { f } = await f_fixture(t);
  const run = await f_run(f, 1);
  const entry = f_mutationEntry(run);
  assert.equal(entry.status, 'stable-green', '当日合入用例基线复验三轮全绿应记稳定跑绿');
  const readmes = f_bugReadmes(f);
  assert.ok(readmes.length >= 1, '当日合入用例三轮跑绿应自动提单');
  const covered = (name) => readmes.some(text => text.includes(name));
  assert.ok(covered(f_CASE_A), '提单应点名当日断言变更的用例甲');
  assert.ok(covered(f_CASE_B), '提单应覆盖当日新增的用例乙，不得只登记文件首条 ok 用例而漏掉同批其余变更用例');
  for (const text of readmes) {
    assert.doesNotMatch(text, new RegExp(`- 用例名：.*${f_CASE_KEEP}`), '窗口外存量用例不得成为跑绿提单的用例名');
  }
});

/**
 * 场景：引入来源按窗口合入提交归属，不写「未定位」。
 * 输入：同 SC-BUG22-01 的合入（提交说明带 REQ-20261101-003）与三轮全绿复验；测试文件名与
 * 条目用例登记都不提供归属线索（复刻真实事故两路归属全断的现场）。
 * 预期：账本跑绿记录与提单的引入来源都写 REQ-20261101-003（从窗口合入提交说明定位）。
 * 单号：BUG-20261202-022
 */
test('SC-BUG22-03 引入来源按窗口合入提交归属', async function test_SC_BUG22_引入来源按窗口合入提交归属(t) {
  const { f } = await f_fixture(t);
  const run = await f_run(f, 1);
  const entry = f_mutationEntry(run);
  assert.equal(entry.status, 'stable-green', '当日合入用例基线复验三轮全绿应记稳定跑绿');
  assert.equal(entry.itemId, 'REQ-20261101-003', '跑绿记录应归属带来这次用例变更的条目');
  const readmes = f_bugReadmes(f);
  assert.ok(readmes.length >= 1, '当日合入用例三轮跑绿应自动提单');
  for (const text of readmes) {
    assert.match(text, /引入来源：.*REQ-20261101-003/, '引入来源应写带来这次用例变更的条目，不写「未定位」');
  }
});
