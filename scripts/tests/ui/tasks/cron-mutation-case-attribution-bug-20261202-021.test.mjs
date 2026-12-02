import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 REQ-20261127-001 既有装配同口径，红灯不受影响）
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

// 复刻 BUG-20261202-021 的真实情形：文件名不含条目单号；文件含 1 个窗口前存量用例与
// 1 个当日断言变更用例；TAP 输出顺序把存量用例排在第一条（真实运行里是 SC-PROJECT-15）。
const f_FILE = 'scripts/tests/init-mutation-attr.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_CASE_A = "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\ntest('SC-DEMO-01 存量初始化用例', () => { assert.ok(true); });\n";
const f_CASE_AB = "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\ntest('SC-DEMO-01 存量初始化用例', () => { assert.ok(true); });\ntest('SC-DEMO-02 断言变更用例', () => { assert.equal(1, 1); });\n";
const f_TAP_FULL = 'TAP version 13\nok 1 - SC-DEMO 基线用例\n# tests 1\n# pass 1\n# fail 0\n';
const f_TAP_GREEN = 'TAP version 13\nok 1 - SC-DEMO-01 存量初始化用例\nok 2 - SC-DEMO-02 断言变更用例\n# tests 2\n# pass 2\n# fail 0\n';
const f_TAP_MASKED = "TAP version 13\nok 1 - SC-DEMO-02 断言变更用例\nnot ok 2 - SC-DEMO-01 存量初始化用例\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n# tests 2\n# pass 1\n# fail 1\n";

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 装配：昨日 0 点前 dev 提交只含存量用例的测试文件；昨日窗口内功能分支给同一文件加
// 断言变更用例并快进合入；node --test 由环境闸门按 tapFactory 回包（文件级 TAP）。
async function f_fixture(t, tapFactory) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  let committed = null;
  const attempts = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '初始化用例断言变更', status: 'done' })],
    gitChanges: ['?? ' + f_FILE],
    setup: async ({ fs, git }) => {
      await liteTimer.t_advanceMs(30_000); // 与播种基线错开引用更新秒，保证 reflog 时序可判定
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_CASE_A);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'chore: 基线存量用例']);
      committed = f_git(git, ['rev-parse', 'dev']);
      await liteTimer.t_advanceMs(120_000); // 越过昨日 0 点，进入变异窗口
      f_git(git, ['switch', '-c', 'layout']);
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_CASE_AB);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 初始化用例断言变更 REQ-20261101-003']);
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
        return { status: 0, stdout: tapFactory(), stderr: '' };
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
  await expect.poll(() => runs()[0].status, { timeout: 20_000, message: '运行应落终态，不得停在 running' }).not.toBe('running');
  const first = runs()[0];
  return first;
}

function f_bugReadmes(f) {
  return f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'))
    .map(name => f.environment.fs.readTextFile(`${f_BUGS}/${name}/README.md`));
}

/**
 * 场景：文件级跑绿清单混入窗口外存量用例时，提单与记录仍须指向当日断言变更用例。
 * 输入：【Git】窗口前 dev 提交只含 SC-DEMO-01 的测试文件，昨日快进合入新增 SC-DEMO-02 的同文件提交；
 * 【文件】变异复验 TAP 两条用例三轮全绿，SC-DEMO-01 排在 ok 清单第一条（复刻真实运行的顺序）。
 * 预期：跑绿提单点名 SC-DEMO-02 且引入来源为 REQ-20261101-003，记录归属同一条目；
 * 不以文件里未合入的 SC-DEMO-01 顶替用例名，也不写「未定位」。
 * 单号：BUG-20261202-021
 */
test('SC-MCA-01 稳定跑绿提单应点名当日合入用例并归属来源条目', async function testStableGreenBugNamesMergedCase(t) {
  const { f, committed } = await f_fixture(t, () => f_TAP_GREEN);
  const run = await f_run(f, 1);
  assert.equal(run.status, 'failed', '变异稳定跑绿应将本轮标为失败');
  assert.equal(run.mutation?.baseline, committed, '变异基线应是窗口前最后一个 dev 提交（只含存量用例）');
  const entry = run.mutation?.results?.find(result => result.file === f_FILE);
  assert.ok(entry, '昨日合入的测试文件应进入变异核验');
  assert.equal(entry.status, 'stable-green', '基线复验三轮全绿应记稳定跑绿');
  assert.equal(entry.runs, 3, '跑绿用例应首轮加两次复跑共实跑三轮');
  const readmes = f_bugReadmes(f);
  assert.equal(readmes.length, 1, '稳定跑绿应自动提一个 Bug');
  assert.ok(readmes[0].includes('SC-DEMO-02 断言变更用例'), '提单应点名当日断言变更的用例，而不是文件里未合入的存量用例名');
  assert.match(readmes[0], /引入来源：.*REQ-20261101-003/, '引入来源应写带来这次断言变更的条目，不写「未定位」');
  assert.equal(entry.itemId, 'REQ-20261101-003', '跑绿记录应归属到带来断言变更的条目');
});

/**
 * 场景：同文件其他用例失败不得掩盖合入用例本身的跑绿结论。
 * 输入：【Git】同 SC-MCA-01 的合入；【文件】变异复验 TAP 里存量用例 SC-DEMO-01 断言失败、
 * 当日合入用例 SC-DEMO-02 三轮全绿。
 * 预期：合入用例仍按稳定跑绿提单（点名 SC-DEMO-02、来源 REQ-20261101-003），本轮失败；
 * 存量用例失败只说明其自身无需变异核验，不阻断合入用例的三轮复验。
 * 单号：BUG-20261202-021
 */
test('SC-MCA-02 同文件其他用例失败不得掩盖合入用例的跑绿登记', async function testMergedCaseGreenSurvivesSiblingFailure(t) {
  const { f, attempts } = await f_fixture(t, () => f_TAP_MASKED);
  const run = await f_run(f, 1);
  assert.equal(run.status, 'failed', '存在跑绿的合入用例时本轮仍应失败');
  const entry = run.mutation?.results?.find(result => result.file === f_FILE);
  assert.ok(entry, '昨日合入的测试文件应进入变异核验');
  const readmes = f_bugReadmes(f);
  assert.equal(readmes.length, 1, '合入用例三轮跑绿时应按用例提单，不被文件级失败掩盖');
  assert.ok(readmes[0].includes('SC-DEMO-02 断言变更用例'), '提单应点名三轮跑绿的合入用例');
  assert.match(readmes[0], /引入来源：.*REQ-20261101-003/, '提单引入来源应指向带来断言变更的条目');
  assert.ok(attempts.length >= 3, '合入用例跑绿应完成首轮加两次复跑，不因同文件其他用例失败而中止');
});
