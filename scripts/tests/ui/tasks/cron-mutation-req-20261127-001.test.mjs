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


const f_FILE = 'scripts/tests/sort-req-20261101-003.test.mjs';
// 该单号的实现文件（非测试源码）：夹具按需补一笔 feat:/fix: 窗口实现提交时写入（BUG-20261201-011）
const f_IMPL_FILE = 'scripts/lib/sort-req-20261101-003.mjs';
const f_TODAY = 'scripts/tests/today-req-20261101-003.test.mjs';
const f_RUNS = i_BOARD_ROOT + '/runtime/cron/runs.json';
const f_BUGS = i_BOARD_ROOT + '/data/bugs';
const f_TAP = 'TAP version 13\nok 1 - SC-ORDER 排序遵循更新时间\n# tests 1\n# pass 1\n# fail 0\n';

function f_git(git, args) {
  const result = git.i_run(args);
  if (result.status !== 0) throw new Error('内存 Git 装配失败：' + result.stderr);
  return result.stdout.trim();
}

async function f_fixture(t, options = {}) {
  const baselineTime = Date.parse('2026-11-24T15:59:00Z');
  liteTimer.t_mock({ now: baselineTime });
  t.after(() => liteTimer.t_unmock());
  let baseline;
  let published;
  let history;
  const attempts = [];
  const testFile = options.file || f_FILE;
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(3, { id: 'REQ-20261101-003', title: '排序校验', status: 'done' }), ...(options.items || [])],
    gitChanges: ['?? ' + testFile, '?? ' + f_TODAY],
    setup: async ({ git, fs }) => {
      baseline = f_git(git, ['rev-parse', 'dev']);
      if (options.integrate) {
        f_git(git, ['switch', '-c', 'layout']);
        f_git(git, ['add', testFile]);
        f_git(git, ['commit', '-m', 'test: 排序行为 REQ-20261101-003']);
        // BUG-20261201-011：默认补一笔该单号的窗口实现提交（feat: 主题带单号、触及 scripts/ 非测试
        // 源码），使「窗口有实现 + 用例基线全绿」的登记路径成立；implCommit: false 保留旧口径——
        // 窗口内只有测试变更、没有实现提交，用于验证不误报（SC-FP-01 / SC-FP-02）
        if (options.implCommit !== false) {
          fs.writeTextFile(i_PROJECT_ROOT + '/' + f_IMPL_FILE, 'export const sortKey = "updatedAt";\n');
          f_git(git, ['add', f_IMPL_FILE]);
          f_git(git, ['commit', '-m', 'feat: 排序行为实现 REQ-20261101-003']);
        }
        published = f_git(git, ['rev-parse', 'HEAD']);
        await liteTimer.t_advanceMs(120_000);
        f_git(git, ['switch', 'dev']);
        f_git(git, ['merge', '--ff-only', 'layout']);
      }
      await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
      if (options.includeToday) {
        f_git(git, ['add', f_TODAY]);
        f_git(git, ['commit', '-m', 'test: 今日边界外的提交 REQ-20261101-003']);
      }
      history = f_git(git, ['reflog', 'show', '--date=unix', '--format=%H|%gD', 'refs/heads/dev']);
      mgr.t_defineUserCommand('npm', {
        i_run(_argv, _ctx, proc) {
          proc.stdout.write(f_TAP);
          proc.emit('exit', 0, null);
          proc.emit('close', 0, null);
        },
      });
      const node = mgr.command('node');
      node.t_onRun(call => {
        if (!call.argv.includes('--test')) return undefined;
        attempts.push(call.cwd);
        if (options.loadingFailure) return {
          status: 1, stdout: 'not ok 1 - sort fixture\n  ---\n  code: ERR_TEST_FAILURE\n  ...\n', stderr: 'Cannot load the test file',
        };
        if (options.mixed && attempts.length > 1) return {
          status: 1, stdout: "not ok 1 - SC-ORDER 排序遵循更新时间\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n", stderr: '',
        };
        return { status: 0, stdout: f_TAP, stderr: '' };
      });
      t.after(() => node.t_onRun(null));
      if (options.failWorktree) {
        const unhook = mgr.command('git').t_inject({ subcommand: 'worktree', exit: 1, stderr: '工作区不可创建' });
        t.after(unhook);
      }
    },
  }));
  return { f, baseline, published, history, attempts };
}

// 触发一轮定时运行并等它写出终态再返回（账本条数达到 count 且没有 running 记录）：
// 变异阶段在终态落账时才写入 mutation 与 bugId，读到 running 中间态会让断言空跑。
// options.createTask 为 true 时先建新任务（跨天用例推进时钟前已删旧任务；创建分钟不回溯
// 触发，推进 61 秒后恰在下一分钟到期一次，不会多跑）。
async function f_run(f, count, options = {}) {
  if (count === 1 || options.createTask) {
    const endpoint = '/api/cron-tasks?project=' + encodeURIComponent(i_PROJECT_ROOT);
    const response = await f.environment.http.request('POST', endpoint, { name: '昨日集成核验', cron: '* * * * *', enabled: true, timezone: 'Asia/Shanghai' });
    if (![200, 201].includes(response.status)) throw new Error('定时任务无法创建：' + response.status);
  }
  await liteTimer.t_advanceMs(61_000);
  const runs = () => f.environment.fs.exists(f_RUNS) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS)).runs : [];
  await expect.poll(() => runs().filter(run => run.status !== 'running').length, { timeout: 15_000, message: '到期后应写入定时运行结果' }).toBe(count);
  return runs()[runs().length - 1];
}

// 在内存仓库里改写一个文件并提交（跨天窗口用例用：给次日窗口合入新的提交）
function f_commitFileChange(f, file, message) {
  f.environment.fs.writeTextFile(i_PROJECT_ROOT + '/' + file, `fixture change: ${message}\n`);
  const staged = f.environment.git.i_run(['add', file]);
  if (staged.status !== 0) throw new Error('内存 Git 暂存失败：' + staged.stderr);
  const committed = f.environment.git.i_run(['commit', '-m', message]);
  if (committed.status !== 0) throw new Error('内存 Git 提交失败：' + committed.stderr);
}

// 删掉全部定时任务（跨天推进时钟前调用：启用中的任务会在推进期间每分钟各触发一次运行；
// 删除后推进到次日再经 f_run(..., { createTask: true }) 建新任务触发，窗口即落到新的一天）
async function f_deleteTasks(f) {
  const project = encodeURIComponent(i_PROJECT_ROOT);
  const list = await f.environment.http.request('GET', '/api/cron-tasks?project=' + project);
  for (const task of (list.json && Array.isArray(list.json.tasks) ? list.json.tasks : [])) {
    const response = await f.environment.http.request('DELETE', '/api/cron-tasks/' + encodeURIComponent(task.id) + '?project=' + project);
    if (response.status !== 200) throw new Error('定时任务删除失败：' + response.status);
  }
}

/**
 * 场景：以分支推进时间和任务时区选择昨日合入范围。
 * 输入：【Git】基线和功能提交在上海午夜前，次日午夜后快进 dev；【文件】新增排序用例。
 * 预期：变异账本基线为旧 dev 头，昨日候选包含快进的用例。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-01 按分支推进时间选出昨日基线和用例', async function testIntegrationWindow(t) {
  const { f, baseline, published, history } = await f_fixture(t, { integrate: true, includeToday: true });
  assert.ok(history.includes(published + '|refs/heads/dev@{'), '内存仓库应已实际推进 dev 引用');
  const run = await f_run(f, 1);
  assert.equal(run.mutation?.baseline, baseline, '变异基线应是昨日零点前的 dev 提交');
  assert.ok(run.mutation.results.some(entry => entry.file === f_FILE), '昨日快进合入的排序用例应进入变异核验');
  assert.equal(run.mutation.results.some(entry => entry.file === f_TODAY), false, '今日合入的文件不得纳入昨日核验');
});

/**
 * 场景：昨日没有合入时保留全量结果。
 * 输入：【Git】dev 只有初始基线；【文件】全量报告通过一项。
 * 预期：全量通过，变异阶段跳过。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-02 昨日无合入只跳过变异', async function testSkipMutation(t) {
  const { f } = await f_fixture(t);
  const run = await f_run(f, 1);
  assert.equal(run.test.pass, 1, '没有合入不影响全量结果');
  assert.equal(run.mutation?.status, 'skipped', '昨日无合入应明确记录变异阶段跳过');
});

/**
 * 场景：变异用例三次通过时提 Bug，后续运行复用。
 * 输入：【Git】排序测试昨日合入；【文件】同一用例 TAP 三次确认通过。
 * 预期：标为失败，仅创建一条 Bug，两轮均关联该 Bug。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-03 稳定跑绿需要三次并复用 Bug', async function testStableGreen(t) {
  const { f, attempts } = await f_fixture(t, { integrate: true });
  const bugDirs = () => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs().length, 0, '运行前应没有 Bug');
  const first = await f_run(f, 1);
  assert.equal(first.status, 'failed', '变异稳定跑绿应将本轮标为失败');
  assert.equal(attempts.length, 3, '首轮与两次复跑都应真正启动');
  const bugs = bugDirs();
  assert.equal(bugs.length, 1, '稳定跑绿应自动提一个 Bug');
  const second = await f_run(f, 2);
  assert.equal(second.status, 'failed', '再次稳定跑绿也应将本轮标为失败');
  assert.deepEqual(bugDirs(), bugs, '同一未完成 Bug 应在下一轮复用');
});

/**
 * 场景：工作区创建失败时保留未核验结果。
 * 输入：【Git】昨日合入排序测试，注入创建工作区失败。
 * 预期：运行失败，变异未核验，未新增用例 Bug。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-04 工作区失败记未核验', async function testUnavailableBaseline(t) {
  const { f } = await f_fixture(t, { integrate: true, failWorktree: true });
  const run = await f_run(f, 1);
  assert.equal(run.mutation?.status, 'unverified', '无法创建工作区应记录为未核验');
  assert.equal(run.status, 'failed', '基线复验未执行时本轮应失败');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0, '未核验不应自动创建用例 Bug');
});

/**
 * 场景：首次跑绿后复跑出现断言失败。
 * 输入：【Git】排序测试在昨日合入；【文件】首轮 TAP 绿，复跑为断言失败。
 * 预期：变异结果记不稳定，不登记稳定跑绿 Bug。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-05 红绿混合不算稳定跑绿', async function testMixedMutation(t) {
  const { f, attempts } = await f_fixture(t, { integrate: true, mixed: true });
  const run = await f_run(f, 1);
  assert.ok(run.mutation?.results.some(entry => entry.status === 'unstable'), '红绿混合应记录为不稳定');
  assert.ok(attempts.length >= 2, '用例通过后应至少实际复跑一次');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0, '不稳定不应自动创建用例 Bug');
});

/**
 * 场景：变异用例加载失败。
 * 输入：【Git】排序测试在昨日合入；【文件】Node 报测试文件加载失败。
 * 预期：运行失败，加载错误归未核验，不创建用例 Bug。
 * 单号：REQ-20261127-001
 */
test('SC-MUT-06 加载失败记未核验', async function testLoadingFailure(t) {
  const { f } = await f_fixture(t, { integrate: true, loadingFailure: true });
  const run = await f_run(f, 1);
  assert.ok(run.mutation?.results.some(entry => entry.status === 'unverified'), '加载失败不得记为断言失败');
  assert.equal(run.status, 'failed', '用例未核验时运行应失败');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0, '加载失败不得自动登记用例 Bug');
});

/**
 * 场景：窗口内只有测试文件变更、该单号没有实现提交时不得误报（BUG-20261201-011 EXPECT-01）。
 * 输入：【Git】昨日只合入一笔改排序用例的 test: 提交，无 feat:/fix: 实现；【文件】用例 TAP 恒绿。
 * 预期：不判稳定跑绿、不登记跑绿 Bug，整轮运行成功。
 * 单号：BUG-20261201-011
 */
test('SC-FP-01 只有测试变更且无窗口实现时不登记跑绿 Bug', async function testNoImplNoGreenBug(t) {
  const { f } = await f_fixture(t, { integrate: true, implCommit: false });
  const run = await f_run(f, 1);
  assert.equal(run.status, 'ok', '窗口变更未引入需验证的新行为时运行不得判失败');
  assert.ok(run.mutation.results.every(entry => entry.status !== 'stable-green' && !entry.bugId), '无窗口实现不得产生稳定跑绿记录');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 0, '无窗口实现不得登记跑绿 Bug');
});

/**
 * 场景：已有跑绿 Bug 时，同一测试文件连续两天被无关测试变更触碰不再重复误报
 * （BUG-20261201-011 EXPECT-01 复发路径）。
 * 输入：【Git】两个窗口各只有一笔改同一用例文件的 test: 提交；【数据】预置一条已登记的变异跑绿 Bug。
 * 预期：两轮均不登记、不追加；既有 Bug 的「追加跑绿记录」不增长；两轮运行均成功。
 * 单号：BUG-20261201-011
 */
test('SC-FP-02 反复无关测试变更不重复误报', async function testNoRepeatedFalsePositive(t) {
  const seededBug = i_item(1, {
    id: 'BUG-20261101-001', type: 'bug', status: 'planned',
    title: '定时任务变异测试跑绿：SC-ORDER 排序遵循更新时间',
    docs: {
      'README.md': [
        '# BUG-20261101-001 定时任务变异测试跑绿：SC-ORDER 排序遵循更新时间',
        '',
        '- 来源：定时任务变异测试自动登记（REQ-20261127-001）',
        '',
        '看板定时任务在变异测试中，昨日合入的用例在昨日 0 点基线上复验三次全部通过。',
        '',
        '## 追加跑绿记录 2026-11-20T00:00:00.000Z',
        '',
        '- 运行：cr-example · 触发 2026-11-20T00:00:00.000Z',
      ].join('\n'),
    },
  });
  const { f } = await f_fixture(t, { integrate: true, implCommit: false, items: [seededBug] });
  const bugDirs = () => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  const bugReadme = () => f.environment.fs.readTextFile(f_BUGS + '/BUG-20261101-001/README.md');
  const appendCount = () => bugReadme().split('## 追加跑绿记录').length - 1;
  const first = await f_run(f, 1);
  const appendsAfterFirst = appendCount();
  await f_deleteTasks(f);
  f_commitFileChange(f, f_FILE, 'test: 次日宿主适配 REQ-20261101-003');
  await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
  const second = await f_run(f, 2, { createTask: true });
  for (const run of [first, second]) {
    assert.equal(run.status, 'ok', '只有无关测试变更时运行不得判失败');
    assert.ok(run.mutation.results.every(entry => entry.status !== 'stable-green' && !entry.bugId), '两轮都不得产生稳定跑绿记录');
  }
  assert.deepEqual(bugDirs(), ['BUG-20261101-001'], '不得新增跑绿 Bug');
  assert.equal(appendCount(), appendsAfterFirst, '既有跑绿 Bug 不得被追加跑绿记录');
});

/**
 * 场景：窗口内含该单号实现提交且用例基线全绿时维持登记（BUG-20261201-011 EXPECT-02，防漏报）。
 * 输入：【Git】首日窗口合入 feat: 实现与用例变更，次日窗口再合入 fix: 实现与用例变更；【文件】用例 TAP 恒绿。
 * 预期：首轮判稳定跑绿、登记跑绿 Bug、运行失败；次日再次跑绿按去重追加到同一 Bug，不新建。
 * 单号：BUG-20261201-011
 */
test('SC-TP-01 窗口含实现提交时稳定跑绿仍登记并去重追加', async function testImplStableGreenRegisters(t) {
  const { f } = await f_fixture(t, { integrate: true });
  const bugDirs = () => f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-'));
  assert.equal(bugDirs().length, 0, '运行前应没有 Bug');
  const first = await f_run(f, 1);
  assert.equal(first.status, 'failed', '窗口有实现时的稳定跑绿应将本轮标为失败');
  const green = first.mutation.results.find(entry => entry.file === f_FILE);
  assert.equal(green?.status, 'stable-green', '窗口有实现时用例基线全绿仍判稳定跑绿');
  assert.ok(green?.bugId, '稳定跑绿应登记跑绿 Bug');
  const bugs = bugDirs();
  assert.equal(bugs.length, 1, '首轮应只登记一个跑绿 Bug');
  const bugReadme = () => f.environment.fs.readTextFile(f_BUGS + '/' + bugs[0] + '/README.md');
  const appends = bugReadme().split('## 追加跑绿记录').length - 1;
  assert.equal(appends, 0, '首轮登记不含追加跑绿记录');
  f_commitFileChange(f, f_IMPL_FILE, 'fix: 修正排序回归 REQ-20261101-003');
  f_commitFileChange(f, f_FILE, 'test: 次日用例适配 REQ-20261101-003');
  await f_deleteTasks(f);
  await liteTimer.t_advanceMs(24 * 60 * 60 * 1000);
  const second = await f_run(f, 2, { createTask: true });
  assert.equal(second.status, 'failed', '次日稳定跑绿也应将本轮标为失败');
  const green2 = second.mutation.results.find(entry => entry.file === f_FILE);
  assert.equal(green2?.bugId, bugs[0], '次日跑绿应追加关联同一 Bug');
  assert.deepEqual(bugDirs(), bugs, '同一单号再次跑绿应复用未完成 Bug，不新建');
  assert.equal(bugReadme().split('## 追加跑绿记录').length - 1, appends + 1, '次日跑绿应追加一条记录');
});

/**
 * 场景：共享测试文件（文件名无单号后缀）在窗口内变更且基线三轮全绿（BUG-20261201-011 EXPECT-03）。
 * 输入：【Git】昨日合入一笔改共享用例文件的提交，文件名解析不出归属单号；【文件】用例 TAP 恒绿。
 * 预期：维持现行为——判稳定跑绿、登记跑绿 Bug、整轮运行失败。
 * 单号：BUG-20261201-011
 */
test('SC-SH-01 共享测试文件基线全绿仍登记跑绿', async function testSharedFileRegisters(t) {
  const sharedFile = 'scripts/tests/shared-order.test.mjs';
  const { f } = await f_fixture(t, { integrate: true, file: sharedFile });
  const run = await f_run(f, 1);
  assert.equal(run.status, 'failed', '共享文件稳定跑绿应将本轮标为失败');
  const green = run.mutation.results.find(entry => entry.file === sharedFile);
  assert.equal(green?.status, 'stable-green', '解析不出单号的共享文件维持稳定跑绿判定');
  assert.ok(green?.bugId, '共享文件稳定跑绿应登记跑绿 Bug');
  assert.equal(f.environment.fs.listDir(f_BUGS).filter(name => name.startsWith('BUG-')).length, 1, '应只登记一个跑绿 Bug');
});
