// BUG-20261202-015 定时任务变异测试跑绿：SC-11 是断言原样搬移的存量守护用例，被文件级候选误判提单：
// 浏览器黑盒用例（lite 链：真实定时任务执行 + 生产变异阶段，环境边界经 litenvi-node 内存卷与内存 Git 控制）。
// 入口：POST /api/cron-tasks 建任务 → 虚拟时钟推进触发运行 → runs.json 与 data/bugs 独立观测。
// 覆盖面：EXPECT-01 断言原样搬移的存量用例不得判稳定跑绿、不自动提 Bug（REQ-20261127-001 用例级候选口径）；
// EXPECT-02 真跑绿提单时引入来源应落到用例所属条目编号，不得在可归因时写「未定位」（同规格登记口径）。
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

const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

// 私有：触发一次定时运行并等结果落账（与 cron-mutation-req-20261127-001 同一入口与等待口径）。
async function f_run(f, count, taskName) {
  if (count === 1) {
    const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
    const response = await f.environment.http.request('POST', endpoint, { name: taskName, cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
    if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  }
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  // 运行记录在启动时就落账（status=running）：等终态（ok/failed）才算完成，变异阶段含在终态前。
  await expect.poll(() => {
    const list = runs();
    return list.length >= count && (list[0].status === 'ok' || list[0].status === 'failed') ? 'done' : 'pending';
  }, { timeout: 15_000, message: '到期后应完成定时运行（含变异阶段）并落账' }).toBe('done');
  return runs()[0];
}

// 私有：变异阶段注入——全量 npm 与复验 node --test 都回答同一份绿色 TAP（用例在基线与当前实现上均通过）。
function f_mockGreenRuns(t, tap) {
  mgr.t_defineUserCommand('npm', {
    i_run(_argv, _ctx, proc) {
      proc.stdout.write(tap);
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
}

/**
 * 场景：EXPECT-01 断言原样搬移的存量用例不得判稳定跑绿提 Bug。
 * 输入：【Git】守护用例文件在昨日 0 点前已进 dev；窗口内提交把它原样搬到新文件（用例名与断言不变，旧文件删除）；
 * 【命令】node --test 对搬移文件三次回答绿色 TAP（守护内容在基线已存在，跑绿是必然）。
 * 预期：按 REQ-20261127-001 用例级口径，搬移用例非新增、断言无变更，不进核验集合：
 * 不自动提 Bug、变异结果无稳定跑绿条目、本次运行判通过；BUG-20261202-015 即此机理的误报。
 * 单号：BUG-20261202-015。
 */
test('EXPECT-01 断言原样搬移的存量用例不提跑绿 Bug', async function testMovedVerbatimCaseIsNotFlagged(t) {
  const f_ORIGIN_FILE = 'scripts/tests/bin/tasks/guard-origin.test.mjs';
  const f_MOVED_FILE = 'scripts/tests/config/guard-moved.test.mjs';
  const f_TAP_GREEN = 'TAP version 13\nok 1 - SC-GUARD 守护样例保持绿色\n# tests 1\n# pass 1\n# fail 0\n';
  const baselineTime = Date.parse('2026-11-24T15:58:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '守护样例', status: 'done' })],
    gitChanges: ['?? ' + f_ORIGIN_FILE, '?? ' + f_MOVED_FILE],
    setup: async ({ git }) => {
      // 基线（窗口前）：守护用例已在 dev，主分支全量通过。先推 1 秒再提交，
      // 避免与种子提交同秒并列扰乱 reflog 升序归位。
      await liteTimer.t_advanceMs(1000);
      f_git(git, ['add', f_ORIGIN_FILE]);
      f_git(git, ['commit', '-m', 'test: 守护用例基线 BUG-20261202-015']);
      await liteTimer.t_advanceMs(122_000); // 进入「昨日」窗口（16:00 后）
      // 窗口内合入：用例原样搬移到新文件（REQ-20261130-004 对 SC-11 的同型操作）。
      f_git(git, ['switch', '-c', 'layout']);
      f_git(git, ['rm', f_ORIGIN_FILE]);
      f_git(git, ['add', f_MOVED_FILE]);
      f_git(git, ['commit', '-m', 'test: 守护用例按分区搬移（断言不变）BUG-20261202-015']);
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      f_mockGreenRuns(t, f_TAP_GREEN);
    },
  }));
  const run = await f_run(f, 1, '搬移核验');
  assert.equal(run.test?.pass, 1, '全量不受搬移影响：样例用例在主分支保持通过');
  const bugDirs = () => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs().length, 0, '断言原样搬移的存量用例不得被变异判稳定跑绿并自动提 Bug');
  const results = run.mutation?.results ?? [];
  assert.ok(results.every(entry => entry.status !== 'stable-green'), '变异结果不得把搬移用例记为稳定跑绿');
  assert.equal(run.status, 'ok', '昨日合入仅为断言不变的搬移时，本次运行不应判失败');
});

/**
 * 场景：EXPECT-02 真跑绿提单时引入来源应落到用例所属条目编号。
 * 输入：【Git】窗口内新增守护用例文件（文件名不含条目编号，与 BUG-20261202-015 的 config/litenvi-dev.test.mjs 同型）；
 * 【文件】所属条目 test-cases.md 以 code-ref-js 登记该用例方法名；【命令】node --test 三次回答绿色 TAP。
 * 预期：自动提单成立（真新增且基线跑绿），但 Bug 的「引入来源」应写用例登记所属条目 REQ-20261101-003，
 * 不得在可归因时写「未定位」（REQ-20261127-001 口径：引入来源写带来这条用例的条目）。
 * 单号：BUG-20261202-015。
 */
test('EXPECT-02 跑绿提单的引入来源应归到条目编号', async function testGreenBugRecordsSourceItem(t) {
  const f_PLAIN_FILE = 'scripts/tests/config/plain-guard.test.mjs';
  const f_CASE_NAME = 'SC-GUARD 守护样例基线跑绿';
  const f_TAP_GREEN = `TAP version 13\nok 1 - ${f_CASE_NAME}\n# tests 1\n# pass 1\n# fail 0\n`;
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, {
      id: 'REQ-20261101-003', title: '守护样例', status: 'done',
      docs: { 'test-cases.md': '# 测试用例 — REQ-20261101-003\n\n## 具体用例\n\n### EXPECT-02 守护样例基线跑绿应归因\n\n```code-ref-js\n{"path":"' + f_PLAIN_FILE + '","method":"testPlainGuardCase"}\n```\n' },
    })],
    gitChanges: ['?? ' + f_PLAIN_FILE],
    setup: async ({ git }) => {
      await liteTimer.t_advanceMs(120_000); // 进入「昨日」窗口
      f_git(git, ['switch', '-c', 'layout']);
      f_git(git, ['add', f_PLAIN_FILE]);
      f_git(git, ['commit', '-m', 'test: 新增守护用例（未验证到实现）BUG-20261202-015']);
      await liteTimer.t_advanceMs(120_000);
      f_git(git, ['switch', 'dev']);
      f_git(git, ['merge', '--ff-only', 'layout']);
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      f_mockGreenRuns(t, f_TAP_GREEN);
    },
  }));
  const run = await f_run(f, 1, '归因核验');
  assert.equal(run.status, 'failed', '真新增用例基线跑绿时本次运行仍应判失败');
  const bugDirs = f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs.length, 1, '真新增且基线跑绿的用例仍应自动提单');
  const readme = f.environment.fs.readTextFile(`${f_BUGS}/${bugDirs[0]}/README.md`);
  assert.match(readme, /引入来源：REQ-20261101-003/, '可归因时引入来源应写用例登记所属条目编号');
  assert.doesNotMatch(readme, /未定位/, '用例已按方法登记归属时不得写「未定位」');
});
