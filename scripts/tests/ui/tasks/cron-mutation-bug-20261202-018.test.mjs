// BUG-20261202-018：变异测试把「实现先于基线合入、窗口内只给既有用例补了清理逻辑（不新增用例、
// 不改断言）」的测试文件误判为稳定跑绿，并把名单里第一条用例（本单标题里的 demo-embed 路由匹配与放行）
// 冒名为提单用例名。本例按真实事故链路复现：基线（昨日 0 点前）已包含实现与用例文件；昨日窗口内另一
// 条目的提交只给第二个用例补 t.after 环境还原（对应 REQ-20261130-004 的 2b524e25 对 req-ui-demo-embed-routes
// 文件的 5 行清理改动）；基线复验必然三轮全绿。预期（修复后）：用例集合与断言相对基线无新增、无变更的
// 文件不作为跑绿核验对象——不判稳定跑绿、不提 Bug、本轮不因此判失败。修复前该场景会自动登记变异跑绿
// Bug（事故即 BUG-20261202-018），本用例红灯。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs）：定时调度与变异窗口判定都读被遮蔽的 Date/定时器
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

// 文件名不含任何条目编号：真实事故里变异提单按文件名与方法名两路归属都落空（itemId null，引入来源「未定位」）
const f_FILE = 'scripts/tests/mutation-cleanup-routes.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
// 基线版本：两个用例；窗口版本：只给第二个用例补 t.after 环境还原清理（用例标题、断言逐字不变——复刻
// 「用例集合与断言无新增无变更，仅用例体内非断言清理改动」）
const f_FILE_V1 = [
  "import { test } from 'node:test';",
  "import assert from 'node:assert/strict';",
  '',
  "test('SC-CLR-01 基线已合入且内容未变的用例', function test_SC_CLR_01() {",
  '  assert.equal(1 + 1, 2);',
  '});',
  '',
  "test('SC-CLR-02 无关条目补清理逻辑的用例', function test_SC_CLR_02() {",
  '  assert.equal(2 + 2, 4);',
  '});',
].join('\n');
const f_FILE_V2 = [
  "import { test } from 'node:test';",
  "import assert from 'node:assert/strict';",
  '',
  "test('SC-CLR-01 基线已合入且内容未变的用例', function test_SC_CLR_01() {",
  '  assert.equal(1 + 1, 2);',
  '});',
  '',
  "test('SC-CLR-02 无关条目补清理逻辑的用例', function test_SC_CLR_02(t) {",
  '  // 本例改写进程内标记：开头存原值，用例收尾等价还原（对齐真实事故 2b524e25 的清理改动形态）',
  '  const savedFlag = process.env.MUTATION_FIXTURE_FLAG;',
  '  t.after(() => {',
  '    if (savedFlag === undefined) delete process.env.MUTATION_FIXTURE_FLAG; else process.env.MUTATION_FIXTURE_FLAG = savedFlag;',
  '  });',
  '  assert.equal(2 + 2, 4);',
  '});',
].join('\n');
const f_TAP = 'TAP version 13\nok 1 - SC-CLR-01 基线已合入且内容未变的用例\nok 2 - SC-CLR-02 无关条目补清理逻辑的用例\n# tests 2\n# pass 2\n# fail 0\n';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 世界装配：基线提交含用例文件 v1（实现同步在基线，形态上与真实事故一致）→ 昨日窗口内快进合入只补清理逻辑的 v2。
// npm/node --test 均回绿 TAP：模拟基线上实现齐备、复验全绿。
async function f_fixture(t) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z'); // 上海 11-25 23:59，尚在窗口（11-26）开始前
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    gitChanges: ['?? ' + f_FILE],
    setup: async ({ git, fs }) => {
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_FILE_V1);
      // 窗口开始前：实现与用例一起落在基线（REQ-20261107-003 的实现与测试 11-07 合入）
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 基线已含实现与用例 BUG-20261202-018']);
      // 越过昨日 0 点后：另一条目只给既有用例补清理逻辑并快进 dev（REQ-20261130-004 的 2b524e25）
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', '-c', 'cleanup']);
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_FILE_V2);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 其他条目给既有用例补清理逻辑 BUG-20261202-018']);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'cleanup']);
      // 推进到次日触发（昨日窗口即上面快进的 11-26）
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write('npm test 通过\n');
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        return { status: 0, stdout: f_TAP, stderr: '' };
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
  await expect.poll(() => runs().length, { timeout: 15_000, message: '到期后应写入定时运行结果' }).toBe(1);
  // 变异阶段（git 工作区 + 复验进程）是异步链：轮询到运行落定终态再读结果，不读 running 期的首写账本
  await expect.poll(() => Boolean(runs()[0] && runs()[0].status !== 'running'), { timeout: 30_000, message: '运行应落定终态（含变异阶段）' }).toBe(true);
  return runs()[0];
}

/**
 * 场景：基线已含实现与用例文件，昨日窗口内该文件只被顺带给既有用例补了清理逻辑（不新增用例、不改断言）。
 * 输入：【Git】基线提交带两用例文件，昨日快进合入仅补 t.after 清理的版本；【命令】基线复验回绿 TAP。
 * 预期：该文件不判稳定跑绿、不自动提变异跑绿 Bug，本轮不因此判失败。
 * 单号：BUG-20261202-018
 */
test('SC-BUG01 窗口内仅补清理逻辑的既有文件不判稳定跑绿不提 Bug', async function test_SC_BUG01_窗口内仅补清理逻辑的既有文件不判稳定跑绿不提_Bug(t) {
  const { f } = await f_fixture(t);
  const bugDirs = () => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs().length, 0, '运行前应没有 Bug');
  const run = await f_run(f);
  const entry = (run.mutation?.results || []).find(item => item.file === f_FILE);
  const flagged = entry && entry.status === 'stable-green';
  assert.equal(flagged, false, '仅补清理逻辑（用例集合与断言无变化）的既有文件不得判稳定跑绿：' + JSON.stringify(entry || null));
  assert.equal(bugDirs().length, 0, '误报场景不得自动登记变异跑绿 Bug：' + bugDirs().join('、'));
  assert.equal(run.status, 'ok', '全量通过且无有效跑绿证据时本轮不得判失败：' + run.summary);
});
