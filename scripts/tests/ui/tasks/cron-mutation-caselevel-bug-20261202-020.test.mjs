// 变异测试用例级归因回归（BUG-20261202-020）：REQ-20261127-001 规定变异阶段按「用例」选取
// 核验对象——新增用例与断言有变更的用例才跑；断言未变的存量用例不得因同文件被触碰而整体
// 复验、判稳定跑绿或以 cases[0] 命名提 Bug。真实事故：窗口内提交只删除了同文件的
// SC-SITE-12（断言未变的 SC-SITE-11 被文件级复验判绿后提单）。夹具复刻该形态：
// 基线已有用例 + 窗口内仅增删另一条用例，node --test 虚拟层如实回 TAP。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_item, i_boardData, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；同 REQ-20261127-001 既有变异用例装配）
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

const f_FILE = 'scripts/tests/site-nav-contract.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_FULL_TAP = 'TAP version 13\nok 1 - SC-NAV-01 模块导航结构不变\n# tests 1\n# pass 1\n# fail 0\n';

const f_CASE_ONE = [
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  '',
  "test('SC-NAV-01 模块导航结构不变', () => {",
  '  assert.equal(1, 1);',
  '});',
  '',
].join('\n');
const f_CASE_TWO = [
  "test('SC-NAV-02 CI 残留检查', () => {",
  '  assert.equal(1, 1);',
  '});',
  '',
].join('\n');

// 变异阶段的 TAP 回包：SC-01 场景基线检出后只剩 SC-NAV-01；SC-02 场景新旧两条并存且按
// 文件顺序回 ok（复刻 node --test 全文件运行的真实输出顺序——cases[0] 落在未变更用例上）。
const f_TAP_ONE = 'TAP version 13\nok 1 - SC-NAV-01 模块导航结构不变\n# tests 1\n# pass 1\n# fail 0\n';
const f_TAP_TWO = 'TAP version 13\nok 1 - SC-NAV-01 模块导航结构不变\nok 2 - SC-NAV-02 CI 残留检查\n# tests 2\n# pass 2\n# fail 0\n';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 夹具：昨日 0 点前基线提交带 baseContent 版本的用例文件；窗口内提交把它改成 nextContent
// （只增删另一条用例，被点名用例 SC-NAV-01 逐字节保留）；次日触发定时任务做变异核验。
async function f_fixture(t, { baseContent, nextContent, tap }) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    setup: async ({ fs, git }) => {
      const root = i_PROJECT_ROOT + '/' + f_FILE;
      fs.writeTextFile(root, baseContent);
      git.i_run(['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 存量导航契约用例（昨日 0 点前基线）']);
      await liteTimer.t_advanceMs(120_000); // 推进到昨日 00:01，进入变异窗口
      fs.writeTextFile(root, nextContent);
      f_git(git, ['switch', '-c', 'layout']);
      git.i_run(['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 窗口内调整导航契约用例']);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000); // 推进到次日触发时刻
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
        return { status: 0, stdout: tap, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return f;
}

async function f_run(f) {
  const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
  const response = await f.environment.http.request('POST', endpoint, { name: '变异用例级归因', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  await expect.poll(() => runs().length, { timeout: 15_000, message: '到期后应写入定时运行结果' }).toBe(1);
  await expect.poll(() => (runs()[0] || {}).exitCode, { timeout: 60_000, message: '定时运行应写入终态（exitCode 落账）' }).not.toBe(null);
  return runs()[0];
}

function f_greenCases(run) {
  return (run.mutation?.results || [])
    .filter(entry => entry.status === 'stable-green')
    .flatMap(entry => entry.cases || []);
}

function f_bugNames(f) {
  return f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
}

/**
 * 场景：复刻 BUG-20261202-020——基线已有两条用例，窗口内提交只删除其中一条（SC-NAV-02），
 * 未变更的 SC-NAV-01 断言逐字节保留；基线复验全绿。
 * 输入：【Git】基线提交含两条用例，窗口内提交仅删除 SC-NAV-02；【文件】变异 TAP 回 SC-NAV-01 通过。
 * 预期：未变更用例不得被判稳定跑绿，窗口内无用例级变更时不得自动提 Bug。
 * 单号：BUG-20261202-020（规格依据 REQ-20261127-001 用例级口径）
 */
test('SC-CASELEVEL-01 窗口内未变更用例不得判稳定跑绿提单', async function testUnchangedCaseNeverStableGreen(t) {
  const f = await f_fixture(t, {
    baseContent: f_CASE_ONE + '\n' + f_CASE_TWO,
    nextContent: f_CASE_ONE,
    tap: f_TAP_ONE,
  });
  const run = await f_run(f);
  const greenCases = f_greenCases(run);
  assert.equal(
    greenCases.some(name => name.includes('SC-NAV-01')),
    false,
    '断言未变的存量用例不得被判稳定跑绿（变异账本 stable-green cases 不得含 SC-NAV-01）',
  );
  assert.deepEqual(f_bugNames(f), [], '窗口内没有新增或断言变更的用例时不得自动提 Bug');
});

/**
 * 场景：同文件新增用例与未变更用例并存——基线只有 SC-NAV-01，窗口内提交新增 SC-NAV-02；
 * 基线复验全文件运行两条全绿（TAP 顺序 SC-NAV-01 在前，cases[0] 是未变更用例）。
 * 输入：【Git】基线含一条用例，窗口内新增第二条；【文件】变异 TAP 回两条全通过。
 * 预期：只有新增用例进入核验并提单，提单用例名是 SC-NAV-02，不得把 SC-NAV-01 当跑绿证据。
 * 单号：BUG-20261202-020（规格依据 REQ-20261127-001 用例级口径）
 */
test('SC-CASELEVEL-02 跑绿提单只落在断言变更用例上', async function testGreenBugNamesChangedCaseOnly(t) {
  const f = await f_fixture(t, {
    baseContent: f_CASE_ONE,
    nextContent: f_CASE_ONE + '\n' + f_CASE_TWO,
    tap: f_TAP_TWO,
  });
  const run = await f_run(f);
  const greenCases = f_greenCases(run);
  assert.equal(
    greenCases.some(name => name.includes('SC-NAV-01')),
    false,
    '断言未变的存量用例不得计入稳定跑绿（stable-green cases 不得含 SC-NAV-01）',
  );
  const bugs = f_bugNames(f);
  assert.equal(bugs.length, 1, '只有新增用例跑绿时应恰好提一个 Bug');
  const title = f.environment.fs.readTextFile(`${f_BUGS}/${bugs[0]}/README.md`).split('\n')[0];
  assert.ok(title.includes('SC-NAV-02'), `提单标题应是新增用例名，实际：${title}`);
  assert.equal(title.includes('SC-NAV-01'), false, `提单标题不得落在未变更用例上，实际：${title}`);
});
