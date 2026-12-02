// BUG-20261202-019：变异测试把「窗口内只删了无关用例 + 重构 import/常量，存量用例块逐字未动」的
// 测试文件误判为稳定跑绿，并用文件内首条通过用例冒名提单（事故标题即 SC-REQ-DEMO-01，该用例随
// REQ-20260928-002 诞生、远早于基线，验证的演示页实现也在基线之内——基线跑绿是相容的正确结果）。
// 本例按真实事故链路复现：基线提交含两用例文件；昨日窗口内另一条目的提交只删一个用例并改一行
// 非断言常量（对应 REQ-20261130-004 提交 2b524e25 对 req-ui-demo.test.mjs 的实际触达）。
// 预期（修复后）：这种「无新增用例、无断言变更」的文件不作核验对象——不判稳定跑绿、不提 Bug、
// 本轮不因此判失败。修复前该场景会自动登记变异跑绿 Bug 且运行判失败（事故即 BUG-20261202-019），
// 本用例红灯。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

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

// 文件名不带条目编号：复刻真实事故的归属缺口（req-ui-demo.test.mjs 两路归属全断，提单写「未定位」）
const f_FILE = 'scripts/tests/ui/requirements/req-ui-demo-mirror.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
// 基线版本：两条用例 + 一行 litenvi import + 一行常量；窗口版本：SC-KEEP-01 用例块逐字不变，
// 删除 SC-DROP-02、去掉 import、改写常量值——与 2b524e25 对 req-ui-demo.test.mjs 的触达同构。
const f_KEEP_BLOCK = [
  "test('SC-KEEP-01 存量用例：基线已合入且窗口内未动', function test_SC_KEEP_01() {",
  '  assert.equal(1 + 1, 2);',
  '});',
].join('\n');
const f_FILE_V1 = [
  "import { test } from 'node:test';",
  "import assert from 'node:assert/strict';",
  "import liteFs from 'litenvi-node/lite-fs.mjs';",
  '',
  "const f_ROOT = 'repo-root';",
  '',
  f_KEEP_BLOCK,
  '',
  "test('SC-DROP-02 无关条目在窗口内删除的用例', function test_SC_DROP_02() {",
  '  assert.equal(2 + 2, 4);',
  '});',
].join('\n');
const f_FILE_V2 = [
  "import { test } from 'node:test';",
  "import assert from 'node:assert/strict';",
  '',
  "const f_ROOT = 'repo-root-merged';",
  '',
  f_KEEP_BLOCK,
].join('\n');
// 基线复验输出：仅存量用例通过（TAP 首条 ok 即事故中被冒名的「cases[0]」）
const f_TAP = 'TAP version 13\nok 1 - SC-KEEP-01 存量用例：基线已合入且窗口内未动\n# tests 1\n# pass 1\n# fail 0\n';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 世界装配：基线提交含用例文件 v1（实现同步在基线，形态上与真实事故一致）→ 昨日窗口内快进合入
// 只删用例并改非断言行的 v2。npm/node --test 均回绿 TAP：模拟基线上实现齐备、复验全绿。
async function f_fixture(t) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z'); // 上海 11-24 23:59，尚在窗口（11-25）开始前
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '触碰不等于合入', status: 'done' })],
    gitChanges: ['?? ' + f_FILE],
    setup: async ({ git, fs }) => {
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_FILE_V1);
      // 越过昨日 0 点前：用例与其实现一起落在基线（SC-REQ-DEMO-01 随 REQ-20260928-002 早已在位）
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 基线已含实现与用例 REQ-20261101-003']);
      // 昨日窗口内：另一条目只删除无关用例并做非断言重构后快进 dev（REQ-20261130-004 的 2b524e25）
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', '-c', 'layout']);
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_FILE_V2);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 其他条目删除自身用例并重构 import REQ-20261101-003']);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      // 推进到次日触发（昨日窗口即上面快进的 11-25）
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
 * 场景：基线已含实现与用例文件，昨日窗口内该文件只被顺带删除了一个无关用例并重构了 import/常量行，
 * 存量用例块逐字未动。
 * 输入：【Git】基线提交带两用例文件，昨日快进合入只删用例与改非断言行的版本；【命令】基线复验回绿 TAP。
 * 预期：该文件不判稳定跑绿、不自动提变异跑绿 Bug，本轮不因此判失败。
 * 单号：BUG-20261202-019
 */
test('SC-BUG19-01 窗口内仅删用例与非断言重构时不判稳定跑绿不提单', async function test_SC_BUG19_窗口内仅删用例与非断言重构时不判稳定跑绿不提单(t) {
  const { f } = await f_fixture(t);
  const bugDirs = () => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs().length, 0, '运行前应没有 Bug');
  const run = await f_run(f);
  const entry = (run.mutation?.results || []).find(item => item.file === f_FILE);
  const flagged = entry && entry.status === 'stable-green';
  assert.equal(flagged, false, '仅删用例与非断言重构的既有文件不得判稳定跑绿：' + JSON.stringify(entry || null));
  assert.equal(bugDirs().length, 0, '误报场景不得自动登记变异跑绿 Bug（事故标题即被冒名的存量用例）：' + bugDirs().join('、'));
  assert.equal(run.status, 'ok', '全量通过且无有效跑绿证据时本轮不得判失败：' + run.summary);
});
