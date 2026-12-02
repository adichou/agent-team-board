import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；与 REQ-20261127-001 既有变异用例同装配）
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

const f_FILE = 'scripts/tests/sort-req-20261101-003.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';

// 基线版文件带两条存量用例文本；窗口内提交只增删文本，node --test 回包由打桩控制
const f_BASELINE = [
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  "test('SC-ORDER-OLD 排序遵循更新时间', () => { assert.equal(1, 1); });",
  "test('SC-ORDER-KEEP 排序保持稳定', () => { assert.equal(1, 1); });",
  '',
].join('\n');
const f_TAP_OLD = 'TAP version 13\nok 1 - SC-ORDER-OLD 排序遵循更新时间\n# tests 1\n# pass 1\n# fail 0\n';
const f_TAP_BOTH = 'TAP version 13\nok 1 - SC-ORDER-OLD 排序遵循更新时间\nok 2 - SC-ORDER-NEW 新增排序行为按更新时间排序\n# tests 2\n# pass 2\n# fail 0\n';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 装配：窗口外提交基线版 F（两条存量用例）；advance 进昨日窗口后按 mutate 写入 F 的窗口内
// 版本并提交（F 是昨日唯一测试变更）；再 advance 到次日零点后触发任务；node --test 打桩按
// tap 参数回包，npm test（全量阶段）回一条通过。返回看板夹具。
async function f_fixture(t, { mutate, tap }) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' })],
    gitChanges: ['?? ' + f_FILE],
    setup: async ({ fs, git }) => {
      const fileAbs = path.join(i_PROJECT_ROOT, f_FILE);
      fs.writeTextFile(fileAbs, f_BASELINE); // 窗口外：存量用例进入基线提交
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 存量排序用例基线 REQ-20261101-003']);
      await liteTimer.t_advanceMs(120_000); // 进入昨日窗口（上海 11-25 00:01）
      fs.writeTextFile(fileAbs, mutate); // 窗口内：F 的唯一变更按场景写入
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', 'test: 调整排序用例文本 REQ-20261101-003']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000); // 次日零点后触发
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write('TAP version 13\nok 1 - 全量通过\n# tests 1\n# pass 1\n# fail 0\n');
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
  const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  // 运行记录先以 running 落账再执行：等待终态（ok = 全量与变异都通过；failed = 任一不过）
  await expect.poll(() => { const status = runs()[0]?.status; return status === 'ok' || status === 'failed'; }, { timeout: 30_000, message: '运行应到达终态' }).toBe(true);
  return runs()[0];
}

function f_bugReadmes(f) {
  return f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'))
    .map(name => f.environment.fs.readTextFile(f_BUGS + '/' + name + '/README.md'));
}

/**
 * 场景：BUG-20261202-011 EXPECT-01 用例级核验——昨日测试文件变更只删除存量用例（无新增或断言变更用例）时不判稳定跑绿。
 * 输入：【Git】基线提交含两条存量用例，昨日提交只删除其中一条；【命令】node --test 对检出文件回全绿 TAP。
 * 预期：该文件不记稳定跑绿、不自动提 Bug（存量用例在昨日基线上通过属预期行为，不是跑绿证据）。
 * 单号：BUG-20261202-011
 */
test('BUG-20261202-011 只删存量用例的文件不得判稳定跑绿提单', async function testDeletionOnlyNoStableGreen(t) {
  const trimmed = f_BASELINE.split('\n').filter(line => !line.includes('SC-ORDER-KEEP')).join('\n');
  const f = await f_fixture(t, { mutate: trimmed, tap: f_TAP_OLD });
  const run = await f_run(f);
  const stableGreen = (run.mutation?.results || []).some(entry => entry.file === f_FILE && entry.status === 'stable-green');
  assert.equal(stableGreen, false, '无新增或断言变更用例的文件不得记为稳定跑绿');
  const bugs = f_bugReadmes(f);
  assert.equal(bugs.length, 0, '没有需要核验的用例时不得自动提跑绿 Bug');
});

/**
 * 场景：BUG-20261202-011 EXPECT-02 提单按用例级记录——文件内存量用例与新增用例同时跑绿时，Bug 的用例名应是核验对象（昨日新增用例）。
 * 输入：【Git】基线含一条存量用例，昨日提交新增一条用例；【命令】node --test 回两条全绿 TAP，存量用例名在前。
 * 预期：提 Bug 且「用例名」记录为昨日新增的用例，而不是文件里排第一的存量用例。
 * 单号：BUG-20261202-011
 */
test('BUG-20261202-011 稳定跑绿提单用例名应为核验出跑绿的用例', async function testBugNamesVerifiedCase(t) {
  const appended = f_BASELINE.replace(
    "test('SC-ORDER-KEEP 排序保持稳定', () => { assert.equal(1, 1); });",
    "test('SC-ORDER-KEEP 排序保持稳定', () => { assert.equal(1, 1); });\ntest('SC-ORDER-NEW 新增排序行为按更新时间排序', () => { assert.equal(1, 1); });",
  );
  const f = await f_fixture(t, { mutate: appended, tap: f_TAP_BOTH });
  const run = await f_run(f);
  const entry = (run.mutation?.results || []).find(item => item.file === f_FILE);
  assert.ok(entry, '昨日新增用例所在文件应进入变异核验');
  const bugs = f_bugReadmes(f);
  assert.equal(bugs.length, 1, '核验对象跑绿应提一个 Bug');
  assert.ok(bugs[0].includes('- 用例名：SC-ORDER-NEW 新增排序行为按更新时间排序'), 'Bug 用例名应记录核验出跑绿的昨日新增用例，实际记录：' + (bugs[0].match(/- 用例名：.*/)?.[0] || '（无）'));
});
