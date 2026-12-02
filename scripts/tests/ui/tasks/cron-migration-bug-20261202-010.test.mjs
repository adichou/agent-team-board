import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// BUG-20261202-010：变异测试把「仅装配迁移（用例集不变）」的合入用例误判为稳定跑绿并自动
// 提 Bug，整次运行被误判失败；提单引入来源也无法定位。本文件核验修正后的口径：迁移回归用例
// 跑绿不提单不判失败、新增用例跑绿仍提单、引入来源从合入提交主题定位。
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

// 场景文件路径刻意不含条目编号：归属只能靠合入提交主题里的单号（BUG-20261202-010 核心缺口）
const f_FILE = 'scripts/tests/sort-display.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_ITEM = 'REQ-20261101-003';
const f_CASE_A = 'SC-ORDER 排序遵循更新时间';
const f_CASE_B = 'SC-ORDER 边界保持稳定';
const f_TAP_A = `TAP version 13\nok 1 - ${f_CASE_A}\n# tests 1\n# pass 1\n# fail 0\n`;
const f_TAP_AB = `TAP version 13\nok 1 - ${f_CASE_A}\nok 2 - ${f_CASE_B}\n# tests 2\n# pass 2\n# fail 0\n`;

const f_BASE_CONTENT = `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\n// 基线版本：单一回归用例（旧装配）\ntest('${f_CASE_A}', () => { assert.equal(1, 1); });\n`;
const f_MIGRATED_CONTENT = `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\n// 迁移版本：装配改写，用例标题与断言不变\ntest('${f_CASE_A}', () => { assert.equal(1, 1); });\n`;
const f_EXTENDED_CONTENT = `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n\ntest('${f_CASE_A}', () => { assert.equal(1, 1); });\ntest('${f_CASE_B}', () => { assert.equal(1, 1); });\n`;

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// mode='migrate'：基线已含用例、窗口内仅装配改写（用例集不变）；mode='new-file'：窗口内新增
// 整个文件；mode='add-case'：窗口内为既有文件新增用例。合入提交主题都带条目编号。
async function f_fixture(t, mode) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const attempts = [];
  const windowContent = mode === 'add-case' ? f_EXTENDED_CONTENT : (mode === 'migrate' ? f_MIGRATED_CONTENT : f_BASE_CONTENT);
  const windowTap = mode === 'add-case' ? f_TAP_AB : f_TAP_A;
  const windowSubject = mode === 'new-file' ? `test: 排序行为 ${f_ITEM}`
    : (mode === 'add-case' ? `test: 排序新增边界用例 ${f_ITEM}` : `test: 排序装配迁移 ${f_ITEM}`);
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: f_ITEM, title: '排序校验', status: 'done' })],
    gitChanges: ['?? ' + f_FILE],
    setup: async ({ fs, git }) => {
      if (mode !== 'new-file') {
        // 基线（昨日 0 点前）已提交该用例文件：迁移/加例场景的公共前置
        fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, f_BASE_CONTENT);
        f_git(git, ['add', f_FILE]);
        f_git(git, ['commit', '-m', 'chore: 基线排序回归用例']);
      }
      f_git(git, ['switch', '-c', 'layout']);
      fs.writeTextFile(i_PROJECT_ROOT + '/' + f_FILE, windowContent);
      f_git(git, ['add', f_FILE]);
      f_git(git, ['commit', '-m', windowSubject]);
      await liteTimer.t_advanceMs(120_000); // 推进到上海时区昨日 0 点后：合入落进变异窗口
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write(f_TAP_A);
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun((call) => {
        if (!call.argv.includes('--test')) return undefined;
        attempts.push(call.cwd);
        return { status: 0, stdout: windowTap, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
    },
  }));
  return { f, attempts };
}

async function f_runOnce(f) {
  const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
  const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
  if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  // 等到本轮真正落到终态（running → ok/failed）再断言，避免读到只建了行的在途账本
  await expect.poll(() => runs().length === 1 && runs()[0].status !== 'running', { timeout: 15_000, message: '到期后应写入定时运行终态' }).toBe(true);
  return runs()[0];
}

/**
 * 场景：基线已含回归用例，昨日合入只改装配（用例标题集合不变），复验三轮全绿。
 * 输入：【Git】基线提交含排序用例，窗口内快进纯装配改写；【命令】变异复验 TAP 全绿。
 * 预期：不判稳定跑绿、不自动提 Bug；仅这类跑绿时变异阶段算通过，本轮不失败。
 * 单号：BUG-20261202-010
 */
test('SC-B47-01 装配迁移（用例集不变）三轮跑绿：不提 Bug、运行不判失败', async function testMigratedRegressionGreenNotFlagged(t) {
  const { f, attempts } = await f_fixture(t, 'migrate');
  const run = await f_runOnce(f);
  assert.equal(run.mutation?.status, 'done', '变异阶段应正常完成');
  const entry = (run.mutation?.results || []).find((r) => r.file === f_FILE);
  assert.ok(entry, '迁移合入的用例文件应进入核验记录');
  assert.ok(attempts.length >= 1, '迁移文件仍应实际复验（基线运行至少一次）');
  assert.notEqual(entry.status, 'stable-green', '迁移回归用例跑绿不得判为稳定跑绿问题');
  assert.equal(run.status, 'ok', '只有迁移回归用例跑绿时变异阶段应算通过');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter((n) => n.startsWith('BUG-')).length, 0, '迁移回归用例跑绿不得自动提 Bug');
});

/**
 * 场景：昨日新增整个用例文件（基线没有），文件名不含条目编号，合入提交主题带编号，三轮全绿。
 * 输入：【Git】窗口内快进新增排序用例，主题「test: 排序行为 REQ-…」；【命令】复验 TAP 全绿。
 * 预期：仍判稳定跑绿并提 Bug，引入来源写合入提交主题里的条目编号，不写未定位。
 * 单号：BUG-20261202-010
 */
test('SC-B47-02 稳定跑绿提单：引入来源按合入提交主题定位到条目', async function testMutationBugSourceFromCommitSubject(t) {
  const { f } = await f_fixture(t, 'new-file');
  const run = await f_runOnce(f);
  assert.equal(run.status, 'failed', '新文件稳定跑绿仍应使本轮失败');
  const entry = (run.mutation?.results || []).find((r) => r.file === f_FILE);
  assert.ok(entry, '新合入用例文件应进入核验记录');
  assert.equal(entry.status, 'stable-green', '新增用例跑绿仍是稳定跑绿问题');
  assert.equal(entry.itemId, f_ITEM, '引入来源应从合入提交主题定位到条目编号');
  const bugDirs = f.environment.fs.listDir(f_BUGS).filter((n) => n.startsWith('BUG-'));
  assert.equal(bugDirs.length, 1, '稳定跑绿应自动提一个 Bug');
  const readme = f.environment.fs.readTextFile(`${f_BUGS}/${bugDirs[0]}/README.md`);
  assert.ok(readme.includes(`引入来源：${f_ITEM}`), `Bug 引入来源应写合入提交带来的条目：${readme.slice(0, 200)}`);
  assert.ok(!readme.includes('未定位'), '能定位来源时不得写未定位');
});

/**
 * 场景（护栏，不登记红灯）：基线已含用例 A，窗口内为同一文件新增用例 B，复验全绿。
 * 输入：【Git】窗口内快进加例合入；【命令】复验 TAP 两用例全绿。
 * 预期：新增用例跑绿仍判稳定跑绿、提 Bug、本轮失败——修正不得放过真问题。
 * 单号：BUG-20261202-010
 */
test('护栏 窗口内为既有文件新增用例跑绿仍判稳定跑绿提单', async function testNewCaseInExistingFileStillFlagged(t) {
  const { f } = await f_fixture(t, 'add-case');
  const run = await f_runOnce(f);
  assert.equal(run.status, 'failed', '新增用例跑绿应使本轮失败');
  const entry = (run.mutation?.results || []).find((r) => r.file === f_FILE);
  assert.ok(entry, '既有文件应进入核验记录');
  assert.equal(entry.status, 'stable-green', '新增用例跑绿仍应判稳定跑绿');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter((n) => n.startsWith('BUG-')).length, 1, '新增用例跑绿应自动提 Bug');
});
